import { createPortal } from 'react-dom'
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { groupsOf, fibText, nf, dShort, dLong } from './lib.js'

const P = {
  share: 'M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 010 6.500M18 14.500c2.100.700 3.500 2.700 3.500 5.500',
  chat: 'M4 5h16v11H10l-5 4v-4H4z', clock: 'M12 21a8.500 8.500 0 100-17 8.500 8.500 0 000 17zM12 8v5l3 2M9.500 2h5', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', lift: 'M3 12h18M6 7v10M18 7v10M3 9.500v5M21 9.500v5', food: 'M6 3v7a2.500 2.500 0 005 0V3M8.500 3v18M17 21v-8M17 13c-2 0-3-1.500-3-5s1.500-5 3-5z',
  book: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11', money: 'M3 7h18v11H3zM12 15a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6.500 8-6.500s8 2.500 8 6.500',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5',
  eye: 'M2 12c2.500-4.500 6-7 10-7s7.500 2.500 10 7c-2.500 4.500-6 7-10 7s-7.500-2.500-10-7zM12 15a3 3 0 100-6 3 3 0 000 6z', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', cup: 'M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 3 1 4.500 3 5M17 6h3c0 3-1 4.500-3 5M12 14v4M8 20h8', cart: 'M3 4h3l2 11h10l2-8H7M9 20h.500M17 20h.500',
  link: 'M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1',
  walk: 'M13 5.500a1.500 1.500 0 100-3 1.500 1.500 0 000 3zM9 21l2.500-6L9 12l1-5 4 1 1 3 3 1M14.500 21L13 16l-1.500-1M7 12l1-3 2-2', drop: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z', moon: 'M19 14.500A8 8 0 019.500 5a8 8 0 109.500 9.500z', pill: 'M8 4h8v4H8zM6 8h12v12H6zM6 12h12M6 16h12', phone: 'M6 3h4l1.500 5L9 10a12 12 0 005 5l2-2.500 5 1.500v4a2 2 0 01-2 2C11 20 4 13 4 5a2 2 0 012-2z', heart: 'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0112 7a4.500 4.500 0 019 1.500C21 12 19 15 12 20z', back: 'M19 12H6M11 6l-6 6 6 6', fwd: 'M5 12h13M13 6l6 6-6 6', sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300L19 19M19 5l-1.700 1.700M6.700 17.300L5 19',
  sound: 'M4 10v4h4l5 4V6l-5 4zM16 9a4 4 0 010 6M18.500 6.500a8 8 0 010 11', mute: 'M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4', swap: 'M4 8h14l-4-4M20 16H6l4 4',
  undo: 'M8 4L3 9l5 5M3 9h11a6 6 0 010 12h-3',
  print: 'M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z',
  minus: 'M5 12h14', pin: 'M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z', stack: 'M12 3l9 4.500-9 4.500-9-4.500zM3 12l9 4.500 9-4.500M3 16.500L12 21l9-4.500',
  mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5.500 11a6.500 6.500 0 0013 0M12 17.500V21', play: 'M8 5l11 7-11 7z', pause: 'M9 5v14M15 5v14',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 10a1 1 0 100-2 1 1 0 000 2z',
  cup: 'M7 4h10v5a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 14v5M8 20h8',
  flash: 'M13 3L5 14h6l-1 7 8-11h-6z', flag: 'M6 21V4h11l-2 4 2 4H6', scale: 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8 10a5.500 5.500 0 018 0M12 11l1.500-2.500', grid: 'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',
  bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',
  scan: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M8 8v8M11 8v8M13.500 8v8M16.500 8v8', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7.500', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', menu: 'M4 7h16M4 12h16M4 17h16', chart: 'M4 4v16h16M8 15l4-5 3 3 5-7', send: 'M4 12l16-8-5 16-3-7z', alert: 'M12 4l9 16H3zM12 10v4M12 17v.500', report: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3', out: 'M10 4H4v16h6M9 12h12M17 8l4 4-4 4',
}
export const Icon = ({ n, size = 20 }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
export const IconBtn = ({ n, label, ...p }) => <button type="button" className="iconbtn" aria-label={label} title={label} {...p}><Icon n={n} size={18} /></button>

const ToastCtx = createContext()
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }) {
  const [t, set] = useState(null)
  const timer = useRef()
  const show = useRef((text, bad = false) => { clearTimeout(timer.current); set({ text, bad }); timer.current = setTimeout(() => set(null), bad ? 6000 : 3000) }).current
  return <ToastCtx.Provider value={show}>{children}<div className="toasts" role="status">{t && <div className={'toast' + (t.bad ? ' bad' : '')}>{t.text}</div>}</div></ToastCtx.Provider>
}
// Uruchamia akcję, blokuje przycisk na czas trwania i pokazuje wynik
export function useAction() {
  const toast = useToast()
  const [busy, set] = useState(false)
  const lock = useRef(false)
  const run = async (fn, ok) => {
    if (lock.current) return
    lock.current = true; set(true)
    try { const r = await fn(); if (ok) toast(ok); return r ?? true } catch (e) { toast(e.message, true) } finally { lock.current = false; set(false) }
  }
  return [run, busy]
}

