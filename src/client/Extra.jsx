import { useContext, useState } from 'react'
import { addDays, dLong, dShort, fold, iso, lastWeek, nf, put, alike, setLoad, BARS, plates, warmup, EFFORT, UNITS, useApi } from '../lib.js'
import { Empty, Field, formData, Head, IconBtn, Load, Modal, useAction, useToast } from '../ui.jsx'

import { Thumb } from '../Figure.jsx'
import { copy, SaveCtx, store } from '../offline.js'
import { linkify } from '../shared.jsx'

const signed = (n, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), digits)}`
export function Week({ d }) {
  const x = lastWeek(d); if (!x) return null
  const { now, was } = x, kg = now.weight != null && was.weight != null ? Math.round((now.weight - was.weight) * 10) / 10 : null
  const rows = [['Treningi', x.goal ? `${now.n} z ${x.goal}` : now.n, x.goal > 0 && now.n >= x.goal && 'cel wykonany', x.goal > 0 && now.n >= x.goal],
    now.kg > 0 && ['Przerzucony ciężar', `${nf(now.kg / 1000, 1)} t`, was.kg > 0 && `${signed((now.kg / was.kg - 1) * 100, 0)}% do poprzedniego`],
    now.minutes > 0 && ['Czas ćwiczeń', now.minutes >= 60 ? `${Math.floor(now.minutes / 60)} h ${now.minutes % 60} min` : `${now.minutes} min`],
    now.weight != null && ['Średnia waga', `${nf(now.weight)} kg`, kg !== null && `${signed(kg)} kg do poprzedniego`],
    now.meals != null && ['Posiłki z diety', `${Math.round(now.meals * 100)}%`],
    now.habits > 0 && ['Wykonane nawyki', now.habits, was.habits > 0 && `poprzednio ${was.habits}`]].filter(Boolean)
  return <section className="panel week"><h2>Twój miniony tydzień</h2><p className="muted">{dShort(x.from)} – {dShort(x.to)}</p><dl className="facts">{rows.map(([l, v, more, ok]) => <div key={l}><dt>{l}</dt><dd className={ok ? 'hit' : ''}><b className="num">{v}</b>{more && <small>{more}</small>}</dd></div>)}</dl></section>
}
// Ćwiczenie dokładane do trwającego treningu
export function AddExercise({ lib, used, onPick, onClose }) {
  const [text, setText] = useState(''), t = fold(text.trim()), list = (lib || []).filter((x) => !used.includes(x.id) && fold(`${x.name} ${x.muscle} ${x.equipment}`).includes(t))
  return <Modal title="Dodaj ćwiczenie" onClose={onClose}><input type="search" autoFocus aria-label="Szukaj ćwiczenia" placeholder="Nazwa, partia albo sprzęt" value={text} onChange={(e) => setText(e.target.value)} />
    {list.length ? <ul className="hits">{list.slice(0, 40).map((x) => <li key={x.id}><button type="button" onClick={() => onPick(x)}><Thumb x={x} /><b>{x.name}</b><small>{x.muscle}, {x.equipment}</small></button></li>)}</ul> : <Empty title={lib ? 'Nic nie znaleziono' : 'Baza ćwiczeń wczyta się po połączeniu z internetem'} />}</Modal>
}
// Serie jednego ćwiczenia do wpisania; need: puste powtórzenia to błąd, a nie seria do pominięcia
const Side = ({ kg, bar }) => { const p = plates(kg, bar); return !p ? 'Mniej niż sam gryf' : [p.list.map(([n, x]) => (n > 1 ? `${n} × ` : '') + nf(x, 2)).join(' + ') || 'Sam gryf', p.left > 0 && `brakuje ${nf(p.left, 2)} kg na stronę`].filter(Boolean).join(', ') }
// Co założyć na sztangę i jak się rozgrzać przed serią roboczą; wybrany gryf zostaje na tym telefonie
export function Plates({ name, at, onClose }) {
  const [kg, setKg] = useState(at || ''), [bar, setBar] = useState(() => BARS.includes(store.get('morfoza-gryf')) ? store.get('morfoza-gryf') : BARS[0]), n = Number(kg) || 0, warm = warmup(n, bar)
  return <Modal title="Talerze na sztangę" onClose={onClose}><p className="muted">{name}</p><div className="form"><Field label="Ciężar razem z gryfem" suffix="kg" type="number" min="0" max="1000" step="any" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} />
    <div className="between"><span id="gryf">Gryf <span className="muted">(kg)</span></span><div className="seg" role="group" aria-labelledby="gryf">{BARS.map((b) => <button key={b} type="button" aria-pressed={bar === b} onClick={() => { setBar(b); store.set('morfoza-gryf', b) }}>{b}</button>)}</div></div>
    {n > 0 && <div className="reply" role="status"><strong>Na każdą stronę</strong><p><Side kg={n} bar={bar} /></p></div>}</div>
    {warm.length > 0 && <><h3 className="warm">Rozgrzewka</h3><ul className="rows">{warm.map(([w, r]) => <li key={w}><span><b>{nf(w, 2)} kg × {r}</b><small><Side kg={w} bar={bar} /></small></span></li>)}</ul></>}</Modal>
}
export const Effort = ({ at, ...p }) => <fieldset className="rate"><legend>Jak ciężko było? <span className="muted">1 lekko, 5 na maksa</span></legend><div>{[1, 2, 3, 4, 5].map((n) => <label key={n} title={EFFORT[n]}><input type="radio" name="effort" value={n} aria-label={`${n}, ${EFFORT[n]}`} {...(p.onChange ? { checked: at === n } : { defaultChecked: at === n })} {...p} /><span>{n}</span></label>)}</div></fieldset>
const filled = (x) => x.r !== ''
export const SetRows = ({ i, hint, need, foot, onChange, children }) => <fieldset className="edsets"><legend>{i.name}</legend>{(hint || children) && <div className="edhint"><div className="muted">{hint}</div>{children}</div>}{i.sets.map((s, n) => <div key={n}><span className="num">{n + 1}</span>
  <input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${i.name}, seria ${n + 1}, ciężar`} placeholder="0" value={s.w} onFocus={(e) => { e.target.dataset.more = alike(i.sets, n, filled) }} onChange={(e) => { const { value, dataset } = e.target; onChange((l) => setLoad(l, n, value, Number(dataset.more), filled)) }} /><span className="muted">kg ×</span>
  <input type="number" min="0" max="1000" step="any" inputMode="decimal" required={need} aria-label={`${i.name}, seria ${n + 1}, ${UNITS[i.u || ''].toLowerCase()}`} value={s.r} onChange={(e) => onChange((l) => l.map((x, k) => k === n ? { ...x, r: e.target.value } : x))} />
  <IconBtn n="trash" type="button" label={`Usuń serię ${n + 1}: ${i.name}`} onClick={() => onChange((l) => l.filter((_, k) => k !== n))} /></div>)}
  <button type="button" className="link" disabled={i.sets.length >= 30} onClick={() => onChange((l) => [...l, need ? l.at(-1) || { w: '', r: '' } : { w: l.at(-1)?.w || '', r: '' }])}>Dodaj serię</button>{foot}</fieldset>
