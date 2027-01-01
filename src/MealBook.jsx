// Książka gotowych posiłków: trener wstawia je do diety, podopieczny zapisuje porcję w dzienniku
import { useMemo, useState } from 'react'
import { MEAL_KINDS, scaleItems } from '../server/validate.js'
import { fold, macros, nf, plural, useApi } from './lib.js'
import { pieces } from './measures.js'
import { copy } from './offline.js'
import { Empty, Field, Icon, Load, MacroBar, Modal } from './ui.jsx'

const KEEP = { get: () => copy.get('posilki'), set: (d) => copy.set('posilki', d) }
const TAGS = [['szybkie', 'Do 10 minut'], ['bialko', 'Od 30 g białka'], ['wege', 'Wegetariańskie'], ['weganskie', 'Wegańskie'], ['bezmleka', 'Bez nabiału']]
const kcalOf = (x) => macros(x.items).kcal
// Pora zgadywana z nazwy posiłku: „Drugie śniadanie” i „Po treningu” to przekąski
export const kindOf = (name = '') => { const t = fold(name); return /drugie|ii |podwiecz|przek|trening|deser/.test(t) ? 'Przekąska' : MEAL_KINDS.find((k) => t.includes(fold(k))) || '' }

function MealList({ path, kind = '', onOpen }) {
  const q = useApi(path, 0, KEEP), [text, setText] = useState(''), [at, setAt] = useState(kind), [tag, setTag] = useState(''), [all, setAll] = useState(false)
  const found = useMemo(() => { const t = fold(text.trim()).split(/\s+/), has = (x) => { const s = fold(`${x.name} ${x.items.map((i) => i.name).join(' ')}`); return t.every((w) => s.includes(w)) }; return (q.data || []).filter((x) => (!at || x.kind === at) && (!tag || x.tags.includes(tag)) && has(x)) }, [q.data, text, at, tag])
  const change = (set) => (e) => { set(e.target.value); setAll(false) }
  return <><div className="filters three"><input type="search" aria-label="Szukaj posiłku" placeholder="Nazwa albo składnik" value={text} onChange={change(setText)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
    <select aria-label="Pora" value={at} onChange={change(setAt)}><option value="">Każda pora</option>{MEAL_KINDS.map((k) => <option key={k}>{k}</option>)}</select><select aria-label="Rodzaj" value={tag} onChange={change(setTag)}><option value="">Każdy rodzaj</option>{TAGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
    <Load q={q}>{() => found.length ? <><p className="muted">{plural(found.length, 'posiłek', 'posiłki', 'posiłków')}</p><ul className="rows meallist">{(all ? found : found.slice(0, 30)).map((x) => <li key={x.name}><button type="button" className="mealrow" onClick={() => onOpen(x)}><span><b>{x.name}</b><small>{nf(kcalOf(x), 0)} kcal, {nf(macros(x.items).p, 0)} g białka, {x.min} min</small></span><Icon n="right" /></button></li>)}</ul>{!all && found.length > 30 && <button type="button" className="btn more" onClick={() => setAll(true)}>Pokaż wszystkie</button>}</> : <Empty title="Nic nie znaleziono">Zmień porę albo rodzaj, lub wpisz inny składnik.</Empty>}</Load></>
}
// Jedno danie: składniki, przepis i porcja dopasowana do kalorii
function Meal({ x, goal, verb, more, onPick, onBack, onClose }) {
  const own = Math.round(kcalOf(x)), [aim, setAim] = useState(String(goal ? Math.round(goal) : own)), n = Number(aim), fine = n >= 50 && n <= 5000, items = fine && n !== own ? scaleItems(x.items, n / own) : x.items
  const about = TAGS.filter(([k]) => x.tags.includes(k) && !['szybkie', 'bialko'].includes(k) && !(k === 'wege' && x.tags.includes('weganskie'))).map(([, l]) => l.toLowerCase())
  return <Modal title={x.name} onClose={onClose}><div className="form"><p className="muted">{[`${x.min} min`, ...about].join(', ')}</p>
    <MacroBar sum={macros(items)} /><Field label="Porcja" suffix="kcal" type="number" min="50" max="5000" step="1" inputMode="numeric" value={aim} onChange={(e) => setAim(e.target.value)} onFocus={(e) => e.target.select()} hint="Gramatury przeliczą się same." />
    <ul className="ingredients">{items.map((i) => <li key={i.name}><span>{i.name}</span><b className="amount">{nf(i.grams)} g<small>{pieces(i.name, i.grams)}</small></b></li>)}</ul><p className="pre">{x.recipe}</p>{more?.(x, items)}
    <div className="actions"><button type="button" className="btn" onClick={onBack}>Wróć</button>{onPick && <button type="button" className="btn primary" disabled={!fine} onClick={() => onPick(x, items)}>{verb}</button>}</div></div></Modal>
}
export function MealBook({ path, kind, goal, verb, more, onPick, onBack, onClose }) {
  const [x, setX] = useState(null)
  if (x) return <Meal x={x} goal={goal} verb={verb} more={more} onPick={onPick} onBack={() => setX(null)} onClose={onClose} />
  return <Modal title="Gotowe posiłki" onClose={onClose}><MealList path={path} kind={kind} onOpen={setX} />{onBack && <div className="actions gap"><button type="button" className="btn" onClick={onBack}>Wróć</button></div>}</Modal>
}
// Przeglądanie w bazie trenera
export function MealPage() {
  const [x, setX] = useState(null)
  return <><p className="muted">Wstawisz je w edytorze diety przyciskiem „Gotowy posiłek”.</p><section className="panel"><MealList path="/mealbook" onOpen={setX} /></section>{x && <Meal x={x} onBack={() => setX(null)} onClose={() => setX(null)} />}</>
}
