import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { groupsOfItems, postpone, planText, timedOf, timedText, tempoText, missedOn, nextOn, blankSets, addSet, dropLast, prevOf, setCount, setLabel, PARTS, partAt, real, SET_KINDS, active, seen, perWeek, dowText, alike, setLoad, repText, UNIT_HEAD, UNITS, appBadge, daysIn, del, dLong, newId, nextDay, nextLoad, dWeek, iso, marks, MEASURES, nf, plural, post, put, SCORES, SIDES, tabTop, toJpeg, useApi, planWeek } from '../lib.js'
import { BackBtn, Modal, NavCtx, Tabs, useAsk, Consent, Empty, Field, formData, Head, Icon, Load, More, useAction, useTitle, useToast } from '../ui.jsx'
import { Ring } from '../look.jsx'
import { Extras, LIB, resumable, Today, trainNow } from './Home.jsx'
import { Habits, MeetingsPage, Payments, Supps } from './Pages.jsx'
import { Demo, Figure, figureOf, Thumb } from '../Figure.jsx'
import { copy, later, SaveCtx, store, useEdits, useQueue, withEdits } from '../offline.js'
import { Intake } from './Intake.jsx'
import { canClip, ClipDialog } from '../Clip.jsx'
import { Sides, MoveDay, PickDays, SetInfo, SetKind, SetNo, AddExercise, EditWorkout, Effort, Plates, FoodLog, Guides, Week } from './Extra.jsx'
import { Circuit } from './Circuit.jsx'
import { Afterwards } from '../trainer/Live.jsx'
import { Help } from './First.jsx'
import { CycleSettings } from '../Cycle.jsx'
import { GoalList } from '../Goals.jsx'
import { Account, Chat, DietView, Month, Cue, Past, useKind, PrintBtn, Progress, ReportCard, Seen, useSeen, ShareWorkout, WorkoutCard } from '../shared.jsx'
import { useRestPush } from '../push.js'

export default function Client({ user, setUser, onLogout }) {
  const q = useApi('/my/home', 0, HOME), unread = useApi('/unread', 15000), toast = useToast(), { reload } = q
  const queue = useQueue(user.id, useCallback((n) => { toast(n > 1 ? 'Wysłano zaległe treningi' : 'Wysłano zaległy trening'); reload() }, [reload]))
  // Po powrocie do aplikacji dane odświeżają się same: trener mógł w tym czasie zmienić plan
  useEffect(() => { const f = () => document.hidden || reload(); document.addEventListener('visibilitychange', f); window.addEventListener('online', f); return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('online', f) } }, [reload])
  // Niewysłane treningi widać w historii razem z resztą
  const edits = useEdits(user.id, reload, useCallback((m) => toast(m, true), [toast]))
  const data = useMemo(() => q.data && { ...withEdits(q.data, edits.list), plan: q.data.plan && { ...q.data.plan, varies: q.data.plan.data.days.some((x) => x.items.some((i) => i.weeks)), data: { ...q.data.plan.data, days: daysIn(q.data.plan.data.days, planWeek(q.data.plan, q.data.away)) } }, workouts: [...queue.list.map(({ body, error }) => ({ ...body, id: body.uid, waiting: true, error, items: body.items.map((i) => ({ ...i, sets: i.sets.map((s) => ({ ...s, w: Number(s.w) || 0, r: Number(s.r) || 0 })) })) })).reverse(), ...q.data.workouts] }, [q.data, queue.list, edits.list])
  const { pathname } = useLocation()
  useEffect(() => { if (unread.data) appBadge(unread.data.n) }, [unread.data?.n])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const wrap = (render) => <Load q={{ ...q, data }}>{render}</Load>
  const draftKey = `morfoza-trening-${user.id}`
  const live = pathname.startsWith('/trening/'), n = unread.data?.n || 0, go = data && trainNow(data, draftKey)
  const nav = useMemo(() => ({ roots: ROOTS, tops: [], tabs: PLAN.some(([to]) => to === pathname) ? <Tabs label="Mój plan" list={PLAN} /> : null }), [pathname])
  const item = (to, i, l, on = pathname === to) => <Link key={to} to={to} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}><span className="ni"><Icon n={i} size={24} />{to === '/czat' && n > 0 && <b className="badge">{n}</b>}</span><span className="nl">{l}</span></Link>
  return <SaveCtx.Provider value={edits.save}><NavCtx.Provider value={nav}><div className={'capp' + (pathname === '/' ? ' home' : '') + (live ? ' live' : '')}>
    <main className="cmain">{(q.offline || queue.list.length > 0 || edits.stuck) && <p className="offline" role="status">{edits.stuck ? 'Brak połączenia. Wpisy są w telefonie i wyślą się same.' : q.offline ? 'Brak połączenia. Widzisz ostatnio zapisane dane.' : 'Trening czeka na wysłanie.'}</p>}{data && !live && <Ongoing d={data} draftKey={draftKey} at={pathname} />}<Routes>
      <Route index element={wrap((d) => <Today d={d} user={user} draftKey={draftKey} unread={n} />)} />
      <Route path="trening" element={wrap((d) => <Training d={d} draftKey={draftKey} reload={q.reload} queue={queue} me={user.id} />)} />
      <Route path="trening/:day" element={wrap((d) => <Session d={d} me={user.id} reload={q.reload} draftKey={draftKey} queue={queue} />)} />
      <Route path="dieta" element={wrap((d) => <><DietPage d={d} reload={q.reload} /><Soon x={d.nextDiet} what="Następna dieta" /></>)} />
      <Route path="nawyki" element={wrap((d) => <Habits d={d} />)} />
      <Route path="suplementy" element={wrap((d) => <Supps d={d} />)} />
      <Route path="spotkania" element={wrap((d) => <MeetingsPage d={d} reload={q.reload} />)} />
      <Route path="platnosci" element={wrap((d) => <Payments list={d.payments} info={d.payInfo} />)} />
      <Route path="wiecej" element={wrap((d) => <Extras d={d} user={user} unread={n} reload={q.reload} />)} />
      <Route path="trener" element={<Navigate to="/wiecej" replace />} />
      <Route path="postepy" element={wrap((d) => <><Head title="Postępy" /><div className="stack"><GoalList d={d} /><Week d={d} /><Progress {...d} name={user.name} path="/my/measures" reload={reload} /></div></>)} />
      <Route path="raporty" element={wrap((d) => <><Seen kind="r" list={d.reports} /><Head title="Raporty" sub={d.nextReport <= iso() ? 'Czas na kolejny' : `Następny: ${dLong(d.nextReport)}`} />{!d.reports.length && <Empty title="Nie ma jeszcze raportów">Pierwszy będzie punktem startu, z którym porównasz kolejne.</Empty>}<More list={d.reports} first={4} className="stack">{(r, i) => <ReportCard key={r.id} r={r} prev={d.reports[i + 1]} talk>{!r.reply && <Remove title="Usunąć ten raport razem ze zdjęciami?" action="Usuń raport" path={`/my/reports/${r.id}`} reload={q.reload} />}</ReportCard>}</More><Link className="btn primary wide-btn" to="/raport"><Icon n="plus" size={18} /> Dodaj raport</Link></>)} />
      <Route path="raport" element={wrap((d) => <ReportForm d={d} reload={q.reload} draftKey={`morfoza-raport-${user.id}`} />)} />
      <Route path="ankieta" element={wrap((d) => <Intake d={d} user={user} reload={q.reload} />)} />
      <Route path="czat" element={<><Head title={user.trainer} sub="Twój trener" /><Chat clientId={user.id} onRead={unread.reload} /></>} />
      <Route path="materialy" element={<Guides reload={q.reload} />} />
      <Route path="konto" element={<><Account user={user} setUser={setUser} onLogout={onLogout} foot={<><Help />{data && !data.consentOff && <CycleSettings cycle={data.cycle} reload={q.reload} />}{data && <Privacy d={data} user={user} reload={q.reload} />}</>}></Account></>} />
      <Route path="*" element={<Empty title="Nie ma takiej strony"><Link to="/">Wróć na główną</Link></Empty>} />
    </Routes></main>
    {!live && <nav className="cnav" aria-label="Główna" onClick={tabTop}>{item('/', 'home', 'Dziś')}{item('/trening', 'cal', 'Plan', PLAN.some(([to]) => to === pathname))}
      <Link className="playbtn" to={go?.to || '/trening'} aria-label={go?.label || 'Trening'}><Icon n="play" size={26} /></Link>{item('/czat', 'chat', 'Czat')}{item('/wiecej', 'grid', 'Więcej', MORE.includes(pathname))}</nav>}
  </div></NavCtx.Provider></SaveCtx.Provider>
}
const PLAN = [['/trening', 'Trening'], ['/dieta', 'Dieta'], ['/nawyki', 'Nawyki'], ['/suplementy', 'Suplementy']], ROOTS = ['/czat', '/wiecej', ...PLAN.map(([to]) => to)]
const MORE = ['/wiecej', '/postepy', '/raporty', '/spotkania', '/platnosci', '/materialy', '/ankieta', '/konto']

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
const saveDraft = store.set
const loadDraft = store.get
// Na telefonie wystarczy to, czego potrzeba bez internetu
const HOME = { get: () => copy.get('start'), set: (d) => copy.set('start', { ...d, workouts: d.workouts.slice(0, 60), reports: d.reports.slice(0, 12) }) }

