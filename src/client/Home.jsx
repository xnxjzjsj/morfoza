import { useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, ago, daysFrom, dLong, DONE, dShort, dWeek, eatenOn, habitOn, inBreak, isAway, iso, macros, mealNow, mealsOn, nextDay, nf, on, perWeek, planned, plural, suppKey, timedText, toDate, upcoming, useApi, weekGoal, weekMean, weighings, zl } from '../lib.js'
import { Empty, formData, Icon, Modal, useTitle, useToast } from '../ui.jsx'
import { Thumb } from '../Figure.jsx'
import { Hello, Hub, Nutrients } from '../look.jsx'
import { FirstSteps, isNew } from './First.jsx'
import { copy, SaveCtx, store } from '../offline.js'
import { Away, goalWay, KindPick, MealCheck, PushNotice, unseen, useKind, useVersions } from '../shared.jsx'
import { habitIcon, TONES } from './Pages.jsx'
import { Goal, MOOD, MoodRow } from '../Goals.jsx'

export const LIB = { get: () => copy.get('cwiczenia'), set: (d) => copy.set('cwiczenia', d) }
// Trening zaczęty na starej wersji planu można dokończyć: szkic pamięta swoje ćwiczenia
export const resumable = (dr, d) => !!dr && (!!dr.items?.length || !!dr.own || (dr.planId === d.plan?.id && dr.updated === d.plan.updated))

const openTasks = (d) => (d.tasks || []).filter((t) => !t.done)
export const taskWhen = (t) => t.done ? `Zrobione ${dLong(t.done)}` : !t.due ? 'Bez terminu' : t.due < iso() ? `Po terminie: ${dLong(t.due)}` : t.due === iso() ? 'Termin mija dzisiaj' : `Do: ${dWeek(t.due)}`
// Rzeczy, które czekają na podopiecznego: najważniejsza na stronie głównej, wszystkie pod dzwonkiem
export function waitingFor(d) {
  const today = iso()
  return [d.privacy && !d.consent && ['/konto', 'alert', d.consentOff ? 'Zgoda na dane jest wycofana' : 'Potwierdź zgodę na dane o zdrowiu', d.consentOff ? 'Nie dodasz nowych treningów ani raportów.' : 'Trener potrzebuje jej, żeby prowadzić Twój plan.'],
    ...unseen('w', d.workouts).slice(0, 1).map((w) => [`/trening#trening-${w.id}`, 'chat', `Trener skomentował: ${w.day}`, w.reply]),
    ...unseen('r', d.reports).slice(0, 1).map((r) => ['/raporty', 'chat', 'Trener odpowiedział na raport', r.reply]),
    d.nextReport <= today && ['/raport', 'report', 'Czas na raport', (d.nextReport === today ? 'Termin mija dzisiaj' : `Termin minął ${ago(d.nextReport)}`) + (d.photosDue ? ', trener prosi też o zdjęcia' : '')],
    d.consent && !d.intake && d.workouts.length < 5 && ['/ankieta', 'edit', 'Wypełnij ankietę startową', 'Zajmie około 2 minut. Trener ułoży na jej podstawie Twój plan.'],
    ...d.payments.filter((p) => !p.paid && p.due <= addDays(today, 3)).map((p) => ['/platnosci', 'money', `${p.title}: ${zl(p.amount)}`, `Termin: ${dLong(p.due)}`]),
    ...d.events.filter((e) => e.answer !== 'ask' && !e.answer).slice(0, 3).map((e) => ['/spotkania', 'cal', `Potwierdź: ${e.title}`, `${dWeek(e.date)}, ${e.time}`])].filter(Boolean)
}
const Strip = ({ x: [to, icon, title, sub] }) => <Link className="notice plain" to={to}><Icon n={icon} /><span><b>{title}</b><small className="twoline">{sub}</small></span><Icon n="right" /></Link>

