import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { store } from '../offline.js'
import { EFFORT, plural, addDays, ago, appBadge, fold, dLong, dMonth, dShort, dWeek, get, groupsOf, nf, put, iso, patch, post, del, toDate, useApi, zl, tabTop } from '../lib.js'
import { Avatar, LineChart, MenuCtx, Spark, Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, Modal, More, useAction, useTitle, Whom } from '../ui.jsx'
import { Card, Key, Reel, Tiles, Top } from '../look.jsx'
import { Gone, Owner } from './Owner.jsx'
import { Leads, PagePanel } from './Page.jsx'
import { Account, Chat, DownloadLink, Phrases, PushNotice, WhenFields } from '../shared.jsx'
import ClientPage, { ClientForm, inviteUrl } from './ClientPage.jsx'
import { TrainerChallenges } from '../Challenge.jsx'
import { Editor, Library, Templates } from './Editors.jsx'
import { SlotBox, SlotBtn } from './Slots.jsx'
import { Kits } from './Kits.jsx'
import { PasteClients } from './PasteClients.jsx'

const GROUPS = [
  ['Praca', [['/', 'home', 'Główna'], ['/podopieczni', 'people', 'Podopieczni'], ['/wiadomosci', 'chat', 'Wiadomości'], ['/kalendarz', 'cal', 'Kalendarz'], ['/platnosci', 'money', 'Płatności'], ['/wyzwania', 'cup', 'Wyzwania'], ['/statystyki', 'chart', 'Statystyki']]],
  ['Szablony', [['/plany', 'lift', 'Plany'], ['/diety', 'food', 'Diety'], ['/baza', 'book', 'Baza'], ['/zestawy', 'stack', 'Zestawy']]],
]
const PAGES = [...GROUPS.flatMap(([, l]) => l), ['/konto', 'user', 'Konto']]
export default function Trainer({ user, setUser, onLogout }) {
  const unread = useApi('/unread', 15000), loc = useLocation(), [open, setOpen] = useState(false), [find, setFind] = useState(false)
  useEffect(() => { const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); setFind(true) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  useEffect(() => { if (unread.data) appBadge(unread.data.n) }, [unread.data?.n])
  useEffect(() => { setOpen(false); setFind(false); window.scrollTo(0, 0) }, [loc.pathname])
  // Przycisk „wstecz” w telefonie zamyka wysunięte menu, zamiast cofać stronę
  useEffect(() => { if (!open || !window.CloseWatcher) return; const w = new CloseWatcher(); w.onclose = () => setOpen(false); return () => w.destroy() }, [open])
  const item = ([to, n, l]) => <NavLink key={to} to={to} end={to === '/'}><span className="ni"><Icon n={n} />{to === '/wiadomosci' && unread.data?.n > 0 && <b className="badge">{unread.data.n}</b>}</span><span className="nl">{l}</span></NavLink>
  return <MenuCtx.Provider value={() => setOpen(true)}><div className="tapp">
    <aside className={open ? 'open' : ''}><Link to="/" className="brand"><img src="/logo.svg" alt="" width="32" height="32" /><span>Morfoza<small>Panel trenera</small></span></Link>
      <button className="find" onClick={() => setFind(true)}><Icon n="search" size={18} /><span>Szukaj</span><kbd>Ctrl K</kbd></button>
      <nav aria-label="Główna">{GROUPS.map(([g, l]) => <div key={g}><h2>{g}</h2>{l.map(item)}</div>)}</nav>
      <NavLink to="/konto" className="me"><Avatar name={user.name} photo={user.photo} /><span><b>{user.name}</b><small>{user.email}</small></span></NavLink></aside>
    {find && <Finder onClose={() => setFind(false)} />}
    {open && <div className="scrim" onClick={() => setOpen(false)} />}
    <main className="tmain"><Routes>
      <Route index element={<Dashboard user={user} unread={unread.data?.n || 0} />} />
      <Route path="statystyki" element={<Stats />} />
      <Route path="szablony" element={<Shelf />} /><Route path="zestawy" element={<Kits />} />
      <Route path="podopieczni" element={<Clients />} />
      <Route path="podopieczni/:id/:tab?" element={<ClientPage />} />
      <Route path="wiadomosci/:id?" element={<Messages onRead={unread.reload} />} />
      <Route path="kalendarz" element={<Calendar />} />
      {['plany', 'diety'].map((k) => <Route key={k} path={k} element={<Templates key={k} kind={k} />} />)}
      {['plany', 'diety'].map((k) => <Route key={k + 'id'} path={k + '/:id'} element={<Editor key={k} kind={k} />} />)}
      <Route path="baza" element={<Library />} />
      <Route path="wyzwania" element={<TrainerChallenges />} />
      <Route path="platnosci" element={<Payments />} />
      <Route path="konto" element={<Account user={user} setUser={setUser} onLogout={onLogout} page={<PagePanel />} foot={<><Gone />{user.owner && <Owner />}</>} />} />
      {/* skróty pod ikoną aplikacji są wspólne dla obu ról */}
      {[['trening', '/plany'], ['dieta', '/diety'], ['czat', '/wiadomosci']].map(([p, to]) => <Route key={p} path={p} element={<Navigate to={to} replace />} />)}
      <Route path="*" element={<Empty title="Nie ma takiej strony"><Link to="/">Wróć na stronę główną</Link></Empty>} />
    </Routes></main>
    <nav className="cnav tmobile" aria-label="Skróty" onClick={tabTop}>{[['/', 'home', 'Główna'], ['/wiadomosci', 'chat', 'Czat'], ['/konto', 'user', 'Profil']].map(item)}</nav>
  </div></MenuCtx.Provider>
}

function Finder({ onClose }) {
  const q = useApi('/clients'), [t, setT] = useState(''), nav = useNavigate(), s = fold(t.trim())
  const hits = [...(q.data || []).map((c) => [`/podopieczni/${c.id}`, null, c.name, c.archived ? 'Archiwum' : 'Podopieczny']), ...PAGES.map(([to, n, l]) => [to, n, l, 'Strona'])].filter((x) => fold(x[2]).includes(s)).slice(0, 8)
  const go = (to) => { onClose(); nav(to) }
  return <Modal title="Szukaj" onClose={onClose}><input type="search" autoFocus aria-label="Podopieczny lub strona" placeholder="Podopieczny lub strona" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hits[0] && go(hits[0][0])} />
    {hits.length ? <ul className="hits">{hits.map(([to, n, l, k]) => <li key={to}><button onClick={() => go(to)}>{n ? <span className="chip"><Icon n={n} size={18} /></span> : <Avatar name={l} />}<b>{l}</b><small>{k}</small></button></li>)}</ul> : <Empty title="Nic nie znaleziono" />}</Modal>
}

