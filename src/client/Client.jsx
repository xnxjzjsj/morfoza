import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { perWeek, dowText, upcoming, alike, setLoad, repText, setText, UNIT_HEAD, UNITS, addDays, ago, appBadge, daysIn, del, dLong, newId, nextDay, nextLoad, dWeek, iso, macros, marks, mealsOn, MEASURES, nf, plural, post, put, SCORES, SIDES, tabTop, toJpeg, useApi, weekGoal, weekOf, weighings, weekMean, zl } from '../lib.js'
import { Modal, Spark, useAsk, Consent, Empty, Field, formData, Head, Icon, Load, More, useAction, useToast } from '../ui.jsx'
import { Demo, Figure, figureOf, Thumb } from '../Figure.jsx'
import { copy, later, store, useQueue } from '../offline.js'
import { Intake } from './Intake.jsx'
import { AddExercise, EditWorkout, Effort, Plates, FoodNote, Guides, Week } from './Extra.jsx'
import { Account, DownloadLink, Chat, DietView, MealCheck, goalWay, KindPick, useKind, PrintBtn, Progress, PushNotice, ReportCard, WorkoutCard } from '../shared.jsx'

export default function Client({ user, setUser, onLogout }) {
  const q = useApi('/my/home', 0, HOME), unread = useApi('/unread', 15000), toast = useToast(), { reload } = q
  const queue = useQueue(user.id, useCallback((n) => { toast(n > 1 ? 'Wysłano zaległe treningi' : 'Wysłano zaległy trening'); reload() }, [reload]))
  // Po powrocie do aplikacji dane odświeżają się same: trener mógł w tym czasie zmienić plan
  useEffect(() => { const f = () => document.hidden || reload(); document.addEventListener('visibilitychange', f); window.addEventListener('online', f); return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('online', f) } }, [reload])
  // Niewysłane treningi widać w historii razem z resztą
  const data = useMemo(() => q.data && { ...q.data, plan: q.data.plan && { ...q.data.plan, varies: q.data.plan.data.days.some((x) => x.items.some((i) => i.weeks)), data: { ...q.data.plan.data, days: daysIn(q.data.plan.data.days, weekOf(q.data.plan.since)) } }, workouts: [...queue.list.map(({ body, error }) => ({ ...body, id: body.uid, waiting: true, error, items: body.items.map((i) => ({ ...i, sets: i.sets.map((s) => ({ w: Number(s.w) || 0, r: Number(s.r) || 0 })) })) })).reverse(), ...q.data.workouts] }, [q.data, queue.list])
  const { pathname } = useLocation()
  useEffect(() => { if (unread.data) appBadge(unread.data.n) }, [unread.data?.n])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const wrap = (render) => <Load q={{ ...q, data }}>{render}</Load>
  const draftKey = `morfoza-trening-${user.id}`
  return <div className={pathname === '/' ? 'capp home' : 'capp'}>
    <header className="ctop"><Link to="/" className="brand"><img src="/logo.svg" alt="" width="28" height="28" />Morfoza</Link><Link to="/konto" className="iconbtn" aria-label="Konto"><Icon n="user" /></Link></header>
    <main className="cmain">{(q.offline || queue.list.length > 0) && <p className="offline" role="status">{q.offline ? 'Brak połączenia. Widzisz ostatnio zapisane dane.' : 'Trening czeka na wysłanie.'}</p>}{data && !pathname.startsWith('/trening/') && <Ongoing d={data} draftKey={draftKey} at={pathname} />}<Routes>
      <Route index element={wrap((d) => <Today d={d} user={user} reload={q.reload} draftKey={draftKey} />)} />
      <Route path="trening" element={wrap((d) => <Training d={d} draftKey={draftKey} reload={q.reload} drop={queue.drop} />)} />
      <Route path="trening/:day" element={wrap((d) => <Session d={d} reload={q.reload} draftKey={draftKey} queue={queue} />)} />
      <Route path="dieta" element={wrap((d) => <><DietPage d={d} reload={q.reload} /><Soon x={d.nextDiet} what="Następna dieta" /></>)} />
      <Route path="postepy" element={wrap((d) => <><Head title="Postępy"><Link className="btn primary" to="/raport">Wyślij raport</Link></Head><div className="stack"><Week d={d} /><Progress {...d} name={user.name} path="/my/measures" reload={reload} /></div>{d.reports.length > 0 && <h2 className="sec">Raporty</h2>}<More list={d.reports} first={4} className="stack">{(r, i) => <ReportCard key={r.id} r={r} prev={d.reports[i + 1]}>{!r.reply && <Remove title="Usunąć ten raport razem ze zdjęciami?" action="Usuń raport" path={`/my/reports/${r.id}`} reload={q.reload} />}</ReportCard>}</More></>)} />
      <Route path="raport" element={wrap((d) => <ReportForm d={d} reload={q.reload} draftKey={`morfoza-raport-${user.id}`} />)} />
      <Route path="ankieta" element={wrap((d) => <Intake d={d} user={user} reload={q.reload} />)} />
      <Route path="czat" element={<><Head title={user.trainer} sub="Twój trener" /><Chat clientId={user.id} onRead={unread.reload} /></>} />
      <Route path="materialy" element={<Guides />} />
      <Route path="konto" element={<><Account user={user} setUser={setUser} onLogout={onLogout} foot={data && <Privacy d={data} user={user} reload={q.reload} />}>{wrap((d) => <Payments list={d.payments} info={d.payInfo} />)}</Account></>} />
      <Route path="*" element={<Empty title="Nie ma takiej strony"><Link to="/">Wróć na start</Link></Empty>} />
    </Routes></main>
    <nav className="cnav" aria-label="Główna" onClick={tabTop}>{[['/', 'home', 'Dziś'], ['/trening', 'lift', 'Trening'], ['/dieta', 'food', 'Dieta'], ['/postepy', 'chart', 'Postępy'], ['/czat', 'chat', 'Czat']].map(([to, n, l]) =>
      <NavLink key={to} to={to} end={to === '/'}><span className="ni"><Icon n={n} size={22} />{to === '/czat' && unread.data?.n > 0 && <b className="badge">{unread.data.n}</b>}</span>{l}</NavLink>)}</nav>
  </div>
}

