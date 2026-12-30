// Zdjęcia w magazynie S3 (np. Backblaze B2) zamiast w bazie. Serwer bez dysku pobiera całą bazę przy każdym przebudzeniu,
// więc baza ma być mała. Zdjęcie najpierw trafia do bazy (i do jej kopii), a dopiero potem w tle do osobnego pliku.
import { createHash, createHmac, randomBytes } from 'node:crypto'

const hash = (x) => createHash('sha256').update(x).digest('hex'), mac = (k, x) => createHmac('sha256', k).update(x).digest()
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())

// Podpis AWS Signature V4 dla prostych żądań GET, PUT i DELETE
export function sign({ method, url, body = '', region, keyId, key, at = new Date() }) {
  const u = new URL(url), stamp = at.toISOString().replace(/[-:]|\.\d{3}/g, ''), date = stamp.slice(0, 8), sum = hash(body), scope = `${date}/${region}/s3/aws4_request`
  const query = [...u.searchParams].map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&'), names = 'host;x-amz-content-sha256;x-amz-date'
  const canon = [method, u.pathname.split('/').map((x) => enc(decodeURIComponent(x))).join('/'), query, `host:${u.host}`, `x-amz-content-sha256:${sum}`, `x-amz-date:${stamp}`, '', names, sum].join('\n')
  const secret = ['aws4_request', 's3', region, date].reduceRight((k, x) => mac(k, x), 'AWS4' + key)
  const signature = createHmac('sha256', secret).update(['AWS4-HMAC-SHA256', stamp, scope, hash(canon)].join('\n')).digest('hex')
  return { 'x-amz-content-sha256': sum, 'x-amz-date': stamp, authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${names}, Signature=${signature}` }
}

export function createFiles(db, { endpoint, region, bucket, keyId, key }) {
  const base = `${endpoint.replace(/\/+$/, '')}/${bucket}/`
  async function call(method, name, body, type = 'image/jpeg') {
    const url = base + name
    const r = await fetch(url, { method, body, headers: { ...sign({ method, url, body, region, keyId, key }), ...(body && { 'content-type': type }) }, signal: AbortSignal.timeout(30e3) })
    if (r.ok || (method === 'DELETE' && r.status === 404)) return r
    throw new Error(`Magazyn zdjęć: ${method} ${r.status} ${(await r.text()).match(/<Code>([^<]*)/)?.[1] || ''}`)
  }
  let busy = null, again = false
  // Nazwę zapisujemy przed wysłaniem: gdy serwer padnie w połowie, plik bez właściciela zostanie skasowany. Zwraca nazwę z wersją.
  async function send(name, body, type) {
    db.run('INSERT INTO file_trash VALUES (?)', name)
    const v = (await call('PUT', name, body, type)).headers.get('x-amz-version-id')
    // Wersja jest potrzebna, żeby później usunąć plik naprawdę, a nie tylko go ukryć
    return v && v !== 'null' ? `${name}?versionId=${encodeURIComponent(v)}` : name
  }
  async function clean() {
    for (const { file } of db.all('SELECT file FROM file_trash')) { await call('DELETE', file); db.run('DELETE FROM file_trash WHERE file = ?', file) }
  }
  async function move() {
    // Po jednym, żeby nie trzymać wielu zdjęć w pamięci małego serwera
    for (let p; (p = db.get("SELECT id, jpeg, audio FROM photos WHERE file IS NULL AND user_id IS NULL AND length(jpeg) > 0 ORDER BY id LIMIT 1"));) {
      const name = `zdjecia/${p.id}-${randomBytes(9).toString('hex')}.${p.audio ? p.audio.split('/')[1] : 'jpg'}`
      const file = await send(name, Buffer.from(p.jpeg), p.audio || undefined)
      // Zdjęcie mogło zniknąć w trakcie wysyłania: wtedy plik od razu idzie do usunięcia
      db.tx(() => {
        db.run('DELETE FROM file_trash WHERE file = ?', name)
        if (!db.run("UPDATE photos SET file = ?, jpeg = x'' WHERE id = ?", file, p.id).changes) db.run('INSERT INTO file_trash VALUES (?)', file)
      })
    }
  }
  // Osobno, bo kłopot z wysłaniem jednego zdjęcia nie może wstrzymać usuwania danych
  const pass = async () => { for (const step of [move, clean]) await step().catch((e) => console.error(e.message)) }
  return {
    // Duży plik (film) idzie prosto do magazynu, z pominięciem bazy; row zapisuje go w tej samej chwili, w której przestaje być śmieciem
    async direct(body, type, row) {
      const name = `zdjecia/film-${randomBytes(12).toString('hex')}.${type.split('/')[1]}`, file = await send(name, body, type)
      return db.tx(() => { db.run('DELETE FROM file_trash WHERE file = ?', name); return row(file) })
    },
    get: async (file) => Buffer.from(await (await call('GET', file.split('?')[0])).arrayBuffer()),
    // Przenosi nowe zdjęcia i kasuje usunięte. Po błędzie nic nie ginie: zostają w bazie do następnej próby.
    sync() {
      if (busy) { again = true; return busy }
      return busy = pass().finally(() => { busy = null; if (again) { again = false; return this.sync() } })
    },
  }
}
// Te same dane dostępowe co kopia bazy
export const filesFromEnv = (db, e = process.env) => e.REPLICA_BUCKET && e.REPLICA_ENDPOINT && e.REPLICA_KEY_ID && e.REPLICA_KEY
  ? createFiles(db, { endpoint: /^https?:/.test(e.REPLICA_ENDPOINT) ? e.REPLICA_ENDPOINT : `https://${e.REPLICA_ENDPOINT}`, region: e.REPLICA_REGION || 'us-east-1', bucket: e.REPLICA_BUCKET, keyId: e.REPLICA_KEY_ID, key: e.REPLICA_KEY }) : null
