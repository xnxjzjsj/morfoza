// Pulpit trenera: kolejka spraw, każda do załatwienia na miejscu, a obok to, co się dziś dzieje
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { store } from '../offline.js'
import { ago, dLong, dWeek, EFFORT, nf, plural, post, put, real, setsText, useApi } from '../lib.js'
import { Avatar, Empty, Field, Icon, IconBtn, Load, Modal, useAction, useTitle } from '../ui.jsx'
import { Hello } from '../look.jsx'
import { Phrases, PushNotice } from '../shared.jsx'
import { Answer } from './Calendar.jsx'

const ALERT = {
  idea: ['chat', 'Uwaga o aplikacji', () => 'przeczytaj w zakładce Konto'],  flag: ['alert', 'Zgłoszenie do sprawdzenia', (d) => `zgłasza: ${d}`], gone: ['user', 'Konto usunięte przez podopiecznego', (d) => dLong(d)],
  consent: ['alert', 'Wycofana zgoda na dane', (d) => `${dLong(d)}, usuń dane tej osoby`], ask: ['cal', 'Prosi o spotkanie', (d) => dWeek(d)], report: ['report', 'Raport czeka na odpowiedź', (d) => `wysłany: ${ago(d)}`], payment: ['money', 'Płatność po terminie', (d) => `termin: ${dLong(d)}`], late: ['alert', 'Brak raportu', (d) => `termin: ${dLong(d)}`],
  lead: ['user', 'Chce zacząć współpracę', (d) => `zgłoszenie: ${ago(d)}`],
  trained: ['lift', 'Trening do skomentowania', ([name, d]) => `${name}, ${ago(d)}`], low: ['moon', 'Dwa słabsze dni z rzędu', (d) => d.map((k) => ({ sleep: 'sen', energy: 'energia' })[k]).join(' i ') + ' poniżej 3 z 5'], goal: ['flag', 'Kończy się termin celu', ([t, d]) => `${t}, ${dLong(d)}`],
  task: ['check', 'Zadanie po terminie', (d) => `termin: ${dLong(d)}`],
  slow: ['lift', 'Trenuje rzadziej niż zwykle', ([n, was]) => `w 2 tygodnie: ${n}, wcześniej: ${was}`],
  skip: ['lift', 'Wczoraj bez treningu', (d) => `w planie: ${d}`], idle: ['lift', 'Nie trenuje od tygodnia', (d) => `ostatni trening: ${ago(d)}`], pain: ['alert', 'Bolało na treningu', (d) => d], hard: ['up', 'Dwa treningi na maksa z rzędu', (d) => `ostatni: ${ago(d)}`], plan: ['plus', 'Brak planu treningowego', () => 'przypisz szablon lub ułóż nowy'], old: ['cal', 'Plan bez zmian od 8 tygodni', (d) => `ostatnia zmiana: ${dLong(d)}`], invite: ['user', 'Konto czeka na aktywację', () => 'wyślij link z zaproszeniem'],
}
function Start({ d, user }) {
  const steps = [[d.templates, '/plany', 'Przygotuj pierwszy plan', 'Weź gotowy i zmień go po swojemu albo wklej własny z Excela.'], [d.clients, '/podopieczni?nowy', 'Dodaj podopiecznego', 'Dostaniesz link, przez który założy konto.'], [d.planned, '/podopieczni', 'Przypisz plan', 'W profilu osoby, w zakładce Trening.'], [user.recovery, '/konto', 'Utwórz kod odzyskiwania', 'Pozwoli wrócić na konto, gdy zapomnisz hasła.']]
  return <section className="panel start"><h2>Pierwsze kroki</h2><ol className="rows links">{steps.map(([ok, to, t, s], i) => <li key={t}><Link to={to} className={ok ? 'ok-step' : ''}><span className={'chip' + (ok ? ' k-report' : '')}>{ok ? <Icon n="check" size={18} /> : i + 1}</span><span><b>{t}{!!ok && <span className="sr"> (zrobione)</span>}</b><small>{s}</small></span><Icon n="right" size={16} /></Link></li>)}</ol></section>
}
// Sprawy, w których wystarczy napisać: gotowa treść do poprawienia, bez wychodzenia z pulpitu
const SAY = {
  pain: (d) => `Cześć! Widzę, że bolało przy: ${d}. Gdzie dokładnie i w którym momencie ruchu? Do czasu, aż to wyjaśnimy, nie rób tego ćwiczenia.`,
  low: () => 'Cześć! Widzę, że od dwóch dni masz słabszy sen albo mniej energii. Coś się dzieje? Jeśli trzeba, odejmę trochę z najbliższego treningu.',
  skip: (d) => `Cześć! Widzę, że wczorajszy trening (${d}) nie doszedł do skutku. Wszystko w porządku? Jeśli trzeba, przełożymy go na inny dzień.`,
  idle: () => 'Cześć! Od tygodnia nie widzę Twoich treningów. Co słychać? Daj znać, jeśli mam coś zmienić w planie.',
  slow: () => 'Cześć! Widzę, że ostatnio masz mniej czasu na treningi. Co słychać? Możemy na chwilę skrócić plan, żeby łatwiej było go utrzymać.',
  late: () => 'Cześć! Czekam na Twój raport. Wyślij go, gdy znajdziesz kilka minut.',
  hard: () => 'Cześć! Widzę, że dwa ostatnie treningi były bardzo ciężkie. Jak się czujesz? Mogę trochę odjąć.',
  task: (d) => `Cześć! Przypominam o zadaniu z terminem ${dLong(d)}. Dasz radę w tym tygodniu?`,
  payment: (d) => `Cześć! Przypominam o płatności z terminem ${dLong(d)}. Dane do wpłaty masz w zakładce Płatności.`,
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
  return rows.length > 0 && <section className="panel side wins"><h2>Powody do pochwały</h2><ul>{rows.slice(0, 5).map((x) => <li key={key(x)}><Link to={`/podopieczni/${x.clientId}`}><Avatar name={x.name} photo={x.photo} /><span><b>{x.name}</b><small className="tops"><Icon n="cup" size={14} /> {WIN[x.kind][0](x.detail)}</small></span></Link><button type="button" className="btn small" onClick={() => setAt(x)}>Pogratuluj</button><IconBtn n="x" label={`Ukryj: ${x.name}, ${WIN[x.kind][0](x.detail)}`} onClick={() => hide(x)} /></li>)}</ul>
    {at && <Write key={key(at)} a={at} lead={WIN[at.kind][0](at.detail)} start={WIN[at.kind][1](at.detail)} onSent={() => hide(at)} onClose={() => setAt(null)} />}</section>
}
function Write({ a, lead = `${ALERT[a.kind]?.[1]}, ${ALERT[a.kind]?.[2](a.detail)}`, start = SAY[a.kind]?.(a.detail), onSent, onClose }) {
  const [text, setText] = useState(start), [run, busy] = useAction()
  return <Modal title={`Napisz: ${a.name}`} onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await run(() => post(`/messages/${a.clientId}`, { text }), 'Wysłano')) onSent() }}><p className="muted">{lead}</p>
    <Field textarea rows={5} label="Wiadomość" value={text} required maxLength={4000} onChange={(e) => setText(e.target.value)} /><div className="between"><Phrases text={() => text} onPick={(x) => setText((o) => (o.trim() ? o.trimEnd() + ' ' : '') + x)} /><button className="btn primary" disabled={busy || !text.trim()}>Wyślij</button></div></form></Modal>
}

