// Cele z terminem i codzienne samopoczucie: wspólne dla trenera i podopiecznego
import { useContext, useState } from 'react'
import { addDays, daysFrom, del, dLong, dShort, iso, MEASURES, measured, nf, plural, post, put, real, toDate } from './lib.js'
import { Confirm, Field, formData, Icon, IconBtn, Modal, useAction } from './ui.jsx'
import { Ring } from './look.jsx'
import { SaveCtx } from './offline.js'

// Gdzie jest teraz: obwód z pomiarów, ciężar z treningów (najlepszy z ostatnich 8 tygodni), a własny wynik z wpisu
function goalNow(g, d) {
  const [kind, key] = g.kind.split(':')
  if (kind === 'size') return measured(key, d).at(-1)?.value ?? g.start
  if (kind === 'lift') { const l = d.workouts.filter((w) => w.date >= addDays(iso(), -56)).flatMap((w) => w.items.filter((i) => i.exerciseId === Number(key)).flatMap((i) => real(i.sets).map((s) => s.w))); return l.length ? Math.max(...l) : g.start }
  return g.value ?? g.start
}
const partOf = (g, now) => Math.min(1, Math.max(0, (now - g.start) / (g.target - g.start)))
const unitOf = (g) => { const [k, key] = g.kind.split(':'); return k === 'size' ? MEASURES[key][1] : k === 'lift' ? 'kg' : g.unit }
const dueText = (g) => { const n = -daysFrom(g.due); return n < 0 ? `termin minął ${dShort(g.due)}` : n === 0 ? 'termin mija dzisiaj' : `do ${dShort(g.due)}, ${plural(n, 'dzień', 'dni', 'dni')}` }
// Kółko z procentem i trzy liczby: start, teraz, cel
export function Goal({ g, d, children }) {
  const now = goalNow(g, d), part = partOf(g, now), u = unitOf(g), ok = part >= 1
  return <article className={'goal' + (ok || g.done ? ' ok' : '')}><Ring value={part} size={64}>{ok ? <Icon n="check" size={22} /> : `${Math.round(part * 100)}%`}</Ring><div><b>{g.title}</b><small>{g.done ? `zakończony ${dShort(g.done)}` : ok ? 'osiągnięty' : g.due ? dueText(g) : 'bez terminu'}</small><p className="num"><span>start {nf(g.start, 2)}</span><span><b>teraz {nf(now, 2)}</b></span><span>cel {nf(g.target, 2)} {u}</span></p></div>{children}</article>
}
export function GoalList({ d, trainer, clientId, reload }) {
  const [edit, setEdit] = useState(null), [rm, setRm] = useState(null), [old, setOld] = useState(false), list = d.goals || [], live = list.filter((g) => !g.done), past = list.filter((g) => g.done), save = useContext(SaveCtx), [run] = useAction()
  if (!trainer && !live.length) return null
  const finish = (g) => run(() => put(`/goals/${g.id}`, { ...g, done: iso() }).then(reload), 'Cel zakończony')
  return <section className="panel goals"><div className="between"><h2>Cele</h2>{trainer && <button type="button" className="btn small" onClick={() => setEdit({})}><Icon n="plus" size={16} /> Nowy cel</button>}</div>
    {!live.length && <p className="muted">Ustal jeden konkretny cel, na przykład 100 kg w przysiadzie do końca marca. Postęp policzy się sam z treningów i pomiarów.</p>}
    {live.map((g) => <Goal key={g.id} g={g} d={d}>{trainer ? <span className="ops"><IconBtn n="check" label={`Zakończ cel: ${g.title}`} onClick={() => finish(g)} /><IconBtn n="edit" label={`Popraw cel: ${g.title}`} onClick={() => setEdit(g)} /></span>
      : g.kind === 'own' && <form className="weigh" key={g.value} onSubmit={(e) => { const b = formData(e); document.activeElement?.blur(); save(`/my/goals/${g.id}`, { value: b.value }) }}><input name="value" type="number" step="any" inputMode="decimal" required aria-label={`${g.title}: ile jest teraz`} placeholder={g.unit || 'teraz'} /><button className="tickbtn" aria-label={`Zapisz wynik: ${g.title}`}><Icon n="check" size={18} /></button></form>}</Goal>)}
    {trainer && past.length > 0 && <button type="button" className="link" onClick={() => setOld(!old)}>{old ? 'Ukryj zakończone' : `Zakończone (${past.length})`}</button>}{old && past.map((g) => <Goal key={g.id} g={g} d={d}><IconBtn n="trash" label={`Usuń cel: ${g.title}`} onClick={() => setRm(g)} /></Goal>)}
    {edit && <GoalForm g={edit} d={d} clientId={clientId} reload={reload} onRemove={() => { setRm(edit); setEdit(null) }} onClose={() => setEdit(null)} />}
    {rm && <Confirm title={`Usunąć cel: ${rm.title}?`} text="Treningi i pomiary zostają." action="Usuń cel" onClose={() => setRm(null)} onYes={() => del(`/goals/${rm.id}`).then(reload)} />}</section>
}
function GoalForm({ g, d, clientId, reload, onRemove, onClose }) {
  const lifts = [...new Map(d.workouts.flatMap((w) => w.items.filter((i) => real(i.sets).some((s) => s.w > 0)).map((i) => [i.exerciseId, i.name])))].slice(0, 40)
  const [kind, setKind] = useState(g.kind || (lifts.length ? `lift:${lifts[0][0]}` : 'size:waist')), [run, busy] = useAction(), now = goalNow({ kind, start: '' }, d)
  const names = { ...Object.fromEntries(lifts.map(([id, n]) => [`lift:${id}`, n])), ...Object.fromEntries(Object.entries(MEASURES).filter(([k]) => k !== 'weight').map(([k, [l]]) => [`size:${k}`, l])) }, u = kind === 'own' ? '' : unitOf({ kind })
  if (g.kind && !names[g.kind] && g.kind !== 'own') names[g.kind] = g.title
  const save = async (e) => { const b = { ...formData(e), kind }; if (await run(() => g.id ? put(`/goals/${g.id}`, { ...b, done: g.done }) : post(`/clients/${clientId}/goals`, b), g.id ? 'Zapisano zmiany' : 'Dodano cel')) { onClose(); reload() } }
  return <Modal title={g.id ? 'Popraw cel' : 'Nowy cel'} onClose={onClose}><form className="form" onSubmit={save}>
    <Field label="Co mierzymy" value={kind} onChange={(e) => setKind(e.target.value)} options={[...Object.entries(names), ['own', 'Coś innego, wynik wpisze podopieczny']]} hint={kind === 'own' ? 'Na przykład: bieg na 5 km w minutach.' : kind.startsWith('lift') ? 'Liczy się największy ciężar z ostatnich 8 tygodni.' : 'Liczy się ostatni pomiar.'} />
    <Field key={'t' + kind} label="Nazwa celu" name="title" required maxLength={80} defaultValue={g.kind === kind ? g.title : names[kind] || ''} /><div className="grid2" key={kind}>{kind === 'own' && <Field label="Jednostka" name="unit" maxLength={12} defaultValue={g.unit} placeholder="min" />}
      <Field label="Start" suffix={u} name="start" type="number" step="any" inputMode="decimal" required defaultValue={g.kind === kind ? g.start : now} /><Field label="Cel" suffix={u} name="target" type="number" step="any" inputMode="decimal" required defaultValue={g.kind === kind ? g.target : ''} /><Field label="Termin" suffix="opcjonalnie" name="due" type="date" defaultValue={g.due || ''} /></div>
    <p className="muted">Wagę docelową ustawisz w danych podopiecznego.</p><div className="actions">{g.id && <button type="button" className="btn danger" onClick={onRemove}>Usuń</button>}<button className="btn primary" disabled={busy}>{g.id ? 'Zapisz' : 'Dodaj cel'}</button></div></form></Modal>
}

