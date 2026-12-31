import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { pick, store } from '../deploy/kopie.js'

const G = 'morfoza/generations/', H = 3600e3, a = 'a'.repeat(16), b = 'b'.repeat(16), c = 'c'.repeat(16)

test('kopie: najnowsza seria i tylko wygasłe do usunięcia', () => {
  const at = 1e12, f = (g, name, h) => ({ key: `${G}${g}/${name}`, time: at - h * H })
  assert.deepEqual(pick([], at), { newest: '', old: [] })
  // Zdjęcia i obce pliki nigdy nie trafiają na listę do usunięcia
  const files = [f(a, 'snapshots/0.snapshot.lz4', 200), f(a, 'wal/0/0.wal.lz4', 100), f(b, 'snapshots/0.snapshot.lz4', 90), f(b, 'wal/0/0.wal.lz4', 1), f(c, 'snapshots/0.snapshot.lz4', 71), { key: 'zdjecia/1.jpg', time: 0 }, { key: G + 'cos/snapshots/x', time: 0 }]
  assert.deepEqual(pick(files, at), { newest: b, old: files.slice(0, 2).map((x) => x.key) })
  // Po długiej przerwie wszystko jest stare, ale ostatnia kopia zostaje
  assert.deepEqual(pick(files, at + 1000 * H), { newest: b, old: [files[0], files[1], files[4]].map((x) => x.key) })
  assert.throws(() => pick([{ key: `${G}${a}/wal/x`, time: NaN }], at), /bez daty/)
})

test('kopie: lista po kawałku, urwana albo odmówiona jest błędem', async (t) => {
  let mode = '', seen = []
  const s3 = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), token = u.searchParams.get('continuation-token'); seen.push(q.method + ' ' + u.pathname)
    if (mode === 'limit') { r.statusCode = 403; return r.end('<Error><Code>AccessDenied</Code><Message>Transaction cap exceeded</Message></Error>') }
    if (mode === 'html') return r.end('<html></html>')
    const item = (k) => `<Contents><Key>${k}</Key><LastModified>2026-01-0${token ? 2 : 1}T00:00:00.000Z</LastModified></Contents>`
    r.end(`<ListBucketResult><IsTruncated>${!token || mode === 'urwana'}</IsTruncated>${token || mode === 'urwana' ? '' : '<NextContinuationToken>x&amp;/=</NextContinuationToken>'}${item(`${G}${token === 'x&/=' ? b : a}/snapshots/0`)}</ListBucketResult>`)
  }).listen(0)
  t.after(() => s3.close())
  const s = store({ endpoint: `http://localhost:${s3.address().port}/`, region: 'x', bucket: 'b', keyId: 'k', key: 's' })
  const l = await s.list(); assert.equal(l.length, 2); assert.equal(pick(l).newest, b); assert.equal(seen.length, 2)
  await s.remove(l[0].key); assert.equal(seen.at(-1), `DELETE /b/${G}${a}/snapshots/0`)
  mode = 'urwana'; await assert.rejects(s.list(), /urwana/)
  mode = 'html'; await assert.rejects(s.list(), /niezrozumiała/)
  mode = 'limit'; await assert.rejects(s.list(), /403 AccessDenied Transaction cap/); await assert.rejects(s.remove('x'), /403/)
})
