import { Demo, Figure, FIGURES, Thumb } from '../Figure.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { DOW, UNITS, ACTIVE, addDays, DAY_KINDS, mealsOn, fold, get, iso, weighings, del, dLong, macros, marks, nf, plural, post, put, useApi, weekOf } from '../lib.js'
import { PrintBtn } from '../shared.jsx'
import { copy } from '../offline.js'
import { Materials } from './Materials.jsx'
import { useTitle, useAsk, Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, MacroBar, Modal, useAction, Whom } from '../ui.jsx'

const PATH = { plany: '/plans', diety: '/diets' }
export const blank = (kind) => kind === 'plany' ? { note: '', days: [{ name: 'Trening A', items: [] }] } : { note: '', target: { kcal: 2000, p: 140, f: 65, c: 210 }, meals: ['Śniadanie', 'Obiad', 'Kolacja'].map((name) => ({ name, recipe: '', items: [] })) }
const KINDS = ['Mięso i ryby', 'Nabiał i jajka', 'Strączki i zamienniki mięsa', 'Zboża i ziemniaki', 'Warzywa', 'Owoce', 'Tłuszcze i orzechy', 'Odżywki białkowe', 'Inne']
const MUSCLES = ['Nogi', 'Pośladki', 'Łydki', 'Plecy', 'Klatka', 'Barki', 'Biceps', 'Triceps', 'Brzuch', 'Cardio', 'Inne']

export function Templates({ kind }) {
  const q = useApi(PATH[kind]), nav = useNavigate(), [run, busy] = useAction(), [rm, setRm] = useState(null), [ready, setReady] = useState(false), [give, setGive] = useState(null), plan = kind === 'plany'
  const create = async () => { const r = await run(() => post(PATH[kind], { name: plan ? 'Nowy plan' : 'Nowa dieta', data: blank(kind) })); if (r) nav(`/${kind}/${r.id}`) }
  return <><Head icon={plan ? 'lift' : 'food'} title={plan ? 'Plany treningowe' : 'Diety'} about="Szablony, które przypiszesz wielu osobom"><button className="btn" onClick={() => setReady(true)}><Icon n="book" /> {plan ? 'Gotowe plany' : 'Gotowe diety'}</button><button className="btn primary" disabled={busy} onClick={create}><Icon n="plus" /> {plan ? 'Nowy plan' : 'Nowa dieta'}</button></Head>
    {ready && <Ready kind={kind} reload={q.reload} onClose={() => setReady(false)} />}
    <Load q={q}>{(list) => !list.length ? <Empty title="Nie masz jeszcze szablonów">Ułóż pierwszy albo weź gotowy i zmień go po swojemu.</Empty> : <section className="panel"><ul className="rows">{list.map((d) => <li key={d.id}><span><b><Link to={`/${kind}/${d.id}`}>{d.name}</Link></b><small>{plan ? `${plural(d.data.days.length, 'dzień', 'dni', 'dni')}, ${plural(d.data.days.reduce((s, x) => s + x.items.length, 0), 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}` : `${(d.data.rest ? ['train', 'rest'] : ['train']).map((k) => nf(macros(mealsOn(d.data, k).flatMap((m) => m.items)).kcal, 0)).join(' / ')} kcal, ${plural(d.data.meals.length, 'posiłek', 'posiłki', 'posiłków')}`}, zmieniono {dLong(d.updated)}</small></span>
      <span className="ops"><button className="btn small" aria-label={`Przypisz: ${d.name}`} onClick={() => setGive(d)}>Przypisz</button><IconBtn n="copy" label={`Powiel: ${d.name}`} disabled={busy} onClick={() => run(() => post(`${PATH[kind]}/${d.id}/copy`).then(q.reload), 'Powielono szablon')} /><IconBtn n="trash" label={`Usuń: ${d.name}`} onClick={() => setRm(d)} /></span></li>)}</ul></section>}</Load>
    {give && <Assign kind={kind} doc={give} onClose={() => setGive(null)} />}
    {rm && <Confirm title={`Usunąć: ${rm.name}?`} text="Kopie przypisane podopiecznym zostaną bez zmian." action="Usuń szablon" onClose={() => setRm(null)} onYes={() => del(`${PATH[kind]}/${rm.id}`).then(q.reload)} />}</>
}