// Poprawianie zapisanego treningu, na przykład literówki w ciężarze
export function EditWorkout({ w, reload, onClose }) {
  const [items, setItems] = useState(() => w.items.map((i) => ({ ...i, sets: i.sets.map((s) => ({ w: String(s.w || ''), r: String(s.r) })) }))), [run, busy] = useAction()
  const sets = (a, fn) => setItems((l) => l.map((i, k) => k === a ? { ...i, sets: fn(i.sets) } : i)), left = items.some((i) => i.sets.length)
  const save = async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(() => put(`/my/workouts/${w.id}`, { date: f.get('date'), minutes: f.get('minutes'), note: f.get('note'), effort: f.get('effort'), items }).then(reload), 'Zapisano zmiany')) onClose() }
  return <Modal title={`${w.day}, ${dLong(w.date)}`} onClose={onClose}><form className="form" onSubmit={save}>
    {items.map((i, a) => <SetRows key={a} i={i} need onChange={(fn) => sets(a, fn)} />)}
    <div className="grid2"><Field label="Data" name="date" type="date" max={iso()} defaultValue={w.date} required /><Field label="Czas" suffix="min" name="minutes" type="number" min="0" max="1440" defaultValue={w.minutes ?? ''} /></div>
    <Effort at={w.effort} /><Field textarea label="Jak poszło?" suffix="opcjonalnie" name="note" defaultValue={w.note} maxLength={2000} /><div className="actions"><button type="button" className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" disabled={busy || !left}>Zapisz</button></div></form></Modal>
}
// Jedzenie spoza jadłospisu: bez liczenia kalorii, własnymi słowami, na dziś albo wczoraj
export function FoodNote({ food = [] }) {
  const [back, setBack] = useState(0), save = useContext(SaveCtx), toast = useToast(), date = addDays(iso(), -back), was = food.find((x) => x.date === date)?.text || ''
  return <section className="panel"><div className="between"><h2>Coś spoza jadłospisu?</h2><div className="seg" role="group" aria-label="Dzień">{['Dzisiaj', 'Wczoraj'].map((l, k) => <button key={l} type="button" aria-pressed={back === k} onClick={() => setBack(k)}>{l}</button>)}</div></div>
    <form className="form" key={date} onSubmit={(e) => { const { text } = formData(e); save('/my/food', { date, text }); toast(text.trim() ? 'Zapisano' : 'Usunięto wpis') }}><textarea name="text" rows={2} maxLength={1000} aria-label="Co to było" placeholder="Na przykład: kawałek ciasta i latte" defaultValue={was} />
      <div className="between"><small className="muted">Trener to zobaczy.</small><button className="btn">Zapisz</button></div></form></section>
}
// Poradniki i linki od trenera; ostatnia wersja zostaje w telefonie, więc działa też bez internetu
const KEEP = { get: () => copy.get('materialy'), set: (d) => copy.set('materialy', d) }
export function Guides() {
  const q = useApi('/my/materials', 0, KEEP)
  return <><Head title="Materiały" sub="Od Twojego trenera" /><Load q={q}>{(list) => list.length ? <div className="stack tight">{list.map((x) => <details className="panel wcard guide" key={x.id}><summary><b>{x.title}</b></summary>{x.text && <p className="pre">{linkify(x.text)}</p>}{x.url && <div className="actions start"><a className="btn" href={x.url} target="_blank" rel="noreferrer noopener">Otwórz link</a></div>}</details>)}</div> : <Empty title="Nie ma jeszcze materiałów">Pojawią się tutaj, gdy trener je doda.</Empty>}</Load></>
}
