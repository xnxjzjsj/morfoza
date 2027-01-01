import { useRef, useState } from 'react'
import { MEALS } from '../../server/validate.js'
import { asItem, groupAt, macros, marks, mealsOn, nf, plural, post, timedOf, timedText } from '../lib.js'
import { keep } from '../meals.js'
import { toGrams } from '../measures.js'
import { closest, readPlan, SURE } from '../paste.js'
import { nearFood, readDiet, SURE as SURE_FOOD } from '../pasteDiet.js'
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
  if (!days) return <Modal title="Wklej plan" wide onClose={onClose}><form className="form" onSubmit={read}><p className="muted">Skopiuj plan z Excela, Worda, notatek albo wiadomości i wklej tutaj. Każde ćwiczenie w osobnej linii. Superserie oznacz A1, A2, a obwód zacznij od linii „AMRAP 12 min”, „EMOM 10” albo „4 rundy na czas”.</p>
    <Field textarea rows={10} label="Plan" value={text} required maxLength={50000} onChange={(e) => setText(e.target.value)} placeholder={'Poniedziałek\nPrzysiad 4x8, przerwa 2 min\nWyciskanie leżąc 4x6-8, RIR 2\n\nŚroda\nMartwy ciąg 3x5'} /><div className="actions"><button className="btn primary" disabled={!text.trim()}>Odczytaj</button></div></form></Modal>
  return <Modal title="Sprawdź odczytany plan" wide onClose={onClose}>{!total ? <p>Nie widzę tu ćwiczeń. Przy każdym podaj serie i powtórzenia, na przykład: Przysiad 4x8.</p> : <>{days.map((d, g) => <section key={g}><h3 className="sec">{d.name}</h3><ul className="rows pasted">{d.items.map((i, k) => <li key={k}><span>{i.timed && <small className="parthead">{timedText(i.timed)}</small>}<b>{groupAt(d.items, k)[0] !== groupAt(d.items, k)[1] && <span className="exno num">{marks(d.items)[k]}</span>}{i.raw}</b><small>{!timedOf(d.items, k) && `${i.sets} × `}{i.reps}{i.rir && `, RIR ${i.rir}`}{i.tempo && `, tempo ${i.tempo}`}{!timedOf(d.items, k) && !i.ss && `, przerwa ${i.rest} s`}{i.note && `, ${i.note}`}</small></span><select aria-label={`Ćwiczenie z bazy: ${i.raw}`} value={i.id} onChange={(e) => set(g, k, e.target.value)}>{i.near.map((m) => <option key={m.x.id} value={m.x.id}>{m.x.name}</option>)}<option value={NEW}>Nowe, dodaj do bazy</option></select></li>)}</ul></section>)}
    {days.length > room && <p className="notice">Plan może mieć 14 dni, więc wstawię tylko {plural(room, 'pierwszy dzień', 'pierwsze dni', 'pierwszych dni')}.</p>}{fresh.length > 0 && <p className="muted">Do Twojej bazy dojdzie: {fresh.join(', ')}.</p>}</>}
    <div className="actions"><button type="button" className="btn" onClick={() => setDays(null)}>Popraw tekst</button>{total > 0 && <button type="button" className="btn primary" disabled={busy || room < 1} onClick={add}>Wstaw do planu</button>}</div></Modal>
}