export function Field({ label, hint, textarea, options, suffix, className = '', ...p }) {
  const id = useId(), [seen, setSeen] = useState(false), secret = p.type === 'password'
  const props = { id, ...p, 'aria-describedby': hint ? id + 'h' : undefined }
  return <div className={'field ' + className}>
    <label htmlFor={id}>{label}{suffix && <span className="muted"> ({suffix})</span>}</label>
    {options ? <select {...props}>{options.map((o) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}</select>
      : textarea ? <textarea rows={3} {...props} /> : secret ? <span className="secret"><input {...props} type={seen ? 'text' : 'password'} /><button type="button" aria-label="Pokaż hasło" aria-pressed={seen} onClick={() => setSeen(!seen)}><Icon n="eye" /></button></span> : <input {...props} />}
    {hint && <small id={id + 'h'}>{hint}</small>}
  </div>
}
// Wybór osób z listy; ids to zaznaczone numery
export function Whom({ list, ids, onChange }) {
  const pick = (all, g) => { const of = list.filter((c) => c.tag === g).map((c) => c.id); onChange(all ? ids.filter((x) => !of.includes(x)) : [...new Set([...ids, ...of])]) }
  return <fieldset className="whom"><legend>Do kogo</legend>{groupsOf(list).length > 0 && <div className="seg" role="group" aria-label="Grupy">{groupsOf(list).map((g) => { const all = list.every((c) => c.tag !== g || ids.includes(c.id)); return <button type="button" key={g} aria-pressed={all} onClick={() => pick(all, g)}>{g}</button> })}</div>}<button type="button" className="link" onClick={() => onChange(ids.length ? [] : list.map((c) => c.id))}>{ids.length ? 'Odznacz wszystkich' : 'Zaznacz wszystkich'}</button>{list.map((c) => <label key={c.id}><input type="checkbox" checked={ids.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id))} />{c.name}</label>)}</fieldset>
}
// Długa lista pokazuje najpierw najnowsze pozycje
export function More({ list, first = 8, className = 'stack tight', what = 'Pokaż starsze', children }) {
  const [n, setN] = useState(first), left = list.length - n
  return <><div className={className}>{list.slice(0, n).map((x, i) => children(x, i))}</div>{left > 0 && <button className="btn more" onClick={() => setN(n + 20)}>{what} ({left})</button>}</>
}
export const formData = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) }

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef()
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  // W telefonie okno wysuwa się z dołu i daje się zsunąć palcem za nagłówek
  const from = useRef(null), move = (y, back) => { const s = ref.current.style; s.transition = back ? 'transform .2s' : 'none'; s.transform = y ? `translateY(${y}px)` : '' }
  const drag = { onPointerDown: (e) => { if (e.pointerType === 'touch' && !e.target.closest('button') && matchMedia('(max-width: 600px)').matches) { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) } },
    onPointerMove: (e) => { if (from.current !== null) move(Math.max(0, e.clientY - from.current)) }, onPointerCancel: () => { from.current = null; move(0, true) },
    onPointerUp: (e) => { if (from.current === null) return; const far = e.clientY - from.current > 80; from.current = null; if (far) onClose(); if (ref.current) move(0, true) } }
  // Zdarzenia okna otwartego wewnątrz tego i rezygnacja z wyboru pliku też tu docierają: liczy się tylko własne
  // Poza kartą, z której się otwiera: ciemna karta nie narzuca mu wtedy swoich kolorów
  return createPortal(<dialog ref={ref} onClose={(e) => e.target === ref.current && onClose()} className={wide ? 'wide' : ''} aria-label={title} onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose() }} onMouseDown={(e) => e.target === ref.current && onClose()}>
    <div className="dialog"><header {...drag}><h2>{title}</h2><IconBtn n="x" label="Zamknij" onClick={onClose} /></header>{children}</div>
  </dialog>, document.body)
}
// rest: drugi przycisk, na przykład „razem z kolejnymi z serii”
export function Confirm({ title, text, action, onYes, onClose, rest }) {
  const [run, busy] = useAction()
  return <Modal title={title} onClose={onClose}><p>{text}</p><div className="actions"><button className="btn" onClick={onClose}>Anuluj</button>
    <button className="btn danger" disabled={busy} onClick={async () => { if (await run(onYes)) onClose() }}>{action}</button>{rest && <button className="btn danger" disabled={busy} onClick={async () => { if (await run(rest.onYes)) onClose() }}>{rest.action}</button>}</div></Modal>
}
// Potwierdzenie w kodzie: if (await ask('Usunąć notatkę?', 'Usuń')) …
const AskCtx = createContext()
export const useAsk = () => useContext(AskCtx)
export function AskProvider({ children }) {
  const [q, set] = useState(null)
  const ask = useRef((title, action) => new Promise((done) => set({ title, action, done }))).current
  const end = (yes) => { q.done(yes); set(null) }
  return <AskCtx.Provider value={ask}>{children}{q && <Modal title={q.title} onClose={() => end(false)}><div className="actions"><button type="button" className="btn" onClick={() => end(false)}>Anuluj</button><button type="button" className="btn danger" onClick={() => end(true)}>{q.action}</button></div></Modal>}</AskCtx.Provider>
}
// Publiczne strony daje serwer, więc w podglądzie bez serwera ich nie ma
export const Legal = ({ join }) => import.meta.env.VITE_PREVIEW ? <p className="legal muted">Mięśnie w animacjach: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan. Ruch ciała: Momentum Human Rig, © Meta, Apache 2.0</p> : <p className="legal muted">{join && 'Zakładając konto, akceptujesz '}<a href="/zasady" target={join && '_blank'}>{join ? 'zasady korzystania' : 'Zasady korzystania'}</a>{join ? ' i ' : ''}<a href="/prywatnosc" target={join && '_blank'}>{join ? 'politykę prywatności' : 'Polityka prywatności'}</a>{join && '.'}</p>
export function Consent({ text, trainer }) {
  return <div className="consent"><label><input type="checkbox" name="consent" required /><span>Zgadzam się, żeby {trainer} przetwarzał(a) moje dane o zdrowiu, pomiary i zdjęcia, które tu dodam, w celu prowadzenia współpracy. Zgodę mogę wycofać w każdej chwili.</span></label>
    <details><summary>Informacja o danych osobowych</summary><p className="pre">{text}</p></details></div>
}
export const Empty = ({ title, children }) => <div className="empty"><strong>{title}</strong>{children && <div>{children}</div>}</div>
export function Load({ q, children }) {
  if (q.error) return <Empty title="Nie udało się wczytać danych">{q.error.message} <button className="link" onClick={q.reload}>Spróbuj ponownie</button></Empty>
  return q.data ? children(q.data) : <Waiting />
}
// Darmowy serwer zasypia po kwadransie bez ruchu; bez wyjaśnienia czekanie wygląda jak awaria
export function Waiting({ first }) {
  const [slow, set] = useState(false)
  useEffect(() => { const t = setTimeout(() => set(true), 4000); return () => clearTimeout(t) }, [])
  return <div className={first ? 'loading splash' : 'loading'} role="status">{first && !import.meta.env.VITE_PREVIEW ? <img src="/logo.svg" alt="Wczytuję…" width="84" height="84" /> : 'Wczytuję…'}{slow && <p>Serwer właśnie się budzi. Pierwsze wczytanie może potrwać do minuty.</p>}</div>
}
// Zdjęcie albo inicjały, także gdy zdjęcia nie da się pobrać
export function Avatar({ name, photo, className = 'avatar' }) {
  const [bad, setBad] = useState(null)
  return <span className={className} aria-hidden="true">{photo && bad !== photo ? <img key={photo} src={`/api/photos/${photo}`} alt="" onError={() => import.meta.env.VITE_PREVIEW || setBad(photo)} /> : name.split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase()}</span>
}
export const useTitle = (t) => useEffect(() => { document.title = t ? `${t} · Morfoza` : 'Morfoza' }, [t])
// Nawigacja roli: roots to ekrany z dolnego paska (bez strzałki), tops z paska bocznego na komputerze, tabs to zakładki działu pod nagłówkiem
export const NavCtx = createContext({ roots: [], tops: [], tabs: null })
// Strzałka w nagłówku: poprzedni ekran, a po wejściu prosto z powiadomienia ekran wyżej
export function BackBtn() {
  const { pathname } = useLocation(), nav = useNavigate()
  return <button type="button" className="backbtn" aria-label="Wróć" onClick={() => window.history.state?.idx > 0 ? nav(-1) : nav(pathname.split('/').length > 2 ? pathname.slice(0, pathname.lastIndexOf('/')) : '/', { replace: true })}><span><Icon n="back" size={16} /></span></button>
}
// about: stały opis strony, w telefonie szkoda na niego miejsca
export function Head({ title, sub, about, lead, children }) {
  const { roots, tops, tabs } = useContext(NavCtx), { pathname } = useLocation(), root = roots.includes(pathname), top = tops.includes(pathname)
  useTitle(title)
  return <><header className={'head' + (root ? ' root' : '') + (top ? ' top' : '')}>{!root && <BackBtn />}{lead}<div className="head-text"><h1>{title}</h1>{sub && <p>{sub}</p>}{about && <p className="about">{about}</p>}</div>{children && <div className="actions">{children}</div>}</header>{tabs}</>
}
// Zakładki: [adres, podpis, plakietka]
export const Tabs = ({ list, label, end }) => <nav className="tabs" aria-label={label} ref={(x) => { const a = x?.querySelector('.active'); if (a) x.scrollLeft = a.offsetLeft - x.clientWidth / 2 + a.offsetWidth / 2 }}>{list.map(([to, l, n]) => <NavLink key={to} to={to} end={end} replace>{l}{n > 0 && <b className="count">{n}<span className="sr"> do sprawdzenia</span></b>}</NavLink>)}</nav>