function Remove({ title, action, path, reload, children }) {
  const ask = useAsk(), [run, busy] = useAction()
  return <div className="actions">{children}<button className="btn small" disabled={busy} onClick={async () => { if (await ask(title, action)) run(() => del(path).then(reload), 'Usunięto') }}>{action}</button></div>
}
// Osoby, które dołączyły przed wprowadzeniem zgód, potwierdzają ją tutaj
function Privacy({ d, user, reload }) {
  const ask = useAsk(), [run, busy] = useAction(), set = (given, ok) => run(() => put('/my/consent', { given }).then(reload), ok)
  return <>{d.consent && <Link className="notice plain" to="/ankieta"><Icon n="edit" /><span><b>Ankieta startowa</b><small>{d.intake ? `Ostatnia zmiana: ${dLong(d.intake.date)}` : 'Jeszcze niewypełniona'}</small></span><Icon n="right" /></Link>}<section className="panel" id="zgoda"><h2>Zgoda i dane osobowe</h2>{d.consent ? <><p className="muted">Zgoda z dnia {dLong(d.consent.slice(0, 10))}.</p><details><summary>Informacja o danych osobowych</summary><p className="pre">{d.privacy}</p></details>
    <div className="actions start gap"><button className="btn" disabled={busy} onClick={async () => { if (await ask('Wycofać zgodę? Trener dostanie prośbę o usunięcie danych, a Ty nie dodasz nowych treningów ani raportów.', 'Wycofaj zgodę')) set(false, 'Zgoda wycofana') }}>Wycofaj zgodę</button></div></>
    : <form className="form" onSubmit={(e) => { e.preventDefault(); set(true, 'Dziękujemy, zgoda zapisana') }}>{d.consentOff && <p className="muted">Zgoda wycofana {dLong(d.consentOff.slice(0, 10))}. Trener dostał prośbę o usunięcie danych.</p>}<Consent text={d.privacy} trainer={user.trainer} /><div className="actions start"><button className="btn primary" disabled={busy}>Wyrażam zgodę</button></div></form>}</section></>
}
const Payments = ({ list, info }) => { const [run] = useAction(); return list.length > 0 && <section className="panel"><h2>Płatności</h2>{info && list.some((p) => !p.paid) && <div className="payinfo"><small>Dane do wpłaty</small><p className="pre">{info}</p><button className="btn small" onClick={() => run(() => navigator.clipboard.writeText(info), 'Skopiowano')}><Icon n="copy" size={16} /> Kopiuj</button></div>}<ul className="rows">{list.map((p) => <li key={p.id}><span><b>{p.title}</b><small>{p.paid ? `opłacono ${dLong(p.paid)}` : `termin ${dLong(p.due)}`}</small></span><b className="num">{zl(p.amount)}</b></li>)}</ul></section> }
const saveDraft = store.set
const loadDraft = store.get
// Na telefonie wystarczy to, czego potrzeba bez internetu
const LIB = { get: () => copy.get('cwiczenia'), set: (d) => copy.set('cwiczenia', d) }
const HOME = { get: () => copy.get('start'), set: (d) => copy.set('start', { ...d, workouts: d.workouts.slice(0, 60), reports: d.reports.slice(0, 12) }) }