// --- Samopoczucie ---
export const MOOD = [['sleep', 'Sen', 'moon', 'słaby', 'świetny'], ['energy', 'Energia', 'flash', 'brak', 'pełna'], ['mood', 'Nastrój', 'heart', 'zły', 'świetny']]
export function MoodRow({ d }) {
  const today = iso(), m = d.moods.find((x) => x.date === today) || {}, [open, setOpen] = useState(false), save = useContext(SaveCtx), all = MOOD.every(([k]) => m[k] > 0), some = MOOD.some(([k]) => m[k] > 0)
  const set = (k, n) => save('/my/mood', { date: today, ...Object.fromEntries(MOOD.map(([x]) => [x, m[x] || 0])), [k]: m[k] === n ? 0 : n })
  return <li className={all ? 'ok' : ''}><button type="button" className="rowbtn" onClick={() => setOpen(true)}><span className="chip"><Icon n="heart" size={18} /></span><span><b>Samopoczucie</b><small className="num">{some ? MOOD.filter(([k]) => m[k]).map(([k, l]) => `${l.toLowerCase()} ${m[k]}`).join(', ') : 'Sen, energia i nastrój'}</small></span><Icon n={all ? 'check' : 'right'} size={16} /></button>
    {open && <Modal title="Jak się dziś czujesz?" onClose={() => setOpen(false)}><div className="moodform">{MOOD.map(([k, l, n, lo, hi]) => <fieldset key={k}><legend><Icon n={n} size={18} /> {l}</legend><div>{[1, 2, 3, 4, 5].map((x) => <button type="button" key={x} className="num" aria-pressed={m[k] === x} aria-label={`${l}: ${x} z 5`} onClick={() => set(k, x)}>{x}</button>)}</div><small><span>{lo}</span><span>{hi}</span></small></fieldset>)}<p className="muted">Trener widzi to przy Twoich treningach. Wystarczy kilka sekund dziennie.</p><div className="actions"><button type="button" className="btn primary" onClick={() => setOpen(false)}>Gotowe</button></div></div></Modal>}</li>
}
// Dwa tygodnie dzień po dniu: im ciemniejsze pole, tym lepiej
export function MoodBoard({ list }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(iso(), i - 13)), at = (x) => list.find((m) => m.date === x)
  if (!list.some((m) => m.date >= days[0])) return null
  const mean = (k) => { const l = days.map((x) => at(x)?.[k]).filter(Boolean); return l.length ? nf(l.reduce((s, x) => s + x, 0) / l.length) : '–' }
  return <section className="panel moods"><h2>Samopoczucie, 14 dni</h2><table><thead className="sr"><tr><th>Co</th>{days.map((x) => <th key={x}>{dShort(x)}</th>)}<th>Średnio</th></tr></thead><tbody>{MOOD.map(([k, l]) => <tr key={k}><th scope="row">{l}</th>{days.map((x) => { const v = at(x)?.[k] || 0; return <td key={x} title={`${dLong(x)}: ${v || 'brak'}`}><i className="num" style={{ '--v': v }}>{v || ''}</i></td> })}<td className="num"><b>{mean(k)}</b></td></tr>)}</tbody></table></section>
}
// Cztery ostatnie tygodnie: trening zrobiony, opuszczony albo dzień wolny
export function Attendance({ workouts, planned, away, since }) {
  const today = iso(), monday = addDays(today, -((toDate(today).getDay() + 6) % 7)), days = Array.from({ length: 28 }, (_, i) => addDays(monday, i - 21)), did = new Set(workouts.map((w) => w.date))
  const state = (x) => did.has(x) ? 'done' : x > today ? 'next' : x >= (since || '') && x < today && planned(x) && !away(x) ? 'lost' : 'free', n = days.filter((x) => did.has(x)).length, lost = days.filter((x) => state(x) === 'lost').length
  return <section className="panel attend"><div className="between"><h2>Frekwencja, 4 tygodnie</h2><span className="num">{plural(n, 'trening', 'treningi', 'treningów')}{lost > 0 && `, opuszczone: ${lost}`}</span></div><div className="agrid" role="img" aria-label={`Zrobione: ${n}, opuszczone: ${lost}`}>{['P', 'W', 'Ś', 'C', 'P', 'S', 'N'].map((l, i) => <small key={'h' + i}>{l}</small>)}{days.map((x) => <i key={x} className={`a-${state(x)}${x === today ? ' now' : ''}`} title={dLong(x)}>{state(x) === 'done' && <Icon n="check" size={12} />}</i>)}</div></section>
}
