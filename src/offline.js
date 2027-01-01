import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, mealsOn, post, suppKey } from './lib.js'

// Wielkość tekstu wybrana na tym urządzeniu; '' to zwykła
export const textSize = () => ['l', 'xl'].includes(store.get('morfoza-tekst')) ? store.get('morfoza-tekst') : ''
// Wygląd: jak w telefonie (''), zawsze jasny albo zawsze ciemny
export const themeAt = () => ['light', 'dark'].includes(store.get('morfoza-wyglad')) ? store.get('morfoza-wyglad') : ''
const night = window.matchMedia('(prefers-color-scheme: dark)')
export function showTheme(k = themeAt()) {
  document.documentElement.dataset.theme = k || (night.matches ? 'dark' : 'light')
  const m = document.querySelector('meta[name=theme-color]'); m?.setAttribute('content', barColor())
}
let bar = ['#f4f5f9', '#0b0c0f']
export const barColor = (pair = bar) => { bar = pair; return pair[document.documentElement.dataset.theme === 'dark' ? 1 : 0] }
night.addEventListener?.('change', () => showTheme())
// Wydruk zawsze na białym tle
window.addEventListener('beforeprint', () => showTheme('light')); window.addEventListener('afterprint', () => showTheme())
export const showText = (k = textSize()) => { if (k) document.documentElement.dataset.text = k; else delete document.documentElement.dataset.text }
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

// Drobne wpisy (nawyk, posiłek, waga, jedzenie spoza planu): widać je od razu, a wysyłają się w tle, także po powrocie zasięgu.
// Każdy wpis podaje pełny stan, więc nowszy zastępuje starszy, a powtórka niczego nie psuje.
export const SaveCtx = createContext(() => {})
// Wpis wysłany tuż przed zamknięciem aplikacji też zostaje do pierwszego odświeżenia: kopia w telefonie jeszcze go nie zna
export function useEdits(userId, reload, onReject) {
  const key = `morfoza-wpisy-${userId}`, mem = useRef(null), busy = useRef(false), [list, setList] = useState(() => store.get(key) || []), [stuck, setStuck] = useState(false)
  mem.current ??= list
  const change = useCallback((fn) => { const l = mem.current = fn(mem.current); store.set(key, l.length ? l : null); setList(l) }, [key])
  const flush = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      for (let x; (x = mem.current.find((y) => !y.sent));) {
        try { await api('PUT', x.path, x.body, { timeout: 30e3 }); change((l) => l.map((y) => y.t === x.t ? { ...y, sent: true } : y)) } catch (e) {
          if (later(e)) { setStuck(true); return }
          change((l) => l.filter((y) => y.t !== x.t)); onReject(e.message)
        }
      }
      setStuck(false)
    } finally { busy.current = false }
    // Wysłane znikają z listy dopiero po odświeżeniu danych, żeby stara wartość nie mignęła; nieudane odświeżenie (np. zamykana aplikacja) zostawia je do następnego
    const done = mem.current.filter((y) => y.sent).map((y) => y.t)
    if (done.length && await reload()) change((l) => l.filter((y) => !done.includes(y.t)))
  }, [change, reload, onReject])
  useEffect(() => {
    flush()
    const back = () => document.hidden || flush(), t = setInterval(back, 30e3)
    window.addEventListener('online', back); document.addEventListener('visibilitychange', back)
    return () => { clearInterval(t); window.removeEventListener('online', back); document.removeEventListener('visibilitychange', back) }
  }, [flush])
  const save = useCallback((path, body) => { const id = [path, body.date, body.meal ?? body.supp].join(' '); change((l) => [...l.filter((x) => x.id !== id), { id, t: crypto.randomUUID?.() || String(Math.random()), path, body }]); flush() }, [change, flush])
  return useMemo(() => ({ list, save, stuck: stuck && list.length > 0 }), [list, save, stuck])
}
// Dane z serwera z dołożonymi wpisami, które jeszcze czekają
export const withEdits = (d, list) => list.reduce((d, { path, body }) => {
  const { date } = body, put = (l, row) => [...(l || []).filter((x) => x.date !== date), ...(row ? [row] : [])].sort((a, b) => a.date.localeCompare(b.date))
  if (path === '/my/weight') return { ...d, weights: put(d.weights, body.value === '' ? null : { date, value: Number(body.value) }) }
  if (path === '/my/mood') return { ...d, moods: put(d.moods, body.sleep || body.energy || body.mood ? { date, sleep: body.sleep, energy: body.energy, mood: body.mood } : null) }
  if (path.startsWith('/my/goals/')) return { ...d, goals: d.goals?.map((g) => path === `/my/goals/${g.id}` ? { ...g, value: Number(body.value) } : g) }
  if (path === '/my/food') return { ...d, food: put(d.food, body.text.trim() || body.items?.length ? { date, text: body.text.trim(), items: body.items || [] } : null).reverse() }
  if (path === '/my/supps') {
    const all = [...new Set((d.diet?.data.supps || []).map(suppKey))], done = (d.supps?.find((x) => x.date === date)?.done || []).filter((x) => x !== body.supp && all.includes(x))
    return all.includes(body.supp) ? { ...d, supps: put(d.supps, { date, total: all.length, done: body.on ? [...done, body.supp] : done }) } : d
  }
  if (path.startsWith('/my/cues/')) return { ...d, cues: { ...d.cues, [path.slice(9)]: body.text.trim() } }
  if (path.startsWith('/my/tasks/')) return { ...d, tasks: d.tasks?.map((t) => path === `/my/tasks/${t.id}` ? { ...t, done: body.on ? t.done || new Date().toISOString() : null } : t) }
  if (path === '/my/meals') {
    if (d.diet?.id !== body.diet) return d
    const row = d.meals?.find((x) => x.date === date && x.diet_id === body.diet), today = mealsOn(d.diet.data, body.kind), mine = today.find((m) => (m.vers || [m.k]).includes(body.meal))?.vers || [body.meal], valid = today.flatMap((m) => m.vers || [m.k]), done = (row?.done || []).filter((k) => valid.includes(k) && !(body.on ? mine.includes(k) : k === body.meal))
    return { ...d, meals: put(d.meals, { date, diet_id: body.diet, total: today.length, done: body.on ? [...done, body.meal].sort((a, b) => a - b) : done }) }
  }
  return { ...d, habits: d.habits.map((h) => path === `/my/habits/${h.id}` ? { ...h, logs: { ...h.logs, [date]: body.value } } : h) }
}, d)