// Trening zaczęty na starej wersji planu można dokończyć: szkic pamięta swoje ćwiczenia
const resumable = (dr, d) => !!dr && (!!dr.items?.length || !!dr.own || (dr.planId === d.plan?.id && dr.updated === d.plan.updated))
function Today({ d, user, reload, draftKey }) {
  const today = iso(), done = d.workouts.find((w) => w.date === today), draft = loadDraft(draftKey)
  const has = d.plan?.data.days.some((x) => x.items.length), k = has ? nextDay(d.plan.data.days, d.workouts) : 0, day = has ? d.plan.data.days[k] : null, fix = has && upcoming(d.plan.data.days, d.workouts)
  const [kind, setKind] = useKind(d), week = weekGoal(d.workouts, d.weekly || perWeek(d.plan?.data.days)), kgs = weighings(d), kg = kgs.slice(-14).map((p) => p.value), way = goalWay(kgs, d.goal_kg)
  const due = d.payments.filter((p) => !p.paid && p.due <= addDays(today, 3))
  return <><Head title={`Cześć, ${user.name.split(' ')[0]}`} sub={dWeek(today)} />
    <div className="stack">
      {resumable(draft, d) ? <section className="hero"><small>Trening w toku</small><h2>{draft.name}</h2><Link className="btn accent big-btn" to="/trening/w-toku">Wróć do treningu</Link></section>
        : done ? <section className="hero"><small>Na dziś zrobione</small><h2>{done.day}</h2><p>{plural(done.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} za Tobą. Teraz regeneracja.</p></section>
        : day?.items.length ? <section className="hero"><small>{!fix ? 'Następny trening' : fix.date === today ? 'Trening na dziś' : `Następny trening: ${fix.date === addDays(today, 1) ? 'jutro' : dWeek(fix.date)}`}</small><h2>{day.name}</h2><p>{day.items.slice(0, 3).map((i) => i.name).join(', ')}{day.items.length > 3 && ` i ${day.items.length - 3} więcej`}</p><Link className="btn accent big-btn" to={`/trening/${k}`}>Zacznij trening</Link></section>
        : <Empty title="Plan treningowy jest w przygotowaniu">Trener udostępni go tutaj.</Empty>}
      {d.privacy && !d.consent && <Link className="notice" to="/konto"><Icon n="alert" /><span><b>{d.consentOff ? 'Zgoda na dane jest wycofana' : 'Potwierdź zgodę na dane o zdrowiu'}</b><small>{d.consentOff ? 'Nie dodasz nowych treningów ani raportów.' : 'Trener potrzebuje jej, żeby prowadzić Twój plan.'}</small></span><Icon n="right" /></Link>}
      {d.consent && !d.intake && d.workouts.length < 5 && <Link className="notice push" to="/ankieta"><Icon n="edit" /><span><b>Wypełnij ankietę startową</b><small>Zajmie około 2 minut. Trener ułoży na jej podstawie Twój plan.</small></span><Icon n="right" /></Link>}
      <PushNotice user={user} />
      {d.nextReport <= today && <Link className="notice" to="/raport"><Icon n="report" /><span><b>Czas na raport</b><small>{d.nextReport === today ? 'Termin mija dzisiaj' : `Termin minął ${ago(d.nextReport)}`}</small></span><Icon n="right" /></Link>}
      {due.map((p) => <Link key={p.id} className="notice" to="/konto"><Icon n="money" /><span><b>{p.title}: {zl(p.amount)}</b><small>Termin: {dLong(p.due)}</small></span><Icon n="right" /></Link>)}
      {(week.goal > 0 || week.done > 0 || kg.length > 0) && <div className="duo">
        <Link className="stat t-p" to="/trening"><span className="stat-title">Treningi</span><small>w tym tygodniu</small><b className="num">{week.done}{week.goal > 0 && <i> z {week.goal}</i>}</b>{week.goal > 0 && <span className="goalbar" aria-hidden="true">{Array.from({ length: week.goal }, (_, i) => <i key={i} className={i < week.done ? 'on' : ''} />)}</span>}{week.row > 1 && <small className="row-ok">Cel wykonany {week.row} tyg. z rzędu</small>}</Link>
        {kg.length > 0 && <Link className="stat t-p" to="/postepy"><span className="stat-title">Waga</span><small>{ago(kgs.at(-1).date)}</small><b className="num">{nf(kg.at(-1))}<i> kg</i></b><Spark values={kg} />{way && <small className={way.done ? 'row-ok' : ''}>{way.done ? 'Cel osiągnięty' : `Do celu: ${nf(way.left)} kg`}</small>}</Link>}</div>}
      {d.reports[0]?.date !== today && <Weigh key={d.weights?.find((w) => w.date === today)?.value} pts={kgs} now={d.weights?.find((w) => w.date === today)?.value} date={today} reload={reload} />}
      {[1, 2].includes(new Date().getDay()) && <Week d={d} />}
      {d.habits.length > 0 && <section className="panel"><h2>Nawyki</h2>{d.habits.map((h) => <Habit key={h.id} h={h} date={today} reload={reload} />)}</section>}
      {d.diet && <section className="panel"><div className="between"><h2>Posiłki</h2><Link to="/dieta">Cała dieta</Link></div>{d.diet.data.rest && <KindPick kind={kind} onPick={setKind} />}<ul className="meals">{mealsOn(d.diet.data, kind).map((m) => <li key={m.k}><label><MealCheck diet={d.diet} meals={d.meals} k={m.k} kind={kind} reload={reload} /><span>{m.name}</span></label><span className="muted num">{nf(macros(m.items).kcal, 0)} kcal</span></li>)}</ul></section>}
      <Meetings list={d.events} reload={reload} />
      {d.materials > 0 && <Link className="notice plain" to="/materialy"><Icon n="book" /><span><b>Materiały od trenera</b><small>{plural(d.materials, 'poradnik albo link', 'poradniki i linki', 'poradników i linków')}</small></span><Icon n="right" /></Link>}
      <p className="end">To wszystko na dziś</p>
    </div></>
}
function Meetings({ list, reload }) {
  const [add, setAdd] = useState(false), [run, busy] = useAction()
  const send = async (e) => { const b = formData(e); if (await run(() => post('/my/events', b), 'Wysłano propozycję')) { setAdd(false); reload() } }
  return <section className="panel meet"><div className="between"><h2>Spotkania</h2><button className="btn small" onClick={() => setAdd(true)}>Zaproponuj termin</button></div>
    {list.length > 0 && <ul className="rows">{list.map((e) => <li key={e.id}><span><b>{e.title}</b><small>{dWeek(e.date)}, {e.minutes} min</small>{e.answer === 'ask' ? <small>Czeka na odpowiedź trenera</small> : DownloadLink(`/events/${e.id}/ics`, 'Dodaj do kalendarza', 'cal')}</span><b className="num">{e.time}</b>{e.answer === 'ask' ? <button className="btn small" disabled={busy} onClick={() => run(() => del(`/my/events/${e.id}`).then(reload), 'Wycofano propozycję')}>Wycofaj</button> : <Going e={e} reload={reload} />}</li>)}</ul>}
    {add && <Modal title="Zaproponuj termin" onClose={() => setAdd(false)}><form className="form" onSubmit={send}><Field label="Czego dotyczy" name="title" defaultValue="Konsultacja" required maxLength={120} />
      <div className="grid2"><Field label="Data" name="date" type="date" min={addDays(iso(), 1)} max={addDays(iso(), 90)} defaultValue={addDays(iso(), 1)} required /><Field label="Godzina" name="time" type="time" defaultValue="17:00" required /><Field label="Czas trwania" suffix="min" name="minutes" type="number" inputMode="numeric" min="5" max="1440" defaultValue="30" required /></div>
      <div className="actions"><button className="btn primary" disabled={busy}>Wyślij trenerowi</button></div></form></Modal>}</section>
}
// Druga próba tego samego przycisku cofa odpowiedź
function Going({ e, reload }) {
  const [run, busy] = useAction()
  return <span className="seg going" role="group" aria-label={`Odpowiedź: ${e.title}, ${dWeek(e.date)}`}>{[['yes', 'Będę', 'Potwierdzono'], ['no', 'Nie mogę', 'Zapisano, trener to zobaczy']].map(([k, l, ok]) => <button key={k} type="button" disabled={busy} aria-pressed={e.answer === k} onClick={() => run(() => put(`/my/events/${e.id}`, { answer: e.answer === k ? '' : k }).then(reload), e.answer === k ? 'Cofnięto odpowiedź' : ok)}>{l}</button>)}</span>
}
function Weigh({ pts, now, date, reload }) {
  const [run, busy] = useAction(), mean = weekMean(pts)
  return <form className="panel weigh" onSubmit={(e) => { const b = formData(e); document.activeElement?.blur(); run(() => put('/my/weight', { date, value: b.value }).then(reload), b.value ? 'Zapisano wagę' : 'Usunięto pomiar') }}>
    <span><b>Waga dzisiaj</b><small>{mean?.n > 1 ? `średnia z 7 dni: ${nf(mean.value)} kg` : 'Najlepiej rano, przed śniadaniem'}</small></span><input name="value" type="number" min="20" max="400" step="0.1" inputMode="decimal" aria-label="Waga dzisiaj, kg" placeholder="kg" defaultValue={now} required={now === undefined} /><button className="btn" disabled={busy}>Zapisz</button></form>
}
// Dźwięk końca przerwy. Przeglądarka pozwala go odtworzyć dopiero po dotknięciu ekranu, stąd przygotowanie przy odhaczaniu serii.
let audio
const wakeAudio = () => { try { audio ||= new AudioContext(); audio.resume() } catch { /* bez dźwięku */ } }
function beep() {
  if (audio?.state !== 'running') return
  for (const at of [0, 0.25, 0.5]) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.frequency.value = at === 0.5 ? 1175 : 880; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.2) }
}
// Trening w toku widać na każdym ekranie: jedno dotknięcie wraca do ćwiczenia, a przerwa odlicza się dalej
const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
function Ongoing({ d, draftKey, at }) {
  const toast = useToast(), draft = useMemo(() => { const x = loadDraft(draftKey); return resumable(x, d) && x.rows && Date.now() - x.start < 6 * 36e5 ? x : null }, [at])
  const [rest, setRest] = useState(null), [, tick] = useState(0), left = rest ? Math.ceil((rest - Date.now()) / 1000) : 0
  useEffect(() => setRest(draft?.rest > Date.now() ? draft.rest : null), [draft])
  useEffect(() => { if (!rest) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [rest])
  useEffect(() => { if (rest && left <= 0) { setRest(null); navigator.vibrate?.(300); if (!store.get('morfoza-cisza')) beep(); toast('Koniec przerwy, następna seria') } }, [left, rest])
  if (!draft || (['/', '/trening'].includes(at) && !rest)) return null
  const all = draft.rows.flat()
  return <Link className="ongoing" to="/trening/w-toku"><Icon n="lift" size={18} /><span><b>{draft.name}</b> <span className="muted">{all.filter((x) => x.done).length} z {all.length} serii</span></span>{rest && left > 0 ? <b className="num" role="timer" aria-label="Przerwa">{clock(left)}</b> : <span className="up">Wróć</span>}<Icon n="right" size={16} /></Link>
}
function Swap({ item, lib, used, onPick, onClose }) {
  const cur = lib.find((x) => x.id === item.exerciseId), same = (x) => x.equipment === cur?.equipment, list = lib.filter((x) => x.muscle === cur?.muscle && !used.includes(x.id)).sort((a, b) => same(b) - same(a))
  return <Modal title={`Zamień: ${item.name}`} onClose={onClose}><p className="muted">Tylko w tym treningu. Trener zobaczy zamianę w historii.</p>{list.length ? <ul className="hits">{list.map((x) => <li key={x.id}><button type="button" onClick={() => onPick(x)}><Thumb x={x} /><b>{x.name}</b><small>{x.equipment}</small></button></li>)}</ul> : <Empty title="Nie ma zamiennika na tę partię">Napisz do trenera, co możesz zrobić zamiast tego.</Empty>}</Modal>
}
function Habit({ h, date, reload }) {
  const v = h.logs[date] ?? 0, [val, setVal] = useState(v), [run] = useAction()
  useEffect(() => setVal(v), [v])
  const step = h.target >= 1000 ? 1000 : h.target >= 100 ? 50 : h.target >= 10 ? 5 : h.target > 1 ? 0.5 : 1
  const save = async (n) => { const x = Math.max(0, Math.round(n * 100) / 100); setVal(x); if (x !== v && !await run(() => put(`/my/habits/${h.id}`, { date, value: x }))) setVal(v); reload() }
  return <div className="habit"><div className="between"><span><b>{h.name}</b>{v >= h.target && <span className="ok"><Icon n="check" size={16} /> cel</span>} <small className="muted">{nf(v, 2)} z {nf(h.target, 2)} {h.unit}</small></span>
    <span className="stepper"><button type="button" aria-label={`${h.name}: mniej`} onClick={() => save(Number(val) - step)}>−</button><input aria-label={h.name} type="number" min="0" step="any" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => save(Number(val) || 0)} /><button type="button" aria-label={`${h.name}: więcej`} onClick={() => save(Number(val) + step)}>+</button></span></div>
    <div className="meter"><i style={{ width: Math.min(100, v / h.target * 100) + '%' }} /></div></div>
}

