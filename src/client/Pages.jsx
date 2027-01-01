// Strony podopiecznego poza „Dziś” i treningiem: nawyki, suplementy, spotkania, płatności
import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CUTOFF, addDays, dowText, habitOn, habitScore, del, dLong, dWeek, iso, nf, post, put, suppKey, toDate, zl } from '../lib.js'
import { Empty, Field, formData, Head, Icon, Modal, useAction, useAsk } from '../ui.jsx'
import { Ring } from '../look.jsx'
import { SaveCtx } from '../offline.js'
import { DownloadLink, linkify } from '../shared.jsx'
import { taskWhen } from './Home.jsx'

export function MeetingsPage({ d, reload }) { return <><Head title="Spotkania" /><Meetings list={d.events} reload={reload} slots={d.slots || []} /></> }
// Godziny wystawione przez trenera: dotknięcie godziny pokazuje szczegóły, drugie zapisuje
function Slots({ list, reload }) {
  const [sel, setSel] = useState(null), [all, setAll] = useState(false), [run, busy] = useAction(), days = [...new Set(list.map((s) => s.date))], shown = all ? days : days.slice(0, 5)
  const book = async () => { await run(() => post(`/my/slots/${sel.id}`), 'Termin zarezerwowany'); setSel(null); reload() }
  return <section className="panel slots"><h2>Wolne terminy</h2><p className="muted">Wybierz godzinę, żeby się zapisać.</p>
    {shown.map((d) => <div key={d} className="slotday"><h3>{dWeek(d)}</h3><div className="slotlist">{list.filter((s) => s.date === d).map((s) => <button type="button" key={s.id} onClick={() => setSel(s)}><b className="num">{s.time}</b><span>{s.title}</span><small>{s.minutes} min</small></button>)}</div></div>)}
    {days.length > shown.length && <button type="button" className="btn small" onClick={() => setAll(true)}>Pokaż kolejne dni ({days.length - shown.length})</button>}
    {sel && <Modal title={sel.title} onClose={() => setSel(null)}><p>{dWeek(sel.date)}, {sel.time}, {sel.minutes} min</p><p className="muted">Zrezygnować możesz {CUTOFF.find(([h]) => h === sel.cutoff)?.[1] || `do ${sel.cutoff} godzin przed`}.</p><div className="actions"><button type="button" className="btn primary" disabled={busy} onClick={book}>Zapisz się</button></div></Modal>}</section>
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
export const habitIcon = (name) => KINDS.find(([re]) => re.test(name))?.[1] || 'heart'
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
export function Supps({ d }) {
  const list = d.diet?.data.supps || [], today = iso(), done = d.supps?.find((x) => x.date === today)?.done || [], save = useContext(SaveCtx), taken = (x) => done.includes(suppKey(x))
  return <><Head title="Suplementy" sub={list.length > 0 ? `Dzisiaj ${list.filter(taken).length} z ${list.length}` : undefined} />{list.length ? <div className="stack tight">{list.map((x, i) => <label className="panel dose" key={i} style={{ '--tone': TONES[i % TONES.length] }}><span className="hicon"><Icon n="pill" size={26} /></span><span className="hname2"><b>{x.name}</b><span>{x.dose && <i className="htag">{x.dose}</i>}{x.when && <i className="htag">{x.when}</i>}</span></span><input type="checkbox" className="mealtick" checked={taken(x)} aria-label={`Wzięte: ${suppKey(x)}`} onChange={(e) => save('/my/supps', { date: today, supp: suppKey(x), on: e.target.checked })} /></label>)}</div> : <Empty title="Brak suplementów">Jeśli trener coś zaleci, zobaczysz tu nazwę, dawkę i porę.</Empty>}</>
}
export const Payments = ({ list, info }) => { const [run] = useAction(); return <><Head title="Płatności" />{!list.length ? <Empty title="Brak płatności" /> : <section className="panel">{info && list.some((p) => !p.paid) && <div className="payinfo"><small>Dane do wpłaty</small><p className="pre">{info}</p><button className="btn small" onClick={() => run(() => navigator.clipboard.writeText(info), 'Skopiowano')}><Icon n="copy" size={16} /> Kopiuj</button></div>}<ul className="rows">{list.map((p) => <li key={p.id}><span><b>{p.title}</b><small>{p.paid ? `opłacono ${dLong(p.paid)}` : `termin ${dLong(p.due)}`}</small></span><b className="num">{zl(p.amount)}</b></li>)}</ul></section>}</> }