// --- Kolejka ---
const SORTS = [['', 'Wszystko'], ['train', 'Treningi', ['trained', 'pain', 'hard', 'low', 'skip', 'idle', 'slow', 'plan', 'old']], ['report', 'Raporty', ['report', 'late', 'goal', 'task']], ['rest', 'Sprawy']]
const sortOf = (a) => SORTS.find(([, , l]) => l?.includes(a.kind))?.[0] || 'rest', keyOf = (a) => `${a.clientId}-${a.kind}-${a.mark}`
// Tych spraw nie da się odłożyć ani odhaczyć: znikają dopiero po załatwieniu
const FIXED = ['consent', 'ask', 'flag', 'idea', 'gone', 'lead']
const GONE = { 0: '', 1: 'Wróci jutro', 3: 'Napisano, wróci za 3 dni', 30: 'Załatwione' }
function Queue({ list, hidden, sort, all, onMore }) {
  const [off, setOff] = useState({}), [say, setSay] = useState(null), [see, setSee] = useState(null), [run] = useAction()
  const put_ = (a, days) => run(() => put('/todo', { clientId: a.clientId, kind: a.kind, mark: a.mark, days }).then(() => setOff((o) => ({ ...o, [keyOf(a)]: days }))))
  const look = list.filter((a) => !sort || sortOf(a) === sort), shown = all ? look : look.slice(0, 6), toSee = list.filter((a) => ['trained', 'pain'].includes(a.kind) && !off[keyOf(a)])
  return <>{shown.length ? <ul className="queue">{shown.map((a) => { const [n, t, f] = ALERT[a.kind], gone = off[keyOf(a)], open = ['trained', 'pain'].includes(a.kind), text = <><span className={'chip k-' + a.kind}><Icon n={n} size={18} /></span><span><b>{a.name}</b><small><em>{t}</em> {f(a.detail)}</small></span></>
    if (gone) return <li key={keyOf(a)} className="gone"><span><Icon n={gone === 1 ? 'clock' : 'check'} size={16} /> {a.name}: {GONE[gone].toLowerCase()}</span><button type="button" className="link" onClick={() => put_(a, 0)}>Cofnij</button></li>
    return <li key={keyOf(a)}>{open ? <button type="button" className="qmain" onClick={() => setSee(a)}>{text}</button> : <Link className="qmain" to={a.tab.startsWith('/') ? a.tab : `/podopieczni/${a.clientId}/${a.tab}`}>{text}</Link>}
      {!FIXED.includes(a.kind) && <span className="qops">{SAY[a.kind] && <button type="button" className="btn small say" aria-label={`Napisz: ${a.name}, ${t.toLowerCase()}`} onClick={() => setSay(a)}><Icon n="chat" size={16} /> Napisz</button>}<span className="qpair"><button type="button" className="btn small later" aria-label={`Później: ${a.name}, ${t.toLowerCase()}`} title="Wróci jutro" onClick={() => put_(a, 1)}><Icon n="clock" size={16} /> <span>Później</span></button><button type="button" className="btn small yes" aria-label={`Gotowe: ${a.name}, ${t.toLowerCase()}`} title="Znika z listy" onClick={() => put_(a, 30)}><Icon n="check" size={16} /> <span>Gotowe</span></button></span></span>}</li> })}</ul>
    : <Empty title={sort ? 'Tu nic nie czeka' : 'Wszystko ogarnięte'}>{sort ? 'Zajrzyj do pozostałych spraw.' : 'Nikt teraz na Ciebie nie czeka.'}</Empty>}
    {look.length > shown.length && <button type="button" className="btn big-btn" onClick={onMore}>Pokaż wszystkie ({look.length})</button>}{hidden > 0 && <p className="muted center">Odłożone albo załatwione wcześniej: {hidden}</p>}
    {say && <Write key={keyOf(say)} a={say} onSent={() => { put_(say, 3); setSay(null) }} onClose={() => setSay(null)} />}
    {see && <Review key={keyOf(see)} a={see} at={toSee.findIndex((x) => keyOf(x) === keyOf(see)) + 1} of={toSee.length} onDone={(days) => { const k = toSee.findIndex((x) => keyOf(x) === keyOf(see)), next = toSee[k + 1] || toSee[k - 1]; if (days) put_(see, days); else setOff((o) => ({ ...o, [keyOf(see)]: 30 })); setSee(next || null) }} onClose={() => setSee(null)} />}</>
}
// Najlepsza seria względem poprzedniego takiego samego treningu
const best = (l) => real(l || []).reduce((a, s) => !a || s.w > a.w || (s.w === a.w && s.r > a.r) ? s : a, null)
function Diff({ now, was, u }) {
  const a = best(now), b = best(was); if (!a || !b) return null
  const kg = Math.round((a.w - b.w) * 100) / 100, r = a.r - b.r, n = kg || r
  return <span className={'diff' + (n > 0 ? ' up' : n < 0 ? ' down' : '')}>{n ? `${n > 0 ? '+' : '−'}${nf(Math.abs(n), 2)} ${kg ? 'kg' : u || 'powt.'}` : 'bez zmian'}</span>
}
function Review({ a, at, of, onDone, onClose }) {
  const q = useApi(`/workouts/${a.mark}`), [text, setText] = useState(''), [run, busy] = useAction(), body = useRef()
  useEffect(() => { body.current?.closest('dialog')?.scrollTo?.(0, 0) }, [])
  const send = async (e) => { e.preventDefault(); if (await run(() => put(`/workouts/${a.mark}/reply`, { reply: text }), 'Wysłano komentarz')) onDone(0) }
  return <Modal title={a.name} onClose={onClose}><div className="review" ref={body}><Load q={q}>{(w) => <><div className="between"><span><b>{w.day}</b><small className="muted block">{dWeek(w.date)}</small></span>{of > 1 && <span className="tag num">{at} z {of}</span>}</div>
    <dl className="facts">{[['Serie', w.items.reduce((s, i) => s + real(i.sets).length, 0)], w.minutes != null && ['Czas', `${w.minutes} min`], w.effort && ['Wysiłek', `${EFFORT[w.effort]}`], w.mood?.sleep > 0 && ['Sen', `${w.mood.sleep} z 5`], w.mood?.energy > 0 && ['Energia', `${w.mood.energy} z 5`]].filter(Boolean).map(([l, v]) => <div key={l}><dt>{l}</dt><dd><b className="num">{v}</b></dd></div>)}</dl>
    {w.pain?.length > 0 && <p className="hurt"><Icon n="alert" size={16} /> Bolało: {w.pain.join(', ')}</p>}{w.note && <p className="quote">{w.note}</p>}{w.records?.length > 0 && <p className="tops"><Icon n="cup" size={16} /> Rekord: {w.records.map((r) => `${r.name} ${nf(r.w, 2)} kg`).join(', ')}</p>}
    <ul className="rows moves">{w.items.map((i, k) => <li key={k}><span><b>{i.name}</b><small className="num">{setsText(i.sets, i.u)}</small>{i.note && <small>„{i.note}”</small>}</span><Diff now={i.sets} was={w.was?.items.find((x) => x.exerciseId === i.exerciseId)?.sets} u={i.u} /></li>)}</ul>{w.was && <p className="muted">Zmiana względem treningu z {dLong(w.was.date)}.</p>}
    <form className="form" onSubmit={send}><Field textarea rows={3} label="Komentarz dla podopiecznego" value={text} maxLength={2000} required onChange={(e) => setText(e.target.value)} /><div className="between"><Phrases text={() => text} onPick={(x) => setText((o) => (o.trim() ? o.trimEnd() + ' ' : '') + x)} /><Link className="link" to={`/podopieczni/${a.clientId}`}>Otwórz profil</Link></div>
      <div className="actions"><button type="button" className="btn" onClick={() => onDone(1)}><Icon n="clock" size={16} /> Później</button><button type="button" className="btn" onClick={() => onDone(30)}>Bez komentarza</button><button className="btn primary" disabled={busy || !text.trim()}>{of > 1 ? 'Wyślij i następny' : 'Wyślij'}</button></div></form></>}</Load></div></Modal>
}

