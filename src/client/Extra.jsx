import { useContext, useState } from 'react'
import { post, del, portionOf, toJpeg, plural, asItem, search, SIDE, setNumber, setLabel, addSet, joinSides, splitSides, oneSided, byTopic, dWeek, on, real, SET_KINDS, setInfo, lately, addDays, eatenOn, macros, targetOn, dLong, dShort, iso, lastWeek, nf, put, alike, setLoad, BARS, plates, warmup, EFFORT, UNITS, useApi } from '../lib.js'
import { pieces, quick } from '../measures.js'
import { Empty, Field, formData, Head, Icon, IconBtn, MacroBar, Load, Modal, useAction, useAsk, useToast } from '../ui.jsx'

import { Thumb } from '../Figure.jsx'
import { copy, SaveCtx, store } from '../offline.js'
import { Dishes, DowPick, linkify } from '../shared.jsx'
import { canScan, Scan, Source, useCode } from '../Scan.jsx'
import { Recipes } from './Recipes.jsx'
import { MealBook } from '../MealBook.jsx'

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
  const [text, setText] = useState(''), list = search((lib || []).filter((x) => !used.includes(x.id)), text, (x) => `${x.muscle} ${x.equipment}`)
  return <Modal title="Dodaj ćwiczenie" onClose={onClose}><input type="search" autoFocus aria-label="Szukaj ćwiczenia" placeholder="Nazwa, partia albo sprzęt" value={text} onChange={(e) => setText(e.target.value)} />
    {list.length ? <ul className="hits">{list.slice(0, 40).map((x) => <li key={x.id}><button type="button" onClick={() => onPick(x)}><Thumb x={x} /><b>{x.name}</b><small>{x.muscle}, {x.equipment}</small></button></li>)}</ul> : <Empty title={lib ? 'Nic nie znaleziono' : 'Baza ćwiczeń wczyta się po połączeniu z internetem'} />}</Modal>
}
// Serie jednego ćwiczenia do wpisania; need: puste powtórzenia to błąd, a nie seria do pominięcia
const Side = ({ kg, bar }) => { const p = plates(kg, bar); return !p ? 'Mniej niż sam gryf' : [p.list.map(([n, x]) => (n > 1 ? `${n} × ` : '') + nf(x, 2)).join(' + ') || 'Sam gryf', p.left > 0 && `brakuje ${nf(p.left, 2)} kg na stronę`].filter(Boolean).join(', ') }
// Co założyć na sztangę i jak się rozgrzać przed serią roboczą; wybrany gryf zostaje na tym telefonie
export function Plates({ name, at, onAdd, onClose }) {
  const [kg, setKg] = useState(at || ''), [bar, setBar] = useState(() => BARS.includes(store.get('morfoza-gryf')) ? store.get('morfoza-gryf') : BARS[0]), n = Number(kg) || 0, warm = warmup(n, bar)
  return <Modal title="Talerze na sztangę" onClose={onClose}><p className="muted">{name}</p><div className="form"><Field label="Ciężar razem z gryfem" suffix="kg" type="number" min="0" max="1000" step="any" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} />
    <div className="between"><span id="gryf">Gryf <span className="muted">(kg)</span></span><div className="seg" role="group" aria-labelledby="gryf">{BARS.map((b) => <button key={b} type="button" aria-pressed={bar === b} onClick={() => { setBar(b); store.set('morfoza-gryf', b) }}>{b}</button>)}</div></div>
    {n > 0 && <div className="reply" role="status"><strong>Na każdą stronę</strong><p><Side kg={n} bar={bar} /></p></div>}</div>
    {warm.length > 0 && <><h3 className="warm">Rozgrzewka</h3><ul className="rows">{warm.map(([w, r]) => <li key={w}><span><b>{nf(w, 2)} kg × {r}</b><small><Side kg={w} bar={bar} /></small></span></li>)}</ul>{onAdd && <button type="button" className="btn big-btn" onClick={() => onAdd(warm)}><Icon n="plus" size={16} /> Dodaj rozgrzewkę do serii</button>}</>}</Modal>
}
export const Effort = ({ at, ...p }) => <fieldset className="rate"><legend>Jak ciężko było? <span className="muted">1 lekko, 5 na maksa</span></legend><div>{[1, 2, 3, 4, 5].map((n) => <label key={n} title={EFFORT[n]}><input type="radio" name="effort" value={n} aria-label={`${n}, ${EFFORT[n]}`} {...(p.onChange ? { checked: at === n } : { defaultChecked: at === n })} {...p} /><span>{n}</span></label>)}</div></fieldset>
const filled = (x) => x.r !== ''
// Numer serii jest przyciskiem: rodzaj serii i ile powtórzeń zostało w zapasie. Rozgrzewkowe nie mają numeru.
export const SetNo = ({ sets, n, name, onClick }) => { const s = sets[n]; return <button type="button" className={'setno' + (s.t ? ' k-' + s.t : '')} aria-label={`${name}, seria ${n + 1}: rodzaj i zapas${s.side ? `, strona ${SIDE[s.side][1]}` : ''}${setInfo(s) && `, teraz ${setInfo(s)}`}`} onClick={onClick}>{SET_KINDS[s.t]?.[0] || setNumber(sets, n)}{SIDE[s.side]?.[0]}</button> }
// Sama rozgrzewka nie potrzebuje podpisu, wystarczy litera R
export const SetInfo = ({ s }) => setInfo(s) && (s.t !== 'w' || s.rir != null) && <small className="setinfo">{setInfo(s)}</small>
export function SetKind({ sets, n, name, onChange, onDrop, onClose }) {
  const s = sets[n], no = `${s.t === 'w' ? real(sets.slice(0, n)).length + 1 : setNumber(sets, n)}${SIDE[s.side]?.[0] || ''}`
  return <Modal title={s.t === 'w' ? 'Seria rozgrzewkowa' : `Seria ${no}`} onClose={onClose}><p className="muted">{name}</p><div className="kindlist" role="group" aria-label="Rodzaj serii">{[['', ['', 'Zwykła', '']], ...Object.entries(SET_KINDS)].map(([k, [l, t, about]]) => <button type="button" key={k} aria-pressed={(s.t || '') === k} onClick={() => onChange({ t: k || undefined })}><i className={'setno' + (k ? ' k-' + k : '')} aria-hidden="true">{l || no}</i><span><b>{t}</b>{about && <small>{about}</small>}</span></button>)}</div>
    {s.t !== 'w' && <div className="rate three"><b id="strona">Strona</b><div role="group" aria-labelledby="strona">{[[undefined, 'Obie'], ['l', 'Lewa'], ['r', 'Prawa']].map(([k, l]) => <button type="button" key={l} aria-pressed={s.side === k} onClick={() => onChange({ side: k })}>{l}</button>)}</div></div>}
    <div className="rate"><b id="zapas">Ile powtórzeń zostało w zapasie? <span className="muted">RIR</span></b><div role="group" aria-labelledby="zapas">{[0, 1, 2, 3, 4, 5].map((x) => <button type="button" key={x} aria-pressed={s.rir === x} onClick={() => onChange({ rir: s.rir === x ? undefined : x })}>{x}</button>)}</div></div>
    <div className="actions gap">{onDrop && <button type="button" className="btn danger" onClick={onDrop}>Usuń serię</button>}<button type="button" className="btn primary" onClick={onClose}>Gotowe</button></div></Modal>
}
// Jeden przycisk dla całego ćwiczenia. Przy innych niż jednostronne stronę wybiera się w okienku serii
export function Sides({ sets, name, max, done, className = 'btn small', onChange }) {
  const split = sets.some((x) => x.side), next = (split ? joinSides : splitSides)(sets, done)
  return (split || oneSided(name)) && next.length !== sets.length && next.length <= max && <button type="button" className={className} onClick={() => onChange((l) => (split ? joinSides : splitSides)(l, done))}>{split ? 'Połącz strony' : 'Lewa i prawa osobno'}</button>
}
// Ból zapisany przy ćwiczeniu; zgłoszenia przy ćwiczeniach bez serii zostają nietknięte
export const withPain = (w) => (i) => ({ ...i, hurt: !!w.pain?.includes(i.name) })
export const painOf = (items, was = []) => [...new Set([...was.filter((n) => !items.some((i) => i.name === n)), ...items.filter((i) => i.hurt).map((i) => i.name)])]
export const SetRows = ({ i, hint, need, foot, onHurt, onChange, children }) => { const [kind, setKind] = useState(null); return <fieldset className="edsets"><legend>{i.name}</legend>{(hint || children) && <div className="edhint"><div className="muted">{hint}</div>{children}</div>}{i.sets.map((s, n) => <div key={n}><SetNo sets={i.sets} n={n} name={i.name} onClick={() => setKind(n)} />
  <input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${i.name}, ${setLabel(i.sets, n)}, ciężar`} placeholder="0" value={s.w} onFocus={(e) => { e.target.dataset.more = alike(i.sets, n, filled) }} onChange={(e) => { const { value, dataset } = e.target; onChange((l) => setLoad(l, n, value, Number(dataset.more), filled)) }} /><span className="muted">kg ×</span>
  <input type="number" min="0" max="1000" step="any" inputMode="decimal" required={need} aria-label={`${i.name}, ${setLabel(i.sets, n)}, ${UNITS[i.u || ''].toLowerCase()}`} value={s.r} onChange={(e) => onChange((l) => l.map((x, k) => k === n ? { ...x, r: e.target.value } : x))} />
  <IconBtn n="trash" type="button" label={`Usuń serię ${n + 1}: ${i.name}`} onClick={() => onChange((l) => l.filter((_, k) => k !== n))} /><SetInfo s={s} /></div>)}
  <button type="button" className="link" disabled={i.sets.length >= 30} onClick={() => onChange((l) => addSet(l, (x) => ({ w: x?.w || '', r: need && x ? x.r : '' })))}>Dodaj serię</button><Sides sets={i.sets} name={i.name} max={30} done={need ? () => false : filled} className="link" onChange={onChange} />{onHurt && <button type="button" className="link hurtlink" aria-pressed={!!i.hurt} aria-label={`Boli: ${i.name}`} onClick={onHurt}><Icon n="alert" size={15} /> Boli</button>}{foot}{i.sets[kind] && <SetKind sets={i.sets} n={kind} name={i.name} onChange={(p) => onChange((l) => l.map((x, k) => k === kind ? { ...x, ...p } : x))} onClose={() => setKind(null)} />}</fieldset> }
// Poprawianie zapisanego treningu, na przykład literówki w ciężarze
export function EditWorkout({ w, reload, onClose }) {
  const [items, setItems] = useState(() => w.items.map(withPain(w)).map((i) => ({ ...i, sets: i.sets.map((s) => ({ ...s, w: String(s.w || ''), r: String(s.r) })) }))), [run, busy] = useAction()
  const sets = (a, fn) => setItems((l) => l.map((i, k) => k === a ? { ...i, sets: fn(i.sets) } : i)), left = items.some((i) => i.sets.length)
  const save = async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(() => put(`/my/workouts/${w.id}`, { date: f.get('date'), minutes: f.get('minutes'), note: f.get('note'), effort: f.get('effort'), items, pain: painOf(items, w.pain) }).then(reload), 'Zapisano zmiany')) onClose() }
  return <Modal title={`${w.day}, ${dLong(w.date)}`} onClose={onClose}><form className="form" onSubmit={save}>
    {items.map((i, a) => <SetRows key={a} i={i} need onHurt={() => setItems((l) => l.map((x, k) => k === a ? { ...x, hurt: !x.hurt } : x))} onChange={(fn) => sets(a, fn)} />)}
    <div className="grid2"><Field label="Data" name="date" type="date" max={iso()} defaultValue={w.date} required /><Field label="Czas" suffix="min" name="minutes" type="number" min="0" max="1440" defaultValue={w.minutes ?? ''} /></div>
    <Effort at={w.effort} /><Field textarea label="Jak poszło?" suffix="opcjonalnie" name="note" defaultValue={w.note} maxLength={2000} /><div className="actions"><button type="button" className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" disabled={busy || !left}>Zapisz</button></div></form></Modal>
}
// Zjedzone poza jadłospisem: produkty z gramami albo opis, na dziś lub wczoraj. Sumuje się z odhaczonymi posiłkami.
export function FoodLog({ d, kind, reload }) {
  const [run, busy] = useAction(), ask = useAsk()
  const [back, setBack] = useState(0), [add, setAdd] = useState(false), send = useContext(SaveCtx), toast = useToast(), date = addDays(iso(), -back), row = d.food?.find((x) => x.date === date), items = row?.items || [], sum = eatenOn(d, date), before = d.food?.find((x) => x.date === addDays(date, -1))?.items || [], left = before.filter((x) => !items.some((y) => y.name === x.name)).slice(0, 30 - items.length)
  const dishes = (d.dishes || []).filter((x) => x.date === date), shoot = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) run(async () => { await post('/my/dishes', { date, photo: await toJpeg(f, 0, 1000) }); await reload() }, 'Dodano zdjęcie') }
  const save = (p, ok) => { send('/my/food', { date, text: row?.text || '', items, ...p }); toast(ok) }
  return <section className="panel"><div className="between"><h2>{d.diet ? 'Zjedzone poza planem' : 'Dziennik jedzenia'}</h2><div className="seg" role="group" aria-label="Dzień">{['Dzisiaj', 'Wczoraj'].map((l, k) => <button key={l} type="button" aria-pressed={back === k} onClick={() => setBack(k)}>{l}</button>)}</div></div>
    {items.length > 0 && <ul className="rows ate">{items.map((x, k) => <li key={k}><span><b>{x.name}</b>{!x.own && <small>{[`${nf(x.grams)} g`, pieces(x.name, x.grams)].filter(Boolean).join(', ')}</small>}</span><span className="num">{nf(x.kcal * x.grams / 100, 0)} kcal</span><IconBtn n="trash" label={`Usuń: ${x.name}`} onClick={() => save({ items: items.filter((_, i) => i !== k) }, 'Usunięto')} /></li>)}</ul>}
    <Dishes list={dishes} onDelete={async (id) => { if (await ask('Usunąć to zdjęcie?', 'Usuń')) run(() => del(`/my/dishes/${id}`).then(reload), 'Usunięto zdjęcie') }} />
    <div className="actions start gap"><label className="btn" aria-disabled={busy || dishes.length >= 8}><Icon n="image" size={18} /> {busy ? 'Wysyłam…' : 'Zdjęcie'}<input type="file" accept="image/*" className="sr" aria-label="Zdjęcie posiłku" disabled={busy || dishes.length >= 8} onChange={shoot} /></label><button type="button" className="btn" disabled={items.length >= 30} onClick={() => setAdd(true)}><Icon n="plus" size={18} /> Dodaj produkt</button>{left.length > 0 && <button type="button" className="btn" title={left.map((x) => x.name).join(', ')} onClick={() => save({ items: [...items, ...left] }, `Dodano: ${plural(left.length, 'produkt', 'produkty', 'produktów')}`)}><Icon n="copy" size={18} /> {back ? 'Jak przedwczoraj' : 'Jak wczoraj'}</button>}</div>
    {sum.kcal > 0 && <div className="total"><h3>{back ? 'Razem wczoraj' : 'Razem dzisiaj'}</h3><MacroBar sum={sum} target={d.diet && !back ? targetOn(d.diet.data, kind) : undefined} /></div>}
    <form className="form" key={date} onSubmit={(e) => { const { text } = formData(e); save({ text }, text.trim() ? 'Zapisano' : 'Usunięto opis') }}><textarea name="text" rows={2} maxLength={1000} aria-label="Co to było" placeholder="Albo opisz słowami: kawałek ciasta i latte" defaultValue={row?.text || ''} />
      <div className="between"><small className="muted">Trener to zobaczy.{dishes.length > 0 && ' Zdjęcia znikają po 60 dniach.'}</small><button className="btn">Zapisz opis</button></div></form>
    {add && <AddFood food={d.food || []} onPick={(x) => { setAdd(false); save({ items: [...items, x] }, `Dodano: ${x.name}`) }} onClose={() => setAdd(false)} />}</section>
}
const PRODUCTS = { get: () => copy.get('produkty'), set: (d) => copy.set('produkty', d) }
const nowKind = (h = new Date().getHours()) => h < 11 ? 'Śniadanie' : h < 16 ? 'Obiad' : h < 18 ? 'Przekąska' : 'Kolacja'
function KeepMeal({ x, items }) {
  const [run, busy] = useAction(), [done, setDone] = useState(false)
  return <button type="button" className="link" disabled={busy || done} onClick={async () => { if (await run(() => post('/my/recipes', { name: x.name, portions: 1, items }), 'Zapisano w Twoich przepisach')) setDone(true) }}>{done ? 'Jest w Twoich przepisach' : 'Zapisz w moich przepisach'}</button>
}
export function AddFood({ food, part, onPick, onClose }) {
  const q = useApi('/my/products', 0, PRODUCTS), [text, setText] = useState(''), [at, setAt] = useState(null), [g, setG] = useState('100'), toast = useToast(), t = text.trim(), n = Number(g) || 0
  // Bez szukania na górze są rzeczy jedzone ostatnio, z ostatnią ilością
  const recent = lately(food), list = t ? search(q.data || [], text) : [...recent, ...(q.data || []).filter((x) => !recent.some((r) => r.name === x.name))]
  const pick = (x) => { setAt(x); setG(String(x.grams || 100)) }
  const [busy, find] = useCode((x) => pick(x), (x) => setAt({ ...x, label: true }))
  if (at?.recipes) return <Recipes food={food} onPick={onPick} onBack={() => setAt(null)} onClose={onClose} />
  if (at?.book !== undefined) return <MealBook path="/my/mealbook" kind={at.book} verb="Dodaj do dziennika" onPick={(x, items) => onPick(portionOf({ name: x.name, portions: 1, items }))} more={(x, items) => <KeepMeal x={x} items={items} />} onBack={() => setAt(null)} onClose={onClose} />
  if (at?.scan) return <Modal title="Kod z opakowania" onClose={onClose}><Scan onCode={find} busy={busy} /></Modal>
  if (at?.label) return <Modal title="Wartości z etykiety" onClose={onClose}><form className="form" onSubmit={(e) => { const b = formData(e), x = { name: b.name.trim(), ...Object.fromEntries(['kcal', 'p', 'f', 'c'].map((m) => [m, Number(b[m])])), fib: b.fib }; put(`/my/codes/${at.code}`, x).catch(() => toast('Etykieta nie została zapamiętana. Sam wpis możesz dodać.', true)); setAt({ ...x, code: at.code, own: false }); setG(String(at.grams || 100)) }}><p className="muted">Przepisz raz. Następnym razem wystarczy zeskanować ten kod.</p><Field label="Nazwa" name="name" defaultValue={at.name} required maxLength={120} /><p className="muted">Wartości na 100 g albo 100 ml</p><div className="grid2">{[['kcal', 'Kalorie', 'kcal', 900], ['p', 'Białko', 'g', 100], ['f', 'Tłuszcz', 'g', 100], ['c', 'Węgle', 'g', 100]].map(([k, l, u, max]) => <Field key={k} label={l} suffix={u} name={k} type="number" min="0" max={max} step="any" inputMode="decimal" defaultValue={at[k] ?? ''} required />)}<Field label="Błonnik" suffix="g, opcjonalnie" name="fib" type="number" min="0" max="100" step="any" inputMode="decimal" defaultValue={at.fib ?? ''} /></div>
    <div className="actions"><button type="button" className="btn" onClick={() => setAt(null)}>Wróć</button><button className="btn primary">Dalej</button></div></form></Modal>
  if (at?.own && !at.code) return <Modal title="Własny wpis" onClose={onClose}><form className="form" onSubmit={(e) => { const b = formData(e); onPick({ name: b.name.trim(), grams: 100, kcal: Number(b.kcal), p: Number(b.p) || 0, f: Number(b.f) || 0, c: Number(b.c) || 0, own: true }) }}><Field label="Co to było" name="name" defaultValue={text} placeholder="Obiad w restauracji" required maxLength={120} /><Field label="Kalorie" suffix="kcal" name="kcal" type="number" min="1" max="10000" step="any" inputMode="decimal" required />
    <div className="grid3"><Field label="Białko" suffix="g" name="p" type="number" min="0" max="1000" step="any" inputMode="decimal" /><Field label="Tłuszcz" suffix="g" name="f" type="number" min="0" max="1000" step="any" inputMode="decimal" /><Field label="Węgle" suffix="g" name="c" type="number" min="0" max="1000" step="any" inputMode="decimal" /></div><p className="muted">Wystarczą kalorie. Resztę wpisz, jeśli jest na opakowaniu.</p>
    <div className="actions"><button type="button" className="btn" onClick={() => setAt(null)}>Wróć</button><button className="btn primary">Dodaj</button></div></form></Modal>
  if (at) return <Modal title={at.name} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); onPick(asItem(at, n)) }}><Field label="Ile" suffix="g" type="number" min="1" max="5000" step="any" inputMode="decimal" required autoFocus value={g} onChange={(e) => setG(e.target.value)} onFocus={(e) => e.target.select()} />{quick(at.name).length > 0 && <div className="actions start gap" role="group" aria-label="Szybki wybór ilości">{quick(at.name).map((x) => <button type="button" className="btn small" key={x.text} aria-pressed={n === x.grams} onClick={() => setG(String(x.grams))}>{x.text}</button>)}</div>}
    <MacroBar sum={macros([{ ...at, grams: n }])} />{at.code && <div className="between">{at.own === undefined ? <Source /> : <span />}<button type="button" className="link" onClick={() => setAt({ ...at, label: true })}>Popraw wartości</button></div>}<div className="actions"><button type="button" className="btn" onClick={() => setAt(null)}>Wróć</button><button className="btn primary">Dodaj</button></div></form></Modal>
  return <Modal title={part ? 'Dodaj składnik' : 'Co zjedzone?'} onClose={onClose}><input type="search" autoFocus aria-label="Szukaj produktu" placeholder="Nazwa produktu" value={text} onChange={(e) => setText(e.target.value)} />
    {!part && <button type="button" className="notice plain own" onClick={() => setAt({ recipes: true })}><Icon n="food" /><span><b>Moje przepisy</b><small>Ugotuj raz, zapisuj porcje</small></span><Icon n="right" /></button>}
    {!part && <button type="button" className="notice plain own" onClick={() => setAt({ book: nowKind() })}><Icon n="book" /><span><b>Gotowe posiłki</b><small>Pomysły z gramaturą i przepisem</small></span><Icon n="right" /></button>}
    {!part && <button type="button" className="notice plain own" onClick={() => setAt({ own: true })}><Icon n="edit" /><span><b>Wpisz własne</b><small>Nazwa i kalorie, bez ważenia</small></span><Icon n="right" /></button>}
    {canScan && <button type="button" className="notice plain own" onClick={() => setAt({ scan: true })}><Icon n="scan" /><span><b>Zeskanuj kod</b><small>Kod kreskowy z opakowania</small></span><Icon n="right" /></button>}
    {list.length ? <ul className="hits">{list.slice(0, 40).map((x) => <li key={`${x.id || ''} ${x.name}`}><button type="button" onClick={() => pick(x)}><b>{x.name}</b><small>{x.grams ? `ostatnio ${nf(x.grams)} g` : `${nf(x.kcal, 0)} kcal w 100 g`}</small></button></li>)}</ul> : <Empty title={q.data ? 'Nic nie znaleziono' : 'Lista produktów wczyta się po połączeniu z internetem'} />}</Modal>
}
// Poradniki i linki od trenera; ostatnia wersja zostaje w telefonie, więc działa też bez internetu
const KEEP = { get: () => copy.get('materialy'), set: (d) => copy.set('materialy', d) }
export function Guides({ reload }) {
  const q = useApi('/my/materials', 0, KEEP), [run, busy] = useAction(), mark = (x) => run(async () => { await put(`/my/materials/${x.id}/read`, { on: !x.read }); await q.reload(); reload() }, x.read ? 'Wróciło do nieprzeczytanych' : 'Przeczytane')
  return <><Head title="Materiały" sub="Od Twojego trenera" /><Load q={q}>{(all) => all.length ? byTopic(all).map(({ topic, list }, k, groups) => <section key={topic}>{groups.length > 1 && <h2 className="sec">{topic || 'Pozostałe'}</h2>}<div className="stack tight">{list.map((x) => <details className="panel wcard guide" key={x.id}><summary><b>{x.title}</b>{x.read ? <Icon n="check" /> : <span className="mini-tag">Nowe</span>}{x.read && <span className="sr">przeczytane</span>}</summary>{x.text && <p className="pre">{linkify(x.text)}</p>}<div className="actions start gap">{x.url && <a className="btn" href={x.url} target="_blank" rel="noreferrer noopener">Otwórz link</a>}<button type="button" className={x.read ? 'btn' : 'btn primary'} disabled={busy} onClick={() => mark(x)}>{x.read ? 'Oznacz jako nowe' : 'Przeczytane'}</button></div></details>)}</div></section>) : <Empty title="Nie ma jeszcze materiałów">Pojawią się tutaj, gdy trener je doda.</Empty>}</Load></>
}

// Przełożenie treningu ze stałym dniem; kalendarz, karta na Dziś i przypomnienia idą za nową datą
// Podział na dni do zatwierdzenia jednym dotknięciem: najczęstszy układ przy danej liczbie treningów
const SPREAD = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] }
export function PickDays({ plan, reload, onClose }) {
  const all = plan.data.days, full = all.filter((x) => x.items.length), [l, setL] = useState(() => all.map((x) => plan.data.mine ? x.dow || [] : SPREAD[full.length]?.[full.indexOf(x)] ? [SPREAD[full.length][full.indexOf(x)]] : [])), [run, busy] = useAction()
  const save = async () => { if (await run(async () => { await put('/my/plan/days', { days: l, updated: plan.updated }); await reload() }, 'Zapisano dni treningów')) onClose() }
  return <Modal title="Dni treningów" onClose={onClose}><p className="muted">W te dni trening czeka na ekranie głównym i przychodzi przypomnienie. Trener też je zobaczy.</p>
    {all.map((x, i) => x.items.length > 0 && <div className="field" key={i}><span>{x.name}</span><DowPick label={`Dni: ${x.name}`} value={l[i]} onChange={(dow) => setL(l.map((y, k) => k === i ? dow : y))} /></div>)}
    <div className="actions gap"><button type="button" className="btn" onClick={onClose}>Anuluj</button><button type="button" className="btn primary" disabled={busy || (!plan.data.mine && !l.some((x) => x.length))} onClick={save}>Zapisz dni</button></div></Modal>
}
export function MoveDay({ x, from, days, reload, onClose }) {
  const [run, busy] = useAction(), today = iso(), origin = x.moved?.find((m) => m.to === from)?.from
  const go = async (to) => { if (await run(async () => { await put('/my/plan/move', { day: x.name, from, to }); await reload() }, to === origin ? 'Wraca na swój dzień' : 'Przełożono')) onClose() }
  return <Modal title={`Przełóż: ${x.name}`} onClose={onClose}><p className="muted">{origin ? `Przełożony z ${dShort(origin)}, teraz wypada: ${dWeek(from)}.` : from < today ? `Miał być: ${dWeek(from)}.` : `Wypada: ${dWeek(from)}.`} Trener zobaczy zmianę.</p>
    <ul className="rows moves">{Array.from({ length: 10 }, (_, i) => addDays(today, i)).filter((d) => d !== from).map((d) => { const own = on(x, d) && d !== origin, busyDay = days.filter((y) => y !== x && on(y, d)).map((y) => y.name).join(', '); return <li key={d}><button type="button" className="phrase" disabled={busy || own} onClick={() => go(d)}><b>{d === today ? 'Dzisiaj' : d === addDays(today, 1) ? 'Jutro' : dWeek(d)}</b><small>{d === origin ? 'pierwotny dzień' : own ? 'ten trening i tak tu wypada' : busyDay ? `jest już: ${busyDay}` : 'wolne'}</small></button></li> })}</ul></Modal>
}
