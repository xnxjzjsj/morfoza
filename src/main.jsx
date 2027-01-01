import { paint } from './color.js'
import '@fontsource-variable/geist'
import './styles.css'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Link, Navigate, RouterProvider, Route, Routes, useLocation, useNavigate, useParams, useRouteError } from 'react-router-dom'
import { appBadge, get, post, useApi } from './lib.js'
import { AskProvider, Consent, Field, formData, Legal, Load, ToastProvider, useAction, useTitle, Waiting } from './ui.jsx'
import { pushSync } from './push.js'
import { barColor, copy, outdated, showText, showTheme } from './offline.js'
import { Paints } from './look.jsx'

// Ekrany trenera i podopiecznego to osobne pliki: telefon wczytuje tylko swoje. Zapamiętane konto pozwala zacząć od razu.
const PARTS = { trainer: () => import('./trainer/Trainer.jsx'), client: () => import('./client/Client.jsx') }, ready = {}
const part = (role) => PARTS[role]().then((m) => { ready[role] = m.default })
const known = copy.get('konto')?.role
if (PARTS[known]) part(known).catch(() => {})
function Area({ user, ...rest }) {
  const [, seen] = useState(0), [err, setErr] = useState(false), Part = ready[user.role]
  useEffect(() => { let on = true; if (!Part) part(user.role).then(() => on && seen((n) => n + 1), () => on && setErr(true)); return () => { on = false } }, [Part, user.role])
  return Part ? <Part user={user} {...rest} /> : err ? <Offline text="Sprawdź internet i spróbuj jeszcze raz." retry={() => location.reload()} /> : <Waiting first />
}