function DietPage({ d, reload }) {
  const [kind, setKind] = useKind(d)
  return d.diet ? <><Head title="Dieta"><PrintBtn doc={d.diet} /></Head><DietView diet={d.diet} meals={d.meals} kind={kind} setKind={setKind} week={d.weekly || perWeek(d.plan?.data.days) || 3} reload={reload} /><div className="stack after"><FoodNote food={d.food} reload={reload} /></div></> : <><Head title="Dieta" /><Empty title="Nie masz jeszcze jadłospisu">Pojawi się tutaj, gdy trener go przygotuje.</Empty><FoodNote food={d.food} reload={reload} /></>
}
const Soon = ({ x, what }) => x && <p className="notice plain soon"><Icon n="cal" /><span><b>{what}: {x.name}</b><small>Start: {dWeek(x.starts)}</small></span></p>
function Training({ d, draftKey, reload, drop }) {
  const draft = loadDraft(draftKey), days = d.plan?.data.days || [], ask = useAsk(), [edit, setEdit] = useState(null), [demo, setDemo] = useState(null), lib = useApi('/exercises', 0, LIB)
  const about = (i) => ({ name: i.name, ...lib.data?.find((x) => x.id === i.exerciseId) })
  return <><Head title="Trening" sub={d.plan && d.plan.name + (d.plan.since ? `, ${weekOf(d.plan.since)}. tydzień` : '')}>{days.length > 0 && <PrintBtn doc={d.plan.varies ? { ...d.plan, name: `${d.plan.name}, ${weekOf(d.plan.since) || 1}. tydzień` } : d.plan} plan />}</Head>{!days.length ? <Empty title="Nie masz jeszcze planu">Pojawi się tutaj, gdy trener go przygotuje.</Empty> : <div className="stack">
    {d.plan.data.note && <p className="quote">{d.plan.data.note}</p>}
    {days.map((x, k) => <section className="panel" key={k}><div className="between"><h2>{x.name}{dowText(x) && <small className="dows">{dowText(x)}</small>}</h2>{x.items.length > 0 ? <Link className={'btn' + (k === nextDay(d.plan.data.days, d.workouts) ? ' primary' : '')} to={`/trening/${k}`}>{draft?.day === k && draft.planId === d.plan.id ? 'Wróć' : 'Zacznij'}</Link> : <span className="muted">Jeszcze bez ćwiczeń</span>}</div>
      <ul className="ingredients">{x.items.map((i, j) => <li key={j}><button type="button" className="exrow" aria-label={`Pokaż ruch: ${i.name}`} onClick={() => setDemo(about(i))}><Thumb x={about(i)} /><span><span className="exno num">{marks(x.items)[j]}</span><span className="exname">{i.name}</span></span></button><b>{i.sets} × {repText(i.reps, i.u)}</b></li>)}</ul></section>)}</div>}
    {demo && <Demo x={demo} onClose={() => setDemo(null)} />}
    <Soon x={d.nextPlan} what="Następny plan" />
    <Link className="notice plain own" to="/trening/wlasny"><Icon n="plus" /><span><b>Trening spoza planu</b><small>Siłownia, bieganie albo cokolwiek innego</small></span><Icon n="right" /></Link>
    {edit && <EditWorkout w={edit} reload={reload} onClose={() => setEdit(null)} />}
    {d.workouts.length > 0 && <><h2 className="sec">Historia</h2><More list={d.workouts}>{(w) => <WorkoutCard key={w.id} w={w}>{w.waiting ? <>{w.error && <p className="err">Serwer nie przyjął treningu: {w.error}</p>}<div className="actions"><button className="btn small" onClick={async () => { if (await ask('Usunąć ten trening? Nie został jeszcze wysłany.', 'Usuń trening')) drop(w.id) }}>Usuń trening</button></div></> : <Remove title="Usunąć ten trening z historii?" action="Usuń trening" path={`/my/workouts/${w.id}`} reload={reload}><button className="btn small" onClick={() => setEdit(w)}>Popraw</button></Remove>}</WorkoutCard>}</More></>}</>
}