const FromField = () => <Field label="Od kiedy" name="from" type="date" required min={iso()} max={addDays(iso(), 365)} defaultValue={iso()} hint="Późniejsza data: do tego dnia zostaje obecna wersja." />
// Włączenie wersji od dziś albo od wybranego dnia
export function Start({ kind, doc, before, reload, onClose }) {
  const [run, busy] = useAction(), path = `${PATH[kind]}/${doc.id}`
  const go = async (e) => { const { from } = formData(e); if (await run(async () => { await before?.(); await post(`${path}/activate`, { from }); await reload() }, from > iso() ? 'Zaplanowano' : 'Włączono')) onClose() }
  return <Modal title={`Start: ${doc.name}`} onClose={onClose}><form className="form" onSubmit={go}><FromField /><div className="actions">{doc.starts && <button type="button" className="btn" disabled={busy} onClick={async () => { if (await run(() => del(`${path}/start`).then(reload), 'Odwołano start')) onClose() }}>Odwołaj start</button>}<button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>
}
export const TplPick = ({ kind, clientId, reload, onClose }) => {
  const path = PATH[kind], q = useApi(path), [run, busy] = useAction(), form = useRef()
  const give = async (x) => { if (!form.current.reportValidity()) return; if (await run(() => post(`${path}/${x.id}/copy`, { clientId, from: new FormData(form.current).get('from') }).then(reload), 'Przypisano')) onClose() }
  return <Modal title="Wybierz szablon" onClose={onClose}><p className="muted">Podopieczny dostanie kopię, którą możesz zmieniać bez wpływu na szablon.</p><Load q={q}>{(t) => t.length ? <form className="form" ref={form} onSubmit={(e) => e.preventDefault()}><FromField /><ul className="rows">{t.map((x) => <li key={x.id}><b>{x.name}</b><button type="button" className="btn small" aria-label={`Przypisz: ${x.name}`} disabled={busy} onClick={() => give(x)}>Przypisz</button></li>)}</ul></form> : <Empty title="Nie masz jeszcze szablonów"><Link to={`/${kind}`}>Utwórz pierwszy</Link></Empty>}</Load></Modal>
}
function Assign({ kind, doc, onClose }) {
  const q = useApi('/clients'), [ids, setIds] = useState([]), [run, busy] = useAction(), plan = kind === 'plany'
  return <Modal title={`Przypisz: ${doc.name}`} onClose={onClose}><p className="muted">Każda osoba dostanie własną kopię, która zastąpi {plan ? 'jej obecny plan' : 'jej obecną dietę'}. {plan ? 'Poprzedni zostanie w profilu.' : 'Poprzednia zostanie w profilu.'}</p>
    <Load q={q}>{(all) => { const list = all.filter((c) => !c.archived); return list.length ? <form className="form" onSubmit={async (e) => { const { from } = formData(e); if (await run(() => post(`${PATH[kind]}/${doc.id}/assign`, { ids, from }), 'Przypisano')) onClose() }}><Whom list={list} ids={ids} onChange={setIds} /><FromField /><div className="actions"><button className="btn primary" disabled={busy || !ids.length}>Przypisz ({ids.length})</button></div></form> : <Empty title="Nie masz jeszcze podopiecznych" /> }}</Load></Modal>
}
function Ready({ kind, onClose, reload }) {
  const path = '/ready' + PATH[kind], q = useApi(path), [run, busy] = useAction()
  return <Modal title={kind === 'plany' ? 'Gotowe plany' : 'Gotowe diety'} onClose={onClose}><p className="muted">Dodaj do swoich szablonów i zmień po swojemu.</p><Load q={q}>{(list) => <ul className="rows">{list.map((x) => <li key={x.id}><span><b>{x.name}</b><small>{x.about}</small></span>{x.added ? <span className="tag on"><Icon n="check" size={14} /> dodany</span> : <button className="btn small" disabled={busy} aria-label={`Dodaj: ${x.name}`} onClick={() => run(() => post(path, { id: x.id }).then(() => Promise.all([q.reload(), reload()])), 'Dodano do szablonów')}>Dodaj</button>}</li>)}</ul>}</Load></Modal>
}
// Wzór Mifflina i St Jeora. Wynik to punkt startu, trener może go zmienić.
export function targets({ sex, kg, cm, age, active, goal }) {
  const rest = 10 * kg + 6.25 * cm - 5 * age + (sex === 'm' ? 5 : -161), kcal = Math.round(Math.max(rest, rest * active * goal) / 50) * 50
  const p = Math.round(Math.min(kg * (goal < 1 ? 2 : 1.8), kcal * 0.35 / 4) / 5) * 5, f = Math.round(kcal * 0.27 / 9 / 5) * 5
  return { kcal, p, f, c: Math.round((kcal - p * 4 - f * 9) / 4) }
}
function Calc({ clientId, onSet, onClose }) {
  const q = useApi(clientId ? `/clients/${clientId}` : null), kg = q.data && weighings(q.data).at(-1)?.value, a = q.data?.intake, form = useRef()
  const [r, setR] = useState(null), read = (form) => { const b = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, k === 'sex' ? v : Number(v)])); setR(form.checkValidity() ? targets(b) : null) }
  useEffect(() => { if (a && kg) read(form.current) }, [q.data])
  return <Modal title="Policz zapotrzebowanie" onClose={onClose}><form className="form" ref={form} key={q.data ? 1 : 0} onInput={(e) => read(e.currentTarget)} onSubmit={(e) => { e.preventDefault(); if (r) { onSet(r); onClose() } }}>
    <div className="grid2"><Field label="Płeć" name="sex" options={[['k', 'Kobieta'], ['m', 'Mężczyzna']]} defaultValue={a?.sex} /><Field label="Wiek, lata" name="age" type="number" min="15" max="100" defaultValue={a && new Date().getFullYear() - a.born} required /><Field label="Wzrost, cm" name="cm" type="number" min="120" max="230" defaultValue={a?.cm} required /><Field label="Waga, kg" name="kg" type="number" min="30" max="300" step="0.1" defaultValue={kg} required /></div>
    <Field label="Aktywność" name="active" options={ACTIVE} defaultValue={a?.active || 1.375} /><Field label="Cel" name="goal" options={[[0.8, 'Redukcja (−20%)'], [1, 'Utrzymanie wagi'], [1.1, 'Masa (+10%)']]} />
    <div role="status">{r ? <p><b className="num">{nf(r.kcal, 0)} kcal</b> <span className="muted">białko {r.p} g, tłuszcz {r.f} g, węglowodany {r.c} g</span></p> : <p className="muted">Uzupełnij pola, żeby zobaczyć wynik.</p>}</div><p className="muted">To szacunek dla zdrowych dorosłych, nie zalecenie lekarskie. Sprawdź go po dwóch tygodniach na podstawie wagi.</p>
    <div className="actions"><button className="btn primary" disabled={!r}>Ustaw jako cel</button></div></form></Modal>
}
export function Editor({ kind }) {
  const { id } = useParams(), q = useApi(`${PATH[kind]}/${id}`), [turn, setTurn] = useState(0)
  return <Load q={q}>{(d) => <EditorForm key={`${d.id}-${turn}`} kind={kind} doc={d} reload={q.reload} restart={async () => { await get(`${PATH[kind]}/${id}`); await q.reload(); setTurn((n) => n + 1) }} />}</Load>
}
let uid = 0
const withKeys = (l) => l.map((x) => ({ ...x, key: ++uid, items: x.items.map((i) => ({ ...i, key: ++uid })) }))
function EditorForm({ kind, doc, reload, restart }) {
  const base = useRef(doc.updated), [clash, setClash] = useState(false)
  const plan = kind === 'plany', group = plan ? 'days' : 'meals'
  const [name, setName] = useState(doc.name), [d, setD] = useState(() => ({ ...doc.data, [group]: withKeys(doc.data[group]) })), [dirty, setDirty] = useState(false), [run, busy] = useAction(), [pick, setPick] = useState(null), [calc, setCalc] = useState(false), [start, setStart] = useState(false), [borrow, setBorrow] = useState(false)
  const ask = useAsk(), lib = useApi(plan ? '/exercises' : null)
  useTitle(name)
  const fit = macros(d.meals?.flatMap((m) => m.items) || []).kcal, goal = Number(d.target?.kcal), scale = goal > 0 && fit > 0 ? goal / fit : 1
  const blocker = useBlocker(dirty)
  useEffect(() => { if (!dirty) return; const f = (e) => e.preventDefault(); window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f) }, [dirty])
  // Kopia robocza na wypadek zamknięcia aplikacji; pamięta, od której wersji zaczęto, więc nie nadpisze nowszej po cichu
  const key = `edytor-${kind}-${doc.id}`, [kept, setKept] = useState(() => copy.get(key))
  useEffect(() => { if (dirty) copy.set(key, { name, d, base: base.current, at: Date.now() }) }, [name, d, dirty])
  const revive = () => { base.current = kept.base; setPast([d]); setName(kept.name); setD({ ...kept.d, [group]: withKeys(kept.d[group]) }); setDirty(true); setKept(null) }
  // Cofanie: wpisywanie w jedno pole (ten sam znacznik) liczy się jako jedna zmiana
  const [past, setPast] = useState([]), last = useRef()
  const change = (fn, tag) => { if (!tag || tag !== last.current) setPast((l) => [...l.slice(-49), d]); last.current = tag; setD(fn); setDirty(true); setKept(null) }
  const undo = () => { last.current = undefined; setD(past.at(-1)); setPast(past.slice(0, -1)); setDirty(true) }
  const setGroups = (fn, tag) => change((o) => ({ ...o, [group]: fn(o[group]) }), tag)
  const setGroup = (g, p, tag) => setGroups((l) => l.map((x, k) => k === g ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x), tag)
  const setItem = (g, i, p, tag) => setGroup(g, (x) => ({ items: x.items.map((y, k) => k === i ? { ...y, ...p } : y) }), tag)
  const swap = (l, a, b) => { if (b < 0 || b >= l.length) return l; const c = [...l]; [c[a], c[b]] = [c[b], c[a]]; return c }
  const store = async (force) => {
    try { base.current = (await put(`${PATH[kind]}/${doc.id}`, { name, data: d, base: force === true ? undefined : base.current })).updated } catch (e) { if (e.status === 409) { setStart(false); setClash(true) } throw e }
    copy.set(key, null); setDirty(false)
  }, save = (e) => { e.preventDefault(); run(store, 'Zapisano') }
  // Zamiana na miejscu: ćwiczenie zachowuje serie, produkt tyle samo kalorii
  const trade = (x) => { const { g, i } = pick, it = d[group][g].items[i], kcal = macros([it]).kcal, grams = kcal > 0 && x.kcal > 0 ? Math.min(5000, Math.max(1, kcal / x.kcal * 100 < 50 ? Math.round(kcal / x.kcal * 100) : Math.round(kcal / x.kcal * 20) * 5)) : it.grams
    const unit = (id) => lib.data?.find((y) => y.id === id)?.unit || '', same = plan && (x.unit || '') === unit(it.exerciseId)
    setItem(g, i, plan ? { exerciseId: x.id, name: x.name, ...(!same && { reps: { min: '20', s: '30', m: '30' }[x.unit] || '8-12', weeks: undefined }) } : { name: x.name, grams, kcal: x.kcal, p: x.p, f: x.f, c: x.c }); setPick(null) }
  const add = (x) => { setGroup(pick.g, (g) => ({ items: [...g.items, plan ? { key: ++uid, exerciseId: x.id, name: x.name, ...(x.unit ? { sets: x.unit === 'min' ? 1 : 3, reps: x.unit === 'min' ? '20' : '30', rir: '' } : { sets: 3, reps: '8-12', rir: '2' }), rest: x.unit === 'min' ? 0 : 90, note: '' } : { key: ++uid, name: x.name, grams: 100, kcal: x.kcal, p: x.p, f: x.f, c: x.c }] })) }
  const moves = (label, l, k, set) => <><IconBtn n="up" label={`${label}: wyżej`} disabled={!k} onClick={() => set((x) => swap(x, k, k - 1))} /><IconBtn n="down" label={`${label}: niżej`} disabled={k === l.length - 1} onClick={() => set((x) => swap(x, k, k + 1))} /></>
  // Kolejne tygodnie ćwiczenia: brak wpisów oznacza, że co tydzień jest tak samo
  const now = doc.active ? weekOf(doc.since) : 0
  const Weeks = (g, i, it) => { const l = it.weeks || [], set = (weeks, tag) => setItem(g, i, { weeks }, tag); return <>{l.length > 0 && <div className="weeks">{l.map((w, n) => <div className="minis" key={n}><b className="wk">{n + 2}. tydzień{(now === n + 2 || (now > n + 2 && n === l.length - 1)) && <small>teraz</small>}</b>{[['sets', 'Serie', { type: 'number', min: 1, max: 20, required: true }], ['reps', unitOf(it), { required: true, maxLength: 30 }], ['rir', 'RIR', { maxLength: 10 }]].map(([k, label, p]) => <label className="mini" key={k}><span>{label}</span><input value={w[k]} aria-label={`${it.name}, ${n + 2}. tydzień: ${label}`} onChange={(e) => set(l.map((y, a) => a === n ? { ...y, [k]: e.target.value } : y), `${it.key}.${n}.${k}`)} {...p} /></label>)}<IconBtn n="x" label={`${it.name}: usuń ${n + 2}. tydzień`} onClick={() => set(l.filter((_, a) => a !== n))} /></div>)}</div>}
    <button type="button" className="link addw" disabled={l.length >= 11} aria-label={`${it.name}: dodaj ${l.length + 2}. tydzień`} onClick={() => { const { sets, reps, rir } = l.at(-1) || it; set([...l, { sets, reps, rir }]) }}>{l.length ? `Dodaj ${l.length + 2}. tydzień` : 'Zmień w kolejnym tygodniu'}</button></> }
  const unitOf = (it) => UNITS[lib.data?.find((x) => x.id === it.exerciseId)?.unit || '']
  const numIn = (g, i, it, key, label, p) => <label className="mini"><span>{label}</span><input value={it[key]} aria-label={`${it.name}: ${label}`} onChange={(e) => setItem(g, i, { [key]: e.target.value }, `${it.key}.${key}`)} {...p} /></label>
  return <>{pick && <Picker kind={plan ? 'exercises' : 'products'} one={pick.i >= 0} title={pick.i >= 0 ? `Zamiast: ${d[group][pick.g].items[pick.i].name}` : `Dodaj do: ${d[group][pick.g].name}`} onNew={lib.reload} onPick={pick.i >= 0 ? trade : add} onClose={() => setPick(null)} />}{borrow && <Borrow kind={kind} group={group} onPick={({ on, dow, ...x }) => { setGroups((l) => [...l, ...withKeys([x])]); setBorrow(false) }} onClose={() => setBorrow(false)} />}{start && <Start kind={kind} doc={{ ...doc, name }} before={dirty ? store : null} reload={reload} onClose={() => setStart(false)} />}{calc && <Calc clientId={doc.client_id} onClose={() => setCalc(false)} onSet={(t) => change({ ...d, target: t })} />}<form className="editor" onSubmit={save}>
    <div className="between"><Link className="crumb" to={doc.client_id ? `/podopieczni/${doc.client_id}/${plan ? 'trening' : 'dieta'}` : `/${kind}`}><Icon n="left" size={16} /> {doc.client || 'Szablony'}</Link><span className="docops">{doc.client_id && <button type="button" className="btn small" disabled={busy || dirty} onClick={() => run(() => post(`${PATH[kind]}/${doc.id}/copy`), 'Zapisano jako szablon')}>Zapisz jako szablon</button>}<PrintBtn doc={{ name, data: d }} plan={plan} className="btn small" /></span></div>
    <h1 className="sr">{plan ? 'Edycja planu' : 'Edycja diety'}</h1>
    <input className="title" aria-label="Nazwa" value={name} required maxLength={120} onChange={(e) => { setName(e.target.value); setDirty(true); setKept(null) }} />
    {kept && <div className="notice"><Icon n="clock" /><span><b>Masz niezapisane zmiany</b><small>{dLong(iso(new Date(kept.at)))}, {new Date(kept.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</small></span><span className="docops"><button type="button" className="btn small" onClick={() => { copy.set(key, null); setKept(null) }}>Odrzuć</button><button type="button" className="btn small" onClick={revive}>Przywróć</button></span></div>}
    {doc.client_id && !doc.active && <div className="notice plain"><Icon n="cal" /><span><b>{doc.starts ? `Start: ${dLong(doc.starts)}` : `${doc.client} jeszcze tego nie widzi`}</b><small>{doc.starts ? 'W tym dniu zastąpi obecną wersję.' : 'Gdy skończysz, wybierz dzień startu.'}</small></span><button type="button" className="btn small" onClick={() => setStart(true)}>{doc.starts ? 'Zmień' : 'Ustaw start'}</button></div>}
    {!plan && <section className="panel"><div className="between"><h2>Bilans dnia</h2><button type="button" className="btn small" onClick={() => setCalc(true)}>Policz zapotrzebowanie</button></div>
      {(d.rest ? ['train', 'rest'] : ['train']).map((k) => { const at = k === 'rest' ? 'rest' : 'target'; return <div key={k} className="aim">{d.rest && <h3>{DAY_KINDS[k]}</h3>}<MacroBar sum={macros(mealsOn(d, k).flatMap((m) => m.items))} target={Object.fromEntries(Object.entries(d[at]).map(([x, v]) => [x, Number(v) || 0]))} /><div className="grid4">{[['kcal', 'Cel kcal'], ['p', 'Białko, g'], ['f', 'Tłuszcz, g'], ['c', 'Węgle, g']].map(([x, l]) => <Field key={x} label={l} type="number" min="0" max="20000" step="any" required value={d[at][x]} onChange={(e) => change({ ...d, [at]: { ...d[at], [x]: e.target.value } }, at + x)} />)}</div></div> })}
      <label className="check"><input type="checkbox" checked={!!d.rest} onChange={(e) => change({ ...d, rest: e.target.checked ? { ...d.target } : undefined })} /><span>Inaczej w dni bez treningu<small>Przy każdym posiłku wybierzesz, w które dni obowiązuje.</small></span></label>
      {!d.rest && Math.abs(scale - 1) > 0.02 && scale < 4 && scale > 0.25 && <div className="actions start gap"><button type="button" className="btn small" onClick={() => setGroups((l) => l.map((x) => ({ ...x, items: x.items.map((i) => ({ ...i, grams: Number(i.grams) ? Math.min(5000, Math.max(1, i.grams * scale < 50 ? Math.round(i.grams * scale) : Math.round(i.grams * scale / 5) * 5)) : i.grams })) })))}>Dopasuj gramatury do {nf(goal, 0)} kcal</button><small>Zmieni wszystkie porcje proporcjonalnie.</small></div>}</section>}
    {d[group].map((x, g) => <section className="panel" key={x.key}><div className="between gh"><input className="gname" aria-label={plan ? 'Nazwa dnia' : 'Nazwa posiłku'} value={x.name} required maxLength={200} onChange={(e) => setGroup(g, { name: e.target.value }, x.key + '.name')} />{!plan && d.rest && <select className="when" aria-label={`Kiedy: ${x.name}`} value={x.on || ''} onChange={(e) => setGroup(g, { on: e.target.value })}><option value="">Codziennie</option><option value="train">Dni treningowe</option><option value="rest">Dni wolne</option></select>}{!plan && <span className="muted">{nf(macros(x.items).kcal, 0)} kcal</span>}<span className="tools">{moves(x.name, d[group], g, setGroups)}
      <IconBtn n="copy" label={`Powiel: ${x.name}`} disabled={d[group].length >= (plan ? 14 : 12)} onClick={() => setGroups((l) => [...l, ...withKeys([{ ...x, dow: undefined, name: x.name + ' (kopia)' }])])} /><IconBtn n="trash" label={`Usuń: ${x.name}`} onClick={async () => (!x.items.length || await ask(`Usunąć „${x.name}”?`, 'Usuń')) && setGroups((l) => l.filter((y) => y.key !== x.key))} /></span></div>
      {plan && <div className="dow" role="group" aria-label={`Dni tygodnia: ${x.name}`}>{DOW.map((l, n) => { const has = x.dow?.includes(n + 1); return <button key={l} type="button" aria-pressed={!!has} aria-label={l} title={l} onClick={() => setGroup(g, { dow: has ? x.dow.filter((y) => y !== n + 1) : [...(x.dow || []), n + 1].sort() })}>{['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'][n]}</button> })}</div>}
      {x.items.map((it, i) => <div className="eitem" key={it.key}><div className="between"><b>{plan && <span className="exno num">{marks(x.items)[i]}</span>}{it.name}</b><span className="tools">{plan && i < x.items.length - 1 && <IconBtn n="link" label={`${it.name}: superseria z następnym`} aria-pressed={!!it.ss} onClick={() => setItem(g, i, { ss: !it.ss })} />}{moves(it.name, x.items, i, (fn) => setGroup(g, (y) => ({ items: fn(y.items) })))}<IconBtn n="x" label={`Usuń: ${it.name}`} onClick={() => setGroup(g, (y) => ({ items: y.items.filter((_, k) => k !== i) }))} /></span></div>
        <div className="minis">{plan ? <>{numIn(g, i, it, 'sets', 'Serie', { type: 'number', min: 1, max: 20, required: true })}{numIn(g, i, it, 'reps', unitOf(it), { required: true, maxLength: 30 })}{numIn(g, i, it, 'rir', 'RIR', { maxLength: 10 })}{numIn(g, i, it, 'rest', 'Przerwa, s', { type: 'number', min: 0, max: 900, required: true })}{numIn(g, i, it, 'note', 'Uwaga', { maxLength: 500, className: 'long' })}</>
          : <>{numIn(g, i, it, 'grams', 'Gramy', { type: 'number', min: 0, max: 5000, step: 'any', required: true })}{(() => { const s = macros([it]); return <span className="muted">{nf(s.kcal, 0)} kcal · B {nf(s.p)} · T {nf(s.f)} · W {nf(s.c)}</span> })()}</>}</div>{plan && Weeks(g, i, it)}<button type="button" className="link trade" aria-label={`${it.name}: zamień`} onClick={() => setPick({ g, i })}>Zamień</button>{it.weeks?.length > 0 && <small className="muted after">Potem zostaje tak jak w {it.weeks.length + 1}. tygodniu.</small>}</div>)}
      <button type="button" className="btn small" onClick={() => setPick({ g })}><Icon n="plus" size={16} /> {plan ? 'Dodaj ćwiczenie' : 'Dodaj produkt'}</button>
      {!plan && <Field textarea label="Przygotowanie" suffix="opcjonalnie" value={x.recipe} maxLength={3000} onChange={(e) => setGroup(g, { recipe: e.target.value }, x.key + '.recipe')} />}</section>)}
    <button type="button" className="btn addg" disabled={d[group].length >= (plan ? 14 : 12)} onClick={() => setGroups((l) => [...l, { key: ++uid, name: plan ? `Trening ${String.fromCharCode(65 + l.length)}` : 'Posiłek', items: [], ...(!plan && { recipe: '' }) }])}><Icon n="plus" /> {plan ? 'Dodaj dzień treningowy' : 'Dodaj posiłek'}</button>
    <button type="button" className="btn addg" disabled={d[group].length >= (plan ? 14 : 12)} onClick={() => setBorrow(true)}><Icon n="copy" /> {plan ? 'Wstaw dzień z szablonu' : 'Wstaw posiłek z szablonu'}</button>
    {!plan && <section className="panel"><h2>Suplementy</h2>{(d.supps || []).map((x, i) => { const set = (p) => change({ ...d, supps: d.supps.map((y, k) => k === i ? { ...y, ...p } : y) }, `supp${i}${Object.keys(p)}`); return <div className="supp" key={i}>
      {[['name', 'Nazwa', 'Kreatyna', 100], ['dose', 'Dawka', '5 g', 60], ['when', 'Pora', 'po treningu', 60]].map(([k, l, ph, max]) => <label className="mini" key={k}><span>{l}</span><input value={x[k]} aria-label={`Suplement ${i + 1}: ${l}`} placeholder={ph} maxLength={max} required={k === 'name'} onChange={(e) => set({ [k]: e.target.value })} /></label>)}
      <IconBtn n="trash" label={`Usuń suplement ${x.name || i + 1}`} onClick={() => change({ ...d, supps: d.supps.filter((_, k) => k !== i) })} /></div> })}
      <button type="button" className="btn small" disabled={d.supps?.length >= 20} onClick={() => change({ ...d, supps: [...(d.supps || []), { name: '', dose: '', when: '' }] })}><Icon n="plus" size={16} /> Dodaj suplement</button></section>}
    {plan && <Sets days={d.days} lib={lib.data} />}
    <section className="panel"><Field textarea label="Uwagi do całości" suffix="opcjonalnie" value={d.note} maxLength={4000} onChange={(e) => change({ ...d, note: e.target.value }, 'note')} />{plan && <label className="check"><input type="checkbox" checked={d.hint !== false} onChange={(e) => change({ ...d, hint: e.target.checked })} /><span>Podpowiadaj większy ciężar<small>Gdy ostatnio wszystkie serie doszły do górnej granicy powtórzeń, podopieczny zobaczy propozycję w trakcie treningu.</small></span></label>}</section>
    <div className="savebar"><span className="muted">{dirty ? 'Niezapisane zmiany' : 'Wszystko zapisane'}</span><IconBtn n="undo" label="Cofnij ostatnią zmianę" disabled={!past.length || busy} onClick={undo} /><button className="btn primary" disabled={busy || !dirty}>Zapisz</button></div>
    {clash && <Modal title="Jest nowsza wersja" onClose={() => setClash(false)}><p>„{name}” zmieniono w innym oknie albo na innym urządzeniu. Którą wersję zostawić?</p><div className="actions"><button type="button" className="btn" disabled={busy} onClick={() => run(() => { copy.set(key, null); return restart() }, 'Wczytano nowszą wersję')}>Wczytaj nowszą</button><button type="button" className="btn primary" disabled={busy} onClick={async () => { if (await run(() => store(true), 'Zapisano Twoją wersję')) setClash(false) }}>Zapisz moją</button></div></Modal>}
    {blocker.state === 'blocked' && <Modal title="Wyjść bez zapisywania?" onClose={() => blocker.reset()}><p>Zmiany w „{name}” przepadną.</p><div className="actions"><button type="button" className="btn" onClick={() => blocker.reset()}>Zostań</button><button type="button" className="btn danger" onClick={() => { copy.set(key, null); blocker.proceed() }}>Wyjdź bez zapisu</button></div></Modal>}
  </form></>
}

// Tygodniowa objętość: ile serii przypada na partię; bez dni tygodnia każdy trening liczy się raz
// Posiłki albo dni ze wszystkich szablonów; te same powtórzone w kilku szablonach pokazujemy raz
function Borrow({ kind, group, onPick, onClose }) {
  const q = useApi(PATH[kind]), [text, setText] = useState(''), t = fold(text.trim())
  return <Modal title={kind === 'plany' ? 'Wstaw dzień z szablonu' : 'Wstaw posiłek z szablonu'} onClose={onClose}><input type="search" aria-label="Szukaj" placeholder={kind === 'plany' ? 'Nazwa dnia albo ćwiczenie' : 'Nazwa posiłku albo produkt'} value={text} onChange={(e) => setText(e.target.value)} />
    <Load q={q}>{(docs) => { const seen = new Set(), list = docs.flatMap((x) => x.data[group].map((g) => ({ g, from: x.name, items: g.items.map((i) => i.name).join(', ') }))).filter(({ g, items }) => { const k = JSON.stringify([g.name, g.items]); return items && !seen.has(k) && seen.add(k) && fold(`${g.name} ${items}`).includes(t) })
      return list.length ? <ul className="rows">{list.slice(0, 40).map((x, i) => <li key={i}><span><b>{x.g.name}</b><small>{x.items}</small><small>{x.from}{group === 'meals' && `, ${nf(macros(x.g.items).kcal, 0)} kcal`}</small></span><button type="button" className="btn small" aria-label={`Wstaw: ${x.g.name}, ${x.from}`} onClick={() => onPick(x.g)}>Wstaw</button></li>)}</ul> : <Empty title={t ? 'Nic nie znaleziono' : 'Szablony są jeszcze puste'} /> }}</Load></Modal>
}
function Sets({ days, lib }) {
  const by = {}, set = days.some((x) => x.items.length && x.dow?.length), times = (x) => set ? x.dow?.length || 0 : 1
  if (lib) for (const x of days) for (const i of x.items) { const m = lib.find((y) => y.id === i.exerciseId)?.muscle || 'Inne'; by[m] = (by[m] || 0) + (Number(i.sets) || 0) * times(x) }
  const list = Object.entries(by).filter(([, n]) => n).sort((a, b) => b[1] - a[1]), top = list[0]?.[1]
  if (!list.length) return null
  return <section className="panel"><h2>Serie na partię</h2><p className="muted">{set ? 'Suma z tygodnia' : 'Suma z całego planu'}, licząc główną partię ćwiczenia.{days.some((x) => x.items.some((i) => i.weeks?.length)) && ' Dotyczy pierwszego tygodnia.'}</p><dl className="vol">{list.map(([m, n]) => <div key={m}><dt>{m}</dt><dd><i style={{ width: n / top * 100 + '%' }} /><b className="num">{n}</b></dd></div>)}</dl></section>
}

function useSearch(list, food) {
  const [t, setT] = useState(''), [m, setM] = useState('')
  const found = useMemo(() => (list || []).filter((x) => fold(x.name).includes(fold(t.trim())) && (!m || (food ? x.kind : x.muscle) === m)), [list, t, m])
  return [found, <div key="f" className="filters"><input type="search" onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} placeholder={food ? 'Szukaj produktu' : 'Szukaj ćwiczenia'} aria-label="Szukaj" value={t} onChange={(e) => setT(e.target.value)} /><select aria-label={food ? 'Rodzaj' : 'Partia'} value={m} onChange={(e) => setM(e.target.value)}><option value="">{food ? 'Wszystkie rodzaje' : 'Wszystkie partie'}</option>{(food ? KINDS : MUSCLES).map((x) => <option key={x}>{x}</option>)}</select></div>, t.trim(), m]
}
const sub = (x, food) => food ? `${nf(x.kcal, 0)} kcal · B ${nf(x.p)} · T ${nf(x.f)} · W ${nf(x.c)} na 100 g` : [x.muscle, x.equipment].filter(Boolean).join(', ')
const ExRow = ({ x, tip, onOpen }) => <button type="button" className="exrow" aria-label={`Pokaż ruch: ${x.name}`} onClick={() => onOpen(x)}><Thumb x={x} /><span><b>{x.name}</b><small>{sub(x)}</small>{tip && x.tip && <small>{x.tip}</small>}</span></button>
function Picker({ kind, title, one, onNew, onPick, onClose }) {
  const food = kind === 'products', q = useApi('/' + kind), [found, filters, text, kindOf] = useSearch(q.data, food), [n, setN] = useState({}), [fresh, setFresh] = useState(null), [demo, setDemo] = useState(null)
  return <Modal title={title} onClose={onClose} wide>{filters}<div className="pick"><Load q={q}>{() => found.length ? <ul className="rows">{found.map((x) => <li key={x.id}>{food ? <span><b>{x.name}</b><small>{sub(x, food)}</small></span> : <ExRow x={x} onOpen={setDemo} />}<button type="button" className="btn small" aria-label={`Dodaj: ${x.name}`} onClick={() => { onPick(x); setN({ ...n, [x.id]: (n[x.id] || 0) + 1 }) }}>{one ? 'Wybierz' : n[x.id] ? <><Icon n="check" size={16} /> Dodano{n[x.id] > 1 && ` ×${n[x.id]}`}</> : 'Dodaj'}</button></li>)}</ul> : <Empty title="Nic nie znaleziono">Możesz dodać własną pozycję. Zostanie w Twojej bazie.</Empty>}</Load></div><div className="actions"><button type="button" className="btn" onClick={() => setFresh({ name: text, [food ? 'kind' : 'muscle']: kindOf || undefined })}><Icon n="plus" size={18} /> {food ? 'Nowy produkt' : 'Nowe ćwiczenie'}</button><button type="button" className="btn primary" onClick={onClose}>{one ? 'Anuluj' : 'Gotowe'}</button></div>
    {demo && <Demo x={demo} onClose={() => setDemo(null)} />}{fresh && <ItemForm kind={kind} item={fresh} onDone={async (x) => { await q.reload(); await onNew?.(); if (!one) setN({ ...n, [x.id]: 1 }); onPick(x) }} onClose={() => setFresh(null)} />}</Modal>
}