// To samo dla diety. Produkt spoza bazy wchodzi z wartościami z arkusza, a bez nich trzeba go wskazać albo pominąć.
const OWN = 'own', SKIP = ''
export function PasteDiet({ lib, room, onAdd, onClose }) {
  const [text, setText] = useState(''), [meals, setMeals] = useState(null), [run, busy] = useAction()
  const read = (e) => { e.preventDefault(); setMeals(readDiet(text).map((m) => ({ ...m, items: m.items.map((i) => { const near = nearFood(i.raw, lib); return { ...i, near, id: i.own ? OWN : near[0]?.score >= SURE_FOOD ? String(near[0].x.id) : SKIP } }) }))) }
  const set = (g, k, id) => setMeals((l) => l.map((d, a) => a === g ? { ...d, items: d.items.map((i, b) => b === k ? { ...i, id } : i) } : d))
  const real = (i) => { const x = i.id === OWN ? { name: i.raw, ...i.own } : i.near.find((m) => String(m.x.id) === i.id)?.x; if (!x) return null; const g = i.unit === 'g' ? { grams: Math.min(5000, Math.round(i.n * 10) / 10), sure: true } : toGrams(x.name, i.n, i.unit); return { sure: g.sure, item: asItem(x, g.grams) } }
  const ready = keep(meals?.map((m) => ({ name: m.name, ...(m.at && { at: m.at }), recipe: m.recipe, ...(m.alt && { alt: true }), items: m.items.map(real).filter(Boolean).map((x) => x.item) })) || [], (m) => m.items.length), total = ready.reduce((s, m) => s + m.items.length, 0), lost = meals?.flatMap((m) => m.items).filter((i) => i.id === SKIP) || []
  if (!meals) return <Modal title="Wklej dietę" wide onClose={onClose}><form className="form" onSubmit={read}><p className="muted">Skopiuj jadłospis z Excela, Worda, notatek albo wiadomości i wklej tutaj. Najpierw nazwa posiłku, pod nią produkty z ilością.</p>
    <Field textarea rows={10} label="Jadłospis" value={text} required maxLength={50000} onChange={(e) => setText(e.target.value)} placeholder={'Śniadanie\nPłatki owsiane 60 g\n2 jajka\nŁyżka oliwy\n\nObiad\nPierś z kurczaka 150 g\nRyż 80 g'} /><div className="actions"><button className="btn primary" disabled={!text.trim()}>Odczytaj</button></div></form></Modal>
  return <Modal title="Sprawdź odczytaną dietę" wide onClose={onClose}>{!meals.length ? <p>Nie widzę tu produktów. Przy każdym podaj ilość, na przykład: ryż 80 g albo 2 jajka.</p> : <><p className="muted">Razem {nf(macros(mealsOn({ meals: ready }).flatMap((m) => m.items)).kcal, 0)} kcal.{lost.length > 0 && ` Bez wybranego produktu: ${lost.length}.`}</p>{meals.map((m, g) => <section key={g}><h3 className="sec">{m.alt ? 'Albo: ' : m.at && `${m.at}, `}{m.name}</h3><ul className="rows pasted">{m.items.map((i, k) => { const r = real(i); return <li key={k}><span><b>{i.raw}</b><small>{r ? `${nf(r.item.grams)} g, ${nf(macros([r.item]).kcal, 0)} kcal${r.sure ? '' : '. Ilość na oko, sprawdź ją'}` : 'Wybierz produkt, inaczej go pominę'}</small></span><select aria-label={`Produkt z bazy: ${i.raw}`} value={i.id} onChange={(e) => set(g, k, e.target.value)}>{i.own && <option value={OWN}>Z arkusza: {nf(i.own.kcal, 0)} kcal w 100 g</option>}{i.near.map((x) => <option key={x.x.id} value={x.x.id}>{x.x.name}</option>)}<option value={SKIP}>Pomiń</option></select></li> })}</ul>{m.recipe && <p className="muted pre">{m.recipe}</p>}</section>)}
    {ready.length > room && <p className="notice">Dieta może mieć {MEALS} posiłki, więc wstawię tylko {plural(room, 'pierwszy', 'pierwsze', 'pierwszych')}.</p>}</>}
    <div className="actions"><button type="button" className="btn" onClick={() => setMeals(null)}>Popraw tekst</button>{total > 0 && <button type="button" className="btn primary" disabled={busy || room < 1} onClick={() => run(() => onAdd(ready.slice(0, room)), `Wstawiono ${plural(total, 'produkt', 'produkty', 'produktów')}`)}>Wstaw do diety</button>}</div></Modal>
}
