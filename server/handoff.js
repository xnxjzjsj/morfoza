// Uruchamiane przez deploy/start.sh przed odtworzeniem bazy: prosi działający jeszcze serwer o wstrzymanie zapisów
import { createHash } from 'node:crypto'

// Hasło znają tylko serwery z tym samym kluczem magazynu
export const handoffKey = () => process.env.REPLICA_KEY ? createHash('sha256').update('morfoza-przekazanie:' + process.env.REPLICA_KEY).digest('hex') : ''

if (import.meta.main ?? process.argv[1]?.endsWith('handoff.js')) {
  const url = process.env.RENDER_EXTERNAL_URL
  // Po uśpieniu nie ma kogo prosić, więc nie czekamy długo; każdy inny wynik niż zgoda oznacza zwykły start
  const ok = url && handoffKey() && await fetch(url + '/api/handoff', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Handoff': handoffKey() }, body: '{}', signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false)
  if (ok) {
    console.log('Poprzedni serwer wstrzymał zapisy.')
    await new Promise((r) => setTimeout(r, 3000)) // kopia wysyła zmiany co sekundę
  }
}
