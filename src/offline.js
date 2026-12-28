import { useCallback, useEffect, useState } from 'react'
import { post } from './lib.js'

// Pamięć telefonu to udogodnienie: gdy jest zablokowana lub pełna, aplikacja działa jak dotąd, tylko z internetem
export const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } },
}
// Kopie danych (nie szkice i nie kolejka) znikają z telefonu razem z wylogowaniem
const COPY = 'morfoza-kopia-'
export const copy = {
  get: (k) => import.meta.env.VITE_PREVIEW ? null : store.get(COPY + k),
  set: (k, v) => !import.meta.env.VITE_PREVIEW && store.set(COPY + k, v),
  clear: (skip) => { try { for (const k of Object.keys(localStorage)) if (k.startsWith(COPY) && !skip?.test(k.slice(COPY.length))) localStorage.removeItem(k) } catch { /* pamięć zablokowana */ } },
}
// Czy pobrana w tle strona wskazuje na inny plik aplikacji niż ten, który właśnie działa
export async function outdated() {
  const mine = document.querySelector('script[src^="/assets/"]')?.getAttribute('src'), page = await caches.match('/index.html')
  return !!mine && !!page && !(await page.text()).includes(mine)
}
// Brak odpowiedzi albo błąd po stronie serwera: warto spróbować później. Reszta oznacza, że serwer odrzucił dane.
export const later = (e) => !e.status || e.status >= 500 || [401, 408, 429].includes(e.status)

// Treningi czekające na wysłanie. Serwer rozpoznaje powtórkę po uid, więc ponowna próba nie zapisze treningu dwa razy.
const running = new Set()
export function useQueue(userId, onSent) {
  const key = `morfoza-kolejka-${userId}`, [list, setList] = useState(() => store.get(key) || [])
  const change = useCallback((fn) => { const l = fn(store.get(key) || []); const ok = store.set(key, l.length ? l : null); setList(l); return ok }, [key])
  const flush = useCallback(async () => {
    if (running.has(key)) return
    running.add(key)
    let sent = 0
    try {
      for (const w of store.get(key) || []) {
        if (w.error) continue
        try { await post('/my/workouts', w.body, { timeout: 30e3 }); sent++; change((l) => l.filter((x) => x.body.uid !== w.body.uid)) } catch (e) {
          if (later(e)) break
          change((l) => l.map((x) => x.body.uid === w.body.uid ? { ...x, error: e.message } : x))
        }
      }
    } finally { running.delete(key) }
    if (sent) onSent(sent)
  }, [key, change, onSent])
  useEffect(() => {
    flush()
    const back = () => document.hidden || flush(), t = setInterval(back, 30e3)
    window.addEventListener('online', back); document.addEventListener('visibilitychange', back)
    return () => { clearInterval(t); window.removeEventListener('online', back); document.removeEventListener('visibilitychange', back) }
  }, [flush])
  return { list, add: (body) => change((l) => [...l, { body }]), drop: (uid) => change((l) => l.filter((x) => x.body.uid !== uid)) }
}
