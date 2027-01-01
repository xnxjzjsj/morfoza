import { useState } from 'react'
import { del, macros, nf, plural, portionOf, post, put, useApi } from '../lib.js'
import { Empty, Field, Icon, IconBtn, Load, MacroBar, Modal, useAction, useAsk } from '../ui.jsx'
import { copy } from '../offline.js'
import { pieces } from '../measures.js'
import { AddFood } from './Extra.jsx'

// Własne przepisy: składniki na cały garnek, a do dziennika trafia porcja. Niedokończony przepis zostaje w telefonie.
const KEEP = { get: () => copy.get('przepisy'), set: (d) => copy.set('przepisy', d) }, DRAFT = 'przepis-szkic', NEW = { name: '', portions: '4', items: [] }
export function Recipes({ food, onPick, onBack, onClose }) {
  const q = useApi('/my/recipes', 0, KEEP), [edit, setEdit] = useState(null), [add, setAdd] = useState(false), [at, setAt] = useState(null), [n, setN] = useState(1), [run, busy] = useAction(), ask = useAsk()
  const change = (p) => setEdit((o) => { const x = { ...o, ...p }; copy.set(DRAFT, x); return x }), leave = () => { copy.set(DRAFT, null); setEdit(null) }
  const save = async (e) => { e.preventDefault(); const { id, ...b } = edit; if (await run(async () => { await (id ? put(`/my/recipes/${id}`, b) : post('/my/recipes', b)); await q.reload() }, 'Przepis zapisany')) { leave(); setAt(null) } }
  const drop = async () => { if (await ask(`Usunąć przepis „${at.name}”? Zapisane porcje zostaną w dzienniku.`, 'Usuń') && await run(async () => { await del(`/my/recipes/${at.id}`); await q.reload() }, 'Przepis usunięty')) setAt(null) }
  if (edit && add) return <AddFood food={food} part onPick={(x) => { change({ items: [...edit.items, x] }); setAdd(false) }} onClose={() => setAdd(false)} />
  if (edit) { const one = portionOf(edit); return <Modal title={edit.id ? 'Popraw przepis' : 'Nowy przepis'} onClose={onClose}><form className="form" onSubmit={save}>
    <Field label="Nazwa" value={edit.name} placeholder="Leczo z kurczakiem" required maxLength={120} onChange={(e) => change({ name: e.target.value })} />
    <Field label="Na ile porcji" type="number" min="1" max="50" inputMode="numeric" required value={edit.portions} onChange={(e) => change({ portions: e.target.value })} />
    {edit.items.length > 0 && <ul className="rows ate">{edit.items.map((x, k) => <li key={k}><span><b>{x.name}</b><small>{[`${nf(x.grams)} g`, pieces(x.name, x.grams)].filter(Boolean).join(', ')}</small></span><span className="num">{nf(x.kcal * x.grams / 100, 0)} kcal</span><IconBtn n="trash" label={`Usuń: ${x.name}`} onClick={() => change({ items: edit.items.filter((_, i) => i !== k) })} /></li>)}</ul>}
    <button type="button" className="btn" disabled={edit.items.length >= 30} onClick={() => setAdd(true)}><Icon n="plus" size={18} /> Dodaj składnik</button>
    {edit.items.length > 0 ? <div className="total"><h3>Jedna porcja, około {nf(one.grams, 0)} g</h3><MacroBar sum={macros([one])} /></div> : <p className="muted">Podaj ilości na cały garnek. Wagę produktów wpisz sprzed gotowania.</p>}
    <div className="actions"><button type="button" className="btn" onClick={async () => { if (!edit.items.length || await ask('Porzucić zmiany w przepisie?', 'Porzuć')) leave() }}>Anuluj</button><button className="btn primary" disabled={busy || !edit.items.length}>Zapisz przepis</button></div></form></Modal> }
  if (at) { const x = portionOf(at, n); return <Modal title={at.name} onClose={onClose}><div className="form"><div className="stepper portions"><IconBtn n="minus" label="Mniej" disabled={n <= 0.5} onClick={() => setN(n - 0.5)} /><b className="num">{nf(n)}<small>{n % 1 ? 'porcji' : plural(n, 'porcja', 'porcje', 'porcji').replace(/^\S+ /, '')}</small></b><IconBtn n="plus" label="Więcej" disabled={n >= 10} onClick={() => setN(n + 0.5)} /></div>
    <MacroBar sum={macros([x])} /><details className="whatin"><summary>Składniki na {plural(at.portions, 'porcję', 'porcje', 'porcji')}</summary><p className="muted">{at.items.map((i) => `${i.name} ${nf(i.grams)} g`).join(', ')}</p></details>
    <div className="between"><button type="button" className="link" onClick={() => change({ ...at, portions: String(at.portions) })}>Popraw przepis</button><button type="button" className="link" disabled={busy} onClick={drop}>Usuń przepis</button></div>
    <div className="actions"><button type="button" className="btn" onClick={() => setAt(null)}>Wróć</button><button type="button" className="btn primary" onClick={() => onPick(x)}>Dodaj</button></div></div></Modal> }
  const draft = copy.get(DRAFT)
  return <Modal title="Moje przepisy" onClose={onClose}><Load q={q}>{(l) => <>{l.length ? <ul className="hits">{l.map((x) => <li key={x.id}><button type="button" onClick={() => { setN(1); setAt(x) }}><b>{x.name}</b><small>{nf(macros([portionOf(x)]).kcal, 0)} kcal w porcji</small></button></li>)}</ul> : <Empty title="Nie masz jeszcze przepisów">Dodaj to, co gotujesz często. Potem wystarczy wybrać liczbę porcji.</Empty>}</>}</Load>
    <div className="actions gap"><button type="button" className="btn" onClick={onBack}>Wróć</button><button type="button" className="btn primary" onClick={() => change(draft || NEW)}>{draft ? 'Dokończ przepis' : 'Nowy przepis'}</button></div></Modal>
}
