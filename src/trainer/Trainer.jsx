import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { addDays, ago, dLong, dMonth, dShort, dWeek, get, iso, patch, plural, post, del, toDate, useApi, zl } from '../lib.js'
import { Avatar, Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, Modal, useAction } from '../ui.jsx'
import { Account, Chat } from '../shared.jsx'
import ClientPage, { ClientForm, inviteUrl } from './ClientPage.jsx'
import { Editor, Library, Templates } from './Editors.jsx'

const NAV = [['/', 'home', 'Pulpit'], ['/podopieczni', 'people', 'Podopieczni'], ['/wiadomosci', 'chat', 'Wiadomości'], ['/kalendarz', 'cal', 'Kalendarz'], ['/plany', 'lift', 'Plany'], ['/diety', 'food', 'Diety'], ['/baza', 'book', 'Baza'], ['/platnosci', 'money', 'Płatności'], ['/konto', 'user', 'Konto']]
export default function Trainer({ user, setUser, onLogout }) {
  const unread = useApi('/unread', 15000), loc = useLocation(), [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])
  const item = ([to, n, l]) => <NavLink key={to} to={to} end={to === '/'}><span className="ni"><Icon n={n} />{to === '/wiadomosci' && unread.data?.n > 0 && <b className="badge">{unread.data.n}</b>}</span>{l}</NavLink>
  return <div className="tapp">
    <aside className={open ? 'open' : ''}><Link to="/" className="brand"><img src="/icon.svg" alt="" width="32" height="32" />Morfoza</Link><nav aria-label="Główna">{NAV.map(item)}</nav></aside>
    {open && <div className="scrim" onClick={() => setOpen(false)} />}
    <main className="tmain"><Routes>
      <Route index element={<Dashboard user={user} />} />
      <Route path="podopieczni" element={<Clients />} />
      <Route path="podopieczni/:id/:tab?" element={<ClientPage />} />
      <Route path="wiadomosci/:id?" element={<Messages onRead={unread.reload} />} />
      <Route path="kalendarz" element={<Calendar />} />
      {['plany', 'diety'].map((k) => <Route key={k} path={k} element={<Templates key={k} kind={k} />} />)}
      {['plany', 'diety'].map((k) => <Route key={k + 'id'} path={k + '/:id'} element={<Editor key={k} kind={k} />} />)}
      <Route path="baza" element={<Library />} />
      <Route path="platnosci" element={<Payments />} />
      <Route path="konto" element={<Account user={user} setUser={setUser} onLogout={onLogout} />} />
      <Route path="*" element={<Empty title="Nie ma takiej strony"><Link to="/">Wróć na pulpit</Link></Empty>} />
    </Routes></main>
    <nav className="cnav tmobile" aria-label="Skróty">{NAV.slice(0, 4).map(item)}<button aria-expanded={open} onClick={() => setOpen(!open)}><span className="ni"><Icon n="menu" /></span>Więcej</button></nav>
  </div>
}

const ALERT = {
  report: ['report', 'Raport czeka na odpowiedź', (d) => `wysłany: ${ago(d)}`], payment: ['money', 'Płatność po terminie', (d) => `termin: ${dLong(d)}`], late: ['alert', 'Brak raportu', (d) => `termin: ${dLong(d)}`],
  idle: ['lift', 'Nie trenuje od tygodnia', (d) => `ostatni trening: ${ago(d)}`], plan: ['plus', 'Brak planu treningowego', () => 'przypisz szablon lub ułóż nowy'], invite: ['user', 'Konto czeka na aktywację', () => 'wyślij link z zaproszeniem'],
}
function Dashboard({ user }) {
  const q = useApi('/dashboard')
  return <><Head title={`Cześć, ${user.name.split(' ')[0]}`} sub={dWeek(iso())}><Link className="btn" to="/podopieczni?nowy">Dodaj podopiecznego</Link></Head>
    <Load q={q}>{(d) => <><dl className="kpis"><div><dt>Podopieczni</dt><dd className="num">{d.clients}</dd></div><div><dt>Treningi w ostatnich 7 dniach</dt><dd className="num">{d.workouts}</dd></div><div><dt>Wpływy w tym miesiącu</dt><dd className="num">{zl(d.income)}</dd></div></dl>
      <div className="split"><section className="panel"><h2>Do zrobienia</h2>{!d.alerts.length ? <Empty title={d.clients ? 'Wszystko ogarnięte' : 'Zacznij od dodania podopiecznego'}>{d.clients ? 'Nikt teraz na Ciebie nie czeka.' : 'Dostanie link, przez który założy konto.'}</Empty>
        : <ul className="rows links">{d.alerts.map((a, i) => { const [n, t, f] = ALERT[a.kind]; return <li key={i}><Link to={`/podopieczni/${a.clientId}/${a.tab}`}><span className={'chip k-' + a.kind}><Icon n={n} size={18} /></span><span><b>{a.name}</b><small>{t}, {f(a.detail)}</small></span><Icon n="right" size={18} /></Link></li> })}</ul>}</section>
        <section className="panel"><div className="between"><h2>Najbliższe 7 dni</h2><Link to="/kalendarz">Kalendarz</Link></div>{!d.events.length ? <Empty title="Brak spotkań" /> : <ul className="rows">{d.events.map((e) => <li key={e.id}><span><b>{e.title}</b><small>{e.client ? e.client + ', ' : ''}{e.date === d.today ? 'dzisiaj' : dWeek(e.date)}</small></span><b className="num">{e.time}</b></li>)}</ul>}</section></div></>}</Load></>
}