const Row = ({ to, name, photo, children, aside }) => <li><Link to={to}><Avatar name={name} photo={photo} /><span><b>{name}</b>{children}</span></Link>{aside}</li>
export function Dashboard({ user, unread }) {
  const q = useApi('/dashboard'), [sort, setSort] = useState(''), [all, setAll] = useState(false), d = q.data, box = useRef(), n = d?.alerts.length || 0, last = (k) => nf(d.series[k].at(-1).value, 0)
  useTitle('')
  return <div className="dash"><Hello date={d?.today} name={user.name} photo={user.photo} count={n + (unread > 0 ? 1 : 0)} bell="Do zrobienia" onBell={() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{!d ? <>Dzień dobry, <em>{user.name.split(' ')[0]}.</em></> : n ? <>Na dziś masz <em>{plural(n, 'sprawę', 'sprawy', 'spraw')}.</em></> : <>Wszystko <em>ogarnięte.</em></>}</Hello>
    <Load q={q}>{(d) => <div className="board"><div className="col1">{!(d.clients && d.templates && d.planned) && <Start d={d} user={user} />}
      {unread > 0 && <Link className="notice plain" to="/wiadomosci"><Icon n="chat" /><span><b>Nowe wiadomości</b><small>Nieprzeczytane: {unread}</small></span><Icon n="right" /></Link>}
      {(d.clients > 0 || n > 0) && <section className="panel todo" ref={box}><div className="between"><h2>Do zrobienia</h2></div>{n > 0 && <div className="seg" role="group" aria-label="Rodzaj spraw">{SORTS.map(([k, l]) => { const c = k ? d.alerts.filter((a) => sortOf(a) === k).length : n; return (c > 0 || !k) && <button type="button" key={k} aria-pressed={sort === k} onClick={() => { setSort(k); setAll(false) }}>{l} <small className="num">{c}</small></button> })}</div>}
        <Queue list={d.alerts} hidden={d.hidden} sort={sort} all={all} onMore={() => setAll(true)} /></section>}
      {!user.recovery && d.clients > 0 && d.templates > 0 && <Link className="notice plain" to="/konto"><Icon n="alert" /><span><b>Utwórz kod odzyskiwania</b><small>Bez niego nie odzyskasz konta, jeśli zapomnisz hasła.</small></span><Icon n="right" /></Link>}<PushNotice user={user} /></div>
      {d.clients > 0 && <div className="col2"><section className="panel side"><div className="between"><h2>Ostatnie 7 dni</h2><Link to="/statystyki">Statystyki</Link></div><dl className="trio"><div><dt>Treningi</dt><dd className="num">{last('workouts')}</dd></div><div><dt>Raporty</dt><dd className="num">{last('reports')}</dd></div><div><dt>Wpływy w miesiącu</dt><dd className="num">{last('income')} zł</dd></div></dl></section>
        {d.events.length > 0 && <section className="panel side"><div className="between"><h2>Spotkania</h2><Link to="/kalendarz">Kalendarz</Link></div><ul className="meets">{d.events.slice(0, 4).map((e) => <li key={e.id}><b className="num time">{e.time}</b><span><b>{e.title}</b><small>{e.client ? e.client + ', ' : ''}{e.date === d.today ? 'dzisiaj' : dWeek(e.date)}</small><Answer e={e} /></span></li>)}</ul></section>}
        {d.wins.length > 0 && <Wins list={d.wins} />}
        {d.recent.length > 0 && <section className="panel side"><h2>Aktywność</h2><ul>{d.recent.map((w) => { const top = w.records.map((r) => `${r.name} ${nf(r.w, 2)} kg`).join(', '); return <Row key={w.id} to={`/podopieczni/${w.client_id}/trening#trening-${w.id}`} name={w.name} photo={w.photo} aside={top && <Link className="btn small" to={`/wiadomosci/${w.client_id}`} state={{ about: `Gratulacje, nowy rekord: ${top}!` }}>Pogratuluj</Link>}><small>{w.day}, {ago(w.date)}{w.effort && `, ${EFFORT[w.effort]}`}{!!w.answered && ', skomentowany'}</small>{top && <small className="tops"><Icon n="cup" size={14} /> Rekord: {top}</small>}{w.note && <small className="clip">„{w.note}”</small>}</Row> })}</ul></section>}</div>}</div>}</Load></div>
}