// Dźwięk końca przerwy. Przeglądarka pozwala go odtworzyć dopiero po dotknięciu ekranu, stąd przygotowanie przy odhaczaniu serii.
let audio
const wakeAudio = () => { try { audio ||= new AudioContext(); audio.resume() } catch { /* bez dźwięku */ } }
function beep(at3 = [0, 0.25, 0.5]) {
  if (audio?.state !== 'running') return
  for (const at of at3) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.frequency.value = at === 0.5 ? 1175 : 880; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.2) }
}
// Trening w toku widać na każdym ekranie: jedno dotknięcie wraca do ćwiczenia, a przerwa odlicza się dalej
const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
function Ongoing({ d, draftKey, at }) {
  const toast = useToast(), draft = useMemo(() => { const x = loadDraft(draftKey); return resumable(x, d) && x.rows && Date.now() - x.start < 6 * 36e5 ? x : null }, [at])
  const [rest, setRest] = useState(null), [, tick] = useState(0), left = rest ? Math.ceil((rest - Date.now()) / 1000) : 0
  useEffect(() => setRest(draft?.rest > Date.now() ? draft.rest : null), [draft])
  useEffect(() => { if (!rest) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [rest])
  useEffect(() => { if (rest && left <= 0) { setRest(null); navigator.vibrate?.(300); if (!store.get('morfoza-cisza')) beep(); toast('Koniec przerwy, następna seria') } }, [left, rest])
  useRestPush(at.startsWith('/trening/') || store.get('morfoza-cisza') ? null : rest)
  if (!draft || (['/', '/trening'].includes(at) && !rest)) return null
  const all = (f) => draft.rows.reduce((n, r) => n + setCount(r.filter(f)), 0)
  return <Link className="ongoing" to="/trening/w-toku"><Icon n="lift" size={18} /><span><b>{draft.name}</b> <span className="muted">{all((x) => x.done)} z {all(() => true)} serii</span></span>{rest && left > 0 ? <b className="num" role="timer" aria-label="Przerwa">{clock(left)}</b> : <span className="up">Wróć</span>}<Icon n="right" size={16} /></Link>
}
const subsOf = (item, lib) => (item.subs || []).map((id) => lib?.find((x) => x.id === id)).filter(Boolean)
function Swap({ item, lib, used, onPick, onClose }) {
  const cur = lib.find((x) => x.id === item.exerciseId), same = (x) => x.equipment === cur?.equipment, best = subsOf(item, lib).filter((x) => !used.includes(x.id)), list = lib.filter((x) => x.muscle === cur?.muscle && !used.includes(x.id) && !best.includes(x)).sort((a, b) => same(b) - same(a))
  const hits = (l) => <ul className="hits">{l.map((x) => <li key={x.id}><button type="button" onClick={() => onPick(x)}><Thumb x={x} /><b>{x.name}</b><small>{x.equipment}</small></button></li>)}</ul>
  return <Modal title={`Zamień: ${item.name}`} onClose={onClose}><p className="muted">Tylko w tym treningu. Trener zobaczy zamianę w historii.</p>{best.length > 0 && <><h3 className="sec">Trener proponuje</h3>{hits(best)}{list.length > 0 && <h3 className="sec">Inne na tę partię</h3>}</>}{list.length ? hits(list) : !best.length && <Empty title="Nie ma zamiennika na tę partię">Napisz do trenera, co możesz zrobić zamiast tego.</Empty>}</Modal>
}

function DietPage({ d, reload }) {
  const [kind, setKind] = useKind(d)
  return d.diet ? <><Head title="Dieta"><PrintBtn doc={d.diet} /></Head><DietView diet={d.diet} meals={d.meals} kind={kind} setKind={setKind} week={d.weekly || perWeek(d.plan?.data.days) || 3} /><div className="stack after"><FoodLog d={d} kind={kind} reload={reload} /></div></> : <><Head title="Dieta" /><Empty title="Nie masz jeszcze jadłospisu">Pojawi się tutaj, gdy trener go przygotuje.</Empty><FoodLog d={d} reload={reload} /></>
}
const Soon = ({ x, what }) => x && <p className="notice plain soon"><Icon n="cal" /><span><b>{what}: {x.name}</b><small>Start: {dWeek(x.starts)}</small></span></p>
function Training({ d, draftKey, reload, queue, me }) {
  const [past, setPast] = useState(null), drop = queue.drop, send = (body) => post('/my/workouts', body, { timeout: 20e3 }).catch((e) => { if (e.status !== 401 && later(e) && queue.add(body)) return { waiting: true }; throw e })
  const draft = loadDraft(draftKey), days = d.plan?.data.days || [], ask = useAsk(), [edit, setEdit] = useState(null), [demo, setDemo] = useState(null), lib = useApi('/exercises', 0, LIB), [move, setMove] = useState(null), [when, setWhen] = useState(false), free = days.some((x) => x.items.length) && (d.plan.data.mine || !days.some((x) => x.items.length && x.dow?.length)), fresh = useSeen('w', d.workouts)
  const about = (i) => ({ name: i.name, ...lib.data?.find((x) => x.id === i.exerciseId) })
  return <><Head title="Trening" sub={d.plan && d.plan.name + (d.plan.since ? `, ${planWeek(d.plan, d.away)}. tydzień` : '')}>{days.length > 0 && <PrintBtn doc={d.plan.varies ? { ...d.plan, name: `${d.plan.name}, ${planWeek(d.plan, d.away) || 1}. tydzień` } : d.plan} plan />}</Head>{!days.length ? <Empty title="Nie masz jeszcze planu">Pojawi się tutaj, gdy trener go przygotuje.</Empty> : <div className="stack">
    {d.plan.data.note && <p className="quote">{d.plan.data.note}</p>}
    {free && (d.plan.data.mine ? <div className="actions start"><button type="button" className="btn small" onClick={() => setWhen(true)}><Icon n="cal" size={16} /> Zmień dni treningów</button></div> : <button type="button" className="notice plain own" onClick={() => setWhen(true)}><Icon n="cal" /><span><b>W jakie dni trenujesz?</b><small>Wybierz je, a aplikacja przypomni o treningu</small></span><Icon n="right" /></button>)}
    {days.map((x, k) => <section className="panel" key={k}><div className="between"><h2>{x.name}{dowText(x) && <small className="dows">{dowText(x)}</small>}</h2>{x.items.length > 0 ? <Link className={'btn' + (k === nextDay(d.plan.data.days, d.workouts) ? ' primary' : '')} to={`/trening/${k}`}>{draft?.day === k && draft.planId === d.plan.id ? 'Wróć' : 'Zacznij'}</Link> : <span className="muted">Jeszcze bez ćwiczeń</span>}</div>
      {(() => { const lost = missedOn(x, d.workouts, d.away, [d.plan.since || '', d.plan.data.mine || ''].sort()[1]), next = nextOn(x, d.workouts), was = x.moved?.find((m) => m.to === next); return next && <div className="when-row"><span className="muted">{lost ? `Opuszczony: ${dWeek(lost)}` : `${next === iso() ? 'Dzisiaj' : `Najbliżej: ${dWeek(next)}`}${was ? ' (przełożony)' : ''}`}</span><button type="button" className="link" aria-label={`${lost ? 'Nadrób' : 'Przełóż'}: ${x.name}`} onClick={() => setMove({ x, from: lost || next })}>{lost ? 'Nadrób' : 'Przełóż'}</button>{lost && <button type="button" className="link" aria-label={`Zrobiony, wpisz wynik: ${x.name}`} onClick={() => setPast({ day: x.name, date: lost })}>Zrobiony</button>}</div> })()}
      <ul className="ingredients">{x.items.map((i, j) => <li key={j} className={partAt(x.items, j) || i.timed ? 'parted' : ''}>{partAt(x.items, j) && <small className="parthead">{partAt(x.items, j)}</small>}{i.timed && <small className="parthead">{timedText(i.timed)}</small>}<button type="button" className="exrow" aria-label={`Pokaż ruch: ${i.name}`} onClick={() => setDemo(about(i))}><Thumb x={about(i)} /><span><span className="exno num">{marks(x.items)[j]}</span><span className="exname">{i.name}</span></span></button><b>{planText(x.items, j)}</b></li>)}</ul></section>)}</div>}
    {demo && <Demo x={demo} onClose={() => setDemo(null)} />}{when && <PickDays plan={d.plan} reload={reload} onClose={() => setWhen(false)} />}{move && <MoveDay {...move} days={days} reload={reload} onClose={() => setMove(null)} />}
    <Soon x={d.nextPlan} what="Następny plan" />
    {d.extras?.length > 0 && <><h2 className="sec">Do wyboru od trenera</h2>{d.extras.flatMap((p) => p.days.map((x, k) => x.items.length > 0 && <Link key={`${p.id}-${k}`} className="notice plain own" to={`/trening/extra-${p.id}-${k}`}><Icon n="lift" /><span><b>{x.name}</b><small>{p.days.length > 1 && `${p.name}, `}{plural(x.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}</small></span><Icon n="right" /></Link>))}<h2 className="sec">Własny zapis</h2></>}
    <Link className="notice plain own" to="/trening/wlasny"><Icon n="plus" /><span><b>Trening spoza planu</b><small>Siłownia, bieganie albo cokolwiek innego</small></span><Icon n="right" /></Link>
    <button type="button" className="notice plain own" onClick={() => setPast({})}><Icon n="edit" /><span><b>Wpisz trening po fakcie</b><small>Zrobiony bez telefonu, dzisiaj albo wcześniej</small></span><Icon n="right" /></button>
    {past && <Afterwards {...{ me, d, send, reload }} from={past.day && past} onClose={() => setPast(null)} />}
    {edit && <EditWorkout w={edit} reload={reload} onClose={() => setEdit(null)} />}
    {d.workouts.length > 0 && <><h2 className="sec">Historia</h2><Month workouts={d.workouts} days={days}>{(list) => <More list={list}>{(w) => <WorkoutCard key={w.id} w={w} open={fresh.includes(w.id)} talk>{w.waiting ? <>{w.error && <p className="err">Serwer nie przyjął treningu: {w.error}</p>}<div className="actions"><button className="btn small" onClick={async () => { if (await ask('Usunąć ten trening? Nie został jeszcze wysłany.', 'Usuń trening')) drop(w.id) }}>Usuń trening</button></div></> : <Remove title="Usunąć ten trening z historii?" action="Usuń trening" path={`/my/workouts/${w.id}`} reload={reload}><ShareWorkout w={w} /><button className="btn small" onClick={() => setEdit(w)}>Popraw</button></Remove>}</WorkoutCard>}</More>}</Month></>}</>
}

function Session(p) { const { day } = useParams(); return <SessionStart key={day} at={day} {...p} /> }
function SessionStart({ at, d, me, reload, draftKey, queue }) {
  const k = Number(at), fresh = () => at === 'wlasny' ? { uid: newId(), own: true, name: 'Trening własny', items: [], start: Date.now(), note: '', rows: [] } : at.startsWith('extra-') ? beginExtra(d, at) : begin(d, k)
  // Zestaw ćwiczeń ustala się raz, na wejściu: odświeżenie planu w tle nie może ruszyć trwającego treningu
  const [start, setStart] = useState(() => {
    const dr = loadDraft(draftKey), has = resumable(dr, d)
    if (has && (at === 'w-toku' || (dr.own && at === (dr.extra || 'wlasny')) || (dr.planId === d.plan?.id && dr.day === k))) return { uid: newId(), items: d.plan?.data.days[dr.day]?.items, ...dr }
    return has ? { other: dr.name } : fresh()
  })
  if (!start) return <Empty title="Ten trening nie ma ćwiczeń"><Link to="/trening">Wróć do planu</Link></Empty>
  if (start.other) return <section className="panel lone"><h1>Masz niedokończony trening</h1><p className="muted">{start.other} czeka z wpisanymi seriami. Dokończ go albo porzuć, zanim zaczniesz następny.</p><div className="actions gap"><button className="btn" onClick={() => { saveDraft(draftKey, null); setStart(fresh()) }}>Porzuć i zacznij nowy</button><Link className="btn primary" to="/trening/w-toku">Wróć do niego</Link></div></section>
  return <SessionForm key={start.uid} {...{ d, me, reload, draftKey, queue, start }} onNewer={() => { const x = fresh(); if (x) setStart(x) }} />
}
const lastSets = (d, id) => { for (const w of d.workouts) { const i = w.items.find((x) => x.exerciseId === id); if (i && real(i.sets).length) return real(i.sets) } return [] }
// Ostatnie wyniki w jednym ćwiczeniu, żeby w trakcie serii nie szukać ich w historii treningów
const lastNote = (d, id) => { for (const w of d.workouts) { const i = w.items.find((x) => x.exerciseId === id); if (i) return i.note } }
// Trening dodatkowy od trenera: nie należy do planu, więc ćwiczenia zostają w samym treningu
function beginExtra(d, at) {
  const [, id, k] = at.split('-').map(Number), day = d.extras?.find((x) => x.id === id)?.days[k]
  return day?.items.length ? { uid: newId(), own: true, extra: at, name: day.name, items: day.items, start: Date.now(), note: '', rows: rowsFor(d, day.items) } : null
}
const rowsFor = (d, items) => items.map((i, n) => blankSets(timedOf(items, n) ? 1 : i.sets, lastSets(d, i.exerciseId), i.last).map((x) => ({ ...x, done: false })))
function begin(d, k) {
  const day = d.plan?.data.days[k]
  return day?.items.length ? { uid: newId(), planId: d.plan.id, updated: d.plan.updated, day: k, name: day.name, items: day.items, start: Date.now(), note: '', rows: rowsFor(d, day.items) } : null
}
const ticked = (x) => x.done
function SessionForm({ d, me, reload, draftKey, queue, start, onNewer }) {
  const ask = useAsk(), lib = useApi('/exercises', 0, LIB), nav = useNavigate(), toast = useToast(), [run, busy] = useAction()
  const [s, setS] = useState(start), items = s.items
  const [rest, setRest] = useState(() => start.rest > Date.now() ? start.rest : null), [work, setWork] = useState(null), [auto, setAuto] = useState(null), [, tick] = useState(0), [sum, setSum] = useState(null), [swap, setSwap] = useState(null), [past, setPast] = useState(null), [bar, setBar] = useState(null), [more, setMore] = useState(false), [kind, setKind] = useState(null), [film, setFilm] = useState(null), [quiet, setQuiet] = useState(() => !!store.get('morfoza-cisza'))
  // Poprzednio zamiast tego ćwiczenia było inne: druga taka sama zamiana to jedno dotknięcie
  const again = (it) => { const i = !it.was && d.workouts.flatMap((w) => w.items).find((y) => y.exerciseId === it.exerciseId || y.was === it.name); return i?.was === it.name && !items.some((y) => y.exerciseId === i.exerciseId) ? lib.data?.find((y) => y.id === i.exerciseId) : null }
  const change = (x, swap) => { const p = lastSets(d, x.id); setS((o) => ({ ...o, items: o.items.map((i, a) => a === swap ? { ...i, exerciseId: x.id, name: x.name, u: x.unit, note: '', subs: undefined, was: i.was || i.name } : i), rows: o.rows.map((r, a) => a === swap ? r.map((y, n) => y.done ? y : { ...y, w: String((prevOf(p, r, n) || p.at(-1))?.w || '') }) : r) })); setSwap(null) }
  const append = (x) => { const p = lastSets(d, x.id), cardio = x.muscle === 'Cardio', sets = setCount(p) || (cardio ? 1 : 3); setMore(false)
    setS((o) => ({ ...o, items: [...o.items, { exerciseId: x.id, name: x.name, u: x.unit, sets, reps: p.length ? String(Math.min(...p.map((y) => y.r)) || 1) : cardio ? '20' : x.unit ? '30' : '10', rir: '', rest: cardio ? 0 : 90, note: '', extra: true }], at: groups.length, rows: [...o.rows, blankSets(sets, p).map((y) => ({ ...y, done: false }))] })) }
  const drop = (i) => setS((o) => ({ ...o, items: o.items.filter((_, a) => a !== i), rows: o.rows.filter((_, a) => a !== i), ...Object.fromEntries(['notes', 'pains'].map((k) => [k, Object.fromEntries(Object.entries(o[k] || {}).filter(([a]) => Number(a) !== i).map(([a, x]) => [a > i ? a - 1 : a, x]))])) }))
  // Ekran nie gaśnie między seriami (tam, gdzie przeglądarka to potrafi)
  useEffect(() => {
    let lock, gone = false
    const on = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (gone) l.release(); else lock = l }).catch(() => {}) }
    on(); document.addEventListener('visibilitychange', on)
    return () => { gone = true; document.removeEventListener('visibilitychange', on); lock?.release().catch(() => {}) }
  }, [])
  const save = useContext(SaveCtx), pin = (it, t) => { save(`/my/cues/${it.exerciseId}`, { text: [d.cues?.[it.exerciseId], t].filter(Boolean).join('\n').slice(0, 300) }); toast('Przypięte do ćwiczenia') }
  const notes = s.notes || {}, setNote = (i, x) => setS((o) => ({ ...o, notes: { ...o.notes, [i]: x } }))
  const pains = s.pains || {}, hurts = (i) => setS((o) => { const { [i]: was, ...rest } = o.pains || {}; return { ...o, pains: was ? rest : { ...rest, [i]: o.items[i].name } } })
  const touched = !!s.moved || Object.keys(pains).length > 0 || Object.keys(s.rings || {}).length > 0 || s.note || s.effort || Object.values(notes).some(Boolean) || s.items.some((i) => i.was || i.extra) || s.rows.some((r) => r.some((x) => x.done || x.r || x.rir != null))
  // Serwer bywa uśpiony i nowy plan dociera już po wejściu: dopóki nic nie wpisano, trening go przejmuje
  useEffect(() => { if (!touched && !work && !rest && !s.own && s.planId && d.plan && (d.plan.id !== s.planId || d.plan.updated !== s.updated)) onNewer() }, [d.plan?.id, d.plan?.updated])
  useEffect(() => { if (touched && !sum) saveDraft(draftKey, { ...s, rest }) }, [s, rest])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  // Seria na czas: 5 sekund na ustawienie się, potem odliczanie; na koniec sygnał, odhaczenie i przerwa
  const wleft = work ? Math.ceil((work.end - Date.now()) / 1000) : 0
  const launch = ({ i, n }, ready, all) => { const sec = Math.min(3600, Math.max(1, Math.round(Number(s.rows[i][n].r)) || parseInt(items[i].reps) || 1)); setRest(null); setAuto(null); setWork({ i, n, sec, all, end: Date.now() + (sec + ready) * 1000 }) }
  // Odliczanie wszystkich serii (interwały, obwód): kolejna seria w ćwiczeniu albo w superserii, po ostatniej w rundzie przerwa
  const following = ({ i, n }) => { const g = groups.find((g) => g.includes(i)), k = g.indexOf(i); for (const j of [...g.slice(k + 1), ...g.slice(0, k + 1)]) { const m = s.rows[j].findIndex((x, b) => !x.done && !(j === i && b === n)); if (m >= 0) return { i: j, n: m } } return null }
  const switching = (i, n) => s.rows[i][n].side === 'l' && s.rows[i][n + 1]?.side === 'r' && !s.rows[i][n + 1].done // na drugą stronę przechodzi się bez przerwy
  const workDone = (r) => { const it = items[work.i], next = work.all && following(work); set(work.i, work.n, { done: true, r: String(r) }); setWork(null)
    if (next && items[next.i].u === 's') { if (switching(work.i, work.n) && next.i === work.i) return launch(next, 5, true); if (next.i > work.i || !Number(it.rest)) return launch(next, 0, true); setAuto(next); setRest(Date.now() + it.rest * 1000); return }
    if (it.rest && !(it.ss && items[work.i + 1]) && s.rows[work.i][work.n + 1]?.t !== 'd' && !switching(work.i, work.n)) setRest(Date.now() + it.rest * 1000) }
  useEffect(() => { if (work && wleft <= 0) { navigator.vibrate?.(300); if (!quiet) beep(); workDone(work.sec) } }, [wleft, work])
  const left = rest ? Math.ceil((rest - Date.now()) / 1000) : 0
  useEffect(() => { if (rest && left <= 0) { setRest(null); navigator.vibrate?.(300); if (!quiet) beep(); if (auto) goOn(); else toast('Koniec przerwy, następna seria') } }, [left, rest])
  const upNext = () => { for (const i of [...(groups[s.at] || []), ...items.keys()]) { const n = s.rows[i].findIndex((x) => !x.done); if (n >= 0) return `${items[i].name}, ${setLabel(s.rows[i], n)}` } }
  useRestPush(quiet ? null : rest, upNext)
  const goOn = () => { const x = s.rows[auto.i]?.[auto.n]?.done ? following(auto) : auto; setRest(null); setAuto(null); if (x && s.rows[x.i]?.[x.n] && items[x.i].u === 's') launch(x, 0, true) }
  // Trzy ostatnie sekundy słychać, bo przy interwałach nikt nie patrzy w telefon
  const soon = auto ? left : work?.all ? (wleft > work.sec ? wleft - work.sec : wleft) : 0
  useEffect(() => { if (soon > 0 && soon <= 3 && !quiet) beep([0]) }, [soon])
  // Po kolei: jedno ćwiczenie (albo cała superseria) na ekranie, na końcu podsumowanie. Miejsce zapamiętuje szkic.
  const [step, setStep] = useState(() => !store.get('morfoza-widok')), top = useRef(), moved = useRef(false)
  const groups = groupsOfItems(items)
  const at = Math.min(s.at || 0, groups.length), last = at === groups.length, go = (n) => { moved.current = true; setS((o) => ({ ...o, at: n })) }
  const full = (g) => g.every((i) => s.rows[i].every(ticked)), named = (g) => g.map((i) => items[i].name).join(' + ')
  useEffect(() => { if (moved.current) { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }) } moved.current = false }, [at])
  const set = (i, n, p) => setS((o) => ({ ...o, ...seen(o), rows: o.rows.map((r, a) => a !== i ? r : r.map((x, b) => b === n ? { ...x, ...p } : x)) }))
  const sum2 = (f) => s.rows.reduce((n, r) => n + setCount(f(r)), 0), count = sum2((r) => r.filter(ticked)), total = sum2((r) => r), mins = Math.round(active(s) / 60000)
  const leave = async () => { await reload(); nav('/', { replace: true }) }
  const finish = async () => {
    const body = { date: iso(new Date(s.start)), uid: s.uid, day: s.name.trim() || 'Trening własny', note: s.note, effort: s.effort, pain: [...new Set(Object.values(pains))], minutes: Math.min(mins, 1440), items: items.map((i, a) => ({ exerciseId: i.exerciseId, name: i.name, was: i.was, note: notes[a], score: i.timed && s.rings?.[a]?.score, sets: s.rows[a].filter((x) => x.done).map(({ w, r, t, rir, side }) => ({ w, r, t, rir, side })) })) }
    // Bez zasięgu trening zostaje w telefonie i wysyła się sam; dopiero gdy i to zawiedzie, zostawiamy szkic
    const r = await run(() => post('/my/workouts', body, { timeout: 20e3 }).catch((e) => { if (e.status !== 401 && later(e) && queue.add(body)) return { records: [], waiting: true }; throw e }))
    if (r) { saveDraft(draftKey, null); setRest(null); setSum({ w: { ...body, items: body.items.filter((i) => i.sets.length), records: r.records }, records: r.records, nth: r.nth, waiting: r.waiting, sets: sum2((r) => real(r).filter(ticked)), kg: real(s.rows.flat()).filter(ticked).reduce((n, x) => n + (Number(x.w) || 0) * (Number(x.r) || 0), 0), mins: body.minutes }) }
  }
  useTitle(s.name)
  const spent = Math.floor(active(s) / 1000), end = useRef()
  return <><header className="head livehead"><BackBtn /><div className="head-text"><h1>{s.name}</h1><p>{count} z {total} serii · {mins} min</p></div>{items.length > 1 && <button type="button" className="btn small" onClick={() => { store.set('morfoza-widok', step ? 1 : null); setStep(!step) }}>{step ? 'Cała lista' : 'Po kolei'}</button>}<Ring value={total ? count / total : 0} size={52} /></header>
    <div className="timebar dark"><b className="num" role="timer" aria-label="Czas treningu">{spent < 3600 ? clock(spent) : `${Math.floor(spent / 3600)}:${String(Math.floor(spent / 60) % 60).padStart(2, '0')}:${String(spent % 60).padStart(2, '0')}`}</b>{step && groups.length > 0 && <><button type="button" className="keyline" aria-label="Poprzednie ćwiczenie" disabled={!at} onClick={() => go(at - 1)}><Icon n="back" size={18} /></button><button type="button" className="keyline" aria-label="Następne ćwiczenie" disabled={last} onClick={() => go(at + 1)}><Icon n="fwd" size={18} /></button></>}<button type="button" className="keyline endkey" onClick={() => { if (step) go(groups.length); end.current?.scrollIntoView({ block: 'center' }) }}>Zakończ <Icon n="x" size={16} /></button></div><div className={step ? 'stack one' : 'stack'}>
    {step && groups.length > 0 && <nav className="parts" aria-label="Ćwiczenia">{groups.map((g, k) => <button key={k} type="button" aria-current={k === at ? 'step' : undefined} className={full(g) ? 'filled' : ''} aria-label={`${named(g)}${full(g) ? ', gotowe' : ''}`} onClick={() => go(k)}>{k + 1}</button>)}<button type="button" aria-current={last ? 'step' : undefined} aria-label="Podsumowanie" onClick={() => go(groups.length)}><Icon n="check" size={16} /></button></nav>}
    {step && <p className="sr" tabIndex={-1} ref={top}>{last ? 'Podsumowanie' : `Ćwiczenie ${at + 1} z ${groups.length}: ${named(groups[at])}`}</p>}
    {s.own && !s.extra && <section className="panel"><Field label="Nazwa treningu" value={s.name} maxLength={200} onChange={(e) => setS({ ...s, name: e.target.value })} /></section>}
    {items.map((it, i) => { if (step && !groups[at]?.includes(i)) return null; const g = groups.find((g) => g.includes(i)), ring = items[g[0]].timed
      if (ring) return i !== g[0] ? null : <Circuit key={i} {...{ s, setS, g, timed: ring, quiet, beep, wakeAudio }} lib={lib.data} workouts={d.workouts} onSwap={lib.data && setSwap} onStop={() => { setRest(null); setWork(null); setAuto(null) }} hurt={{ pains, hurts }} cues={d.cues} />
      const p = lastSets(d, it.exerciseId), info = lib.data?.find((x) => x.id === it.exerciseId), low = parseInt(it.reps) || 1, joined = it.ss && items[i + 1], up = !it.extra && !it.u && d.plan?.data.hint !== false && nextLoad(it, p), before = lastNote(d, it.exerciseId)
      return <section className="panel ex" key={i}>{(step ? it.part && PARTS[it.part] : partAt(items, i)) && <p className="mini-tag part">{step ? PARTS[it.part] : partAt(items, i)}</p>}{figureOf(info || it) && <div className="stage"><Figure x={info || { name: it.name }} /></div>}<h2><span className="exno num">{marks(items)[i]}</span><span>{it.name}</span></h2>{p.length > 0 && <button type="button" className="hist" aria-label={`Historia: ${it.name}`} onClick={() => setPast(i)}><Icon n="chart" size={18} /></button>}<p className="muted">{it.sets} × {repText(it.reps, it.u)}{it.rir && ` · RIR ${it.rir}`}{it.rest > 0 && ` · przerwa ${it.rest} s`}{it.tempo && ` · tempo ${it.tempo}`}{it.last && ` · ostatnia seria: ${SET_KINDS[it.last][3]}`}{it.was && ` · zamiast: ${it.was}`}</p>
        {joined && <p className="joined"><Icon n="link" size={16} /> Superseria: po każdej serii od razu {joined.name}</p>}{it.note && <p className="quote">{it.note}</p>}{tempoText(it.tempo) && <p className="muted">Tempo: {tempoText(it.tempo)}.</p>}
        <Cue text={d.cues?.[it.exerciseId]} x={it} edit />{before && <p className="muted">Ostatnia notatka: {before}</p>}{d.workouts.find((w) => w.items.some((x) => x.exerciseId === it.exerciseId) || w.pain?.includes(it.name))?.pain?.includes(it.name) && <p className="hurt"><Icon n="alert" size={16} /><span>Ostatnio tu bolało. Zacznij lżej albo zamień ćwiczenie.</span></p>}
        {!s.rows[i].some(ticked) && again(it) && <div className="notice plain again"><Icon n="swap" /><span>Ostatnio zamiast tego: <b>{again(it).name}</b></span><button type="button" className="btn small" onClick={() => change(again(it), i)}>Zamień</button></div>}
        {!s.rows[i].some(ticked) && subsOf(it, lib.data).length > 0 && <p className="muted">Możesz zamienić na: {subsOf(it, lib.data).map((x) => x.name).join(', ')}.</p>}
        {up && s.rows[i].some((x) => !x.done && x.t !== 'w' && Number(x.w) === up.from) && <p className="upload"><Icon n="up" size={16} /><span>Ostatnio we wszystkich seriach {up.top} powt. Spróbuj {nf(up.to, 2)} kg.</span><button type="button" className="btn small" onClick={() => setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === i ? r.map((x) => x.done || x.t === 'w' ? x : { ...x, w: String(up.to) }) : r) }))}>Wpisz</button></p>}
        <div className="sets"><div className="srow shead" aria-hidden="true"><span /><span /><span>{UNIT_HEAD[it.u] || 'Powt.'}</span><span>Ciężar (kg)</span><span>Ostatnio</span></div>
          {s.rows[i].map((x, n) => { const was = prevOf(p, s.rows[i], n); return <div className={'srow' + (x.done ? ' done' : '')} key={n}><SetNo sets={s.rows[i]} n={n} name={it.name} onClick={() => setKind({ i, n })} /><button type="button" className="tick" aria-pressed={x.done} aria-label={`S${setLabel(s.rows[i], n).slice(1)} wykonana`} onClick={() => { wakeAudio(); set(i, n, { done: !x.done, r: x.r || String(low) }); if (!x.done && it.rest && !joined && s.rows[i][n + 1]?.t !== 'd' && !switching(i, n)) setRest(Date.now() + (x.t === 'w' ? Math.min(60, it.rest) : it.rest) * 1000) }}><Icon n="check" /></button>
            <input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${it.name}, ${setLabel(s.rows[i], n)}, ${UNITS[it.u || ''].toLowerCase()}`} placeholder={String(low)} value={x.r} onChange={(e) => set(i, n, { r: e.target.value })} />
            <input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${it.name}, ${setLabel(s.rows[i], n)}, ciężar`} placeholder="0" value={x.w} onFocus={(e) => { e.target.dataset.more = alike(s.rows[i], n, ticked) }} onChange={(e) => { const { value, dataset } = e.target; setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === i ? setLoad(r, n, value, Number(dataset.more), ticked) : r) })) }} /><span className="muted prev num">{was ? (was.w ? `${nf(was.w, 2)} × ${nf(was.r)}` : nf(was.r)) : '–'}</span><SetInfo s={x} /></div> })}</div>
        <div className="actions start gap"><button type="button" className="btn small" disabled={s.rows[i].length >= 20} onClick={() => setS({ ...s, rows: s.rows.map((r, a) => a === i ? addSet(r, (x) => ({ w: x?.w || '', r: '', done: false })) : r) })}><Icon n="plus" size={16} /> Seria</button><Sides sets={s.rows[i]} name={it.name} max={20} done={ticked} onChange={(fn) => setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === i ? fn(r) : r) }))} />{setCount(real(s.rows[i])) > it.sets && !s.rows[i].at(-1).done && <button type="button" className="btn small" onClick={() => setS({ ...s, rows: s.rows.map((r, a) => a === i ? dropLast(r, ticked) : r) })}>Usuń ostatnią</button>}{!s.rows[i].some((x) => x.done) && lib.data && <button type="button" className="btn small" onClick={() => setSwap(i)}><Icon n="swap" size={16} /> Zamień</button>}{it.u === 's' && !work && s.rows[i].some((x) => !x.done) && <button type="button" className="btn small" onClick={() => { wakeAudio(); launch({ i, n: s.rows[i].findIndex((x) => !x.done) }, 5) }}><Icon n="clock" size={16} /> Odliczaj</button>}{it.u === 's' && !work && !auto && groups.find((g) => g.includes(i)).flatMap((j) => s.rows[j]).filter((x) => !x.done).length > 1 && s.rows[i].some((x) => !x.done) && <button type="button" className="btn small" onClick={() => { wakeAudio(); launch({ i, n: s.rows[i].findIndex((x) => !x.done) }, 5, true) }}><Icon n="play" size={16} /> Odliczaj wszystkie serie</button>}{/sztang|gryf/i.test(info?.equipment) && <button type="button" className="btn small" onClick={() => setBar(i)}><Icon n="lift" size={16} /> Talerze</button>}{notes[i] === undefined && <button type="button" className="btn small" onClick={() => setNote(i, '')}><Icon n="edit" size={16} /> Notatka</button>}<button type="button" className="btn small hurtbtn" aria-pressed={!!pains[i]} aria-label={`Boli: ${it.name}`} onClick={() => hurts(i)}><Icon n="alert" size={16} /> Boli</button>{canClip && <label className="btn small filmbtn"><Icon n="play" size={16} /> Film dla trenera<input className="sr" type="file" accept="video/*" aria-label={`Film dla trenera: ${it.name}`} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setFilm({ file: f, about: it.name }) }} /></label>}{it.extra && !work && !auto && !s.rows[i].some((x) => x.done) && <button type="button" className="btn small" onClick={() => drop(i)}>Usuń ćwiczenie</button>}</div>
        {pains[i] && <p className="hurt" role="status"><span><b>Przerwij, jeśli ból jest ostry albo narasta.</b> Trener dowie się o tym po zapisaniu treningu. W notatce napisz, gdzie boli.</span></p>}
        {notes[i] !== undefined && <input className="exnote" aria-label={`Notatka: ${it.name}`} placeholder="Na przykład: siedzisko na 4, chwyt szeroki" maxLength={500} autoFocus={!notes[i]} value={notes[i]} onChange={(e) => setNote(i, e.target.value)} />}{notes[i]?.trim() && <button type="button" className="link pinit" onClick={() => { pin(it, notes[i].trim()); setNote(i, undefined) }}><Icon n="pin" size={15} /> Przypnij na stałe, na każdy trening</button>}{(info?.tip || info?.video) && <details className="hints"><summary>Wskazówki</summary>{info.tip && <p>{info.tip}</p>}{info.video && <a href={info.video} target="_blank" rel="noreferrer">Zobacz film</a>}</details>}</section> })}
    {bar !== null && <Plates name={items[bar].name} at={(s.rows[bar].find((x) => !x.done) || s.rows[bar].at(-1))?.w} onAdd={!work && !s.rows[bar].some((x) => x.done || x.t === 'w') ? (l) => { setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === bar ? [...l.map(([w, r]) => ({ w: String(w), r: String(r), t: 'w', done: false })), ...r].slice(0, 20) : r) })); setBar(null) } : null} onClose={() => setBar(null)} />}
    {kind && s.rows[kind.i]?.[kind.n] && <SetKind sets={s.rows[kind.i]} n={kind.n} name={items[kind.i].name} onChange={(x) => set(kind.i, kind.n, x)} onDrop={!work && !s.rows[kind.i][kind.n].done && s.rows[kind.i].length > 1 ? () => { setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === kind.i ? r.filter((_, b) => b !== kind.n) : r) })); setKind(null) } : null} onClose={() => setKind(null)} />}
    {film && <ClipDialog {...film} clientId={me} onClose={() => setFilm(null)} />}
    {past !== null && <Past workouts={d.workouts} item={items[past]} cue={d.cues?.[items[past].exerciseId]} onClose={() => setPast(null)} />}
    {swap !== null && <Swap item={items[swap]} lib={lib.data} used={items.map((x) => x.exerciseId)} onPick={(x) => change(x, swap)} onClose={() => setSwap(null)} />}
    {step && !last && groups[at + 1] && !work && !auto && !groups[at].some((i) => s.rows[i].some(ticked) || s.rings?.[i]) && <button type="button" className="link center postpone" onClick={() => { const next = named(groups[at + 1]); setS((o) => postpone(o, at)); moved.current = true; window.scrollTo(0, 0); toast(`Teraz: ${next}`) }}>Zajęte? Zrób to później</button>}
    {step && !last && <div className="walk"><button type="button" className={'btn' + (full(groups[at]) ? ' primary' : '')} onClick={() => go(at + 1)}><span>{at + 1 === groups.length ? 'Podsumowanie' : <>Dalej: {named(groups[at + 1])}</>}</span><Icon n="right" size={18} /></button></div>}
    {step && last && groups.length > 0 && <section className="panel"><h2>Podsumowanie</h2><ul className="rows">{groups.map((g, k) => { const r = g.flatMap((i) => s.rows[i]), n = r.filter(ticked).length; return <li key={k}><button type="button" className="exrow" onClick={() => go(k)}><span><b className="exname">{named(g)}</b><small>{n === r.length ? 'Gotowe' : n ? `Zostało: ${plural(r.length - n, 'seria', 'serie', 'serii')}` : 'Jeszcze nie zaczęte'}</small></span></button>{n === r.length ? <span className="up"><Icon n="check" /></span> : <span className="num muted">{n}/{r.length}</span>}</li> })}</ul></section>}
    {(!step || last || s.own) && <><button type="button" className={'btn' + (items.length ? '' : ' primary')} disabled={items.length >= 40} onClick={() => setMore(true)}><Icon n="plus" /> Dodaj ćwiczenie</button>
    </>}{more && <AddExercise lib={lib.data} used={items.map((x) => x.exerciseId)} onPick={append} onClose={() => setMore(false)} />}
    {(!step || last) && <><section className="panel"><Effort at={s.effort} onChange={(e) => { const effort = Number(e.target.value); setS((o) => ({ ...o, effort })) }} /><Field textarea label="Jak poszło?" suffix="opcjonalnie" value={s.note} maxLength={2000} onChange={(e) => setS({ ...s, note: e.target.value })} /></section>
    <button className="btn primary big-btn" ref={end} disabled={busy || !count} onClick={finish}>Zakończ trening</button>
    {!count && <p className="muted center">Zaznacz wykonane serie, żeby zapisać trening.</p>}
    {touched && <button className="link center" onClick={async () => { if (await ask('Porzucić ten trening? Wpisane serie znikną.', 'Porzuć trening')) { saveDraft(draftKey, null); nav('/trening', { replace: true }) } }}>Porzuć trening</button>}</>}
    {sum && <Modal title="Trening zapisany" onClose={leave}><dl className="facts"><div><dt>Serie</dt><dd><b className="num">{sum.sets}</b></dd></div><div><dt>Objętość</dt><dd><b className="num">{nf(sum.kg, 0)}</b> kg</dd></div><div><dt>Czas</dt><dd><b className="num">{sum.mins}</b> min</dd></div></dl>{sum.waiting && <p>Nie ma teraz połączenia, więc trening czeka w telefonie. Wyśle się sam, gdy wróci internet.</p>}
      {sum.nth && <div className="reply nth"><strong><Icon n="cup" size={18} /> To Twój {sum.nth}. trening</strong><p>Tyle razy udało Ci się znaleźć na siebie czas. Brawo!</p></div>}{sum.records.length > 0 && <div className="reply"><strong><Icon n="cup" size={18} /> {sum.records.length > 1 ? 'Nowe rekordy' : 'Nowy rekord'}</strong>{sum.records.map((r) => <p key={r.name}>{r.name}: {nf(r.w, 2)} kg <span className="muted">(poprzednio {nf(r.before, 2)} kg)</span></p>)}</div>}<div className="actions gap"><ShareWorkout w={sum.w} className="btn" /><button className="btn primary big-btn" onClick={leave}>Gotowe</button></div></Modal>}
  </div>{work && wleft > 0 && <div className="rest dark"><span>{wleft > work.sec ? 'Przygotuj się' : `S${setLabel(s.rows[work.i], work.n).slice(1)}`}{work.all && groups.find((g) => g.includes(work.i)).length > 1 && <small>{items[work.i].name}</small>}</span><b className="num" role="timer">{wleft > work.sec ? wleft - work.sec : clock(wleft)}</b>{wleft < work.sec && <button className="btn" onClick={() => workDone(work.sec - wleft)}>Koniec</button>}<button className="btn" onClick={() => setWork(null)}>Anuluj</button></div>}{rest && left > 0 && <div className="rest dark"><span>Przerwa{auto && <small>potem seria {auto.n + 1}</small>}</span><b className="num" role="timer">{clock(left)}</b>{!auto && <button className="iconbtn" aria-label="Dźwięk na koniec przerwy" aria-pressed={!quiet} onClick={() => { store.set('morfoza-cisza', quiet ? null : 1); setQuiet(!quiet) }}><Icon n={quiet ? 'mute' : 'sound'} /></button>}{auto ? <button className="btn" onClick={() => setAuto(null)}>Stop</button> : <button className="btn" onClick={() => setRest(rest + 30000)}>+30 s</button>}<button className="btn" onClick={() => auto ? goOn() : setRest(null)}>Pomiń</button></div>}</>
}