function Clients() {
  const q = useApi('/clients'), loc = useLocation(), nav = useNavigate(), [text, setText] = useState(''), [arch, setArch] = useState(0), [run, busy] = useAction()
  const [form, setForm] = useState(loc.search === '?nowy'), [made, setMade] = useState(null)
  const create = async (b) => { const r = await run(() => post('/clients', b)); if (r) { setForm(false); setMade(await get(`/clients/${r.id}`)); q.reload() } }
  return <><Head title="Podopieczni"><button className="btn primary" onClick={() => setForm(true)}><Icon n="plus" /> Dodaj</button></Head>
    <div className="filters"><input type="search" placeholder="Szukaj po nazwisku" aria-label="Szukaj" value={text} onChange={(e) => setText(e.target.value)} /><div className="seg" role="group" aria-label="Status">{['Aktywni', 'Archiwum'].map((l, k) => <button key={l} aria-pressed={arch === k} onClick={() => setArch(k)}>{l}</button>)}</div></div>
    <Load q={q}>{(all) => { const list = all.filter((c) => c.archived === arch && c.name.toLowerCase().includes(text.toLowerCase()))
      return !list.length ? <Empty title={text ? 'Nikogo nie znaleziono' : arch ? 'Archiwum jest puste' : 'Nie masz jeszcze podopiecznych'} /> : <div className="panel flush"><ul className="people">{list.map((c) => <li key={c.id}><Link to={`/podopieczni/${c.id}`}><Avatar name={c.name} /><span className="who"><b>{c.name}</b><small>{c.goal || 'Bez opisu celu'}</small>{!c.joined && <span className="tag">jeszcze bez konta</span>}</span>
        <span className="col"><small>Plan</small>{c.plan || 'brak'}</span><span className="col"><small>Trening</small>{ago(c.last_workout)}</span><span className="col"><small>Raport</small>{ago(c.last_report)}</span></Link></li>)}</ul></div> }}</Load>
    {form && <Modal title="Nowy podopieczny" onClose={() => setForm(false)}><ClientForm busy={busy} onSubmit={create} submit="Dodaj i utwórz link" isNew /></Modal>}
    {made && <Modal title="Wyślij zaproszenie" onClose={() => setMade(null)}><InviteBox client={made} /><div className="actions"><button className="btn" onClick={() => nav(`/podopieczni/${made.id}`)}>Przejdź do profilu</button></div></Modal>}</>
}
export function InviteBox({ client }) {
  const [run] = useAction(), url = inviteUrl(client.invite)
  if (import.meta.env.VITE_PREVIEW) return <><p>W prawdziwej aplikacji pojawi się tu link do wysłania. W podglądzie otworzysz zaproszenie od razu, jako podopieczny.</p><Link className="btn primary" to={`/dolacz/${client.invite}`}>Otwórz zaproszenie</Link></>
  return <><p>{client.name} ustawi hasło po otwarciu tego linku. Działa jeden raz.</p><div className="copy"><input readOnly value={url} aria-label="Link z zaproszeniem" onFocus={(e) => e.target.select()} /><button className="btn primary" onClick={() => run(() => navigator.clipboard.writeText(url).catch(() => { throw new Error('Zaznacz link i skopiuj go ręcznie.') }), 'Skopiowano link')}><Icon n="copy" /> Kopiuj</button></div></>
}

