// Uruchamiane przez deploy/start.sh. Litestream przy odtwarzaniu pyta magazyn osobno o każdą starą serię kopii, a każdy start serwera
// zakłada nową serię, więc darmowy dzienny limit zapytań kończyłby się sam. Jedna lista plików (do 1000 na zapytanie) wystarcza za wszystkie.
//   node deploy/kopie.js najnowsza  wypisuje serię, którą trzeba odtworzyć, i zapamiętuje pliki starsze niż 72 godziny
//   node deploy/kopie.js sprzataj   kasuje zapamiętane; tylko po udanym odtworzeniu bazy
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { sign } from '../server/files.js'

const KEEP = 72 * 3600e3, ROOT = 'morfoza/generations/' // jak retention i path w litestream.yml

// Ta sama reguła co w Litestream: wygrywa seria z najpóźniej zapisanym plikiem. Stare są tylko serie, w których wszystko jest starsze niż 72 godziny.
export function pick(files, at = Date.now()) {
  const last = new Map()
  for (const { key, time } of files) {
    const g = key.startsWith(ROOT) && key.slice(ROOT.length).match(/^([0-9a-f]{16})\/(snapshots|wal)\//)?.[1]
    if (!g) continue
    if (!Number.isFinite(time)) throw new Error('Kopia bez daty: ' + key)
    last.set(g, Math.max(time, last.get(g) ?? 0))
  }
  const newest = [...last].reduce((a, b) => !a || b[1] > a[1] ? b : a, null)?.[0] || ''
  const old = new Set([...last].filter(([g, t]) => g !== newest && t < at - KEEP).map(([g]) => g))
  return { newest, old: files.map((f) => f.key).filter((k) => k.startsWith(ROOT) && old.has(k.slice(ROOT.length, ROOT.length + 16))) }
}

export function store({ endpoint, region, bucket, keyId, key }) {
  const base = `${endpoint.replace(/\/+$/, '')}/${bucket}`
  const call = async (method, url) => {
    const r = await fetch(url, { method, headers: sign({ method, url, region, keyId, key }), signal: AbortSignal.timeout(20e3) }), text = await r.text()
    if (!r.ok && !(method === 'DELETE' && r.status === 404)) throw new Error(`Magazyn kopii: ${method} ${r.status} ${text.match(/<Code>([^<]*)/)?.[1] || ''} ${text.match(/<Message>([^<]*)/)?.[1] || ''}`)
    return text
  }
  const plain = (x) => x.replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n])
  return {
    async list() {
      const out = []
      for (let next = ''; ;) {
        const xml = await call('GET', `${base}?list-type=2&prefix=${encodeURIComponent(ROOT)}${next && `&continuation-token=${encodeURIComponent(next)}`}`)
        if (!xml.includes('<ListBucketResult')) throw new Error('Magazyn kopii: niezrozumiała lista')
        for (const [, x] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) out.push({ key: plain(x.match(/<Key>([^<]*)/)[1]), time: Date.parse(x.match(/<LastModified>([^<]*)/)?.[1]) })
        if (!/<IsTruncated>\s*true/.test(xml)) return out
        const token = plain(xml.match(/<NextContinuationToken>([^<]*)/)?.[1] || '')
        if (!token || token === next) throw new Error('Magazyn kopii: urwana lista')
        next = token
      }
    },
    remove: (k) => call('DELETE', `${base}/${k}`),
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('kopie.js')) {
  const e = process.env, s = store({ endpoint: e.REPLICA_ENDPOINT, region: e.REPLICA_REGION, bucket: e.REPLICA_BUCKET, keyId: e.REPLICA_KEY_ID, key: e.REPLICA_KEY }), memo = `${e.DB_PATH}.stare`
  if (process.argv[2] === 'najnowsza') {
    const { newest, old } = pick(await s.list())
    writeFileSync(memo, JSON.stringify(old))
    console.log(newest)
  } else if (process.argv[2] === 'sprzataj') {
    const old = JSON.parse(readFileSync(memo, 'utf8'))
    rmSync(memo)
    for (const k of old) await s.remove(k)
    if (old.length) console.log(`Usunięto wygasłe kopie bazy: ${old.length}`)
  }
}