// Pytanie trenera: skala i tak/nie to przyciski, liczba ma klawiaturę z cyframi
function Question({ q, kind, name, old, last }) {
  const pick = { scale: [1, 2, 3, 4, 5].map((n) => [String(n), n]), yes: [['tak', 'Tak'], ['nie', 'Nie']] }[kind]
  if (pick) return <fieldset className={'rate' + (kind === 'yes' ? ' two' : '')}><legend>{q}{kind === 'scale' && <span className="muted"> 1 najmniej, 5 najwięcej</span>}</legend><div>{pick.map(([v, l]) => <label key={v}><input type="radio" name={name} value={v} defaultChecked={old === v} /><span>{l}</span></label>)}</div></fieldset>
  if (kind === 'number') return <Field label={q} name={name} type="number" step="any" min="-1000000" max="1000000" inputMode="decimal" defaultValue={old} hint={last ? `ostatnio ${nf(Number(last))}` : undefined} />
  return <Field textarea rows={2} name={name} label={q} defaultValue={old} maxLength={2000} />
}
function ReportForm({ d, reload, draftKey }) {
  const [old] = useState(() => loadDraft(draftKey) || {}), keep = (e) => saveDraft(draftKey, Object.fromEntries([...new FormData(e.currentTarget)].filter(([, x]) => typeof x === 'string')))
  const [photos, setPhotos] = useState({}), [run, busy] = useAction(), nav = useNavigate(), last = d.reports[0]?.data, [uid] = useState(newId)
  const pick = (side) => async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) run(async () => { const j = await toJpeg(f); setPhotos((p) => ({ ...p, [side]: j })) }) }
  const submit = async (e) => { const { note, ...data } = formData(e); data.answers = d.questions.map((q, i) => ({ q, a: data['q' + i] || '', kind: d.questionKinds?.[i] || '' })); if (await run(() => post('/my/reports', { uid, date: iso(), data, note, photos }, { timeout: 300e3 }), 'Raport wysłany')) { saveDraft(draftKey, null); await reload(); nav('/raporty', { replace: true }) } }
  return <><Head title="Raport" sub={d.reports[0] ? `Poprzedni: ${dLong(d.reports[0].date)}` : 'Pierwszy raport to Twój punkt startu'} /><form className="stack" onSubmit={submit} onInput={keep}>
    <section className="panel"><h2>Pomiary</h2><p className="muted">Wymagana jest tylko waga.</p><div className="grid2">{Object.entries(MEASURES).map(([k, [l, u]]) => <Field key={k} name={k} defaultValue={old[k]} label={l} suffix={u} type="number" step="0.1" min={k === 'arm' ? 5 : k === 'thigh' ? 10 : 20} max={k === 'weight' ? 400 : k === 'arm' ? 100 : k === 'thigh' ? 150 : 300} inputMode="decimal" required={k === 'weight'} hint={last?.[k] != null ? `ostatnio ${nf(last[k])}` : undefined} />)}</div></section>
    <section className="panel"><h2>Jak minął ten czas?</h2>{Object.entries(SCORES).map(([k, l]) => <fieldset className="rate" key={k}><legend>{l} <span className="muted">{k === 'stress' ? '1 niski, 5 wysoki' : '1 słabo, 5 świetnie'}</span></legend><div>{[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name={k} value={n} defaultChecked={old[k] === String(n)} required /><span>{n}</span></label>)}</div></fieldset>)}</section>
    {d.questions.length > 0 && <section className="panel form"><h2>Pytania od trenera</h2>{d.questions.map((q, i) => <Question key={q} q={q} kind={d.questionKinds?.[i]} name={'q' + i} old={old['q' + i]} last={last?.answers?.find((x) => x.q === q)?.a} />)}</section>}
    <section className="panel"><h2>Zdjęcia sylwetki</h2><p className="muted">{d.photosDue ? 'Trener prosi o nie przy tym raporcie, ale nie są konieczne. Widzisz je tylko Ty i Twój trener.' : 'Opcjonalnie. Widzisz je tylko Ty i Twój trener.'}</p><div className="upl">{Object.entries(SIDES).map(([k, l]) => <div key={k}><label className={photos[k] ? 'has' : ''}>{photos[k] ? <img src={photos[k]} alt={l} /> : <><Icon n="plus" />{l}</>}<input type="file" accept="image/*" aria-label={`Zdjęcie: ${l}`} onChange={pick(k)} /></label>{photos[k] && <button type="button" className="link" onClick={() => setPhotos({ ...photos, [k]: null })}>Usuń</button>}</div>)}</div></section>
    <section className="panel"><Field textarea name="note" defaultValue={old.note} rows={5} maxLength={4000} label="Co chcesz przekazać trenerowi?" suffix="opcjonalnie" /></section>
    <button className="btn primary big-btn" disabled={busy}>Wyślij raport</button></form></>
}