function Messages({ onRead }) {
  const { id } = useParams(), q = useApi('/clients', 10000)
  return <><Head title="Wiadomości" /><Load q={q}>{(all) => { const list = all.filter((c) => !c.archived && (c.joined || c.last_message)).sort((a, b) => (b.last_message_id || 0) - (a.last_message_id || 0)), cur = list.find((c) => c.id === Number(id))
    return !list.length ? <Empty title="Nie masz jeszcze z kim pisać">Rozmowy pojawią się, gdy podopieczni założą konta.</Empty> : <div className={'inbox panel flush' + (cur ? ' has' : '')}><ul className="people">{list.map((c) => <li key={c.id}><NavLink to={`/wiadomosci/${c.id}`}><Avatar name={c.name} /><span className="who"><b>{c.name}</b><small className="clip">{c.last_message || 'Brak wiadomości'}</small></span>{c.unread > 0 && c.id !== cur?.id && <b className="badge">{c.unread}</b>}</NavLink></li>)}</ul>
      <div className="thread">{cur ? <><div className="between th"><Link className="iconbtn back" to="/wiadomosci" aria-label="Wróć do listy"><Icon n="left" /></Link><h2>{cur.name}</h2><Link to={`/podopieczni/${cur.id}`}>Profil</Link></div><Chat key={cur.id} clientId={cur.id} onRead={onRead} /></> : <Empty title="Wybierz rozmowę" />}</div></div> }}</Load></>
}

function Calendar() {
  const monday = (s) => addDays(s, -((toDate(s).getDay() + 6) % 7))
  const [from, setFrom] = useState(monday(iso())), q = useApi(`/events?from=${from}&to=${addDays(from, 6)}`), clients = useApi('/clients')
  const [add, setAdd] = useState(null), [sel, setSel] = useState(null), [run, busy] = useAction()
  const create = async (e) => { const b = formData(e); if (await run(() => post('/events', b), 'Dodano do kalendarza')) { setAdd(null); q.reload() } }
  return <><Head title="Kalendarz" sub={`${dShort(from)} – ${dLong(addDays(from, 6))}`}><IconBtn n="left" label="Poprzedni tydzień" onClick={() => setFrom(addDays(from, -7))} /><button className="btn" onClick={() => setFrom(monday(iso()))}>Dzisiaj</button><IconBtn n="right" label="Następny tydzień" onClick={() => setFrom(addDays(from, 7))} /><button className="btn primary" onClick={() => setAdd(iso())}><Icon n="plus" /> Dodaj</button></Head>
    <Load q={q}>{(ev) => <div className="week">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => <section key={d} className={d === iso() ? 'today' : ''}><header><span>{toDate(d).toLocaleDateString('pl-PL', { weekday: 'short' })} <b className="num">{toDate(d).getDate()}</b></span><IconBtn n="plus" label={`Dodaj: ${dWeek(d)}`} onClick={() => setAdd(d)} /></header>
      {ev.filter((e) => e.date === d).map((e) => <button key={e.id} className="ev" onClick={() => setSel(e)}><b className="num">{e.time}</b><span>{e.title}</span>{e.client && <small>{e.client}</small>}</button>)}</section>)}</div>}</Load>
    {add && <Modal title="Nowe spotkanie" onClose={() => setAdd(null)}><form className="form" onSubmit={create}><Field label="Tytuł" name="title" defaultValue="Trening" required maxLength={120} /><Field label="Podopieczny" name="clientId" options={[['', 'Bez podopiecznego'], ...(clients.data || []).filter((c) => !c.archived).map((c) => [c.id, c.name])]} />
      <div className="grid2"><Field label="Data" name="date" type="date" defaultValue={add} required /><Field label="Godzina" name="time" type="time" defaultValue="17:00" required /><Field label="Czas trwania" suffix="min" name="minutes" type="number" min="5" max="1440" defaultValue="60" required /><Field label="Powtarzaj przez" suffix="tygodni" name="weeks" type="number" min="1" max="26" defaultValue="1" required /></div>
      <div className="actions"><button className="btn primary" disabled={busy}>Dodaj</button></div></form></Modal>}
    {sel && <Modal title={sel.title} onClose={() => setSel(null)}><p>{dWeek(sel.date)}, {sel.time}, {sel.minutes} min{sel.client && <><br /><Link to={`/podopieczni/${sel.client_id}`}>{sel.client}</Link></>}</p><div className="actions"><button className="btn danger" disabled={busy} onClick={async () => { if (await run(() => del(`/events/${sel.id}`), 'Usunięto spotkanie')) { setSel(null); q.reload() } }}>Usuń spotkanie</button></div></Modal>}</>
}

