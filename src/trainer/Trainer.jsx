import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { store } from '../offline.js'
import { ago, appBadge, fold, dLong, dMonth, dShort, get, groupsOf, patch, put, iso, post, del, useApi, zl, tabTop } from '../lib.js'
import { Avatar, Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, Modal, NavCtx, Tabs, useAction, Whom } from '../ui.jsx'
import { Art, Hub } from '../look.jsx'
import { Gone, Owner } from './Owner.jsx'
import { ColorPick, Leads, PagePanel } from './Page.jsx'
import { Account, Chat, DownloadLink, WhenFields } from '../shared.jsx'
import ClientPage, { ClientForm, inviteUrl } from './ClientPage.jsx'
import { Dashboard } from './Dashboard.jsx'
import { Editor, Library, Templates } from './Editors.jsx'
import { Calendar } from './Calendar.jsx'
import { Stats } from './Stats.jsx'
import { Kits } from './Kits.jsx'
import { PasteClients } from './PasteClients.jsx'

// Szablony mają wspólny dział z zakładkami; na komputerze wszystko jest w pasku z boku, w telefonie reszta mieszka pod „Więcej”
const SHELF = [['/plany', 'Plany'], ['/diety', 'Diety'], ['/zestawy', 'Zestawy'], ['/baza', 'Baza']]
const RAIL = [['/', 'home', 'Pulpit'], ['/podopieczni', 'people', 'Podopieczni'], ['/wiadomosci', 'chat', 'Czat'], ['/plany', 'stack', 'Szablony'], ['/kalendarz', 'cal', 'Kalendarz'], ['/platnosci', 'money', 'Płatności'], ['/statystyki', 'chart', 'Statystyki']]
const PAGES = [...RAIL.filter(([to]) => to !== '/plany'), ['/plany', 'lift', 'Plany treningowe'], ['/diety', 'food', 'Diety'], ['/zestawy', 'stack', 'Zestawy startowe'], ['/baza', 'book', 'Baza ćwiczeń i produktów'], ['/konto', 'user', 'Konto i ustawienia']]
const ROOTS = ['/podopieczni', '/wiadomosci', '/wiecej'], TOPS = [...RAIL.map(([to]) => to), ...SHELF.map(([to]) => to), '/konto']
const NEW = [['/podopieczni?nowy', 'user', 'Podopieczny', 'dostanie link do założenia konta'], ['/plany', 'lift', 'Plan treningowy', 'od zera, z gotowca albo wklejony'], ['/diety', 'food', 'Dieta', 'od zera albo z gotowca'], ['/wiadomosci?wielu', 'chat', 'Wiadomość lub zadanie', 'do wielu osób naraz'], ['/kalendarz?nowe', 'cal', 'Spotkanie', 'rozmowa albo wolny termin'], ['/platnosci?nowa', 'money', 'Płatność', 'jednorazowa albo co miesiąc']]
export default function Trainer({ user, setUser, onLogout }) {
  const unread = useApi('/unread', 15000), loc = useLocation(), { pathname } = loc, [add, setAdd] = useState(false), [find, setFind] = useState(false), n = unread.data?.n || 0
  useEffect(() => { const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); setFind(true) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  useEffect(() => { if (unread.data) appBadge(unread.data.n) }, [unread.data?.n])
  useEffect(() => { setAdd(false); setFind(false); window.scrollTo(0, 0) }, [pathname])
  const shelf = SHELF.some(([to]) => to === pathname), nav = useMemo(() => ({ roots: ROOTS, tops: TOPS, tabs: shelf ? <Tabs label="Szablony" list={SHELF} /> : null }), [shelf])
  const here = (to) => to === '/' ? pathname === '/' : to === '/plany' ? SHELF.some(([x]) => pathname.startsWith(x)) : pathname.startsWith(to)
  const item = ([to, i, l], on = here(to)) => <Link key={to} to={to} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}><span className="ni"><Icon n={i} size={24} />{to === '/wiadomosci' && n > 0 && <b className="badge">{n}</b>}</span><span className="nl">{l}</span></Link>
  return <NavCtx.Provider value={nav}><div className="tapp">
    <aside><Link to="/" className="brand" aria-label="Morfoza, pulpit"><img src="/logo.svg" alt="" width="40" height="40" /></Link>
      <button type="button" className="playbtn" aria-label="Dodaj" title="Dodaj" onClick={() => setAdd(true)}><Icon n="plus" size={24} /></button>
      <nav aria-label="Główna">{RAIL.map((x) => item(x))}</nav>
      <button type="button" className="find" aria-label="Szukaj" title="Szukaj (Ctrl K)" onClick={() => setFind(true)}><Icon n="search" size={22} /></button>
      <NavLink to="/konto" className="me" aria-label="Konto"><Avatar name={user.name} photo={user.photo} /></NavLink></aside>
    {find && <Finder onClose={() => setFind(false)} />}
    {add && <Modal title="Dodaj" onClose={() => setAdd(false)}><nav className="menu" aria-label="Dodaj">{NEW.map(([to, i, l, t]) => <Link key={to} to={to} onClick={() => setAdd(false)}><Art n={i} size={30} /><span><b>{l}</b><small>{t}</small></span><Icon n="right" size={16} /></Link>)}</nav></Modal>}
    <main className="tmain"><Routes>
      <Route index element={<Dashboard user={user} unread={n} />} />
      <Route path="statystyki" element={<Stats />} /><Route path="zestawy" element={<Kits />} />
      <Route path="podopieczni" element={<Clients key={loc.key} />} />
      <Route path="podopieczni/:id/:tab?" element={<ClientPage />} />
      <Route path="wiadomosci/:id?" element={<Messages onRead={unread.reload} />} />
      <Route path="kalendarz" element={<Calendar key={loc.key} />} />
      {['plany', 'diety'].map((k) => <Route key={k} path={k} element={<Templates key={k} kind={k} />} />)}
      {['plany', 'diety'].map((k) => <Route key={k + 'id'} path={k + '/:id'} element={<Editor key={k} kind={k} />} />)}
      <Route path="baza" element={<Library />} />
      <Route path="platnosci" element={<Payments key={loc.key} />} />
      <Route path="wiecej" element={<Everything user={user} onFind={() => setFind(true)} />} />
      <Route path="konto" element={<Account user={user} setUser={setUser} onLogout={onLogout} page={<><ColorPick user={user} setUser={setUser} /><PagePanel /></>} foot={<><Gone />{user.owner && <Owner />}</>} />} />
      {/* skróty pod ikoną aplikacji są wspólne dla obu ról */}
      {[['trening', '/plany'], ['dieta', '/diety'], ['czat', '/wiadomosci'], ['szablony', '/plany']].map(([p, to]) => <Route key={p} path={p} element={<Navigate to={to} replace />} />)}
      <Route path="*" element={<Empty title="Nie ma takiej strony"><Link to="/">Wróć na stronę główną</Link></Empty>} />
    </Routes></main>
    <nav className="cnav tmobile" aria-label="Skróty" onClick={tabTop}>{item(RAIL[0])}{item(RAIL[1])}<button type="button" className="playbtn" aria-label="Dodaj" onClick={() => setAdd(true)}><Icon n="plus" size={28} /></button>{item(RAIL[2])}{item(['/wiecej', 'grid', 'Więcej'], !RAIL.slice(0, 3).some(([to]) => here(to)))}</nav>
  </div></NavCtx.Provider>
}
const Everything = ({ user, onFind }) => <Hub title="Więcej" who={{ name: user.name, photo: user.photo, text: user.email }} groups={[
  ['Szablony', [['/plany', 'lift', 'Plany treningowe', 'gotowe do przypisania'], ['/diety', 'food', 'Diety', 'jadłospisy na dzień treningowy i wolny'], ['/zestawy', 'stack', 'Zestawy startowe', 'plan, dieta, nawyki i powitanie naraz'], ['/baza', 'book', 'Baza', 'ćwiczenia, produkty i materiały']]],
  ['Praca', [['/kalendarz', 'cal', 'Kalendarz', 'spotkania i treningi podopiecznych'], ['/platnosci', 'money', 'Płatności', 'wpłaty i zaległości'], ['/statystyki', 'chart', 'Statystyki', 'tydzień wszystkich osób i wpływy']]],
  ['Aplikacja', [['/konto#strona', 'people', 'Twoja strona', 'link, przez który zgłoszą się nowe osoby'], ['/konto', 'user', 'Konto i ustawienia', 'wygląd, powiadomienia, hasło']]]]}><button type="button" className="btn big-btn" onClick={onFind}><Icon n="search" size={18} /> Szukaj osoby lub strony</button></Hub>