function Session(p) { const { day } = useParams(); return <SessionStart key={day} at={day} {...p} /> }
function SessionStart({ at, d, reload, draftKey, queue }) {
  const k = Number(at), fresh = () => at === 'wlasny' ? { uid: newId(), own: true, name: 'Trening własny', items: [], start: Date.now(), note: '', rows: [] } : begin(d, k)
  // Zestaw ćwiczeń ustala się raz, na wejściu: odświeżenie planu w tle nie może ruszyć trwającego treningu
  const [start, setStart] = useState(() => {
    const dr = loadDraft(draftKey), has = resumable(dr, d)
    if (has && (at === 'w-toku' || (dr.own && at === 'wlasny') || (dr.planId === d.plan?.id && dr.day === k))) return { uid: newId(), items: d.plan?.data.days[dr.day]?.items, ...dr }
    return has ? { other: dr.name } : fresh()
  })
  if (!start) return <Empty title="Ten trening nie ma ćwiczeń"><Link to="/trening">Wróć do planu</Link></Empty>
  if (start.other) return <section className="panel"><h1>Masz niedokończony trening</h1><p className="muted">{start.other} czeka z wpisanymi seriami. Dokończ go albo porzuć, zanim zaczniesz następny.</p><div className="actions gap"><button className="btn" onClick={() => { saveDraft(draftKey, null); setStart(fresh()) }}>Porzuć i zacznij nowy</button><Link className="btn primary" to="/trening/w-toku">Wróć do niego</Link></div></section>
  return <SessionForm {...{ d, reload, draftKey, queue, start }} />
}
const lastSets = (d, id) => { for (const w of d.workouts) { const i = w.items.find((x) => x.exerciseId === id); if (i) return i.sets } return [] }
// Ostatnie wyniki w jednym ćwiczeniu, żeby w trakcie serii nie szukać ich w historii treningów
function Past({ d, item, onClose }) {
  const list = d.workouts.flatMap((w) => w.items.filter((i) => i.exerciseId === item.exerciseId).map((i) => ({ date: w.date, ...i }))).slice(0, 10)
  return <Modal title={item.name} onClose={onClose}>{list.length ? <ul className="rows">{list.map((x, i) => <li key={i}><span><b>{dLong(x.date)}</b><small>{x.sets.map((s) => setText(s, x.u)).join(', ')}</small>{x.note && <small>Notatka: {x.note}</small>}</span></li>)}</ul> : <Empty title="To będzie pierwszy raz">Po treningu zobaczysz tu swoje wyniki.</Empty>}</Modal>
}
const lastNote = (d, id) => { for (const w of d.workouts) { const i = w.items.find((x) => x.exerciseId === id); if (i) return i.note } }
function begin(d, k) {
  const day = d.plan?.data.days[k]
  return day?.items.length ? { uid: newId(), planId: d.plan.id, updated: d.plan.updated, day: k, name: day.name, items: day.items, start: Date.now(), note: '',
    rows: day.items.map((i) => { const p = lastSets(d, i.exerciseId); return Array.from({ length: i.sets }, (_, n) => ({ w: String((p[n] || p.at(-1))?.w || ''), r: '', done: false })) }) } : null
}
const ticked = (x) => x.done
function SessionForm({ d, reload, draftKey, queue, start }) {
  const ask = useAsk(), lib = useApi('/exercises', 0, LIB), nav = useNavigate(), toast = useToast(), [run, busy] = useAction()
  const [s, setS] = useState(start), items = s.items
  const [rest, setRest] = useState(() => start.rest > Date.now() ? start.rest : null), [work, setWork] = useState(null), [, tick] = useState(0), [sum, setSum] = useState(null), [swap, setSwap] = useState(null), [past, setPast] = useState(null), [bar, setBar] = useState(null), [more, setMore] = useState(false), [quiet, setQuiet] = useState(() => !!store.get('morfoza-cisza'))
  const change = (x) => { const p = lastSets(d, x.id); setS((o) => ({ ...o, items: o.items.map((i, a) => a === swap ? { ...i, exerciseId: x.id, name: x.name, u: x.unit, note: '', was: i.was || i.name } : i), rows: o.rows.map((r, a) => a === swap ? r.map((y, n) => y.done ? y : { ...y, w: String((p[n] || p.at(-1))?.w || '') }) : r) })); setSwap(null) }
  const append = (x) => { const p = lastSets(d, x.id), cardio = x.muscle === 'Cardio', sets = p.length || (cardio ? 1 : 3); setMore(false)
    setS((o) => ({ ...o, items: [...o.items, { exerciseId: x.id, name: x.name, u: x.unit, sets, reps: p.length ? String(Math.min(...p.map((y) => y.r)) || 1) : cardio ? '20' : x.unit ? '30' : '10', rir: '', rest: cardio ? 0 : 90, note: '', extra: true }], at: groups.length, rows: [...o.rows, Array.from({ length: sets }, (_, n) => ({ w: String(p[n]?.w || ''), r: '', done: false }))] })) }
  const drop = (i) => setS((o) => ({ ...o, items: o.items.filter((_, a) => a !== i), rows: o.rows.filter((_, a) => a !== i), notes: Object.fromEntries(Object.entries(o.notes || {}).filter(([a]) => Number(a) !== i).map(([a, x]) => [a > i ? a - 1 : a, x])) }))
  // Ekran nie gaśnie między seriami (tam, gdzie przeglądarka to potrafi)
  useEffect(() => {
    let lock, gone = false
    const on = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (gone) l.release(); else lock = l }).catch(() => {}) }
    on(); document.addEventListener('visibilitychange', on)
    return () => { gone = true; document.removeEventListener('visibilitychange', on); lock?.release().catch(() => {}) }
  }, [])
  const notes = s.notes || {}, setNote = (i, x) => setS((o) => ({ ...o, notes: { ...o.notes, [i]: x } }))
  const touched = s.note || s.effort || Object.values(notes).some(Boolean) || s.items.some((i) => i.was || i.extra) || s.rows.some((r) => r.some((x) => x.done || x.r))
  useEffect(() => { if (touched && !sum) saveDraft(draftKey, { ...s, rest }) }, [s, rest])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  // Seria na czas: 5 sekund na ustawienie się, potem odliczanie; na koniec sygnał, odhaczenie i przerwa
  const wleft = work ? Math.ceil((work.end - Date.now()) / 1000) : 0
  const workDone = (r) => { const it = items[work.i]; set(work.i, work.n, { done: true, r: String(r) }); setWork(null); if (it.rest && !(it.ss && items[work.i + 1])) setRest(Date.now() + it.rest * 1000) }
  useEffect(() => { if (work && wleft <= 0) { navigator.vibrate?.(300); if (!quiet) beep(); workDone(work.sec) } }, [wleft, work])
  const left = rest ? Math.ceil((rest - Date.now()) / 1000) : 0
  useEffect(() => { if (rest && left <= 0) { setRest(null); navigator.vibrate?.(300); if (!quiet) beep(); toast('Koniec przerwy, następna seria') } }, [left, rest])
  // Po kolei: jedno ćwiczenie (albo cała superseria) na ekranie, na końcu podsumowanie. Miejsce zapamiętuje szkic.
  const [step, setStep] = useState(() => !store.get('morfoza-widok')), top = useRef(), moved = useRef(false)
  const groups = []; items.forEach((it, i) => { if (i && items[i - 1].ss) groups.at(-1).push(i); else groups.push([i]) })
  const at = Math.min(s.at || 0, groups.length), last = at === groups.length, go = (n) => { moved.current = true; setS((o) => ({ ...o, at: n })) }
  const full = (g) => g.every((i) => s.rows[i].every(ticked)), named = (g) => g.map((i) => items[i].name).join(' + ')
  useEffect(() => { if (moved.current) { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }) } moved.current = false }, [at])
  const set = (i, n, p) => setS((o) => ({ ...o, rows: o.rows.map((r, a) => a !== i ? r : r.map((x, b) => b === n ? { ...x, ...p } : x)) }))
  const count = s.rows.flat().filter((x) => x.done).length, total = s.rows.flat().length, mins = Math.max(0, Math.round((Date.now() - s.start) / 60000))
  const leave = async () => { await reload(); nav('/') }
  const finish = async () => {
    const body = { date: iso(new Date(s.start)), uid: s.uid, day: s.name.trim() || 'Trening własny', note: s.note, effort: s.effort, minutes: Math.min(mins, 1440), items: items.map((i, a) => ({ exerciseId: i.exerciseId, name: i.name, was: i.was, note: notes[a], sets: s.rows[a].filter((x) => x.done).map(({ w, r }) => ({ w, r })) })) }
    // Bez zasięgu trening zostaje w telefonie i wysyła się sam; dopiero gdy i to zawiedzie, zostawiamy szkic
    const r = await run(() => post('/my/workouts', body, { timeout: 20e3 }).catch((e) => { if (e.status !== 401 && later(e) && queue.add(body)) return { records: [], waiting: true }; throw e }))
    if (r) { saveDraft(draftKey, null); setRest(null); setSum({ records: r.records, waiting: r.waiting, sets: count, kg: s.rows.flat().filter((x) => x.done).reduce((n, x) => n + (Number(x.w) || 0) * (Number(x.r) || 0), 0), mins: body.minutes }) }
  }
  return <><Head title={s.name} sub={`${count} z ${total} serii · ${mins} min`}>{items.length > 1 && <button type="button" className="btn small" onClick={() => { store.set('morfoza-widok', step ? 1 : null); setStep(!step) }}>{step ? 'Cała lista' : 'Po kolei'}</button>}</Head><div className={step ? 'stack one' : 'stack'}>
    {step && groups.length > 0 && <nav className="parts" aria-label="Ćwiczenia">{groups.map((g, k) => <button key={k} type="button" aria-current={k === at ? 'step' : undefined} className={full(g) ? 'filled' : ''} aria-label={`${named(g)}${full(g) ? ', gotowe' : ''}`} onClick={() => go(k)} />)}<button type="button" aria-current={last ? 'step' : undefined} aria-label="Podsumowanie" onClick={() => go(groups.length)} /></nav>}
    {step && <p className="sr" tabIndex={-1} ref={top}>{last ? 'Podsumowanie' : `Ćwiczenie ${at + 1} z ${groups.length}: ${named(groups[at])}`}</p>}
    {s.own && <section className="panel"><Field label="Nazwa treningu" value={s.name} maxLength={200} onChange={(e) => setS({ ...s, name: e.target.value })} /></section>}
    {items.map((it, i) => { if (step && !groups[at]?.includes(i)) return null; const p = lastSets(d, it.exerciseId), info = lib.data?.find((x) => x.id === it.exerciseId), low = parseInt(it.reps) || 1, joined = it.ss && items[i + 1], up = !it.extra && !it.u && d.plan?.data.hint !== false && nextLoad(it, p), before = lastNote(d, it.exerciseId)
      return <section className="panel ex" key={i}><h2><span className="exno num">{marks(items)[i]}</span><span>{it.name}</span>{p.length > 0 && <button type="button" className="link hist" aria-label={`Historia: ${it.name}`} onClick={() => setPast(i)}>Historia</button>}</h2><p className="muted">{it.sets} × {repText(it.reps, it.u)}{it.rir && ` · RIR ${it.rir}`}{it.rest > 0 && ` · przerwa ${it.rest} s`}{it.was && ` · zamiast: ${it.was}`}</p>
        {joined && <p className="joined"><Icon n="link" size={16} /> Superseria: po każdej serii od razu {joined.name}</p>}{it.note && <p className="quote">{it.note}</p>}{(() => { const x = info || { name: it.name }, text = x.tip || x.video, fig = figureOf(x); return (text || fig) && <div className={fig ? text ? 'demo' : 'demo solo' : ''}>{fig && <Figure x={x} />}{text && <p className="tiptext">{x.tip} {x.video && <a href={x.video} target="_blank" rel="noreferrer">Zobacz film</a>}</p>}</div> })()}
        {before && <p className="muted">Ostatnia notatka: {before}</p>}
        {up && s.rows[i].some((x) => !x.done && Number(x.w) === up.from) && <p className="upload"><Icon n="up" size={16} /><span>Ostatnio we wszystkich seriach {up.top} powt. Spróbuj {nf(up.to, 2)} kg.</span><button type="button" className="btn small" onClick={() => setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === i ? r.map((x) => x.done ? x : { ...x, w: String(up.to) }) : r) }))}>Wpisz</button></p>}
        <div className="sets"><div className="srow shead" aria-hidden="true"><span>Seria</span><span>Ostatnio</span><span>kg</span><span>{UNIT_HEAD[it.u] || 'Powt.'}</span><span /></div>
          {s.rows[i].map((x, n) => <div className={'srow' + (x.done ? ' done' : '')} key={n}><span className="num">{n + 1}</span><span className="muted">{p[n] ? (p[n].w ? `${nf(p[n].w, 2)} × ${nf(p[n].r)}` : nf(p[n].r)) : '–'}</span>
            <input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${it.name}, seria ${n + 1}, ciężar`} placeholder="0" value={x.w} onFocus={(e) => { e.target.dataset.more = alike(s.rows[i], n, ticked) }} onChange={(e) => { const { value, dataset } = e.target; setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === i ? setLoad(r, n, value, Number(dataset.more), ticked) : r) })) }} />
            <input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${it.name}, seria ${n + 1}, ${UNITS[it.u || ''].toLowerCase()}`} placeholder={String(low)} value={x.r} onChange={(e) => set(i, n, { r: e.target.value })} />
            <button type="button" className="tick" aria-pressed={x.done} aria-label={`Seria ${n + 1} wykonana`} onClick={() => { wakeAudio(); set(i, n, { done: !x.done, r: x.r || String(low) }); if (!x.done && it.rest && !joined) setRest(Date.now() + it.rest * 1000) }}><Icon n="check" /></button></div>)}</div>
        <div className="actions start gap"><button type="button" className="btn small" disabled={s.rows[i].length >= 20} onClick={() => setS({ ...s, rows: s.rows.map((r, a) => a === i ? [...r, { w: r.at(-1)?.w || '', r: '', done: false }] : r) })}><Icon n="plus" size={16} /> Seria</button>{s.rows[i].length > it.sets && !s.rows[i].at(-1).done && <button type="button" className="btn small" onClick={() => setS({ ...s, rows: s.rows.map((r, a) => a === i ? r.slice(0, -1) : r) })}>Usuń ostatnią</button>}{!s.rows[i].some((x) => x.done) && lib.data && <button type="button" className="btn small" onClick={() => setSwap(i)}><Icon n="swap" size={16} /> Zamień</button>}{it.u === 's' && !work && s.rows[i].some((x) => !x.done) && <button type="button" className="btn small" onClick={() => { wakeAudio(); const n = s.rows[i].findIndex((x) => !x.done), sec = Math.min(3600, Math.max(1, Math.round(Number(s.rows[i][n].r)) || low)); setRest(null); setWork({ i, n, sec, end: Date.now() + (sec + 5) * 1000 }) }}><Icon n="clock" size={16} /> Odliczaj</button>}{/sztang|gryf/i.test(info?.equipment) && <button type="button" className="btn small" onClick={() => setBar(i)}><Icon n="lift" size={16} /> Talerze</button>}{notes[i] === undefined && <button type="button" className="btn small" onClick={() => setNote(i, '')}><Icon n="edit" size={16} /> Notatka</button>}{it.extra && !work && !s.rows[i].some((x) => x.done) && <button type="button" className="btn small" onClick={() => drop(i)}>Usuń ćwiczenie</button>}</div>
        {notes[i] !== undefined && <input className="exnote" aria-label={`Notatka: ${it.name}`} placeholder="Na przykład: lekki ból barku" maxLength={500} autoFocus={!notes[i]} value={notes[i]} onChange={(e) => setNote(i, e.target.value)} />}</section> })}
    {bar !== null && <Plates name={items[bar].name} at={(s.rows[bar].find((x) => !x.done) || s.rows[bar].at(-1))?.w} onClose={() => setBar(null)} />}
    {past !== null && <Past d={d} item={items[past]} onClose={() => setPast(null)} />}
    {swap !== null && <Swap item={items[swap]} lib={lib.data} used={items.map((x) => x.exerciseId)} onPick={change} onClose={() => setSwap(null)} />}
    {step && !last && <div className="walk">{at > 0 && <button type="button" className="btn" onClick={() => go(at - 1)}>Wstecz</button>}<button type="button" className={'btn' + (full(groups[at]) ? ' primary' : '')} onClick={() => go(at + 1)}><span>{at + 1 === groups.length ? 'Podsumowanie' : <>Dalej: {named(groups[at + 1])}</>}</span><Icon n="right" size={18} /></button></div>}
    {step && last && groups.length > 0 && <section className="panel"><h2>Podsumowanie</h2><ul className="rows">{groups.map((g, k) => { const r = g.flatMap((i) => s.rows[i]), n = r.filter(ticked).length; return <li key={k}><button type="button" className="exrow" onClick={() => go(k)}><span><b className="exname">{named(g)}</b><small>{n === r.length ? 'Gotowe' : n ? `Zostało: ${plural(r.length - n, 'seria', 'serie', 'serii')}` : 'Jeszcze nie zaczęte'}</small></span></button>{n === r.length ? <span className="up"><Icon n="check" /></span> : <span className="num muted">{n}/{r.length}</span>}</li> })}</ul></section>}
    {(!step || last || s.own) && <><button type="button" className={'btn' + (items.length ? '' : ' primary')} disabled={items.length >= 40} onClick={() => setMore(true)}><Icon n="plus" /> Dodaj ćwiczenie</button>
    </>}{more && <AddExercise lib={lib.data} used={items.map((x) => x.exerciseId)} onPick={append} onClose={() => setMore(false)} />}
    {(!step || last) && <><section className="panel"><Effort at={s.effort} onChange={(e) => { const effort = Number(e.target.value); setS((o) => ({ ...o, effort })) }} /><Field textarea label="Jak poszło?" suffix="opcjonalnie" value={s.note} maxLength={2000} onChange={(e) => setS({ ...s, note: e.target.value })} /></section>
    <button className="btn primary big-btn" disabled={busy || !count} onClick={finish}>Zakończ trening</button>
    {!count && <p className="muted center">Zaznacz wykonane serie, żeby zapisać trening.</p>}
    {touched && <button className="link center" onClick={async () => { if (await ask('Porzucić ten trening? Wpisane serie znikną.', 'Porzuć trening')) { saveDraft(draftKey, null); nav('/trening') } }}>Porzuć trening</button>}</>}
    {sum && <Modal title="Trening zapisany" onClose={leave}><dl className="facts"><div><dt>Serie</dt><dd><b className="num">{sum.sets}</b></dd></div><div><dt>Objętość</dt><dd><b className="num">{nf(sum.kg, 0)}</b> kg</dd></div><div><dt>Czas</dt><dd><b className="num">{sum.mins}</b> min</dd></div></dl>{sum.waiting && <p>Nie ma teraz połączenia, więc trening czeka w telefonie. Wyśle się sam, gdy wróci internet.</p>}
      {sum.records.length > 0 && <div className="reply"><strong><Icon n="cup" size={18} /> {sum.records.length > 1 ? 'Nowe rekordy' : 'Nowy rekord'}</strong>{sum.records.map((r) => <p key={r.name}>{r.name}: {nf(r.w, 2)} kg <span className="muted">(poprzednio {nf(r.before, 2)} kg)</span></p>)}</div>}<div className="actions gap"><button className="btn primary big-btn" onClick={leave}>Gotowe</button></div></Modal>}
  </div>{work && wleft > 0 && <div className="rest"><span>{wleft > work.sec ? 'Przygotuj się' : `Seria ${work.n + 1}`}</span><b className="num" role="timer">{wleft > work.sec ? wleft - work.sec : clock(wleft)}</b>{wleft < work.sec && <button className="btn" onClick={() => workDone(work.sec - wleft)}>Koniec</button>}<button className="btn" onClick={() => setWork(null)}>Anuluj</button></div>}{rest && left > 0 && <div className="rest"><span>Przerwa</span><b className="num" role="timer">{clock(left)}</b><button className="iconbtn" aria-label="Dźwięk na koniec przerwy" aria-pressed={!quiet} onClick={() => { store.set('morfoza-cisza', quiet ? null : 1); setQuiet(!quiet) }}><Icon n={quiet ? 'mute' : 'sound'} /></button><button className="btn" onClick={() => setRest(rest + 30000)}>+30 s</button><button className="btn" onClick={() => setRest(null)}>Pomiń</button></div>}</>
}