export function PaymentForm({ clients, clientId, onDone, onClose }) {
  const [run, busy] = useAction()
  return <Modal title="Nowa płatność" onClose={onClose}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await run(() => post('/payments', { clientId, ...b }), 'Dodano płatność')) { onClose(); onDone() } }}>
    {clients && <Field label="Podopieczny" name="clientId" required options={[['', 'Wybierz'], ...clients.filter((c) => !c.archived).map((c) => [c.id, c.name])]} />}<Field label="Za co" name="title" defaultValue="Prowadzenie online, miesiąc" required maxLength={120} />
    <div className="grid2"><Field label="Kwota" suffix="zł" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required /><Field label="Termin" name="due" type="date" defaultValue={iso()} required /></div><div className="actions"><button className="btn primary" disabled={busy}>Dodaj</button></div></form></Modal>
}
export function PaymentRows({ list, reload, showClient }) {
  const [run, busy] = useAction(), [rm, setRm] = useState(null)
  return <><ul className="rows">{list.map((p) => { const late = !p.paid && p.due < iso()
    return <li key={p.id}><span><b>{showClient ? <Link to={`/podopieczni/${p.client_id}/platnosci`}>{p.client}</Link> : p.title}</b><small>{showClient && p.title + ', '}{p.paid ? `opłacono ${dLong(p.paid)}` : `termin ${dLong(p.due)}`}</small></span>{late && <span className="tag late">po terminie</span>}<b className="num">{zl(p.amount)}</b>
      <button className="btn small" disabled={busy} onClick={() => run(() => patch(`/payments/${p.id}`, { paid: p.paid ? null : iso() }).then(reload), p.paid ? 'Cofnięto wpłatę' : 'Oznaczono jako opłacone')}>{p.paid ? 'Cofnij' : 'Opłacone'}</button><IconBtn n="trash" label="Usuń płatność" onClick={() => setRm(p)} /></li> })}</ul>
    {rm && <Confirm title="Usunąć płatność?" text={`${rm.title}, ${zl(rm.amount)}. Zniknie też z podsumowań.`} action="Usuń płatność" onClose={() => setRm(null)} onYes={() => del(`/payments/${rm.id}`).then(reload)} />}</>
}
function Payments() {
  const q = useApi('/payments'), clients = useApi('/clients'), [add, setAdd] = useState(false), [open, setOpen] = useState(0), m = iso().slice(0, 7)
  return <><Head title="Płatności"><button className="btn primary" onClick={() => setAdd(true)}><Icon n="plus" /> Dodaj płatność</button></Head><Load q={q}>{(all) => { const sum = (f) => zl(all.filter(f).reduce((s, p) => s + p.amount, 0)), list = all.filter((p) => open ? p.paid : !p.paid)
    return <><dl className="kpis"><div><dt>Wpływy, {dMonth(iso())}</dt><dd className="num">{sum((p) => p.paid?.startsWith(m))}</dd></div><div><dt>Do zapłaty</dt><dd className="num">{sum((p) => !p.paid)}</dd></div><div><dt>W tym po terminie</dt><dd className="num">{sum((p) => !p.paid && p.due < iso())}</dd></div></dl>
      <div className="filters"><div className="seg" role="group" aria-label="Status">{['Nieopłacone', 'Opłacone'].map((l, k) => <button key={l} aria-pressed={open === k} onClick={() => setOpen(k)}>{l}</button>)}</div></div>{list.length ? <section className="panel"><PaymentRows list={list} reload={q.reload} showClient /></section> : <Empty title={open ? 'Brak opłaconych płatności' : 'Nikt nie zalega z płatnością'} />}</> }}</Load>
    {add && <PaymentForm clients={clients.data || []} onDone={q.reload} onClose={() => setAdd(false)} />}</>
}