export function Library() {
  const [kind, setKind] = useState('exercises')
  return <><Head icon="book" title="Baza" about="Ćwiczenia, produkty i materiały dla podopiecznych" /><div className="filters"><div className="seg" role="group" aria-label="Rodzaj">{[['exercises', 'Ćwiczenia'], ['products', 'Produkty'], ['materials', 'Materiały']].map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div></div>{kind === 'materials' ? <Materials /> : <LibraryList key={kind} kind={kind} />}</>
}
// Własna pozycja w bazie: nowa albo poprawiana; onDone dostaje zapisane wartości
function ItemForm({ kind, item, onDone, onClose }) {
  const food = kind === 'products', [run, busy] = useAction(), [fig, setFig] = useState(item.figure || '')
  const save = async (e) => { const b = formData(e); if (await run(async () => { const id = item.id || (await post('/' + kind, b)).id; if (item.id) await put(`/${kind}/${id}`, b); await onDone({ ...b, id, ...(food && Object.fromEntries(['kcal', 'p', 'f', 'c'].map((k) => [k, Number(b[k])]))) }) }, item.id ? 'Zapisano zmiany' : 'Dodano do bazy')) onClose() }
  return <Modal title={item.id ? 'Edytuj pozycję' : food ? 'Nowy produkt' : 'Nowe ćwiczenie'} onClose={onClose}><form className="form" onSubmit={save}><Field label="Nazwa" name="name" defaultValue={item.name} required maxLength={120} />{food ? <><Field label="Rodzaj" name="kind" defaultValue={item.kind || 'Inne'} options={KINDS} hint="Dzięki temu podopieczny zobaczy zamienniki z tej samej grupy." /><p className="muted">Wartości na 100 g</p><div className="grid2">{[['kcal', 'Kalorie, kcal', 900], ['p', 'Białko, g', 100], ['f', 'Tłuszcz, g', 100], ['c', 'Węglowodany, g', 100]].map(([k, l, max]) => <Field key={k} label={l} name={k} type="number" min="0" max={max} step="any" defaultValue={item[k]} required />)}</div></>
      : <><div className="grid2"><Field label="Partia" name="muscle" defaultValue={item.muscle} options={MUSCLES} /><Field label="Sprzęt" suffix="opcjonalnie" name="equipment" defaultValue={item.equipment} maxLength={60} /></div><Field label="W serii liczymy" name="unit" defaultValue={item.unit || ''} options={Object.entries(UNITS)} /><Field label="Animacja" name="figure" value={fig} onChange={(e) => setFig(e.target.value)} options={[['', 'Bez animacji'], ...FIGURES.map((n) => [n, n])]} hint="Wybierz ćwiczenie o podobnym ruchu." />{fig && <div className="demo solo"><Figure x={{ name: fig }} /></div>}<Field textarea label="Wskazówka dla podopiecznego" suffix="opcjonalnie" name="tip" defaultValue={item.tip} maxLength={1000} /><Field label="Link do filmu" suffix="opcjonalnie" name="video" defaultValue={item.video} type="url" placeholder="https://" /></>}<div className="actions"><button className="btn primary" disabled={busy}>{item.id ? 'Zapisz' : 'Dodaj'}</button></div></form></Modal>
}
function LibraryList({ kind }) {
  const food = kind === 'products', q = useApi('/' + kind), [found, filters] = useSearch(q.data, food), [add, setAdd] = useState(null), [rm, setRm] = useState(null), [tip, setTip] = useState(null), [demo, setDemo] = useState(null), [run, busy] = useAction()
  const saveTip = async (e) => { const b = formData(e); if (await run(() => put(`/exercises/${tip.id}/tip`, b).then(q.reload), 'Zapisano zmiany')) setTip(null) }
  return <>{filters}<div className="actions start"><button className="btn primary" onClick={() => setAdd({})}><Icon n="plus" /> {food ? 'Dodaj produkt' : 'Dodaj ćwiczenie'}</button></div>
    <Load q={q}>{() => found.length ? <section className="panel"><ul className="rows">{found.map((x) => <li key={x.id}>{food ? <span><b>{x.name}</b><small>{sub(x, food)}</small></span> : <ExRow x={x} onOpen={setDemo} tip />}{x.video && <a href={x.video} target="_blank" rel="noreferrer">Film</a>}{!x.own && !food && <IconBtn n="edit" label={`Film i wskazówka: ${x.name}`} onClick={() => setTip(x)} />}{!!x.own && <><span className="tag">własne</span><IconBtn n="edit" label={`Edytuj: ${x.name}`} onClick={() => setAdd(x)} /><IconBtn n="trash" label={`Usuń: ${x.name}`} onClick={() => setRm(x)} /></>}</li>)}</ul></section> : <Empty title="Nic nie znaleziono" />}</Load>
    {add && <ItemForm kind={kind} item={add} onDone={q.reload} onClose={() => setAdd(null)} />}
    {demo && <Demo x={demo} onClose={() => setDemo(null)} />}{tip && <Modal title={tip.name} onClose={() => setTip(null)}><form className="form" onSubmit={saveTip}><p className="muted">Twoi podopieczni zobaczą to w trakcie treningu.</p><Field label="Link do filmu" suffix="opcjonalnie" name="video" defaultValue={tip.video} type="url" placeholder="https://" /><Field textarea label="Wskazówka" name="tip" defaultValue={tip.tip} maxLength={1000} hint="Wyczyść oba pola, żeby wrócić do treści ze wspólnej bazy." /><div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>}
    {rm && <Confirm title={`Usunąć: ${rm.name}?`} text="Pozycja zniknie z bazy, ale zostanie w planach, w których już jest." action="Usuń" onClose={() => setRm(null)} onYes={() => del(`/${kind}/${rm.id}`).then(q.reload)} />}</>
}
