import { useEffect, useState } from 'react'
import { planText, setsText, timedOf, timedText, blankSets, real, setCount, daysIn, dLong, iso, newId, nextDay, post, put, useApi, planWeek } from '../lib.js'
import { Field, Icon, IconBtn, Load, Modal, useAction } from '../ui.jsx'
import { Demo, Thumb } from '../Figure.jsx'
import { copy } from '../offline.js'
import { Past } from '../shared.jsx'
import { AddExercise, Effort, painOf, SetRows, withPain } from '../client/Extra.jsx'

// Trening prowadzony na miejscu: wyniki wpisuje trener. Szkic zostaje na tym urządzeniu, bo trening trwa godzinę, a telefon gaśnie
const key = (c) => `trening-${c.id}`
export const hasLive = (c) => !!copy.get(key(c))
export function Live({ c, w, from, reload, onClose }) {
  const active = !w && c.plans.find((p) => p.active)
  const q = useApi(active ? `/plans/${active.id}` : null)
  return <Modal title={w ? `${w.day}, ${dLong(w.date)}` : 'Zapisz trening'} onClose={onClose}>{active ? <Load q={q}>{(p) => <LiveForm {...{ c, w, from, reload, onClose }} days={daysIn(p.data.days, planWeek(p, c.away, from?.date)).filter((d) => d.items.length)} />}</Load> : <LiveForm {...{ c, w, from, reload, onClose }} days={[]} />}</Modal>
}
// Podopieczny wpisuje tak samo trening zrobiony bez telefonu; send: własna wysyłka, która działa też bez zasięgu
export function Afterwards({ me, d, from, send, reload, onClose }) {
  const days = (d.plan?.data.days || []).filter((x) => x.items.length), k = from && days.findIndex((x) => x.name === from.day)
  return <Modal title="Wpisz trening" onClose={onClose}><LiveForm c={{ id: me, workouts: d.workouts, cues: d.cues }} days={days} from={from && { ...from, k }} {...{ send, reload, onClose }} /></Modal>
}
function LiveForm({ c, w, from, days, send, reload, onClose }) {
  const last = (id) => { for (const x of c.workouts) { const i = x.items.find((y) => y.exerciseId === id); if (i && real(i.sets).length) return real(i.sets) } return [] }
  const rows = (id, n, end) => blankSets(n, last(id), end)
  const begin = (k) => ({ uid: newId(), k, date: from?.date || iso(), minutes: from?.minutes || '', note: '', day: days[k]?.name || (send ? 'Trening własny' : 'Trening z trenerem'), items: (days[k]?.items || []).map((i, n, l) => { const c = timedOf(l, n); return { exerciseId: i.exerciseId, name: i.name, u: i.u, low: parseInt(i.reps) || '', goal: c ? `${timedText(c)}, ${planText(l, n)} w rundzie` : planText(l, n), sets: rows(i.exerciseId, c ? 1 : i.sets, i.last) } }) })
  const [s, setS] = useState(() => w ? { ...w, minutes: w.minutes ?? '', items: w.items.map(withPain(w)).map((i) => ({ ...i, sets: i.sets.map((x) => ({ ...x, w: String(x.w || ''), r: String(x.r) })) })) } : (!from?.day && copy.get(key(c))) || begin(from?.k ?? nextDay(days, c.workouts, from?.date)))
  const [more, setMore] = useState(false), [demo, setDemo] = useState(null), [past, setPast] = useState(null), lib = useApi('/exercises'), [run, busy] = useAction()
  const done = s.items.flatMap((i) => i.sets).filter((x) => x.r !== '').length, field = (f) => (e) => setS((o) => ({ ...o, [f]: e.target.value }))
  useEffect(() => { if (!w && (done || s.note)) copy.set(key(c), s) }, [s])
  const about = (i) => lib.data?.find((x) => x.id === i.exerciseId) || { name: i.name }, before = (i) => !w && setsText(last(i.exerciseId), i.u)
  const sore = (i) => c.workouts.find((x) => x.items.some((y) => y.exerciseId === i.exerciseId) || x.pain?.includes(i.name))?.pain?.includes(i.name)
  const sets = (a, fn) => setS((o) => ({ ...o, items: o.items.map((i, k) => k === a ? { ...i, sets: fn(i.sets) } : i) }))
  const save = async (e) => {
    e.preventDefault()
    const body = { uid: s.uid, date: s.date, day: s.day, minutes: s.minutes, note: s.note, effort: s.effort, pain: painOf(s.items, w?.pain), items: s.items.map((i) => ({ exerciseId: i.exerciseId, name: i.name, was: i.was, note: i.note, score: i.score, sets: i.sets.filter((x) => x.r !== '') })) }
    if (await run(() => w ? put(`/workouts/${w.id}`, body) : send ? send(body) : post(`/clients/${c.id}/workouts`, body), 'Trening zapisany')) { if (!w) copy.set(key(c), null); await reload(); onClose() }
  }
  const when = <div className="grid2"><Field label="Data" name="date" type="date" max={iso()} value={s.date} onChange={field('date')} required /><Field label="Czas" suffix="min" name="minutes" type="number" min="0" max="1440" value={s.minutes} onChange={field('minutes')} /></div>
  return <><form className="form" onSubmit={save}>
    {!w && <Field label="Trening" name="k" options={[...days.map((d, k) => [k, d.name]), [days.length, 'Spoza planu']]} value={s.k} disabled={done > 0} onChange={(e) => setS(begin(Number(e.target.value)))} />}
    {send && when}
    {!w && s.items.some((i) => i.low && i.sets.some((x) => x.r === '')) && <button type="button" className="btn" onClick={() => setS((o) => ({ ...o, items: o.items.map((i) => ({ ...i, sets: i.sets.map((x) => x.r === '' && i.low ? { ...x, r: String(i.low) } : x) })) }))}><Icon n="check" size={18} /> Powtórzenia jak w planie</button>}
    {s.items.map((i, a) => <SetRows key={a} i={i} hint={<button type="button" className="exrow" aria-label={`Pokaż ruch: ${i.name}`} onClick={() => setDemo(about(i))}><Thumb x={about(i)} /><span>{i.goal && <small>Plan: {i.plan && `${i.plan} × `}{i.goal}</small>}{before(i) ? <small>Ostatnio: {before(i)}</small> : !i.goal && <small>Pokaż ruch</small>}{!w && sore(i) && <small className="hurt">Ostatnio tu bolało</small>}{!w && c.cues?.[i.exerciseId] && <small>Karteczka: {c.cues[i.exerciseId]}</small>}</span></button>} onHurt={() => setS((o) => ({ ...o, items: o.items.map((x, k) => k === a ? { ...x, hurt: !x.hurt } : x) }))} onChange={(fn) => sets(a, fn)} foot={<input aria-label={`Uwaga: ${i.name}`} placeholder="Uwaga, na przykład technika" maxLength={500} value={i.note || ''} onChange={(e) => { const note = e.target.value; setS((o) => ({ ...o, items: o.items.map((x, k) => k === a ? { ...x, note } : x) })) }} />}>{last(i.exerciseId).length > 0 && <IconBtn n="chart" type="button" label={`Historia: ${i.name}`} onClick={() => setPast(i)} />}<IconBtn n="x" type="button" label={`Usuń ćwiczenie: ${i.name}`} onClick={() => setS((o) => ({ ...o, items: o.items.filter((_, k) => k !== a) }))} /></SetRows>)}
    <button type="button" className="btn" onClick={() => setMore(true)}>Dodaj ćwiczenie</button>
    {!send && when}
    {send && <Effort at={s.effort} onChange={(e) => { const effort = Number(e.target.value); setS((o) => ({ ...o, effort })) }} />}
    <Field textarea label="Notatka" suffix={send ? 'trener ją zobaczy' : 'podopieczny ją zobaczy'} name="note" value={s.note} onChange={field('note')} maxLength={2000} />
    <p className="muted">Serie bez wpisanych powtórzeń nie zostaną zapisane.</p>
    <div className="actions">{!w && done > 0 && <button type="button" className="btn" onClick={() => { copy.set(key(c), null); setS(begin(nextDay(days, c.workouts))) }}>Zacznij od nowa</button>}<button className="btn primary" disabled={busy || !done}>Zapisz trening</button></div></form>
    {demo && <Demo x={demo} onClose={() => setDemo(null)} />}{past && <Past workouts={c.workouts} item={past} cue={c.cues?.[past.exerciseId]} onClose={() => setPast(null)} />}{more && <AddExercise lib={lib.data} used={s.items.map((i) => i.exerciseId)} onClose={() => setMore(false)} onPick={(x) => { setS((o) => ({ ...o, items: [...o.items, { exerciseId: x.id, name: x.name, u: x.unit, sets: rows(x.id, setCount(last(x.id)) || (x.muscle === 'Cardio' ? 1 : 3)) }] })); setMore(false) }} />}</>
}
