import { useState } from 'react'
import { del, dowText, plural, post, put, useApi } from '../lib.js'
import { Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, Modal, useAction } from '../ui.jsx'
import { DowPick } from '../shared.jsx'

const parts = (k) => [k.plan && `plan: ${k.plan}`, k.diet && `dieta: ${k.diet}`, k.habits.length > 0 && plural(k.habits.length, 'nawyk', 'nawyki', 'nawyków'), k.tasks.length > 0 && plural(k.tasks.length, 'zadanie', 'zadania', 'zadań'), k.message && 'powitanie', k.letters.length > 0 && plural(k.letters.length, 'wiadomość', 'wiadomości', 'wiadomości') + ' na później'].filter(Boolean).join(', ')

// Pierwsze dwie są tylko podpowiedzią do przerobienia
const LETTERS = [{ day: 3, text: 'Cześć {imię}! Jak po pierwszych dniach? Napisz, jeśli coś w planie jest niejasne albo niewygodne.' }, { day: 7, text: 'Pierwszy tydzień za Tobą, {imię}. Co poszło dobrze, a co było najtrudniejsze? Napisz, a zobaczymy, co dopasować.' }]
// Zestawy startowe: to, co każda nowa osoba dostaje na początek
export function Kits() {
  const q = useApi('/kits'), [edit, setEdit] = useState(null), [rm, setRm] = useState(null)
  return <><Head title="Zestawy" about="Wszystko, co nowa osoba dostaje na start"><button className="btn primary" onClick={() => setEdit({ habits: [], tasks: [], letters: [] })}><Icon n="plus" /> Dodaj</button></Head>
    <Load q={q}>{(l) => l.length ? <section className="panel"><ul className="rows">{l.map((k) => <li key={k.id}><span><b>{k.name}</b><small>{parts(k) || 'pusty'}</small>{(k.planGone || k.dietGone) && <small className="bad">Usunięto {[k.planGone && 'szablon planu', k.dietGone && 'szablon diety'].filter(Boolean).join(' i ')}. Wybierz inny.</small>}</span><span className="ops"><IconBtn n="edit" label={`Edytuj: ${k.name}`} onClick={() => setEdit(k)} /><IconBtn n="trash" label={`Usuń: ${k.name}`} onClick={() => setRm(k)} /></span></li>)}</ul></section>
      : <Empty title="Nie masz jeszcze zestawu">Ułóż raz plan, dietę, nawyki, zadania i powitanie. Potem nadasz je nowej osobie jednym wyborem.</Empty>}</Load>
    {edit && <KitForm k={edit} onDone={q.reload} onClose={() => setEdit(null)} />}
    {rm && <Confirm title="Usunąć zestaw?" text={`${rm.name}. Osoby, które już go dostały, niczego nie stracą.`} action="Usuń zestaw" onClose={() => setRm(null)} onYes={() => del(`/kits/${rm.id}`).then(q.reload)} />}</>
}
function KitForm({ k, onDone, onClose }) {
  const plans = useApi('/plans'), diets = useApi('/diets'), [run, busy] = useAction(), [habits, setHabits] = useState(k.habits), [tasks, setTasks] = useState(k.tasks), [letters, setLetters] = useState(k.letters)
  const at = (list, set, i) => (p) => set(list.map((x, n) => n === i ? { ...x, ...p } : x)), pick = (q, none) => [['', none], ...(q.data || []).map((x) => [x.id, x.name])]
  const save = async (e) => { const b = { ...formData(e), habits, tasks, letters }; if (await run(() => k.id ? put(`/kits/${k.id}`, b) : post('/kits', b), k.id ? 'Zapisano zmiany' : 'Dodano zestaw')) { onClose(); onDone() } }
  return <Modal title={k.id ? 'Edytuj zestaw' : 'Nowy zestaw'} onClose={onClose}><form className="form" onSubmit={save}><Field label="Nazwa" name="name" defaultValue={k.name} required maxLength={80} placeholder="Redukcja, początkujący" />
    <Field label="Plan treningowy" name="planId" key={'p' + !!plans.data} defaultValue={k.planId || ''} options={pick(plans, 'Bez planu')} /><Field label="Dieta" name="dietId" key={'d' + !!diets.data} defaultValue={k.dietId || ''} options={pick(diets, 'Bez diety')} />
    <fieldset className="kitlist"><legend>Nawyki</legend>{habits.map((h, i) => <div className="kititem" key={i}><div className="between"><b>Nawyk {i + 1}</b><IconBtn n="trash" label={`Usuń nawyk ${i + 1}`} onClick={() => setHabits(habits.filter((_, n) => n !== i))} /></div><Field label="Nazwa" value={h.name} required maxLength={80} placeholder="Kroki" onChange={(e) => at(habits, setHabits, i)({ name: e.target.value })} /><div className="grid2"><Field label="Cel dzienny" type="number" min="0.01" step="any" inputMode="decimal" required value={h.target} onChange={(e) => at(habits, setHabits, i)({ target: e.target.value })} /><Field label="Jednostka" maxLength={20} value={h.unit} onChange={(e) => at(habits, setHabits, i)({ unit: e.target.value })} /></div><DowPick label={`Dni nawyku ${i + 1}`} value={h.dow} onChange={(dow) => at(habits, setHabits, i)({ dow })} /><small className="muted">{h.dow.length % 7 ? `Tylko: ${dowText(h)}` : 'Bez zaznaczenia: codziennie'}</small></div>)}
      {habits.length < 10 && <button type="button" className="btn small" onClick={() => setHabits([...habits, { name: '', target: '', unit: '', dow: [] }])}><Icon n="plus" size={16} /> Dodaj nawyk</button>}</fieldset>
    <fieldset className="kitlist"><legend>Zadania</legend>{tasks.map((t, i) => <div className="kititem" key={i}><div className="between"><b>Zadanie {i + 1}</b><IconBtn n="trash" label={`Usuń zadanie ${i + 1}`} onClick={() => setTasks(tasks.filter((_, n) => n !== i))} /></div><Field textarea rows={2} label="Co zrobić" value={t.text} required maxLength={300} onChange={(e) => at(tasks, setTasks, i)({ text: e.target.value })} /><Field label="Ile dni na wykonanie" suffix="opcjonalnie" type="number" min="0" max="365" inputMode="numeric" value={t.days ?? ''} onChange={(e) => at(tasks, setTasks, i)({ days: e.target.value })} /></div>)}
      {tasks.length < 10 && <button type="button" className="btn small" onClick={() => setTasks([...tasks, { text: '', days: '' }])}><Icon n="plus" size={16} /> Dodaj zadanie</button>}</fieldset>
    <Field textarea rows={4} label="Powitanie na czacie" suffix="opcjonalnie" name="message" defaultValue={k.message} maxLength={2000} placeholder="Cześć {imię}! Cieszę się, że zaczynamy." hint="Zamiast {imię} pojawi się imię podopiecznego." />
    <fieldset className="kitlist"><legend>Wiadomości na kolejne dni</legend><p className="muted">Wyślą się same o 9:00. Dni liczą się od nadania zestawu, a każdą możesz odwołać w rozmowie.</p>{letters.map((x, i) => <div className="kititem" key={i}><div className="between"><b>Wiadomość {i + 1}</b><IconBtn n="trash" label={`Usuń wiadomość ${i + 1}`} onClick={() => setLetters(letters.filter((_, n) => n !== i))} /></div><Field label="Po ilu dniach" type="number" min="1" max="90" inputMode="numeric" required value={x.day} onChange={(e) => at(letters, setLetters, i)({ day: e.target.value })} /><Field textarea rows={3} label="Treść" required maxLength={2000} value={x.text} onChange={(e) => at(letters, setLetters, i)({ text: e.target.value })} /></div>)}
      {letters.length < 10 && <button type="button" className="btn small" onClick={() => setLetters([...letters, LETTERS[letters.length] || { day: '', text: '' }])}><Icon n="plus" size={16} /> Dodaj wiadomość</button>}</fieldset>
    <div className="actions"><button className="btn primary" disabled={busy}>{k.id ? 'Zapisz' : 'Dodaj zestaw'}</button></div></form></Modal>
}
// Nadanie zestawu komuś, kto jest już na liście
export function GiveKit({ c, reload }) {
  const q = useApi('/kits'), [run, busy] = useAction()
  if (!q.data?.length) return null
  return <section className="panel kitpanel"><h2>Zestaw startowy</h2><form className="kitgive" onSubmit={async (e) => { const { kit } = formData(e); if (await run(() => post(`/clients/${c.id}/kit`, { kit }), 'Nadano zestaw')) reload() }}><Field label="Który" name="kit" options={q.data.map((k) => [k.id, k.name])} /><button className="btn" disabled={busy}>Nadaj</button></form></section>
}