function Finder({ onClose }) {
  const q = useApi('/clients'), [t, setT] = useState(''), nav = useNavigate(), s = fold(t.trim())
  const hits = [...(q.data || []).map((c) => [`/podopieczni/${c.id}`, null, c.name, c.archived ? 'Archiwum' : 'Podopieczny']), ...PAGES.map(([to, n, l]) => [to, n, l, 'Strona'])].filter((x) => fold(x[2]).includes(s)).slice(0, 8)
  const go = (to) => { onClose(); nav(to) }
  return <Modal title="Szukaj" onClose={onClose}><input type="search" autoFocus aria-label="Podopieczny lub strona" placeholder="Podopieczny lub strona" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hits[0] && go(hits[0][0])} />
    {hits.length ? <ul className="hits">{hits.map(([to, n, l, k]) => <li key={to}><button onClick={() => go(to)}>{n ? <span className="chip"><Icon n={n} size={18} /></span> : <Avatar name={l} />}<b>{l}</b><small>{k}</small></button></li>)}</ul> : <Empty title="Nic nie znaleziono" />}</Modal>
}

const LAST = (k) => (a, b) => (a[k] || '').localeCompare(b[k] || '')
const SORT = { name: ['Nazwisko', (a, b) => a.name.split(' ').at(-1).localeCompare(b.name.split(' ').at(-1), 'pl')], workout: ['Najdawniejszy trening', LAST('last_workout')], report: ['Najdawniejszy raport', LAST('last_report')] }
function Clients() {
  const q = useApi('/clients'), loc = useLocation(), nav = useNavigate(), [text, setText] = useState(''), [arch, setArch] = useState(0), [run, busy] = useAction(), [by, setBy] = useState(() => SORT[store.get('morfoza-lista')] ? store.get('morfoza-lista') : 'name')
  const [form, setForm] = useState(loc.search === '?nowy'), [made, setMade] = useState(null), [tag, setTag] = useState(''), [many, setMany] = useState(false), kits = useApi(many ? '/kits' : null)
  const leads = useApi('/leads')
  const create = async (b) => { const r = await run(() => post('/clients', { ...b, lead: form.id })); if (r) { leads.reload(); setForm(false); setMade(await get(`/clients/${r.id}`)); q.reload() } }
  return <><Head title="Podopieczni" about="Plany, raporty i postępy każdej osoby"><button className="btn primary" onClick={() => setForm(true)}><Icon n="plus" /> Dodaj</button></Head>
    <Leads q={leads} onAdd={(l) => setForm({ id: l.id, name: l.name, email: l.email, phone: l.phone, goal: l.text.slice(0, 500) })} />
    {q.data?.length !== 0 && <div className="filters"><input type="search" placeholder="Szukaj osoby" aria-label="Szukaj" value={text} onChange={(e) => setText(e.target.value)} /><div className="seg" role="group" aria-label="Status">{['Aktywni', 'Archiwum'].map((l, k) => <button key={l} aria-pressed={arch === k} onClick={() => setArch(k)}>{l}</button>)}</div>{groupsOf(q.data || []).length > 0 && <select aria-label="Grupa" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">Wszystkie grupy</option>{groupsOf(q.data).map((g) => <option key={g}>{g}</option>)}</select>}<select aria-label="Kolejność" value={by} onChange={(e) => { setBy(e.target.value); store.set('morfoza-lista', e.target.value) }}>{Object.entries(SORT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>}
    <Load q={q}>{(all) => { const list = all.filter((c) => c.archived === arch && (!tag || c.tag === tag) && fold(c.name).includes(fold(text.trim()))).sort(SORT[by][1])
      return !list.length ? <Empty title={text || tag ? 'Nikogo nie znaleziono' : arch ? 'Archiwum jest puste' : 'Nie masz jeszcze podopiecznych'}>{!all.length && 'Dodaj pierwszą osobę, a dostaniesz link, przez który założy konto. Całą listę z Excela wkleisz naraz.'}</Empty> : <div className="panel flush"><ul className="people">{list.map((c) => <li key={c.id}><Link to={`/podopieczni/${c.id}`}><Avatar name={c.name} photo={c.photo} /><span className="who"><b>{c.name}</b><small>{c.goal || 'Bez opisu celu'}</small>{c.tag && !tag && <span className="tag">{c.tag}</span>}{!c.joined && <span className="tag">jeszcze bez konta</span>}{c.away && <span className="tag">przerwa do {dShort(c.away)}</span>}</span>
        <span className="col"><small>Plan</small>{c.plan || 'brak'}</span><span className="col"><small>Trening</small>{ago(c.last_workout)}</span><span className="col wk"><small>Ten tydzień</small>{c.week_goal ? <span className={c.week >= c.week_goal ? 'hit' : ''}>{c.week >= c.week_goal && <Icon n="check" size={14} />}{c.week} z {c.week_goal}</span> : c.week}</span><span className="col"><small>Raport</small>{ago(c.last_report)}</span></Link></li>)}</ul></div> }}</Load>
    {form && <Modal title="Nowy podopieczny" onClose={() => setForm(false)}>{form === true && <div className="manyways"><button type="button" className="btn big-btn manybtn" onClick={() => { setForm(false); setMany(true) }}><Icon n="people" /> Mam całą listę, wkleję ją</button><Link className="btn big-btn manybtn" to="/konto#strona"><Icon n="send" /> Link, przez który zgłoszą się sami</Link></div>}<ClientForm c={form === true ? undefined : form} busy={busy} onSubmit={create} submit="Dodaj i utwórz link" isNew /></Modal>}
    {many && q.data && <PasteClients have={q.data} kits={kits.data || []} urlOf={inviteUrl} onDone={q.reload} onClose={() => setMany(false)} />}
    {made && <Modal title="Wyślij zaproszenie" onClose={() => setMade(null)}><InviteBox client={made} /><div className="actions"><button className="btn" onClick={() => nav(`/podopieczni/${made.id}`)}>Przejdź do profilu</button></div></Modal>}</>
}
export function InviteBox({ client }) {
  const [run] = useAction(), url = inviteUrl(client.invite), text = `Cześć! Tu Twój link do aplikacji Morfoza. Otwórz go i ustaw hasło:`
  const share = () => navigator.share({ text, url }).catch((e) => { if (e.name !== 'AbortError') throw new Error('Nie udało się otworzyć udostępniania. Skopiuj link.') })
  if (import.meta.env.VITE_PREVIEW) return <><p>W prawdziwej aplikacji pojawi się tu link do wysłania. W podglądzie otworzysz zaproszenie od razu, jako podopieczny.</p><Link className="btn primary" to={`/dolacz/${client.invite}`}>Otwórz zaproszenie</Link></>
  return <><p>{client.name} ustawi hasło po otwarciu tego linku. Działa jeden raz.</p><div className="copy"><input readOnly value={url} aria-label="Link z zaproszeniem" onFocus={(e) => e.target.select()} /><button className="btn primary" onClick={() => run(() => navigator.clipboard.writeText(url).catch(() => { throw new Error('Zaznacz link i skopiuj go ręcznie.') }), 'Skopiowano link')}><Icon n="copy" /> Kopiuj</button></div>{!!navigator.share && <button className="btn big-btn" onClick={() => run(share)}><Icon n="send" /> Wyślij przez SMS, WhatsApp lub e-mail</button>}</>
}

function Messages({ onRead }) {
  const { id } = useParams(), { search, key } = useLocation(), q = useApi('/clients', 10000), [many, setMany] = useState(false)
  useEffect(() => { if (search === '?wielu') setMany(true) }, [key])
  return <><Head title="Wiadomości" about="Rozmowy z podopiecznymi"><button className="btn" onClick={() => setMany(true)}><Icon n="people" /> Napisz do wielu</button></Head>{many && <Broadcast list={(q.data || []).filter((c) => !c.archived && c.joined)} onClose={() => setMany(false)} onDone={q.reload} />}<Load q={q}>{(all) => { const list = all.filter((c) => !c.archived && (c.joined || c.last_message)).sort((a, b) => (b.last_message_id || 0) - (a.last_message_id || 0)), cur = list.find((c) => c.id === Number(id))
    return !list.length ? <Empty title="Nie masz jeszcze z kim pisać">Rozmowy pojawią się, gdy podopieczni założą konta.</Empty> : <div className={'inbox panel flush' + (cur ? ' has' : '')}><ul className="people">{list.map((c) => <li key={c.id}><NavLink to={`/wiadomosci/${c.id}`}><Avatar name={c.name} photo={c.photo} /><span className="who"><b>{c.name}</b><small className="clip">{c.last_message || 'Brak wiadomości'}</small></span>{c.unread > 0 && c.id !== cur?.id && <b className="badge">{c.unread}</b>}</NavLink></li>)}</ul>
      <div className="thread">{cur ? <><div className="between th"><Link className="iconbtn back" to="/wiadomosci" aria-label="Wróć do listy"><Icon n="left" /></Link><h2>{cur.name}</h2><Link to={`/podopieczni/${cur.id}`}>Profil</Link></div><Chat key={cur.id} clientId={cur.id} onRead={onRead} trainer /></> : <Empty title="Wybierz rozmowę" />}</div></div> }}</Load></>
}

export const TaskFields = ({ t = {} }) => <><Field textarea rows={2} label="Co zrobić" name="text" required maxLength={300} defaultValue={t.text} placeholder="Na przykład: kup wagę kuchenną" /><Field label="Termin" suffix="opcjonalnie" name="due" type="date" defaultValue={t.due || ''} /></>
function Broadcast({ list, onClose, onDone }) {
  const [ids, setIds] = useState(list.map((c) => c.id)), [task, setTask] = useState(false), [late, setLate] = useState(false), [run, busy] = useAction()
  if (!list.length) return <Modal title="Napisz do wielu" onClose={onClose}><p>Nikt nie ma jeszcze konta. Najpierw wyślij podopiecznym zaproszenia.</p></Modal>
  return <Modal title="Napisz do wielu" onClose={onClose}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await run(() => post(task ? '/tasks' : '/broadcast', { ids, ...b }), task ? 'Dodano zadanie' : late ? 'Wiadomość zaplanowana' : 'Wysłano')) { onClose(); onDone() } }}>
    <div className="seg kind" role="group" aria-label="Co wysłać">{[[false, 'Wiadomość'], [true, 'Zadanie']].map(([k, l]) => <button type="button" key={l} aria-pressed={task === k} onClick={() => setTask(k)}>{l}</button>)}</div>
    <p className="muted">{task ? 'Każda osoba dostanie to zadanie do odhaczenia w zakładce Nawyki.' : 'Każda osoba dostanie wiadomość w swojej rozmowie i nie zobaczy pozostałych.'}</p>
    <Whom list={list} ids={ids} onChange={setIds} />
    {task ? <TaskFields /> : <Field textarea rows={5} label="Wiadomość" name="text" required maxLength={4000} />}{!task && <><label className="check"><input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} /><span>Wyślij później</span></label>{late && <WhenFields />}</>}<div className="actions"><button className="btn primary" disabled={busy || !ids.length}>{late && !task ? 'Zaplanuj' : 'Wyślij'} ({ids.length})</button></div></form></Modal>
}