// Co dalej z treningiem: z tego korzysta nagłówek, karta treningu i środkowy przycisk na dole
export function trainNow(d, draftKey) {
  const today = iso(), done = d.workouts.find((w) => w.date === today), draft = store.get(draftKey), days = d.plan?.data.days || [], has = days.some((x) => x.items.length), k = has ? nextDay(days, d.workouts) : 0
  const live = resumable(draft, d) ? draft : null, fix = has && upcoming(days, d.workouts), away = isAway(d.away)
  return { today, done, live, days, has, k, day: has ? days[k] : null, fix, away, to: live ? '/trening/w-toku' : has ? `/trening/${k}` : '/trening/wlasny', label: live ? 'Wróć do treningu' : has ? 'Zacznij trening' : 'Zapisz własny trening',
    hello: live ? 'Dokończ trening' : done ? 'Dobra robota' : away ? 'Odpoczywaj' : !has ? 'Dzień dobry' : fix && fix.date !== today ? 'Dziś regeneracja' : 'Czas na trening' }
}

export function Today({ d, user, draftKey, unread }) {
  useTitle('')
  const t = trainNow(d, draftKey), [bell, setBell] = useState(false), [at, setAt] = useState(t.today), todo = waitingFor(d), first = user.name.split(' ')[0], goal = d.goals?.find((g) => !g.done), count = todo.length + (unread > 0 ? 1 : 0)
  return <><Hello date={t.today} say={t.hello} name={first} photo={user.photo} count={count} bell="Powiadomienia" onBell={() => setBell(true)} />
    {!d.plan && <FirstSteps d={d} />}<Days d={d} at={at} onPick={setAt} />
    {at === t.today ? <TrainCard t={t} d={d} /> : <OtherDay d={d} date={at} />}
    {t.away && <Strip x={['/wiecej', 'cal', `Przerwa do ${dLong(d.away.to)}`, 'Bez przypomnień o treningu i raporcie.']} />}
    {todo.filter((x) => x[0] !== '/ankieta' || !isNew(d)).slice(0, 2).map((x) => <Strip key={x[0] + x[2]} x={x} />)}
    <Agenda d={d} />{d.diet && <Meals d={d} />}{goal && <Link className="panel goalcard" to="/postepy"><Goal g={goal} d={d} /></Link>}{d.plan && <FirstSteps d={d} />}<PushNotice user={user} />
    {bell && <Modal title="Powiadomienia" onClose={() => setBell(false)}><div className="stack tight">{unread > 0 && <Strip x={['/czat', 'chat', 'Nowa wiadomość od trenera', `Nieprzeczytane: ${unread}`]} />}{todo.map((x) => <Strip key={x[0] + x[2]} x={x} />)}{!count && <Empty title="Nic nie czeka">Wszystko na dziś masz ogarnięte.</Empty>}<PushNotice user={user} /><Link className="link center" to="/konto">Ustawienia powiadomień</Link></div></Modal>}</>
}