export function MacroBar({ sum, target }) {
  const kcal = { p: sum.p * 4, f: sum.f * 9, c: sum.c * 4 }
  const all = kcal.p + kcal.f + kcal.c || 1
  return <div className="macro">
    <div className="macro-top"><b className="num">{nf(sum.kcal, 0)}</b> <span className="muted">{target ? `z ${nf(target.kcal, 0)} ` : ''}kcal</span></div>
    <div className="macro-bar" aria-hidden="true">{['p', 'f', 'c'].map((k) => kcal[k] > 0 && <i key={k} className={'m-' + k} style={{ flexGrow: kcal[k] / all }} />)}</div>
    <div className="macro-legend">{[['p', 'Białko'], ['f', 'Tłuszcz'], ['c', 'Węgle']].map(([k, l]) => <span key={k}><i className={'m-' + k} />{l} <b>{nf(sum[k], 0)}{target && <small> / {nf(target[k], 0)}</small>} g</b></span>)}</div>
    {sum.fib !== undefined && <p className="muted fib">Błonnik <b className="num">{fibText(sum)}</b>{target && ', zalecane od 25 g'}</p>}
  </div>
}

// Gładka linia bez przestrzeleń (monotoniczna interpolacja Fritscha-Carlsona)
function curve(p) {
  const n = p.length, d = [], m = []
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1))
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  let s = `M${p[0][0]},${p[0][1]}`
  for (let i = 0; i < n - 1; i++) { const h = (p[i + 1][0] - p[i][0]) / 3; s += `C${p[i][0] + h},${p[i][1] + m[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - m[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}` }
  return s
}
const useGradient = () => 'g' + useId().replace(/\W/g, '')
const Fade = ({ id }) => <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".32" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>