export function PaymentForm({ clients, clientId, p = {}, onDone, onClose }) {
  const [run, busy] = useAction()
  return <Modal title={p.id ? 'Edytuj płatność' : 'Nowa płatność'} onClose={onClose}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await run(() => p.id ? put(`/payments/${p.id}`, { clientId: p.client_id, ...b }) : post('/payments', { clientId, ...b }), p.id ? 'Zapisano zmiany' : 'Dodano płatność')) { onClose(); onDone() } }}>
    {clients && <Field label="Podopieczny" name="clientId" required options={[['', 'Wybierz'], ...clients.filter((c) => !c.archived).map((c) => [c.id, c.name])]} />}<Field label="Za co" name="title" defaultValue={p.title || 'Prowadzenie online, miesiąc'} required maxLength={120} />
    <div className="grid2"><Field label="Kwota" suffix="zł" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" defaultValue={p.amount && p.amount / 100} required /><Field label="Termin" name="due" type="date" defaultValue={p.due || iso()} required />{!p.id && <Field label="Powtarzaj co miesiąc" suffix="razy" name="months" type="number" min="1" max="24" defaultValue="1" required hint="1 oznacza płatność jednorazową" />}</div><div className="actions"><button className="btn primary" disabled={busy}>{p.id ? 'Zapisz' : 'Dodaj'}</button></div></form></Modal>
}
export function PaymentRows({ list, reload, showClient }) {
  const [run, busy] = useAction(), [rm, setRm] = useState(null), [ed, setEd] = useState(null)
  return <><ul className="rows">{list.map((p) => { const late = !p.paid && p.due < iso()
    return <li key={p.id}><span><b>{showClient ? <Link to={`/podopieczni/${p.client_id}/platnosci`}>{p.client}</Link> : p.title}</b><small>{showClient && p.title + ', '}{p.paid ? `opłacono ${dLong(p.paid)}` : `termin ${dLong(p.due)}`}</small>{late && <Link className="cal" to={`/wiadomosci/${p.client_id}`} state={{ about: `Cześć! Przypominam o płatności: ${p.title}, ${zl(p.amount)}. Termin minął ${dLong(p.due)}.` }}>Przypomnij</Link>}</span>{late && <span className="tag late">po terminie</span>}<b className="num">{zl(p.amount)}</b>
      <span className="ops"><button className="btn small" disabled={busy} onClick={() => run(() => patch(`/payments/${p.id}`, { paid: p.paid ? null : iso() }).then(reload), p.paid ? 'Cofnięto wpłatę' : 'Oznaczono jako opłacone')}>{p.paid ? 'Cofnij wpłatę' : 'Oznacz wpłatę'}</button><IconBtn n="edit" label="Edytuj płatność" onClick={() => setEd(p)} /><IconBtn n="trash" label="Usuń płatność" onClick={() => setRm(p)} /></span></li> })}</ul>
    {ed && <PaymentForm p={ed} onDone={reload} onClose={() => setEd(null)} />}
    {rm && <Confirm title="Usunąć płatność?" text={`${rm.title}, ${zl(rm.amount)}. Zniknie też z podsumowań.`} action={rm.series && !rm.paid ? 'Tylko tę' : 'Usuń płatność'} onClose={() => setRm(null)} onYes={() => del(`/payments/${rm.id}`).then(reload)} rest={rm.series && !rm.paid && { action: 'Tę i kolejne', onYes: () => del(`/payments/${rm.id}?rest=1`).then(reload) }} />}</>
}
function Payments() {
  const info = useApi('/pay-info'), [pi, setPi] = useState(false), [run, busy] = useAction()
  const q = useApi('/payments'), clients = useApi('/clients'), [add, setAdd] = useState(useLocation().search === '?nowa'), [open, setOpen] = useState(0), m = iso().slice(0, 7)
  return <><Head title="Płatności" about="Ewidencja wpłat od podopiecznych">{DownloadLink('/payments/export', <span><i className="extra">Pobierz </i>CSV</span>)}<button className="btn" disabled={!info.data} onClick={() => setPi(true)}>Dane do wpłat</button><button className="btn primary" onClick={() => setAdd(true)}><Icon n="plus" /> <span>Dodaj<i className="extra"> płatność</i></span></button></Head><Load q={q}>{(all) => { const sum = (f) => zl(all.filter(f).reduce((s, p) => s + p.amount, 0)), list = all.filter((p) => open ? p.paid : !p.paid)
    if (!open) list.sort((a, b) => a.due.localeCompare(b.due)) // zaległości na górze
    return <><dl className="kpis"><div><dt>Wpływy, {dMonth(iso())}</dt><dd className="num">{sum((p) => p.paid?.startsWith(m))}</dd></div><div><dt>Do zapłaty</dt><dd className="num">{sum((p) => !p.paid)}</dd></div><div><dt>W tym po terminie</dt><dd className="num">{sum((p) => !p.paid && p.due < iso())}</dd></div></dl>
      <div className="filters"><div className="seg" role="group" aria-label="Status">{['Nieopłacone', 'Opłacone'].map((l, k) => <button key={l} aria-pressed={open === k} onClick={() => setOpen(k)}>{l}</button>)}</div></div>{list.length ? <section className="panel"><PaymentRows list={list} reload={q.reload} showClient /></section> : <Empty title={open ? 'Brak opłaconych płatności' : 'Nikt nie zalega z płatnością'} />}</> }}</Load>
    {pi && <Modal title="Dane do wpłat" onClose={() => setPi(false)}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await run(() => put('/pay-info', b).then(info.reload), 'Zapisano')) setPi(false) }}><Field textarea rows={4} label="Numer konta, odbiorca, BLIK na telefon" name="text" defaultValue={info.data.text} maxLength={500} hint="Podopieczni zobaczą to przy nieopłaconych płatnościach." /><div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>}
    {add && <PaymentForm clients={clients.data || []} onDone={q.reload} onClose={() => setAdd(false)} />}</>
}