// Tydzień od poniedziałku: zrobione, zaplanowane, opuszczone i wolne. Dotknięcie dnia pokazuje jego trening.
const DAY_STATE = { done: 'trening zrobiony', plan: 'trening w planie', lost: 'trening opuszczony', off: 'przerwa', free: 'dzień wolny' }
function dayState(d, date) {
  const today = iso(), since = [d.plan?.since || '', d.plan?.data.mine || ''].sort()[1]
  return d.workouts.some((w) => w.date === date) ? 'done' : inBreak(d.away, date) ? 'off' : !d.plan || !planned(d.plan.data.days, date) ? 'free' : date >= today ? 'plan' : date > since ? 'lost' : 'free'
}
function Days({ d, at, onPick }) {
  const today = iso(), monday = addDays(today, -((toDate(today).getDay() + 6) % 7)), week = weekGoal(d.workouts, d.weekly || perWeek(d.plan?.data.days), d.away)
  return <section className="wstrip" aria-label="Ten tydzień"><div className="days" role="group" aria-label="Dzień">{Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((x) => { const s = dayState(d, x); return <button type="button" key={x} className={`d-${s}${x === today ? ' now' : ''}`} aria-pressed={x === at} aria-label={`${x === today ? 'Dzisiaj' : dWeek(x)}: ${DAY_STATE[s]}`} onClick={() => onPick(x)}><small>{toDate(x).toLocaleDateString('pl-PL', { weekday: 'short' }).replace('.', '')}</small><b className="num">{Number(x.slice(8))}</b><i>{s === 'done' && <Icon n="check" size={11} />}</i></button> })}</div>
    <p>{week.goal > 0 && <span>{week.done} z {plural(week.goal, 'treningu', 'treningów', 'treningów')}{week.row > 1 && `, cel ${week.row} tyg. z rzędu`}</span>}<Link to="/trening">Cały plan <Icon n="right" size={14} /></Link></p></section>
}
const amount = (items) => `${plural(items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}, ${items.some((i) => i.timed) ? items.filter((i) => i.timed).map((i) => timedText(i.timed)).join(', ') : plural(items.reduce((s, i) => s + (Number(i.sets) || 0), 0), 'seria', 'serie', 'serii')}`
// Ile to zwykle trwa: mediana z ostatnich zapisów tego samego treningu
const usual = (d, name) => { const l = d.workouts.filter((w) => w.day === name && w.minutes > 5).slice(0, 5).map((w) => w.minutes).sort((a, b) => a - b); return l.length ? `, zwykle ${l[Math.floor(l.length / 2)]} min` : '' }
function Hero({ tag, title, text, item, foot }) {
  const lib = useApi('/exercises', 0, LIB).data
  return <article className="hero dark"><div><span className="mini-tag">{tag}</span><h2>{title}</h2>{text && <p>{text}</p>}</div>{item && <span className="photo"><Thumb x={{ name: item.name, ...lib?.find((y) => y.id === item.exerciseId) }} /></span>}{foot && <footer>{foot}</footer>}</article>
}
const Go = ({ to, children }) => <Link className="btn accent big-btn" to={to}><Icon n="play" size={18} /> {children}</Link>
function TrainCard({ t, d }) {
  const { done, live, day, fix, today } = t
  if (live) return <Hero tag="W toku" title={live.name} item={live.items?.[0]} foot={<Go to={t.to}>Wróć do treningu</Go>} />
  if (done) return <Hero tag="Na dziś zrobione" title={done.day} text={`${plural(done.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} za Tobą${done.minutes ? `, ${done.minutes} min` : ''}.`} item={done.items[0]} foot={<Link className="btn big-btn" to={`/trening#trening-${done.id}`}>Zobacz wynik</Link>} />
  if (!day?.items.length) return <Hero tag="Trening" title="Plan jest w przygotowaniu" text="Trener udostępni go tutaj." foot={<Link className="btn big-btn" to={t.to}>{t.label}</Link>} />
  const when = t.away ? `Przerwa do ${dShort(d.away.to)}` : !fix ? 'Następny trening' : fix.date === today ? 'Na dziś' : fix.date === addDays(today, 1) ? 'Jutro' : dWeek(fix.date)
  return <Hero tag={when} title={day.name} text={amount(day.items) + usual(d, day.name)} item={day.items[0]} foot={<Go to={t.to}>Zacznij trening</Go>} />
}
function OtherDay({ d, date }) {
  const w = d.workouts.find((x) => x.date === date), day = d.plan?.data.days.find((x) => on(x, date)), s = dayState(d, date)
  if (w) return <Hero tag={`Zrobione, ${dWeek(date)}`} title={w.day} text={`${plural(w.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}${w.minutes ? `, ${w.minutes} min` : ''}`} item={w.items[0]} foot={<Link className="btn big-btn" to={`/trening#trening-${w.id}`}>Zobacz wynik</Link>} />
  if (day && (s === 'plan' || s === 'lost')) return <Hero tag={`${s === 'lost' ? 'Opuszczony, ' : ''}${dWeek(date)}`} title={day.name} text={amount(day.items)} item={day.items[0]} foot={<Link className="btn big-btn" to="/trening">{s === 'lost' ? 'Nadrób albo wpisz wynik' : 'Zobacz ćwiczenia albo przełóż'}</Link>} />
  return <Hero tag={dWeek(date)} title={s === 'off' ? 'Przerwa' : 'Dzień bez treningu'} text={s === 'off' ? 'Plan czeka, aż wrócisz.' : 'Regeneracja też jest częścią planu.'} />
}