// Wróci internet: aplikacja próbuje sama, bez dotykania przycisku
function Offline({ text, retry }) {
  useEffect(() => { window.addEventListener('online', retry); return () => window.removeEventListener('online', retry) }, [retry])
  return <div className="splash still"><img src="/logo.svg" alt="" width="84" height="84" /><h1>Nie udało się połączyć</h1><p>{text}</p><button className="btn primary" onClick={retry}>Spróbuj ponownie</button></div>
}
const Brand = () => <div className="brand"><img src="/logo.svg" alt="" width="36" height="36" />Morfoza</div>
function Auth({ title, lead, children, foot }) {
  useTitle(title)
  return <main className="auth"><div className="auth-box"><Brand /><h1>{title}</h1>{lead && <p className="muted">{lead}</p>}{children}{foot && <p className="foot">{foot}</p>}</div></main>
}
function AuthForm({ path, extra, onDone, children, submit }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), nav = useNavigate()
  return <form className="form" onSubmit={async (e) => { const b = formData(e); setBusy(true); setErr(''); try { const u = await post(path, { ...b, ...extra }); onDone(u); nav('/') } catch (x) { setErr(x.message); setBusy(false) } }}>
    {children}{err && <p className="err" role="alert">{err}</p>}<button className="btn primary big-btn" disabled={busy}>{submit}</button></form>
}
const Email = (p) => <Field label="E-mail" name="email" type="email" autoComplete="username" required {...p} />
const NewPass = () => <Field label="Hasło" name="password" type="password" autoComplete="new-password" required minLength={8} hint="Co najmniej 8 znaków" />
// Zaproszenie otwarte w innej przeglądarce niż zainstalowana aplikacja: wystarczy wkleić link albo sam kod
function Invited() {
  const nav = useNavigate()
  return <form className="form invited" onSubmit={(e) => { const code = formData(e).code.trim().split(/[?#]/)[0].split('/').filter(Boolean).at(-1); if (code) nav(`/dolacz/${encodeURIComponent(code)}`) }}><Field label="Link albo kod z zaproszenia" name="code" required autoComplete="off" autoCapitalize="none" maxLength={300} /><button className="btn">Dalej</button></form>
}
function Login({ onDone }) {
  const open = useApi('/status').data?.registration
  return <Auth title="Zaloguj się" foot={open && <>Prowadzisz podopiecznych? <Link to="/rejestracja">Załóż konto trenera</Link></>}>
  <AuthForm path="/login" onDone={onDone} submit="Zaloguj się"><Email /><Field label="Hasło" name="password" type="password" autoComplete="current-password" required /></AuthForm>
  <details className="muted"><summary>Masz zaproszenie od trenera?</summary><Invited /></details>
  <details className="muted"><summary>Nie pamiętasz hasła?</summary><p>Podopieczny: poproś trenera o link do nowego hasła.</p><p>Trener: <Link to="/odzyskaj">użyj kodu odzyskiwania</Link>.</p></details><Legal /></Auth>
}
const Recover = ({ onDone }) => <Auth title="Odzyskaj konto trenera" lead="Wpisz kod zapisany wcześniej w ustawieniach konta i ustaw nowe hasło." foot={<Link to="/">Wróć do logowania</Link>}>
  <AuthForm path="/recover" onDone={onDone} submit="Ustaw nowe hasło"><Email /><Field label="Kod odzyskiwania" name="code" required autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" /><NewPass /></AuthForm></Auth>
const Register = ({ onDone }) => <Auth title="Załóż konto trenera" lead="Podopieczni dołączają potem z linku, który im wyślesz." foot={<>Masz już konto? <Link to="/">Zaloguj się</Link></>}>
  <AuthForm path="/register" onDone={onDone} submit="Załóż konto"><Field label="Imię i nazwisko" name="name" autoComplete="name" required maxLength={80} /><Email /><NewPass /><Legal join /></AuthForm></Auth>
function Join({ onDone }) {
  const { code } = useParams(), q = useApi(`/invite/${encodeURIComponent(code)}`)
  if (q.error) return <Auth title="Zaproszenie nie działa" foot={<Link to="/">Przejdź do logowania</Link>}><p>{q.error.message}</p></Auth>
  return <Load q={q}>{(i) => <Auth title={`Cześć, ${i.name.split(' ')[0]}!`} lead={`${i.trainer} zaprasza Cię do wspólnej pracy. Ustaw dane logowania.`}>
    <AuthForm path="/join" extra={{ code }} onDone={onDone} submit="Zaczynamy"><Email defaultValue={i.email || ''} /><NewPass />{!i.consent && <Consent text={i.privacy} trainer={i.trainer} />}<Legal join /></AuthForm></Auth>}</Load>
}

// Strona trenera dla osób bez konta; adres daje trener
function Apply() {
  const { code } = useParams(), at = `/trener/${encodeURIComponent(code)}`, q = useApi(at), [sent, setSent] = useState(false), [run, busy] = useAction()
  if (q.error) return <Auth title="Nie ma takiej strony" foot={<Link to="/">Przejdź do aplikacji</Link>}><p>{q.error.message}</p></Auth>
  return <Load q={q}>{(t) => sent ? <Auth title="Zgłoszenie wysłane" foot={<Link to="/">Przejdź do aplikacji</Link>}><p>{t.name} odpowie na podany kontakt. Potem dostaniesz link, przez który założysz konto.</p></Auth>
    : <Auth title={t.name}>{t.photo && !import.meta.env.VITE_PREVIEW && <img className="applyface" src={`/api${at}/photo`} alt="" width="96" height="96" />}{t.text && <p className="pre">{t.text}</p>}
      <form className="form applyform" onSubmit={async (e) => { const b = formData(e); if (await run(() => post(at, b))) { setSent(true); scrollTo(0, 0) } }}><h2>Chcę zacząć</h2><Field label="Imię i nazwisko" name="name" autoComplete="name" required maxLength={80} /><Field label="E-mail" name="email" type="email" autoComplete="email" /><Field label="Telefon" name="phone" type="tel" autoComplete="tel" maxLength={40} hint="Wystarczy e-mail albo telefon." />
        <Field textarea rows={3} label="Co chcesz osiągnąć?" suffix="opcjonalnie" name="text" maxLength={1000} hint="Bez szczegółów o zdrowiu. Na nie będzie czas później." /><div className="trap" aria-hidden="true"><input name="www" tabIndex={-1} autoComplete="off" /></div>
        <label className="check"><input type="checkbox" name="agree" required /><span>Zgadzam się na kontakt w sprawie współpracy<small>Zgłoszenie widzi tylko {t.name}. Zniknie po 90 dniach.</small></span></label><button className="btn primary big-btn" disabled={busy}>Wyślij zgłoszenie</button></form><Legal /></Auth>}</Load>
}

function App() {
  // Zapamiętane konto pozwala otworzyć aplikację od razu; sesję i tak sprawdzamy w tle
  const [user, set] = useState(() => copy.get('konto') || undefined), [err, setErr] = useState(null), [fresh, setFresh] = useState(false), [run] = useAction(), nav = useNavigate()
  const setUser = (u) => { if (u && (copy.get('konto')?.id ?? copy.get('szkice')) !== u.id) copy.clear(); if (u) copy.set('konto', u); else { copy.clear(); appBadge(0) } set(u) }
  // Sesja wygasła sama: dane znikają jak przy wylogowaniu, ale niedokończona praca czeka na tę samą osobę
  const expired = () => { const id = copy.get('konto')?.id; if (id) { copy.clear(/^(czat|trening|edytor)-/); copy.set('szkice', id) } appBadge(0); set(null) }
  const check = () => { setErr(null); get('/me').then(setUser, (e) => e.status === 401 ? expired() : copy.get('konto') || setErr(e)) }
  // Barwa aplikacji zależy od roli: podopieczny na zielono, trener na niebiesko. Pasek stanu telefonu ma kolor góry ekranu.
  const { pathname } = useLocation(), role = user?.role || ''
  useEffect(() => { document.documentElement.dataset.role = role; document.querySelector('meta[name=theme-color]')?.setAttribute('content', barColor(!role ? ['#050607', '#050607'] : role === 'client' && pathname.startsWith('/trening/') ? ['#3a4150', '#3a4150'] : pathname === '/' ? ['#f4f5f9', '#0b0c0f'] : ['#ffffff', '#1b1d23'])) }, [role, pathname])
  useEffect(() => paint(user?.color), [user?.color])
  useEffect(() => { check(); const out = expired; window.addEventListener('logged-out', out); return () => window.removeEventListener('logged-out', out) }, [])
  // Zgoda na powiadomienia należy do urządzenia, a wysyłka do sesji: po każdym zalogowaniu łączymy je na nowo
  useEffect(() => { if (user?.push) pushSync(user.push).catch(() => {}) }, [user?.id, user?.push])
  useEffect(() => {
    if (import.meta.env.VITE_PREVIEW || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const sw = navigator.serviceWorker, look = () => outdated().then((x) => x && setFresh(true), () => {})
    const seen = (e) => e.data?.update && look(), back = () => document.hidden || sw.controller?.postMessage('sprawdz')
    sw.addEventListener('message', seen); document.addEventListener('visibilitychange', back); look()
    sw.register('/sw.js').catch(() => {}) // bez niego aplikacja działa, tylko nie offline
    return () => { sw.removeEventListener('message', seen); document.removeEventListener('visibilitychange', back) }
  }, [])
  useEffect(() => {
    if (!user?.push) return // bez powiadomień nie dotykamy serviceWorker: w zamkniętej ramce samo odczytanie rzuca błąd
    const sw = navigator.serviceWorker, go = (e) => { if (typeof e.data?.go === 'string' && /^\/(?!\/)/.test(e.data.go)) nav(e.data.go) }
    sw?.addEventListener('message', go)
    return () => sw?.removeEventListener('message', go)
  }, [nav, user?.push])
  if (err) return <Offline text={err.message} retry={check} />
  if (user === undefined) return <Waiting first />
  const logout = () => run(async () => { await post('/logout'); setUser(null); nav('/') })
  return <><Paints />{fresh && <div className="fresh" role="status"><span>Jest nowa wersja aplikacji.</span><button className="btn small" onClick={() => location.reload()}>Odśwież</button></div>}<Routes>
    <Route path="/dolacz/:code" element={<Join onDone={setUser} />} /><Route path="/trener/:code" element={<Apply />} />
    {!user && <><Route path="/odzyskaj" element={<Recover onDone={setUser} />} /><Route path="/rejestracja" element={<Register onDone={setUser} />} /><Route path="*" element={<Login onDone={setUser} />} /></>}
    {user && <><Route path="/rejestracja" element={<Navigate to="/" />} /><Route path="/*" element={<Area user={user} setUser={setUser} onLogout={logout} />} /></>}
  </Routes></>
}
// Ostatnia deska ratunku: błąd w widoku nie może zostawić pustego ekranu
function Crash() {
  console.error(useRouteError())
  return <main className="auth"><div className="auth-box"><Brand /><h1>Coś poszło nie tak</h1><p className="muted">Zapisane dane są bezpieczne. Odśwież stronę, żeby wrócić do pracy.</p><button className="btn primary big-btn" onClick={() => location.reload()}>Odśwież</button></div></main>
}
export function mount() {
  showText(); showTheme()
  const root = createRoot(document.getElementById('root'))
  root.render(<RouterProvider router={createBrowserRouter([{ path: '*', errorElement: <Crash />, element: <ToastProvider><AskProvider><App /></AskProvider></ToastProvider> }])} />)
  return () => root.unmount()
}
if (!import.meta.env.VITE_PREVIEW) mount()
