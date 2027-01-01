import { useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { timedText, isAway, CUTOFF, seatsText, addDays, dShort, dowText, habitOn, habitScore, ago, daysFrom, del, dLong, DONE, eatenOn, dWeek, iso, macros, mealNow, mealsOn, nextDay, nf, perWeek, plural, post, put, suppKey, toDate, upcoming, useApi, weekGoal, weekMean, weighings, zl } from '../lib.js'
import { Empty, Field, formData, Head, Icon, Modal, Spark, useAction, useAsk, useTitle, useToast } from '../ui.jsx'
import { Thumb } from '../Figure.jsx'
import { Card, Face, Key, Nutrients, Reel, Ring, Tiles, Top } from '../look.jsx'
import { ChallengeStrips } from '../Challenge.jsx'
import { FirstSteps, isNew } from './First.jsx'
import { copy, SaveCtx, store } from '../offline.js'
import { Away, DownloadLink, goalWay, KindPick, linkify, MealCheck, PackSum, PushNotice, unseen, useKind, useVersions } from '../shared.jsx'

export const LIB = { get: () => copy.get('cwiczenia'), set: (d) => copy.set('cwiczenia', d) }
// Trening zaczęty na starej wersji planu można dokończyć: szkic pamięta swoje ćwiczenia
export const resumable = (dr, d) => !!dr && (!!dr.items?.length || !!dr.own || (dr.planId === d.plan?.id && dr.updated === d.plan.updated))

const openTasks = (d) => (d.tasks || []).filter((t) => !t.done)
const taskWhen = (t) => t.done ? `Zrobione ${dLong(t.done)}` : !t.due ? 'Bez terminu' : t.due < iso() ? `Po terminie: ${dLong(t.due)}` : t.due === iso() ? 'Termin mija dzisiaj' : `Do: ${dWeek(t.due)}`
// Rzeczy, które czekają na podopiecznego: najważniejsza na stronie głównej, wszystkie pod dzwonkiem
export function waitingFor(d) {
  const today = iso(), left = openTasks(d)
  return [d.privacy && !d.consent && ['/konto', 'alert', d.consentOff ? 'Zgoda na dane jest wycofana' : 'Potwierdź zgodę na dane o zdrowiu', d.consentOff ? 'Nie dodasz nowych treningów ani raportów.' : 'Trener potrzebuje jej, żeby prowadzić Twój plan.'],
    d.nextReport <= today && ['/raport', 'report', 'Czas na raport', (d.nextReport === today ? 'Termin mija dzisiaj' : `Termin minął ${ago(d.nextReport)}`) + (d.photosDue ? ', trener prosi też o zdjęcia' : '')],
    d.consent && !d.intake && d.workouts.length < 5 && ['/ankieta', 'edit', 'Wypełnij ankietę startową', 'Zajmie około 2 minut. Trener ułoży na jej podstawie Twój plan.'],
    ...unseen('w', d.workouts).slice(0, 1).map((w) => [`/trening#trening-${w.id}`, 'chat', `Trener skomentował: ${w.day}`, w.reply]),
    ...unseen('r', d.reports).slice(0, 1).map((r) => ['/raporty', 'chat', 'Trener odpowiedział na raport', r.reply]),
    ...d.payments.filter((p) => !p.paid && p.due <= addDays(today, 3)).map((p) => ['/platnosci', 'money', `${p.title}: ${zl(p.amount)}`, `Termin: ${dLong(p.due)}`]),
    ...d.events.filter((e) => e.answer !== 'ask' && !e.answer).slice(0, 3).map((e) => ['/spotkania', 'cal', `Potwierdź: ${e.title}`, `${dWeek(e.date)}, ${e.time}`]),
    left.length > 0 && ['/nawyki', 'check', left.length > 1 ? `Zadania od trenera: ${left.length}` : left[0].text, left.length > 1 ? left[0].text : taskWhen(left[0])]].filter(Boolean)
}
const Strip = ({ x: [to, icon, title, sub] }) => <Link className="notice dark" to={to}><Icon n={icon} /><span><b>{title}</b><small className="twoline">{sub}</small></span><Icon n="right" /></Link>

export function Today({ d, user, draftKey, unread }) {
  useTitle('')
  const [bell, setBell] = useState(false), todo = waitingFor(d), first = user.name.split(' ')[0]
  return <><Top name={first} photo={user.photo} line="to Twój dzień!"><Key n="bell" label="Powiadomienia" count={todo.length + (unread > 0 ? 1 : 0)} onClick={() => setBell(true)} /><Key n="cal" label="Spotkania" count={d.events.length} to="/spotkania" /></Top>
    {!d.plan && <FirstSteps d={d} />}<Reel label="Dzisiaj">{[<TrainCard key="t" d={d} draftKey={draftKey} />, d.diet && <DietCard key="d" d={d} />, d.habits.length > 0 && <HabitsCard key="h" all={d.habits} />, <WeightCard key="w" d={d} />]}</Reel>
    <Tiles label="Na skróty" list={[['/trening', 'lift', 'Trening'], ['/dieta', 'food', 'Dieta'], ['/suplementy', 'pill', 'Suple', suppsLeft(d)], ['/nawyki', 'flame', 'Nawyki', openTasks(d).length], ['/raporty', 'report', 'Raporty'], ['/postepy', 'chart', 'Postępy']]} />
    {isAway(d.away) && <Strip x={['/trener', 'cal', `Przerwa do ${dLong(d.away.to)}`, 'Bez przypomnień o treningu i raporcie.']} />}{d.plan && <FirstSteps d={d} />}{todo.filter((x) => x[0] !== '/ankieta' || !isNew(d)).slice(0, 2).map((x) => <Strip key={x[0] + x[2]} x={x} />)}<ChallengeStrips list={d.challenges} /><PushNotice user={user} />
    {bell && <Modal title="Powiadomienia" onClose={() => setBell(false)}><div className="stack tight">{unread > 0 && <Strip x={['/czat', 'chat', 'Nowa wiadomość od trenera', `Nieprzeczytane: ${unread}`]} />}{todo.map((x) => <Strip key={x[0] + x[2]} x={x} />)}{!todo.length && !unread && <Empty title="Nic nie czeka">Wszystko na dziś masz ogarnięte.</Empty>}<PushNotice user={user} /><Link className="link center" to="/konto">Ustawienia powiadomień</Link></div></Modal>}</>
}
const Dots = ({ n, of, label }) => of > 0 && <span className="dots" role="img" aria-label={label}>{Array.from({ length: Math.min(of, 7) }, (_, i) => <i key={i} className={i < n ? 'on' : ''}>{i + 1}</i>)}</span>
function TrainCard({ d, draftKey }) {
  const today = iso(), done = d.workouts.find((w) => w.date === today), draft = store.get(draftKey), days = d.plan?.data.days || [], lib = useApi('/exercises', 0, LIB).data
  const has = days.some((x) => x.items.length), k = has ? nextDay(days, d.workouts) : 0, day = has ? days[k] : null, fix = has && upcoming(days, d.workouts), week = weekGoal(d.workouts, d.weekly || perWeek(days), d.away)
  const dots = <Dots n={week.done} of={week.goal} label={`Treningi w tym tygodniu: ${week.done} z ${week.goal}`} />
  if (resumable(draft, d)) return <Card title="Trening" aside={dots} className="hero" foot={<Link className="btn accent big-btn" to="/trening/w-toku">Wróć do treningu</Link>}><div><span className="mini-tag">W toku</span><h3>{draft.name}</h3></div></Card>
  if (done) return <Card title="Trening" aside={dots} className="hero" foot={<span className="done-line"><Icon n="check" size={18} /> Na dziś zrobione</span>}><Ring value={week.goal ? week.done / week.goal : 1} size={64}>{week.done}{week.goal > 0 && `/${week.goal}`}</Ring><div><h3>{done.day}</h3><p>{plural(done.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} za Tobą.{week.row > 1 && ` Cel wykonany ${week.row} tyg. z rzędu.`}</p></div></Card>
  if (!day?.items.length) return <Card title="Trening" aside={dots} className="hero" foot={<Link className="btn big-btn" to="/trening/wlasny">Zapisz własny trening</Link>}><div><h3>Plan jest w przygotowaniu</h3><p>Trener udostępni go tutaj.</p></div></Card>
  const x = day.items[0], when = isAway(d.away) ? `Przerwa do ${dShort(d.away.to)}` : !fix ? 'Następny trening' : fix.date === today ? 'Na dziś' : fix.date === addDays(today, 1) ? 'Jutro' : dWeek(fix.date)
  return <Card title="Trening" aside={dots} className="hero" foot={<Link className="btn accent big-btn" to={`/trening/${k}`}>Zacznij trening</Link>}><span className="photo"><Thumb x={{ name: x.name, ...lib?.find((y) => y.id === x.exerciseId) }} /></span><div><span className="mini-tag">{when}</span><h3>{day.name}</h3><p>{plural(day.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}, {day.items.some((i) => i.timed) ? day.items.filter((i) => i.timed).map((i) => timedText(i.timed)).join(', ') : plural(day.items.reduce((s, i) => s + (Number(i.sets) || 0), 0), 'seria', 'serie', 'serii')}</p></div></Card>
}
function DietCard({ d }) {
  const [kind, setKind] = useKind(d), [chosen] = useVersions(d.diet, d.meals, kind), meals = mealsOn(d.diet.data, kind, chosen), eaten = DONE(d.meals, d.diet.id, iso()), first = mealNow(meals, eaten), [pick, setPick] = useState(null), timer = useRef(), at = Math.min(pick ?? first, meals.length - 1), m = meals[at]
  useEffect(() => () => clearTimeout(timer.current), [])
  // Odhaczony posiłek zostaje na chwilę, żeby było widać ptaszek; potem karta pokazuje następny
  const show = (i) => { clearTimeout(timer.current); setPick(i) }, stay = () => { show(at); timer.current = setTimeout(() => setPick(null), 1300) }
  const all = macros(meals.flatMap((x) => x.items)), now = eatenOn(d, iso()), one = m && macros(m.items)
  return <Card title={meals.length > 3 ? 'Dieta' : 'Plan żywieniowy'} className="diet" aside={<span className="dots" role="group" aria-label="Posiłki">{meals.slice(0, 6).map((x, i) => <button key={x.k} type="button" aria-label={`${x.name}${eaten.includes(x.k) ? ', zjedzone' : ''}`} aria-pressed={i === at} className={eaten.includes(x.k) ? 'on' : ''} onClick={() => show(i)}>{i + 1}</button>)}</span>}
    foot={<><Nutrients now={now} all={all} /><Link className="kcal num" to="/dieta">{nf(now.kcal, 0)} / {nf(all.kcal, 0)} kcal</Link></>}>
    {d.diet.data.rest && <KindPick kind={kind} onPick={(x) => { show(null); setKind(x) }} />}{m ? <label className="mealnow" onChange={stay}><MealCheck diet={d.diet} meals={d.meals} k={m.k} kind={kind} /><span><b>{m.at && <time className="num">{m.at}</time>}{m.name}</b><small className="num">{nf(one.kcal, 0)} kcal · B {nf(one.p, 0)} · T {nf(one.f, 0)} · W {nf(one.c, 0)}</small><small className="clip">{m.items.map((i) => i.name).join(', ')}</small></span></label> : <p>Brak posiłków na ten dzień.</p>}</Card>
}
function HabitsCard({ all }) {
  const today = iso(), list = all.filter((h) => habitOn(h, today)), ok = list.filter((h) => (h.logs[today] ?? 0) >= h.target).length
  return <Card title="Nawyki" aside={<span className="num">{ok} z {list.length}</span>} foot={<Link className="btn big-btn" to="/nawyki">Uzupełnij dzisiaj</Link>}><div className="habrow">{!list.length && <p>Na dzisiaj nic nie zaplanowano.</p>}{list.slice(0, 4).map((h, i) => <Link key={h.id} to="/nawyki" style={{ '--tone': TONES[i % TONES.length] }}><Ring value={(h.logs[today] ?? 0) / h.target} size={54}><Icon n={habitIcon(h.name)} size={20} /></Ring><small className="clip">{h.name}</small></Link>)}</div></Card>
}
function WeightCard({ d }) {
  const today = iso(), now = d.weights?.find((w) => w.date === today)?.value, kgs = weighings(d), save = useContext(SaveCtx), toast = useToast(), mean = weekMean(kgs), way = goalWay(kgs, d.goal_kg)
  return <Card title="Waga" aside={kgs.length > 0 && <Link className="num" to="/postepy">{nf(kgs.at(-1).value)} kg</Link>} foot={d.reports[0]?.date === today ? <Link className="btn big-btn" to="/postepy">Zobacz postępy</Link> : <form className="weigh" key={now} onSubmit={(e) => { const b = formData(e); document.activeElement?.blur(); save('/my/weight', { date: today, value: b.value }); toast(b.value ? 'Zapisano wagę' : 'Usunięto pomiar') }}><input name="value" type="number" min="20" max="400" step="0.1" inputMode="decimal" aria-label="Waga dzisiaj, kg" placeholder="Waga dzisiaj, kg" defaultValue={now} required={now === undefined} /><button className="btn accent">Zapisz</button></form>}>
    <div className="t-p wide-spark"><Spark values={kgs.slice(-14).map((p) => p.value)} /><p>{way?.done ? 'Cel osiągnięty' : way ? `Do celu: ${nf(way.left)} kg` : mean?.n > 1 ? `Średnia z 7 dni: ${nf(mean.value)} kg` : 'Najlepiej rano, przed śniadaniem'}</p></div></Card>
}

export function MeetingsPage({ d, reload }) { return <><Head title="Spotkania" />{d.packs && <section className="panel packs"><h2>Pakiet spotkań</h2><PackSum k={d.packs} dates /></section>}<Meetings list={d.events} reload={reload} slots={d.slots || []} /></> }
// Godziny wystawione przez trenera: dotknięcie godziny pokazuje szczegóły, drugie zapisuje
function Slots({ list, reload }) {
  const [sel, setSel] = useState(null), [all, setAll] = useState(false), [run, busy] = useAction(), days = [...new Set(list.map((s) => s.date))], shown = all ? days : days.slice(0, 5)
  const book = async () => { await run(() => post(`/my/slots/${sel.id}`), 'Termin zarezerwowany'); setSel(null); reload() }
  return <section className="panel slots"><h2>Wolne terminy</h2><p className="muted">Wybierz godzinę, żeby się zapisać.</p>
    {shown.map((d) => <div key={d} className="slotday"><h3>{dWeek(d)}</h3><div className="slotlist">{list.filter((s) => s.date === d).map((s) => <button type="button" key={s.id} disabled={!s.free} onClick={() => setSel(s)}><b className="num">{s.time}</b><span>{s.title}</span><small>{s.minutes} min{s.seats > 1 && `, ${s.free ? seatsText(s.free) : 'brak miejsc'}`}</small></button>)}</div></div>)}
    {days.length > shown.length && <button type="button" className="btn small" onClick={() => setAll(true)}>Pokaż kolejne dni ({days.length - shown.length})</button>}
    {sel && <Modal title={sel.title} onClose={() => setSel(null)}><p>{dWeek(sel.date)}, {sel.time}, {sel.minutes} min{sel.seats > 1 && <><br />{seatsText(sel.free)} z {sel.seats}</>}</p><p className="muted">Zrezygnować możesz {CUTOFF.find(([h]) => h === sel.cutoff)?.[1] || `do ${sel.cutoff} godzin przed`}.</p><div className="actions"><button type="button" className="btn primary" disabled={busy} onClick={book}>Zapisz się</button></div></Modal>}</section>
}
function Meetings({ list, reload, slots }) {
  const [add, setAdd] = useState(false), [run, busy] = useAction()
  const send = async (e) => { const b = formData(e); if (await run(() => post('/my/events', b), 'Wysłano propozycję')) { setAdd(false); reload() } }
  return <><section className="panel meet"><div className="between"><h2>Najbliższe</h2></div>
    {list.length > 0 && <ul className="rows">{list.map((e) => <li key={e.id}><span><b>{e.title}</b><small>{dWeek(e.date)}, {e.minutes} min</small>{e.answer === 'ask' ? <small>Czeka na odpowiedź trenera</small> : DownloadLink(`/events/${e.id}/ics`, 'Dodaj do kalendarza', 'cal')}</span><b className="num">{e.time}</b>{e.answer === 'ask' ? <button className="btn small" disabled={busy} onClick={() => run(() => del(`/my/events/${e.id}`).then(reload), 'Wycofano propozycję')}>Wycofaj</button> : e.slot ? <Leave e={e} reload={reload} /> : <Going e={e} reload={reload} />}</li>)}</ul>}{!list.length && <Empty title="Brak spotkań">Tu zobaczysz konsultacje i treningi umówione z trenerem.</Empty>}
    {add && <Modal title="Zaproponuj termin" onClose={() => setAdd(false)}><form className="form" onSubmit={send}><Field label="Czego dotyczy" name="title" defaultValue="Konsultacja" required maxLength={120} />
      <div className="grid2"><Field label="Data" name="date" type="date" min={addDays(iso(), 1)} max={addDays(iso(), 90)} defaultValue={addDays(iso(), 1)} required /><Field label="Godzina" name="time" type="time" defaultValue="17:00" required /><Field label="Czas trwania" suffix="min" name="minutes" type="number" inputMode="numeric" min="5" max="1440" defaultValue="30" required /></div>
      <div className="actions"><button className="btn primary" disabled={busy}>Wyślij trenerowi</button></div></form></Modal>}</section>{slots.length > 0 && <Slots list={slots} reload={reload} />}<button type="button" className={'btn wide-btn' + (slots.length ? '' : ' primary')} onClick={() => setAdd(true)}><Icon n="plus" size={18} /> Zaproponuj termin</button>{!import.meta.env.VITE_PREVIEW && <p className="center"><Link to="/konto#kalendarz">Pokaż w kalendarzu telefonu</Link></p>}</>
}
// Termin wybrany z listy trenera: można zrezygnować, dopóki pozwala na to trener
function Leave({ e, reload }) {
  const [run, busy] = useAction(), ask = useAsk(), leave = async () => { if (await ask('Zrezygnować z tego terminu?', 'Zrezygnuj')) { await run(() => del(`/my/slots/${e.slot}`), 'Zrezygnowano z terminu'); reload() } }
  return e.late ? <small className="wide-note">Na rezygnację w aplikacji jest za późno. <Link to="/czat">Napisz do trenera</Link></small> : <span className="ops">{!e.answer && <button className="btn small" disabled={busy} onClick={() => run(() => put(`/my/events/${e.id}`, { answer: 'yes' }).then(reload), 'Potwierdzono')}>Będę</button>}<button className="btn small" disabled={busy} onClick={leave}>Zrezygnuj</button></span>
}
// Druga próba tego samego przycisku cofa odpowiedź
function Going({ e, reload }) {
  const [run, busy] = useAction()
  return <span className="seg going" role="group" aria-label={`Odpowiedź: ${e.title}, ${dWeek(e.date)}`}>{[['yes', 'Będę', 'Potwierdzono'], ['no', 'Nie mogę', 'Zapisano, trener to zobaczy']].map(([k, l, ok]) => <button key={k} type="button" disabled={busy} aria-pressed={e.answer === k} onClick={() => run(() => put(`/my/events/${e.id}`, { answer: e.answer === k ? '' : k }).then(reload), e.answer === k ? 'Cofnięto odpowiedź' : ok)}>{l}</button>)}</span>
}

export const TONES = ['#d667b4', '#17a9bd', '#e0743f', '#4f7fe6', '#c4901c', '#8b6cd9']
const KINDS = [[/krok|spacer|chod|bieg|rower/i, 'walk'], [/wod|płyn|nawod|napoj/i, 'drop'], [/sen|snu|spa|śpi|łóżk/i, 'moon'], [/czyt|książ|nauk/i, 'book'], [/owoc|warzyw|białk|jedz|posił|kalor/i, 'food'], [/słoń|dwór|powietrz|witam/i, 'sun'], [/trening|rozciąg|mobil|ćwicz/i, 'lift']]
const habitIcon = (name) => KINDS.find(([re]) => re.test(name))?.[1] || 'heart'
export function Habits({ d }) {
  const today = iso(), week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)), [at, setAt] = useState(today), due = (x) => d.habits.filter((h) => habitOn(h, x) || h.logs[x] > 0), list = due(at)
  return <><Head title="Nawyki" /><Tasks list={d.tasks || []} />{!d.habits.length ? d.tasks?.length ? null : <Empty title="Nie masz jeszcze nawyków">Trener może dodać na przykład kroki, wodę albo sen.</Empty> : <>
    <div className="days" role="group" aria-label="Dzień">{week.map((x) => <button type="button" key={x} aria-pressed={x === at} aria-label={x === today ? 'Dzisiaj' : dWeek(x)} onClick={() => setAt(x)}><small>{toDate(x).toLocaleDateString('pl-PL', { weekday: 'short' }).replace('.', '')}</small><b className="num">{Number(x.slice(8))}</b><i className={due(x).length && due(x).every((h) => (h.logs[x] ?? 0) >= h.target) ? 'on' : ''} /></button>)}</div>
    <div className="stack tight">{list.map((h) => <Habit away={d.away} key={h.id + at} h={h} date={at} from={week[0]} tone={TONES[d.habits.indexOf(h) % TONES.length]} />)}{!list.length && <Empty title="Na ten dzień nie ma nawyków" />}</div>
    <h2 className="sec">Ostatnie 30 dni</h2><section className="panel"><ul className="rows">{d.habits.map((h, i) => { const x = habitScore(h, addDays(today, -29), today, d.away); return <li key={h.id} style={{ '--tone': TONES[i % TONES.length] }}><span><b>{h.name}</b><small>{h.dow?.length ? dowText(h) : 'codziennie'}</small></span><span className="num">{x.hit} z {x.of}</span><Ring value={x.of ? x.hit / x.of : 0} size={50}><small className="num">{x.of ? Math.round(x.hit / x.of * 100) : 0}%</small></Ring></li> })}</ul></section></>}</>
}
// Jednorazowe rzeczy od trenera; odhaczenie działa też bez zasięgu
function Tasks({ list }) {
  const send = useContext(SaveCtx)
  return list.length > 0 && <section className="panel jobs"><h2>Zadania od trenera</h2>{list.map((t) => <label className={'check' + (t.done ? ' off' : '')} key={t.id}><input type="checkbox" checked={!!t.done} onChange={(e) => send(`/my/tasks/${t.id}`, { on: e.target.checked })} /><span><span className="pre">{linkify(t.text)}</span><small className={!t.done && t.due < iso() && t.due ? 'late' : ''}>{taskWhen(t)}</small></span></label>)}</section>
}
function Habit({ h, date, from, tone, away }) {
  const v = h.logs[date] ?? 0, [val, setVal] = useState(v), send = useContext(SaveCtx), x = habitScore(h, from, iso(), away)
  useEffect(() => setVal(v), [v])
  const step = h.target >= 1000 ? 1000 : h.target >= 100 ? 50 : h.target >= 10 ? 5 : h.target > 1 ? 0.5 : 1
  const save = (n) => { const x = Math.max(0, Math.round(n * 100) / 100); setVal(x); if (x !== v) send(`/my/habits/${h.id}`, { date, value: x }) }
  return <section className="panel habit" style={{ '--tone': tone }}><span className="hicon"><Icon n={habitIcon(h.name)} size={26} /></span><div className="hname2"><b>{h.name}</b><span><i className="htag">cel {nf(h.target, 2)} {h.unit}</i>{h.dow?.length > 0 && <i className="htag">{dowText(h)}</i>}{x.of > 0 && <i className="htag">{x.hit} z {x.of} dni</i>}</span></div><Ring value={v / h.target} size={54} />
    <span className="stepper"><button type="button" aria-label={`${h.name}: mniej`} onClick={() => save(Number(val) - step)}>−</button><input aria-label={h.name} type="number" min="0" step="any" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => save(Number(val) || 0)} /><button type="button" aria-label={`${h.name}: więcej`} onClick={() => save(Number(val) + step)}>+</button></span></section>
}
// Ile suplementów zostało na dziś. Tylko u osób, które je odhaczają, żeby licznik nie wisiał bez potrzeby.
const suppsLeft = (d) => { const keys = new Set((d.diet?.data.supps || []).map(suppKey)), done = d.supps?.find((x) => x.date === iso())?.done || []; return d.supps?.some((x) => x.done.length) ? [...keys].filter((k) => !done.includes(k)).length : 0 }
export function Supps({ d }) {
  const list = d.diet?.data.supps || [], today = iso(), done = d.supps?.find((x) => x.date === today)?.done || [], save = useContext(SaveCtx), taken = (x) => done.includes(suppKey(x))
  return <><Head title="Suplementy" sub={list.length > 0 ? `Dzisiaj ${list.filter(taken).length} z ${list.length}` : undefined} />{list.length ? <div className="stack tight">{list.map((x, i) => <label className="panel dose" key={i} style={{ '--tone': TONES[i % TONES.length] }}><span className="hicon"><Icon n="pill" size={26} /></span><span className="hname2"><b>{x.name}</b><span>{x.dose && <i className="htag">{x.dose}</i>}{x.when && <i className="htag">{x.when}</i>}</span></span><input type="checkbox" className="mealtick" checked={taken(x)} aria-label={`Wzięte: ${suppKey(x)}`} onChange={(e) => save('/my/supps', { date: today, supp: suppKey(x), on: e.target.checked })} /></label>)}</div> : <Empty title="Brak suplementów">Jeśli trener coś zaleci, zobaczysz tu nazwę, dawkę i porę.</Empty>}</>
}
export function Coach({ d, user, unread, reload }) {
  const late = d.payments.filter((p) => !p.paid && daysFrom(p.due) >= 0).length
  return <><Head title="Trener" /><section className="profile"><Face name={user.trainer} photo={user.trainerPhoto} big /><h2>{user.trainer}</h2><p>prowadzi Twój plan</p><Link className="btn accent" to="/czat"><Icon n="chat" size={18} /> Napisz</Link></section>
    <Tiles label="Współpraca" list={[['/spotkania', 'cal', 'Spotkania', d.events.filter((e) => !e.answer).length], ['/platnosci', 'money', 'Płatności', late], ['/materialy', 'book', 'Materiały', d.unreadMaterials], ['/czat', 'chat', 'Czat', unread], ['/ankieta', 'quiz', 'Ankieta'], ['/konto', 'user', 'Konto']]} /><ChallengeStrips list={d.challenges} all /><Away at={d.away} path="/my/away" reload={reload} /></>
}
export const Payments = ({ list, info }) => { const [run] = useAction(); return <><Head title="Płatności" />{!list.length ? <Empty title="Brak płatności" /> : <section className="panel">{info && list.some((p) => !p.paid) && <div className="payinfo"><small>Dane do wpłaty</small><p className="pre">{info}</p><button className="btn small" onClick={() => run(() => navigator.clipboard.writeText(info), 'Skopiowano')}><Icon n="copy" size={16} /> Kopiuj</button></div>}<ul className="rows">{list.map((p) => <li key={p.id}><span><b>{p.title}</b><small>{p.paid ? `opłacono ${dLong(p.paid)}` : `termin ${dLong(p.due)}`}</small></span><b className="num">{zl(p.amount)}</b></li>)}</ul></section>}</> }