const ALERT = {
  idea: ['chat', 'Uwaga o aplikacji', () => 'przeczytaj w zakładce Konto'],  flag: ['alert', 'Zgłoszenie do sprawdzenia', (d) => `zgłasza: ${d}`], gone: ['user', 'Konto usunięte przez podopiecznego', (d) => dLong(d)],
  consent: ['alert', 'Wycofana zgoda na dane', (d) => `${dLong(d)}, usuń dane tej osoby`], ask: ['cal', 'Prosi o spotkanie', (d) => dWeek(d)], report: ['report', 'Raport czeka na odpowiedź', (d) => `wysłany: ${ago(d)}`], payment: ['money', 'Płatność po terminie', (d) => `termin: ${dLong(d)}`], late: ['alert', 'Brak raportu', (d) => `termin: ${dLong(d)}`],
  lead: ['user', 'Chce zacząć współpracę', (d) => `zgłoszenie: ${ago(d)}`],
  task: ['check', 'Zadanie po terminie', (d) => `termin: ${dLong(d)}`],
  pack: ['cal', 'Kończy się pakiet spotkań', (n) => n ? 'zostało jedno spotkanie' : 'wszystkie spotkania wykorzystane'],
  slow: ['lift', 'Trenuje rzadziej niż zwykle', ([n, was]) => `w 2 tygodnie: ${n}, wcześniej: ${was}`],
  skip: ['lift', 'Wczoraj bez treningu', (d) => `w planie: ${d}`], idle: ['lift', 'Nie trenuje od tygodnia', (d) => `ostatni trening: ${ago(d)}`], pain: ['alert', 'Bolało na treningu', (d) => d], hard: ['up', 'Dwa treningi na maksa z rzędu', (d) => `ostatni: ${ago(d)}`], plan: ['plus', 'Brak planu treningowego', () => 'przypisz szablon lub ułóż nowy'], old: ['cal', 'Plan bez zmian od 8 tygodni', (d) => `ostatnia zmiana: ${dLong(d)}`], invite: ['user', 'Konto czeka na aktywację', () => 'wyślij link z zaproszeniem'],
}
const week = (d) => `7 dni do ${dLong(d)}`, change = (n, unit = '') => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), 0)}${unit}`
const SERIES = {
  workouts: { tone: 'p', title: 'Treningi', sub: 'Ukończone w ostatnich 7 dniach', chart: 'Ukończone treningi, tydzień po tygodniu', unit: '', whole: true, when: week, tick: dShort, prev: 'poprzednie 7 dni' },
  reports: { tone: 'c', title: 'Raporty', sub: 'Wysłane w ostatnich 7 dniach', chart: 'Wysłane raporty, tydzień po tygodniu', unit: '', whole: true, when: week, tick: dShort, prev: 'poprzednie 7 dni' },
  income: { tone: 'f', title: 'Wpływy', sub: 'Opłacone w tym miesiącu', chart: 'Opłacone płatności, miesiąc po miesiącu', unit: 'zł', when: dMonth, tick: (d) => toDate(d).toLocaleDateString('pl-PL', { month: 'short' }), prev: 'cały poprzedni miesiąc' },
}
function Start({ d, user }) {
  const steps = [[d.templates, '/plany', 'Przygotuj pierwszy plan', 'Weź gotowy i zmień go po swojemu albo wklej własny z Excela.'], [d.clients, '/podopieczni?nowy', 'Dodaj podopiecznego', 'Dostaniesz link, przez który założy konto.'], [d.planned, '/podopieczni', 'Przypisz plan', 'W profilu osoby, w zakładce Trening.'], [user.recovery, '/konto', 'Utwórz kod odzyskiwania', 'Pozwoli wrócić na konto, gdy zapomnisz hasła.']]
  return <section className="panel start"><h2>Pierwsze kroki</h2><ol className="rows links">{steps.map(([ok, to, t, s], i) => <li key={t}><Link to={to} className={ok ? 'ok-step' : ''}><span className={'chip' + (ok ? ' k-report' : '')}>{ok ? <Icon n="check" size={18} /> : i + 1}</span><span><b>{t}{!!ok && <span className="sr"> (zrobione)</span>}</b><small>{s}</small></span><Icon n="right" size={16} /></Link></li>)}</ol></section>
}
// Sprawy, w których wystarczy napisać: gotowa treść do poprawienia, bez wychodzenia z pulpitu
const SAY = {
  pain: (d) => `Cześć! Widzę, że bolało przy: ${d}. Gdzie dokładnie i w którym momencie ruchu? Do czasu, aż to wyjaśnimy, nie rób tego ćwiczenia.`,
  skip: (d) => `Cześć! Widzę, że wczorajszy trening (${d}) nie doszedł do skutku. Wszystko w porządku? Jeśli trzeba, przełożymy go na inny dzień.`,
  idle: () => 'Cześć! Od tygodnia nie widzę Twoich treningów. Co słychać? Daj znać, jeśli mam coś zmienić w planie.',
  slow: () => 'Cześć! Widzę, że ostatnio masz mniej czasu na treningi. Co słychać? Możemy na chwilę skrócić plan, żeby łatwiej było go utrzymać.',
  late: () => 'Cześć! Czekam na Twój raport. Wyślij go, gdy znajdziesz kilka minut.',
  hard: () => 'Cześć! Widzę, że dwa ostatnie treningi były bardzo ciężkie. Jak się czujesz? Mogę trochę odjąć.',
  task: (d) => `Cześć! Przypominam o zadaniu z terminem ${dLong(d)}. Dasz radę w tym tygodniu?`,
  payment: (d) => `Cześć! Przypominam o płatności z terminem ${dLong(d)}. Dane do wpłaty masz w zakładce Płatności.`,
  pack: (n) => `Cześć! ${n ? 'W Twoim pakiecie zostało jedno spotkanie.' : 'Twój pakiet spotkań się skończył.'} Przedłużamy?`,
}
// Powody do pochwały: tytuł na liście i gotowa treść gratulacji
const span = (m) => m % 12 ? plural(m, 'miesiąc', 'miesiące', 'miesięcy') : m === 12 ? 'rok' : plural(m / 12, 'rok', 'lata', 'lat')
const WIN = {
  nth: [(n) => `${n}. trening`, (n) => `Gratulacje! To już Twój ${n}. trening. Taka regularność daje najwięcej.`],
  time: [(m) => `${span(m)} współpracy`, (m) => `Pracujemy razem już ${span(m)}. Dziękuję za zaangażowanie i cieszę się na ciąg dalszy!`],
  kg: [(w) => `Waga docelowa: ${nf(w)} kg`, (w) => `Gratulacje! Waga pokazała ${nf(w)} kg, czyli Twój cel. Porozmawiamy, co dalej?`],
}
function Wins({ list }) {
  const [at, setAt] = useState(null), [done, setDone] = useState(() => store.get('morfoza-pochwaly') || []), key = (x) => `${x.clientId}-${x.kind}-${x.detail}`, rows = list.filter((x) => !done.includes(key(x)))
  const hide = (x) => { const l = [...done, key(x)].slice(-60); store.set('morfoza-pochwaly', l); setDone(l); setAt(null) }
  return rows.length > 0 && <section className="recent wins"><h2 className="sec">Powody do pochwały</h2><ul className="panel flush">{rows.slice(0, 5).map((x) => <li key={key(x)}><Link to={`/podopieczni/${x.clientId}`}><Avatar name={x.name} photo={x.photo} /><span><b>{x.name}</b><small className="tops"><Icon n="cup" size={14} /> {WIN[x.kind][0](x.detail)}</small></span></Link><button type="button" className="btn small" onClick={() => setAt(x)}>Pogratuluj</button><IconBtn n="x" label={`Ukryj: ${x.name}, ${WIN[x.kind][0](x.detail)}`} onClick={() => hide(x)} /></li>)}</ul>
    {at && <Write key={key(at)} a={at} lead={WIN[at.kind][0](at.detail)} start={WIN[at.kind][1](at.detail)} onSent={() => hide(at)} onClose={() => setAt(null)} />}</section>
}
const SAID = 'morfoza-napisane', saidKey = (a) => `${a.clientId}-${a.kind}`
function Write({ a, lead = `${ALERT[a.kind]?.[1]}, ${ALERT[a.kind]?.[2](a.detail)}`, start = SAY[a.kind]?.(a.detail), onSent, onClose }) {
  const [text, setText] = useState(start), [run, busy] = useAction()
  return <Modal title={`Napisz: ${a.name}`} onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await run(() => post(`/messages/${a.clientId}`, { text }), 'Wysłano')) onSent() }}><p className="muted">{lead}</p>
    <Field textarea rows={5} label="Wiadomość" value={text} required maxLength={4000} onChange={(e) => setText(e.target.value)} /><div className="between"><Phrases text={() => text} onPick={(x) => setText((o) => (o.trim() ? o.trimEnd() + ' ' : '') + x)} /><button className="btn primary" disabled={busy || !text.trim()}>Wyślij</button></div></form></Modal>
}
function Todo({ list }) {
  const [at, setAt] = useState(null), [said, setSaid] = useState(() => store.get(SAID) || {})
  const mark = () => { const x = Object.fromEntries([...Object.entries(said).filter(([, d]) => d === iso()), [saidKey(at), iso()]]); store.set(SAID, x); setSaid(x); setAt(null) }
  return <><ul className="rows links todo">{list.map((a, i) => { const [n, t, f] = ALERT[a.kind], can = !!SAY[a.kind]; return <li key={i}><Link to={a.tab.startsWith('/') ? a.tab : `/podopieczni/${a.clientId}/${a.tab}`}><span className={'chip k-' + a.kind}><Icon n={n} size={18} /></span><span><b>{a.name}</b><small>{said[saidKey(a)] === iso() && 'Napisano dzisiaj · '}{t}, {f(a.detail)}</small></span>{!can && <Icon n="right" size={16} />}</Link>{can && <IconBtn n="chat" label={`Napisz: ${a.name}, ${t.toLowerCase()}`} onClick={() => setAt(a)} />}</li> })}</ul>{at && <Write key={saidKey(at)} a={at} onSent={mark} onClose={() => setAt(null)} />}</>
}
function Dashboard({ user, unread }) {
  const q = useApi('/dashboard'), [bell, setBell] = useState(false), d = q.data, ready = d && d.clients && d.templates && d.planned, last = (k) => nf(d.series[k].at(-1).value, 0)
  useTitle('')
  return <><Top name={user.name.split(' ')[0]} photo={user.photo} line="to Twój dzień!"><Key n="bell" label="Do zrobienia" count={(d?.alerts.length || 0) + (unread > 0 ? 1 : 0)} onClick={() => setBell(true)} /><Key n="cal" label="Kalendarz" count={d?.events.length} to="/kalendarz" /><Link className="btn addone" to="/podopieczni?nowy"><Icon n="plus" size={18} /> Podopieczny</Link></Top>
    <Load q={q}>{(d) => <>{!ready && <Start d={d} user={user} />}{d.clients > 0 && <Reel label="Dzisiaj">
      <Card title="Do zrobienia" aside={d.alerts.length > 3 && <button type="button" className="btn small" onClick={() => setBell(true)}>Wszystkie ({d.alerts.length})</button>}>{d.alerts.length ? <Todo list={d.alerts.slice(0, 3)} /> : <div><h3>Wszystko ogarnięte</h3><p>Nikt teraz na Ciebie nie czeka.</p></div>}</Card>
      <Card title="Spotkania" aside={<Link to="/kalendarz">Kalendarz</Link>}>{d.events.length ? <ul className="rows agenda">{d.events.slice(0, 3).map((e) => <li key={e.id}><b className="num time">{e.time}</b><span><b>{e.title}</b><small>{e.client ? e.client + ', ' : ''}{e.date === d.today ? 'dzisiaj' : dWeek(e.date)}</small><Answer e={e} /></span></li>)}</ul> : <div><h3>Brak spotkań</h3><p>Przez najbliższe 7 dni masz wolny kalendarz.</p></div>}</Card>
      <Card title="Ostatnie 7 dni" foot={<Link className="btn big-btn" to="/statystyki">Zobacz statystyki</Link>}><dl className="trio"><div><dt>Treningi</dt><dd className="num">{last('workouts')}</dd></div><div><dt>Raporty</dt><dd className="num">{last('reports')}</dd></div><div><dt>Wpływy w tym miesiącu</dt><dd className="num">{last('income')} zł</dd></div></dl></Card></Reel>}</>}</Load>
    <Tiles className="four" label="Na skróty" list={[['/podopieczni', 'people', 'Podopieczni'], ['/platnosci', 'money', 'Płatności'], ['/szablony', 'stack', 'Szablony'], ['/statystyki', 'chart', 'Statystyki']]} />
    {d?.wins?.length > 0 && <Wins list={d.wins} />}{d?.recent?.length > 0 && <section className="recent"><h2 className="sec">Ostatnie treningi</h2><ul className="panel flush">{d.recent.map((w) => { const top = w.records.map((r) => `${r.name} ${nf(r.w, 2)} kg`).join(', '); return <li key={w.id}><Link to={`/podopieczni/${w.client_id}/trening#trening-${w.id}`}><Avatar name={w.name} photo={w.photo} /><span><b>{w.name}</b><small>{w.day}, {ago(w.date)}{w.effort && `, ${EFFORT[w.effort]}`}{!!w.answered && ', skomentowany'}</small>{top && <small className="tops"><Icon n="cup" size={14} /> Rekord: {top}</small>}{w.note && <small className="clip">„{w.note}”</small>}</span></Link>{top && <Link className="btn small" to={`/wiadomosci/${w.client_id}`} state={{ about: `Gratulacje, nowy rekord: ${top}!` }}>Pogratuluj</Link>}</li> })}</ul></section>}
    {!!ready && !user.recovery && <Link className="notice dark" to="/konto"><Icon n="alert" /><span><b>Utwórz kod odzyskiwania</b><small>Bez niego nie odzyskasz konta, jeśli zapomnisz hasła.</small></span><Icon n="right" /></Link>}<PushNotice user={user} />
    {bell && d && <Modal title="Do zrobienia" onClose={() => setBell(false)}>{unread > 0 && <Link className="notice dark" to="/wiadomosci"><Icon n="chat" /><span><b>Nowe wiadomości</b><small>Nieprzeczytane: {unread}</small></span><Icon n="right" /></Link>}{d.alerts.length ? <Todo list={d.alerts} /> : <Empty title="Wszystko ogarnięte">Nikt teraz na Ciebie nie czeka.</Empty>}</Modal>}</>
}
const Shelf = () => <><Head title="Szablony" about="Gotowe do przypisania wielu osobom" /><Tiles className="four" label="Szablony" list={[['/plany', 'lift', 'Plany'], ['/diety', 'food', 'Diety'], ['/baza', 'book', 'Baza'], ['/zestawy', 'stack', 'Zestawy']]} /></>
// Wszyscy naraz, od osób, którym poszło najsłabiej; przerwa na końcu, bo nic nie mówi o zaangażowaniu
const care = (x) => { const l = [x.goal ? Math.min(100, x.workouts.now / x.goal * 100) : null, x.meals.now, x.habits.now].filter((v) => v !== null); return x.away ? 300 : l.length ? l.reduce((s, v) => s + v, 0) / l.length : x.workouts.now ? 100 : 200 }
const pct = (v) => v === null ? '–' : `${v}%`
function WeekAll() {
  const q = useApi('/week'), list = [...(q.data || [])].sort((a, b) => care(a) - care(b)), diff = (x) => x.now !== null && x.was !== null && Math.round((x.now - x.was) * 10) / 10
  if (!list.length) return null
  const col = (l, now, was, hit) => <span className="wkcol"><small>{l}</small><b className={'num' + (hit ? ' hit' : '')}>{now}</b><small className="num">{was}</small></span>
  return <section className="panel weekall"><h2>Ostatnie 7 dni</h2><p className="muted">Najpierw osoby, którym poszło najsłabiej. Pod spodem poprzednie 7 dni.</p><More list={list} first={10} what="Pokaż więcej" className="weeklist">{(x) => { const kg = diff(x.weight); return <Link key={x.id} className="wkrow" to={`/podopieczni/${x.id}`}><span className="wkwho"><Avatar name={x.name} photo={x.photo} /><span><b>{x.name}</b>{x.away && <small>przerwa do {dShort(x.away)}</small>}</span></span>
    {col('Treningi', x.goal ? `${x.workouts.now} z ${x.goal}` : x.workouts.now, `było ${x.workouts.was}`, x.goal > 0 && x.workouts.now >= x.goal)}{col('Dieta', pct(x.meals.now), x.meals.was !== null && `było ${x.meals.was}%`, x.meals.now >= 80)}{col('Nawyki', pct(x.habits.now), x.habits.was !== null && `było ${x.habits.was}%`, x.habits.now >= 80)}{col('Śr. waga', x.weight.now === null ? '–' : nf(x.weight.now), kg !== false && (kg ? `${kg > 0 ? '+' : '−'}${nf(Math.abs(kg))} kg` : 'bez zmian'))}</Link> }}</More></section>
}
function Stats() {
  const q = useApi('/dashboard'), [k, setK] = useState('workouts'), s = SERIES[k]
  return <><Head title="Statystyki" about="Treningi, raporty i wpływy" /><Load q={q}>{(d) => !d.clients ? <Empty title="Zacznij od dodania podopiecznego">Pierwsze liczby pojawią się po treningach i raportach.</Empty> : <><div className="stats">{Object.entries(SERIES).map(([key, x]) => { const v = d.series[key].map((p) => p.value), now = v.at(-1), was = v.at(-2)
    return <button key={key} className={'stat t-' + x.tone} aria-pressed={k === key} onClick={() => setK(key)}><span className="stat-title">{x.title}</span><small>{x.sub}</small><b className="num">{nf(now, 0)}{x.unit && <i> {x.unit}</i>}</b>
      <small>{key === 'income' ? `${nf(was, 0)} zł` : <em className={now < was ? 'down' : now > was ? 'up' : ''}>{change(now - was)}</em>} {key === 'income' ? x.prev : `vs ${x.prev}`}</small><Spark values={v} tone={x.tone} /></button> })}</div>
    <WeekAll />
    <div className="split"><section className="panel"><h2>{s.title}</h2><p className="muted">{s.chart}</p><LineChart key={k} points={d.series[k]} label={s.chart} zero height={330} {...s} /></section>
      <section className="panel"><div className="between"><h2>Waga podopiecznych</h2><Link to="/podopieczni">Wszyscy ({d.clients})</Link></div><p className="muted">Z ostatnich raportów</p>{!d.people.length ? <Empty title="Lista jest pusta" /> : <ul className="rows links trend">{d.people.slice(0, 8).map((c) => { const v = c.weight.map((p) => p.value)
        return <li key={c.id}><Link to={`/podopieczni/${c.id}/postepy`}><Avatar name={c.name} photo={c.photo} /><span><b>{c.name}</b><small>trening: {ago(c.workout)}</small></span><span className="tspark"><Spark values={v} fill={false} /></span><span className="tval">{v.length ? <><b className="num">{nf(v.at(-1))} kg</b>{v.length > 1 && <small>{v.at(-1) - v[0] > 0 ? '+' : ''}{nf(v.at(-1) - v[0])} kg</small>}</> : <small>brak raportu</small>}</span></Link></li> })}</ul>}</section></div></>}</Load></>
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
  const { id } = useParams(), q = useApi('/clients', 10000), [many, setMany] = useState(false)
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

const Answer = ({ e }) => e.answer ? <small className={'answer ' + e.answer}><Icon n={{ yes: 'check', no: 'x', ask: 'alert' }[e.answer]} size={13} /> {{ yes: 'potwierdzone', no: 'nie może przyjść', ask: 'propozycja' }[e.answer]}</small> : null
// Kto w tym dniu trenuje: zrobione, zaplanowane, opuszczone i przerwy
const STATE = { done: ['check', 'zrobione'], plan: ['lift', 'zaplanowane'], missed: ['x', 'opuszczone'], away: ['sun', 'przerwa'] }
function DayPeople({ list }) {
  const [all, setAll] = useState(false)
  return list.length > 0 && <><ul className="who" aria-label="Treningi podopiecznych">{(all ? list : list.slice(0, 6)).map((x, i) => <li key={i} className={x.state}><Link to={`/podopieczni/${x.id}/trening`}><Icon n={STATE[x.state][0]} size={15} /><span>{x.name}<small>{x.day ? `${x.day}, ${STATE[x.state][1]}` : STATE[x.state][1]}</small></span></Link></li>)}</ul>{list.length > 6 && !all && <button type="button" className="link" onClick={() => setAll(true)}>jeszcze {list.length - 6}</button>}</>
}
function Calendar() {
  const monday = (s) => addDays(s, -((toDate(s).getDay() + 6) % 7))
  const day = useLocation().search.match(/^\?dzien=(\d{4}-\d\d-\d\d)$/)?.[1], [from, setFrom] = useState(monday(day || iso())), q = useApi(`/events?from=${from}&to=${addDays(from, 6)}`), clients = useApi('/clients'), agenda = useApi(`/agenda?from=${from}&to=${addDays(from, 6)}`), [show, setShow] = useState(() => store.get('kalendarz-treningi') !== 0), slots = useApi(`/slots?from=${from}&to=${addDays(from, 6)}`), [slot, setSlot] = useState(null), again = () => { q.reload(); slots.reload() }
  const [add, setAdd] = useState(null), [sel, setSel] = useState(null), [rm, setRm] = useState(null), [run, busy] = useAction()
  useEffect(() => { if (day) setFrom(monday(day)) }, [day])
  const [who, setWho] = useState(null), packed = (id) => !!clients.data?.find((c) => c.id === Number(id))?.packs
  const accept = async () => { if (await run(() => post(`/events/${sel.id}/accept`), 'Termin przyjęty')) { setSel(null); q.reload() } }
  const create = async (e) => { const b = formData(e); if (packed(b.clientId)) b.pack = 'pack' in b; if (await run(() => add.id ? put(`/events/${add.id}`, b) : post('/events', b), add.id ? 'Zapisano zmiany' : 'Dodano do kalendarza')) { setAdd(null); q.reload() } }
  return <><Head title="Kalendarz" sub={`${dShort(from)} – ${dLong(addDays(from, 6))}`}><IconBtn n="left" label="Poprzedni tydzień" onClick={() => setFrom(addDays(from, -7))} /><IconBtn n="right" label="Następny tydzień" onClick={() => setFrom(addDays(from, 7))} />{from !== monday(iso()) && <button className="btn" onClick={() => setFrom(monday(iso()))}>Dzisiaj</button>}<button className="btn" onClick={() => setSlot({ date: from > iso() ? from : iso() })}>Wolne terminy</button><button className="btn primary" onClick={() => setAdd({ date: iso() })}><Icon n="plus" /> Dodaj</button></Head>
    <Load q={q}>{(ev) => <div className="week">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => <section key={d} className={d === iso() ? 'today' : ''}><header><span>{toDate(d).toLocaleDateString('pl-PL', { weekday: 'short' })} <b className="num">{toDate(d).getDate()}</b></span><IconBtn n="plus" label={`Dodaj: ${dWeek(d)}`} onClick={() => setAdd({ date: d })} /></header>
      {[...ev.filter((e) => e.date === d && !e.slot), ...(slots.data || []).filter((s) => s.date === d).map((s) => ({ ...s, seat: true }))].sort((a, b) => a.time.localeCompare(b.time)).map((e) => e.seat ? <SlotBtn key={`s${e.id}`} s={e} onClick={() => setSlot(e)} /> : <button key={e.id} className={'ev' + (['no', 'ask'].includes(e.answer) ? ' ' + e.answer : '')} onClick={() => setSel(e)}><b className="num">{e.time}</b><span>{e.title}</span>{e.client && <small>{e.client}</small>}<Answer e={e} /></button>)}{show && <DayPeople list={(agenda.data || []).filter((x) => x.date === d)} />}</section>)}</div>}</Load>
    {slot && <SlotBox s={slots.data?.find((x) => x.id === slot.id) || slot} clients={clients.data || []} reload={again} onClose={() => setSlot(null)} />}
    {agenda.data?.length > 0 && <div className="actions start after"><button className="btn small" aria-pressed={show} onClick={() => { store.set('kalendarz-treningi', show ? 0 : 1); setShow(!show) }}>{show ? 'Ukryj treningi podopiecznych' : 'Pokaż treningi podopiecznych'}</button></div>}
    {add && <Modal title={add.id ? 'Edytuj spotkanie' : 'Nowe spotkanie'} onClose={() => { setAdd(null); setWho(null) }}><form className="form" onSubmit={create} onChange={(e) => e.target.name === 'clientId' && setWho(e.target.value)}><Field label="Tytuł" name="title" defaultValue={add.title || 'Trening'} required maxLength={120} /><Field label="Podopieczny" key={clients.data ? 1 : 0} name="clientId" defaultValue={add.client_id || ''} options={[['', 'Bez podopiecznego'], ...(clients.data || []).filter((c) => !c.archived).map((c) => [c.id, c.name])]} />
      <div className="grid2"><Field label="Data" name="date" type="date" defaultValue={add.date} required /><Field label="Godzina" name="time" type="time" defaultValue={add.time || '17:00'} required /><Field label="Czas trwania" suffix="min" name="minutes" type="number" min="5" max="1440" defaultValue={add.minutes || 60} required />{!add.id && <Field label="Powtarzaj przez" suffix="tygodni" name="weeks" type="number" min="1" max="26" defaultValue="1" required />}</div>{packed(who ?? add.client_id) && <label className="check"><input type="checkbox" name="pack" defaultChecked={!add.id || add.counts === 2 || (add.counts === 1 && add.answer !== 'no')} /><span>Odlicz z pakietu spotkań</span></label>}
      <div className="actions"><button className="btn primary" disabled={busy}>{add.id ? 'Zapisz' : 'Dodaj'}</button></div></form></Modal>}
    {sel && <Modal title={sel.title} onClose={() => setSel(null)}><p>{dWeek(sel.date)}, {sel.time}, {sel.minutes} min{sel.client && <><br /><Link to={`/podopieczni/${sel.client_id}`}>{sel.client}</Link></>}</p>{sel.answer && <p><Answer e={sel} /></p>}{sel.client && packed(sel.client_id) && sel.answer !== 'ask' && <p className="muted">{sel.counts === 2 || (sel.counts && sel.answer !== 'no') ? 'Odlicza się z pakietu' : 'Nie odlicza się z pakietu'}</p>}{sel.answer === 'ask' && <button className="btn primary big-btn" disabled={busy} onClick={accept}><Icon n="check" /> Przyjmij termin</button>}{sel.answer !== 'ask' && sel.client && sel.date <= iso() && <Link className="btn big-btn" to={`/podopieczni/${sel.client_id}/trening`} state={{ live: { date: sel.date, minutes: sel.minutes } }}><Icon n="lift" /> Zapisz trening z tego spotkania</Link>}<div className="actions">{sel.answer !== 'ask' && DownloadLink(`/events/${sel.id}/ics`, 'Do kalendarza')}<button className="btn danger" onClick={() => { setRm(sel); setSel(null) }}>{sel.answer === 'ask' ? 'Odmów' : 'Usuń'}</button><button className={'btn' + (sel.answer === 'ask' ? '' : ' primary')} onClick={() => { setAdd(sel); setWho(null); setSel(null) }}>{sel.answer === 'ask' ? 'Zmień termin' : 'Edytuj'}</button></div></Modal>}
    {rm && <Confirm title={rm.answer === 'ask' ? 'Odmówić spotkania?' : 'Usunąć spotkanie?'} text={`${rm.title}, ${dWeek(rm.date)}, ${rm.time}.${rm.client ? ' Podopieczny dostanie powiadomienie.' : ''}`} action={rm.answer === 'ask' ? 'Odmów' : rm.series ? 'Tylko to' : 'Usuń spotkanie'} onClose={() => setRm(null)} onYes={() => del(`/events/${rm.id}`).then(q.reload)} rest={rm.series && { action: 'To i kolejne', onYes: () => del(`/events/${rm.id}?rest=1`).then(q.reload) }} />}</>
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
  const q = useApi('/payments'), clients = useApi('/clients'), [add, setAdd] = useState(false), [open, setOpen] = useState(0), m = iso().slice(0, 7)
  return <><Head title="Płatności" about="Ewidencja wpłat od podopiecznych">{DownloadLink('/payments/export', <span><i className="extra">Pobierz </i>CSV</span>)}<button className="btn" disabled={!info.data} onClick={() => setPi(true)}>Dane do wpłat</button><button className="btn primary" onClick={() => setAdd(true)}><Icon n="plus" /> <span>Dodaj<i className="extra"> płatność</i></span></button></Head><Load q={q}>{(all) => { const sum = (f) => zl(all.filter(f).reduce((s, p) => s + p.amount, 0)), list = all.filter((p) => open ? p.paid : !p.paid)
    if (!open) list.sort((a, b) => a.due.localeCompare(b.due)) // zaległości na górze
    return <><dl className="kpis"><div><dt>Wpływy, {dMonth(iso())}</dt><dd className="num">{sum((p) => p.paid?.startsWith(m))}</dd></div><div><dt>Do zapłaty</dt><dd className="num">{sum((p) => !p.paid)}</dd></div><div><dt>W tym po terminie</dt><dd className="num">{sum((p) => !p.paid && p.due < iso())}</dd></div></dl>
      <div className="filters"><div className="seg" role="group" aria-label="Status">{['Nieopłacone', 'Opłacone'].map((l, k) => <button key={l} aria-pressed={open === k} onClick={() => setOpen(k)}>{l}</button>)}</div></div>{list.length ? <section className="panel"><PaymentRows list={list} reload={q.reload} showClient /></section> : <Empty title={open ? 'Brak opłaconych płatności' : 'Nikt nie zalega z płatnością'} />}</> }}</Load>
    {pi && <Modal title="Dane do wpłat" onClose={() => setPi(false)}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await run(() => put('/pay-info', b).then(info.reload), 'Zapisano')) setPi(false) }}><Field textarea rows={4} label="Numer konta, odbiorca, BLIK na telefon" name="text" defaultValue={info.data.text} maxLength={500} hint="Podopieczni zobaczą to przy nieopłaconych płatnościach." /><div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>}
    {add && <PaymentForm clients={clients.data || []} onDone={q.reload} onClose={() => setAdd(false)} />}</>
}
