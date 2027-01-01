import { useEffect, useRef } from 'react'
import { api, post } from './lib.js'
import { installed, ios } from './install.js'

const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const reg = () => navigator.serviceWorker.getRegistration('/')
const current = async () => (await reg())?.pushManager.getSubscription()
const save = (sub) => { const { endpoint, keys } = sub.toJSON(); return post('/push', { endpoint, keys }) }
const sameKey = (sub, key) => { const a = new Uint8Array(sub.options.applicationServerKey || []), b = bytes(key); return a.length === b.length && a.every((x, i) => x === b[i]) }

// ios: trzeba najpierw dodać do ekranu początkowego; none: przeglądarka nie potrafi; denied: zablokowane w ustawieniach
export async function pushState() {
  if (!able()) return ios() && !installed() ? 'ios' : 'none'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.permission === 'granted' && await current() ? 'on' : 'off'
}
export async function pushOn(key) {
  // Prośba musi iść od razu po dotknięciu, inaczej Safari ją odrzuci
  if (await Notification.requestPermission() !== 'granted') throw new Error('Powiadomienia są zablokowane. Zezwól na nie w ustawieniach przeglądarki lub telefonu.')
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  let sub = await pushManager.getSubscription()
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null }
  try { sub ||= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }) } catch { throw new Error('Nie udało się włączyć powiadomień. Sprawdź internet i spróbuj ponownie.') }
  await save(sub)
}
export async function pushOff() {
  const sub = await current()
  if (sub) { await api('DELETE', '/push', { endpoint: sub.endpoint }); await sub.unsubscribe() }
}
// Po zalogowaniu wiąże wcześniejszą zgodę tego urządzenia z nową sesją
export async function pushSync(key) {
  if (!able() || Notification.permission !== 'granted') return
  const sub = await current()
  if (sub) await (sameKey(sub, key) ? save(sub) : pushOn(key))
}
// Telefon gaśnie w trakcie przerwy: o jej końcu powie serwer. Po powrocie do aplikacji wystarczy stoper na ekranie.
export function useRestPush(rest, next) {
  const now = useRef(), sent = useRef(false)
  now.current = { rest, next }
  useEffect(() => {
    const tell = (sec) => { sent.current = sec > 0; fetch('/api/push/rest', { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sec, next: now.current.next?.() || '' }) }).catch(() => {}) }
    const f = () => {
      const sec = Math.round((now.current.rest - Date.now()) / 1000)
      if (!document.hidden) { if (sent.current) tell(0) } else if (sec > 2 && able() && Notification.permission === 'granted') tell(Math.min(900, sec))
    }
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f)
  }, [])
}
