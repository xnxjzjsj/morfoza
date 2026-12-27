import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-ext-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-ext-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-ext-600.css'
import './styles.css'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Link, Navigate, RouterProvider, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { get, post, useApi } from './lib.js'
import { AskProvider, Empty, Field, formData, Load, ToastProvider, useAction } from './ui.jsx'
import Trainer from './trainer/Trainer.jsx'
import Client from './client/Client.jsx'

const Brand = () => <div className="brand"><img src="/icon.svg" alt="" width="36" height="36" />Morfoza</div>
function Auth({ title, lead, children, foot }) {
  return <main className="auth"><div className="auth-box"><Brand /><h1>{title}</h1>{lead && <p className="muted">{lead}</p>}{children}{foot && <p className="foot">{foot}</p>}</div></main>
}
function AuthForm({ path, extra, onDone, children, submit }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), nav = useNavigate()
  return <form className="form" onSubmit={async (e) => { const b = formData(e); setBusy(true); setErr(''); try { const u = await post(path, { ...b, ...extra }); onDone(u); nav('/') } catch (x) { setErr(x.message); setBusy(false) } }}>
    {children}{err && <p className="err" role="alert">{err}</p>}<button className="btn primary big-btn" disabled={busy}>{submit}</button></form>
}
const Email = (p) => <Field label="E-mail" name="email" type="email" autoComplete="username" required {...p} />
const NewPass = () => <Field label="Hasło" name="password" type="password" autoComplete="new-password" required minLength={8} hint="Co najmniej 8 znaków" />
const Login = ({ onDone }) => <Auth title="Zaloguj się" foot={<>Prowadzisz podopiecznych? <Link to="/rejestracja">Załóż konto trenera</Link></>}>
  <AuthForm path="/login" onDone={onDone} submit="Zaloguj się"><Email /><Field label="Hasło" name="password" type="password" autoComplete="current-password" required /></AuthForm>
  <p className="muted">Nie pamiętasz hasła do konta podopiecznego? Poproś trenera o nowy link.</p></Auth>
const Register = ({ onDone }) => <Auth title="Załóż konto trenera" lead="Podopieczni dołączają potem z linku, który im wyślesz." foot={<>Masz już konto? <Link to="/">Zaloguj się</Link></>}>
  <AuthForm path="/register" onDone={onDone} submit="Załóż konto"><Field label="Imię i nazwisko" name="name" autoComplete="name" required maxLength={80} /><Email /><NewPass /></AuthForm></Auth>
function Join({ onDone }) {
  const { code } = useParams(), q = useApi(`/invite/${encodeURIComponent(code)}`)
  if (q.error) return <Auth title="Zaproszenie nie działa" foot={<Link to="/">Przejdź do logowania</Link>}><p>{q.error.message}</p></Auth>
  return <Load q={q}>{(i) => <Auth title={`Cześć, ${i.name.split(' ')[0]}!`} lead={`${i.trainer} zaprasza Cię do wspólnej pracy. Ustaw dane logowania.`}>
    <AuthForm path="/join" extra={{ code }} onDone={onDone} submit="Zaczynamy"><Email defaultValue={i.email || ''} /><NewPass /></AuthForm></Auth>}</Load>
}

function App() {
  const [user, setUser] = useState(), [err, setErr] = useState(null), [run] = useAction(), nav = useNavigate()
  const check = () => { setErr(null); get('/me').then(setUser, (e) => e.status === 401 ? setUser(null) : setErr(e)) }
  useEffect(() => { check(); const out = () => setUser(null); window.addEventListener('logged-out', out); return () => window.removeEventListener('logged-out', out) }, [])
  if (err) return <Empty title="Nie udało się połączyć">{err.message} <button className="link" onClick={check}>Spróbuj ponownie</button></Empty>
  if (user === undefined) return <div className="loading">Wczytuję…</div>
  const logout = () => run(async () => { await post('/logout'); setUser(null); nav('/') })
  const Area = user?.role === 'trainer' ? Trainer : Client
  return <Routes>
    <Route path="/dolacz/:code" element={<Join onDone={setUser} />} />
    {!user && <><Route path="/rejestracja" element={<Register onDone={setUser} />} /><Route path="*" element={<Login onDone={setUser} />} /></>}
    {user && <><Route path="/rejestracja" element={<Navigate to="/" />} /><Route path="/*" element={<Area user={user} setUser={setUser} onLogout={logout} />} /></>}
  </Routes>
}
export function mount() {
  const root = createRoot(document.getElementById('root'))
  root.render(<RouterProvider router={createBrowserRouter([{ path: '*', element: <ToastProvider><AskProvider><App /></AskProvider></ToastProvider> }])} />)
  return () => root.unmount()
}
if (!import.meta.env.VITE_PREVIEW) mount()
