// Zapis bazy w przeglądarce. Gdy jest niedostępny, podgląd działa bez zapamiętywania.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('morfoza-podglad', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
const tx = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const r = fn(d.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) }
const quiet = (p) => p.catch(() => undefined)
export const load = () => quiet(tx('readonly', (s) => s.get('db')))
// Po wyczyszczeniu strona zaraz się przeładuje: zapis, który jeszcze czekał, przywróciłby stare dane
let wiped = false
export const save = (b) => wiped ? Promise.resolve() : quiet(tx('readwrite', (s) => s.put(b, 'db')))
export const wipe = () => { wiped = true; return quiet(tx('readwrite', (s) => s.delete('db'))) }