function ReportForm({ d, reload, draftKey }) {
  const [old] = useState(() => loadDraft(draftKey) || {}), keep = (e) => saveDraft(draftKey, Object.fromEntries([...new FormData(e.currentTarget)].filter(([, x]) => typeof x === 'string')))
  const [photos, setPhotos] = useState({}), [run, busy] = useAction(), nav = useNavigate(), last = d.reports[0]?.data, [uid] = useState(newId)
  const pick = (side) => async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) run(async () => { const j = await toJpeg(f); setPhotos((p) => ({ ...p, [side]: j })) }) }
  const submit = async (e) => { const { note, ...data } = formData(e); data.answers = d.questions.map((q, i) => ({ q, a: data['q' + i] })); if (await run(() => post('/my/reports', { uid, date: iso(), data, note, photos }, { timeout: 300e3 }), 'Raport wysłany')) { saveDraft(draftKey, null); await reload(); nav('/postepy') } }
  return <><Head title="Raport" sub={d.reports[0] ? `Poprzedni: ${dLong(d.reports[0].date)}` : 'Pierwszy raport to Twój punkt startu'} /><form className="stack" onSubmit={submit} onInput={keep}>
    <section className="panel"><h2>Pomiary</h2><p className="muted">Wymagana jest tylko waga.</p><div className="grid2">{Object.entries(MEASURES).map(([k, [l, u]]) => <Field key={k} name={k} defaultValue={old[k]} label={l} suffix={u} type="number" step="0.1" min={k === 'arm' ? 5 : k === 'thigh' ? 10 : 20} max={k === 'weight' ? 400 : k === 'arm' ? 100 : k === 'thigh' ? 150 : 300} inputMode="decimal" required={k === 'weight'} hint={last?.[k] != null ? `ostatnio ${nf(last[k])}` : undefined} />)}</div></section>
    <section className="panel"><h2>Jak minął ten czas?</h2>{Object.entries(SCORES).map(([k, l]) => <fieldset className="rate" key={k}><legend>{l} <span className="muted">{k === 'stress' ? '1 niski, 5 wysoki' : '1 słabo, 5 świetnie'}</span></legend><div>{[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name={k} value={n} defaultChecked={old[k] === String(n)} required /><span>{n}</span></label>)}</div></fieldset>)}</section>
    {d.questions.length > 0 && <section className="panel form"><h2>Pytania od trenera</h2>{d.questions.map((q, i) => <Field textarea rows={2} key={q} name={'q' + i} label={q} defaultValue={old['q' + i]} maxLength={2000} />)}</section>}
    <section className="panel"><h2>Zdjęcia sylwetki</h2><p className="muted">Opcjonalnie. Widzisz je tylko Ty i Twój trener.</p><div className="upl">{Object.entries(SIDES).map(([k, l]) => <div key={k}><label className={photos[k] ? 'has' : ''}>{photos[k] ? <img src={photos[k]} alt={l} /> : <><Icon n="plus" />{l}</>}<input type="file" accept="image/*" aria-label={`Zdjęcie: ${l}`} onChange={pick(k)} /></label>{photos[k] && <button type="button" className="link" onClick={() => setPhotos({ ...photos, [k]: null })}>Usuń</button>}</div>)}</div></section>
    <section className="panel"><Field textarea name="note" defaultValue={old.note} rows={5} maxLength={4000} label="Co chcesz przekazać trenerowi?" suffix="opcjonalnie" /></section>
    <button className="btn primary big-btn" disabled={busy}>Wyślij raport</button></form></>
}
