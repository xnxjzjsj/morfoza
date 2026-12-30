import { useRef, useState } from 'react'
import { plural, post } from '../lib.js'
import { closest, readPlan, SURE } from '../paste.js'
import { Field, Modal, useAction } from '../ui.jsx'

const NEW = 'new'
// Wklejony plan: najpierw tekst, potem podgląd z dopasowaniem do bazy; dopiero zatwierdzony trafia do edytora
export function PastePlan({ lib, room, onAdd, onClose }) {
  const [text, setText] = useState(''), [days, setDays] = useState(null), [run, busy] = useAction(), saved = useRef({}) // dodane już do bazy, gdy próba się urwała
  const read = (e) => { e.preventDefault(); const all = readPlan(text, (t) => closest(t, lib)[0]?.score >= SURE)
    setDays(all.map((d) => ({ ...d, items: d.items.map((i) => { const near = closest(i.raw, lib); return { ...i, near, id: near[0]?.score >= SURE ? String(near[0].x.id) : NEW } }) }))) }
  const set = (g, k, id) => setDays((l) => l.map((d, a) => a === g ? { ...d, items: d.items.map((i, b) => b === k ? { ...i, id } : i) } : d))
  const total = days?.reduce((s, d) => s + d.items.length, 0), fresh = days ? [...new Set(days.flatMap((d) => d.items).filter((i) => i.id === NEW).map((i) => i.raw))] : []
  const add = () => run(async () => {
    const made = saved.current; for (const name of fresh) made[name] ??= (await post('/exercises', { name, muscle: 'Inne' })).id
    onAdd(days.slice(0, room).map((d) => ({ name: d.name, ...(d.dow && { dow: d.dow }), items: d.items.map(({ raw, near, id, ...i }) => {
      const x = near.find((m) => String(m.x.id) === id)?.x, short = x?.unit === 's' ? /^([\d-]+)\s*(s|sek)/i : x?.unit === 'min' ? /^([\d-]+)\s*min/i : x?.unit === 'm' ? /^([\d-]+)\s*m/i : null
      return { ...i, reps: i.reps.match(short)?.[1] || i.reps, exerciseId: x ? x.id : made[raw], name: x ? x.name : raw } }) })), fresh.length > 0)
  }, `Wstawiono ${plural(total, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`)
  if (!days) return <Modal title="Wklej plan" wide onClose={onClose}><form className="form" onSubmit={read}><p className="muted">Skopiuj plan z Excela, Worda, notatek albo wiadomości i wklej tutaj. Każde ćwiczenie w osobnej linii.</p>
    <Field textarea rows={10} label="Plan" value={text} required maxLength={50000} onChange={(e) => setText(e.target.value)} placeholder={'Poniedziałek\nPrzysiad 4x8, przerwa 2 min\nWyciskanie leżąc 4x6-8, RIR 2\n\nŚroda\nMartwy ciąg 3x5'} /><div className="actions"><button className="btn primary" disabled={!text.trim()}>Odczytaj</button></div></form></Modal>
  return <Modal title="Sprawdź odczytany plan" wide onClose={onClose}>{!total ? <p>Nie widzę tu ćwiczeń. Przy każdym podaj serie i powtórzenia, na przykład: Przysiad 4x8.</p> : <>{days.map((d, g) => <section key={g}><h3 className="sec">{d.name}</h3><ul className="rows pasted">{d.items.map((i, k) => <li key={k}><span><b>{i.raw}</b><small>{i.sets} × {i.reps}{i.rir && `, RIR ${i.rir}`}, przerwa {i.rest} s{i.note && `, ${i.note}`}</small></span><select aria-label={`Ćwiczenie z bazy: ${i.raw}`} value={i.id} onChange={(e) => set(g, k, e.target.value)}>{i.near.map((m) => <option key={m.x.id} value={m.x.id}>{m.x.name}</option>)}<option value={NEW}>Nowe, dodaj do bazy</option></select></li>)}</ul></section>)}
    {days.length > room && <p className="notice">Plan może mieć 14 dni, więc wstawię tylko {plural(room, 'pierwszy dzień', 'pierwsze dni', 'pierwszych dni')}.</p>}{fresh.length > 0 && <p className="muted">Do Twojej bazy dojdzie: {fresh.join(', ')}.</p>}</>}
    <div className="actions"><button type="button" className="btn" onClick={() => setDays(null)}>Popraw tekst</button>{total > 0 && <button type="button" className="btn primary" disabled={busy || room < 1} onClick={add}>Wstaw do planu</button>}</div></Modal>
}