// Mini-wykres bez osi; wartości podaje tekst obok
export function Spark({ values, tone = 'p', fill = true }) {
  const id = useGradient()
  if (values.length < 2) return null
  const lo = Math.min(...values), hi = Math.max(...values), pts = values.map((v, i) => [i / (values.length - 1) * 100, hi === lo ? 34 : 36 - (v - lo) / (hi - lo) * 32])
  const line = curve(pts)
  return <svg className={'spark t-' + tone} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">{fill && <><Fade id={id} /><path d={line + 'V40H0Z'} fill={`url(#${id})`} /></>}<path className="line" d={line} vectorEffect="non-scaling-stroke" /></svg>
}

// Jedna seria, jedna oś. points: [{date, value}] rosnąco po dacie; zero = oś od zera, whole = tylko liczby całkowite
export function LineChart({ points, unit, label, tone = 'p', zero, whole, goal, bands = [], tick = dShort, when = dLong, height = 230 }) {
  const box = useRef(), [w, setW] = useState(560), [hover, setHover] = useState(null), id = useGradient()
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)))
    o.observe(box.current); return () => o.disconnect()
  }, [])
  if (points.length < 2) return <div className="chart" ref={box}><p className="muted">Wykres pojawi się po dwóch pomiarach.</p></div>
  const H = height, L = 46, R = 34, T = 40, B = 40
  const xs = points.map((p) => Date.parse(p.date)), ys = points.map((p) => p.value), last = points.length - 1
  const all = goal ? [...ys, goal] : ys, lo = zero ? 0 : Math.min(...all), hi = Math.max(...all), span = Math.max(hi - lo, 1)
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((s) => (!whole || s >= 1) && span / s <= 4) || span / 4
  const y0 = Math.floor(lo / step) * step, y1 = Math.max(Math.ceil(hi / step) * step, y0 + step)
  const X = (i) => L + (w - L - R) * (xs[i] - xs[0]) / Math.max(xs[last] - xs[0], 1), Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0))
  const grid = []; for (let v = y0; v <= y1 + step / 9; v += step) grid.push(v)
  const stride = Math.ceil(last / Math.max(1, Math.floor((w - L - R) / 90))), dates = points.map((_, i) => i).filter((i) => (last - i) % stride === 0)
  const move = (e) => { const x = e.clientX - box.current.getBoundingClientRect().left; let b = 0; xs.forEach((_, i) => { if (Math.abs(X(i) - x) < Math.abs(X(b) - x)) b = i }); setHover(b) }
  const key = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setHover((h) => Math.min(last, Math.max(0, (h ?? last) + d))) } }
  const h = hover !== null && points[hover] ? hover : last, active = hover !== null
  const line = curve(points.map((p, i) => [X(i), Y(p.value)])), inside = (x, m) => Math.min(Math.max(x, m), w - m)
  const value = `${nf(ys[h], 2)} ${unit}`.trim()
  return <div className={'chart t-' + tone} ref={box}>
    <svg width={w} height={H} role="img" tabIndex={0} onKeyDown={key} onBlur={() => setHover(null)} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}
      aria-label={`${label}: od ${nf(ys[0])} do ${nf(ys[last])} ${unit}, ${when(points[0].date)} – ${when(points[last].date)}`}>
      <Fade id={id} />{bands.map(({ date, days }) => { const at = (n) => Math.min(w - R, Math.max(L, L + (w - L - R) * (Date.parse(date) + n * 864e5 - xs[0]) / Math.max(xs[last] - xs[0], 1))), a = at(0), b = at(days); return b > a && <rect key={date} className="band" x={a} width={Math.max(3, b - a)} y={T} height={H - T - B} /> })}
      {grid.map((v) => <g key={v}><line className="grid" x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} /><text x={L - 12} y={Y(v) + 4} textAnchor="end">{nf(v)}</text></g>)}
      {dates.map((i) => (!active || Math.abs(X(i) - X(h)) > 76) && <text key={i} x={X(i)} y={H - 12} textAnchor="middle">{tick(points[i].date)}</text>)}
      {goal && <><line className="goal" x1={L} x2={w - R} y1={Y(goal)} y2={Y(goal)} /><text className="goalt" x={L + 6} y={Y(goal) - 6}>cel {nf(goal)} {unit}</text></>}
      <path d={`${line}V${H - B}H${X(0)}Z`} fill={`url(#${id})`} /><path className="line glow" d={line} />
      <line className="cross" x1={X(h)} x2={X(h)} y1={active ? T - 6 : Y(ys[h]) - 14} y2={active ? H - B : Y(ys[h])} />
      <circle className="mark" cx={X(h)} cy={Y(ys[h])} r="5.5" />
    </svg>
    <div className="tip" style={{ left: inside(X(h), value.length * 4 + 13), top: active ? 0 : Math.max(0, Y(ys[h]) - 44) }}>{value}</div>
    {active && <div className="datepill" style={{ left: inside(X(h), 70) }}>{when(points[h].date)}</div>}
  </div>
}