// Drobne rzeczy na dziś w jednej liście: nawyki, suplementy, waga i zadania od trenera
const step = (t) => t >= 1000 ? 1000 : t >= 100 ? 50 : t >= 10 ? 5 : t > 1 ? 0.5 : 1
function Agenda({ d }) {
  const today = iso(), save = useContext(SaveCtx), habits = d.habits.filter((h) => habitOn(h, today)), pills = [...new Set((d.diet?.data.supps || []).map(suppKey))], taken = d.supps?.find((x) => x.date === today)?.done || [], got = pills.filter((k) => taken.includes(k)).length, tasks = openTasks(d)
  const weighed = d.weights?.find((w) => w.date === today) || d.reports[0]?.date === today, ok = (h) => (h.logs[today] ?? 0) >= h.target, felt = d.moods && MOOD.every(([k]) => d.moods.find((x) => x.date === today)?.[k] > 0), all = habits.length + (pills.length > 0) + 1 + !!d.moods, done = habits.filter(ok).length + (pills.length > 0 && got === pills.length) + !!weighed + !!felt
  return <section className="panel agenda"><div className="between"><h2>Na dziś</h2><span className="num">{done} z {all}</span></div><div className="bar" aria-hidden="true"><i style={{ width: `${done / all * 100}%` }} /></div><ul>
    {habits.map((h) => { const v = h.logs[today] ?? 0, s = step(h.target), yes = ok(h); return <li key={h.id} className={yes ? 'ok' : ''} style={{ '--tone': TONES[d.habits.indexOf(h) % TONES.length] }}><Link to="/nawyki"><span className="chip"><Icon n={habitIcon(h.name)} size={18} /></span><span><b>{h.name}</b><small className="num">{h.target === 1 ? h.unit || (yes ? 'zrobione' : 'jeszcze nie') : `${nf(v, 2)} z ${nf(h.target, 2)} ${h.unit}`}</small></span></Link>
      <button type="button" className={'tickbtn' + (yes ? ' on' : '')} aria-pressed={yes} aria-label={yes && h.target === 1 ? `${h.name}: cofnij` : `${h.name}: dodaj ${nf(s)}`} onClick={() => save(`/my/habits/${h.id}`, { date: today, value: yes && h.target === 1 ? 0 : Math.round((v + s) * 100) / 100 })}>{yes ? <Icon n="check" size={18} /> : h.target === 1 ? <Icon n="check" size={18} /> : `+${nf(s)}`}</button></li> })}
    {pills.length > 0 && <li className={got === pills.length ? 'ok' : ''} style={{ '--tone': '#8b6cd9' }}><Link to="/suplementy"><span className="chip"><Icon n="pill" size={18} /></span><span><b>Suplementy</b><small className="num">{got} z {pills.length}</small></span><Icon n="right" size={16} /></Link></li>}
    {tasks.slice(0, 3).map((t) => <li key={t.id}><Link to="/nawyki"><span className="chip"><Icon n="flag" size={18} /></span><span><b className="twoline">{t.text}</b><small className={t.due && t.due < today ? 'late' : ''}>{taskWhen(t)}</small></span></Link><button type="button" className="tickbtn" aria-label={`Zrobione: ${t.text}`} onClick={() => save(`/my/tasks/${t.id}`, { on: true })}><Icon n="check" size={18} /></button></li>)}
    <Weigh d={d} />{d.moods && <MoodRow d={d} />}</ul>{tasks.length > 3 && <Link className="link center" to="/nawyki">Wszystkie zadania ({tasks.length})</Link>}</section>
}
function Weigh({ d }) {
  const today = iso(), now = d.weights?.find((w) => w.date === today)?.value, kgs = weighings(d), save = useContext(SaveCtx), toast = useToast(), mean = weekMean(kgs), way = goalWay(kgs, d.goal_kg), inReport = d.reports[0]?.date === today
  const send = (e) => { const b = formData(e); document.activeElement?.blur(); save('/my/weight', { date: today, value: b.value }); toast(b.value ? 'Zapisano wagę' : 'Usunięto pomiar') }
  return <li className={now || inReport ? 'ok' : ''}><Link to="/postepy"><span className="chip"><Icon n="scale" size={18} /></span><span><b>Waga</b><small className="num">{way?.done ? 'Cel osiągnięty' : way ? `Do celu ${nf(way.left)} kg` : mean?.n > 1 ? `Średnia ${nf(mean.value)} kg` : kgs.length ? `Ostatnio ${nf(kgs.at(-1).value)} kg` : 'Najlepiej rano'}</small></span></Link>
    {inReport ? <span className="num">{nf(kgs.at(-1)?.value)} kg</span> : <form className="weigh" key={now} onSubmit={send}><input name="value" type="number" min="20" max="400" step="0.1" inputMode="decimal" aria-label="Waga dzisiaj, kg" placeholder="kg" defaultValue={now} required={now === undefined} /><button className="tickbtn" aria-label="Zapisz wagę"><Icon n="check" size={18} /></button></form>}</li>
}
function Meals({ d }) {
  const [kind, setKind] = useKind(d), [chosen] = useVersions(d.diet, d.meals, kind), meals = mealsOn(d.diet.data, kind, chosen), eaten = DONE(d.meals, d.diet.id, iso()), first = mealNow(meals, eaten), [pick, setPick] = useState(null), timer = useRef(), at = Math.min(pick ?? first, meals.length - 1), m = meals[at]
  useEffect(() => () => clearTimeout(timer.current), [])
  // Odhaczony posiłek zostaje na chwilę, żeby było widać ptaszek; potem karta pokazuje następny
  const show = (i) => { clearTimeout(timer.current); setPick(i) }, stay = () => { show(at); timer.current = setTimeout(() => setPick(null), 1300) }
  const all = macros(meals.flatMap((x) => x.items)), now = eatenOn(d, iso()), one = m && macros(m.items)
  return <section className="panel meals"><div className="between"><h2>Jedzenie</h2><Link className="num" to="/dieta">{nf(now.kcal, 0)} / {nf(all.kcal, 0)} kcal</Link></div>
    <div className="macros"><Nutrients now={now} all={all} /></div>{d.diet.data.rest && <KindPick kind={kind} onPick={(x) => { show(null); setKind(x) }} />}
    {m ? <label className="mealnow" onChange={stay}><MealCheck diet={d.diet} meals={d.meals} k={m.k} kind={kind} /><span><b>{m.at && <time className="num">{m.at}</time>}{m.name}</b><small className="num">{nf(one.kcal, 0)} kcal · B {nf(one.p, 0)} · T {nf(one.f, 0)} · W {nf(one.c, 0)}</small><small className="clip">{m.items.map((i) => i.name).join(', ')}</small></span></label> : <p>Brak posiłków na ten dzień.</p>}
    <div className="dots" role="group" aria-label="Posiłki">{meals.slice(0, 8).map((x, i) => <button key={x.k} type="button" aria-label={`${x.name}${eaten.includes(x.k) ? ', zjedzone' : ''}`} aria-pressed={i === at} className={eaten.includes(x.k) ? 'on' : ''} onClick={() => show(i)}>{eaten.includes(x.k) ? <Icon n="check" size={13} /> : i + 1}</button>)}</div></section>
}

// „Więcej”: trener, wyniki i sprawy współpracy, czyli wszystko, czego nie potrzeba codziennie
export function Extras({ d, user, unread, reload }) {
  useTitle('Więcej')
  const late = d.payments.filter((p) => !p.paid && daysFrom(p.due) >= 0).length, kg = weighings(d).at(-1)
  return <Hub title="Więcej" who={{ name: user.trainer, photo: user.trainerPhoto, text: 'prowadzi Twój plan', to: '/czat', unread }} groups={[
    ['Wyniki', [['/postepy', 'chart', 'Postępy', kg ? `waga ${nf(kg.value)} kg, siła, obwody, zdjęcia` : 'waga, siła, obwody, zdjęcia'], ['/raporty', 'report', 'Raporty', d.nextReport <= iso() ? 'czas na kolejny' : `następny: ${dLong(d.nextReport)}`, d.nextReport <= iso() ? 1 : 0]]],
    ['Współpraca', [['/spotkania', 'cal', 'Spotkania', 'terminy rozmów z trenerem', d.events.filter((e) => !e.answer).length], ['/platnosci', 'money', 'Płatności', late ? 'jest coś do opłacenia' : d.payments.some((p) => !p.paid) ? `następna: ${dLong(d.payments.filter((p) => !p.paid).map((p) => p.due).sort()[0])}` : 'wszystko opłacone', late], ['/materialy', 'book', 'Materiały', 'poradniki i filmy od trenera', d.unreadMaterials], ['/ankieta', 'quiz', 'Ankieta startowa', d.intake ? 'popraw swoje dane' : 'jeszcze niewypełniona']]],
    ['Aplikacja', [['/konto', 'user', 'Konto i ustawienia', 'wygląd, powiadomienia, hasło, pomoc']]]]}><Away at={d.away} path="/my/away" reload={reload} /></Hub>
}
