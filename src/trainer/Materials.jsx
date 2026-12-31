import { useState } from 'react'
import { Link } from 'react-router-dom'
import { byTopic, del, dLong, dShort, post, put, useApi } from '../lib.js'
import { Confirm, Empty, Field, formData, Icon, IconBtn, Load, Modal, useAction } from '../ui.jsx'

// Poradniki, linki i zasady, które widzą wszyscy podopieczni trenera
export function Materials() {
  const q = useApi('/materials'), [edit, setEdit] = useState(null), [rm, setRm] = useState(null), [who, setWho] = useState(null), [run, busy] = useAction()
  const save = async (e) => { const { tell, ...b } = formData(e); if (await run(async () => { const { id = edit.id } = await (edit.id ? put(`/materials/${edit.id}`, b) : post('/materials', b)); setEdit((x) => x && { ...x, id }); if (tell) await post(`/materials/${id}/tell`); await q.reload() }, edit.id ? 'Zapisano zmiany' : 'Dodano materiał')) setEdit(null) }
  return <><div className="actions start"><button className="btn primary" onClick={() => setEdit({})}><Icon n="plus" /> Dodaj materiał</button></div>
    <Load q={q}>{(all) => all.length ? <div className="stack tight">{byTopic(all).map(({ topic, list }, k, groups) => <section className="panel" key={topic}>{(groups.length > 1 || topic) && <h2>{topic || 'Bez działu'}</h2>}<ul className="rows">{list.map((x) => <li key={x.id}><span><b>{x.title}</b><small className="clip">{x.text || x.url}</small><small>{x.after > 0 && `od ${x.after + 1}. dnia współpracy, `}zmieniono {dLong(x.updated)}</small>{x.open > 0 && <button type="button" className="link" aria-label={`Kto przeczytał: ${x.title}`} onClick={() => setWho(x)}>Przeczytane: {x.reads} z {x.open}</button>}</span><IconBtn n="edit" label={`Edytuj: ${x.title}`} onClick={() => setEdit(x)} /><IconBtn n="trash" label={`Usuń: ${x.title}`} onClick={() => setRm(x)} /></li>)}</ul></section>)}</div>
      : <Empty title="Nie masz jeszcze materiałów">Dodaj na przykład zasady współpracy, poradnik o zakupach albo link do filmu. Zobaczą je wszyscy podopieczni.</Empty>}</Load>
    {edit && <Modal title={edit.id ? 'Edytuj materiał' : 'Nowy materiał'} wide onClose={() => setEdit(null)}><form className="form" onSubmit={save}><Field label="Tytuł" name="title" defaultValue={edit.title} required maxLength={120} /><Field label="Dział" suffix="opcjonalnie" name="topic" defaultValue={edit.topic} maxLength={60} list="dzialy" placeholder="Na przykład: Żywienie" /><datalist id="dzialy">{[...new Set(['Żywienie', 'Technika', 'Regeneracja', 'Zasady współpracy', ...(q.data || []).map((x) => x.topic)])].filter(Boolean).map((x) => <option key={x} value={x} />)}</datalist><Field textarea rows={10} label="Treść" suffix="opcjonalnie" name="text" defaultValue={edit.text} maxLength={10000} /><Field label="Link" suffix="opcjonalnie" name="url" type="url" placeholder="https://" defaultValue={edit.url} /><Field label="Od którego dnia współpracy" name="from" type="number" min="1" max="366" required defaultValue={(edit.after || 0) + 1} hint="1 oznacza od razu. Z kolejnych dni ułożysz kurs, który odsłania się sam." />
      <label className="check"><input type="checkbox" name="tell" defaultChecked={!edit.id} /><span>Powiadom podopiecznych<small>Dostaną je osoby, które już widzą ten materiał i mają włączone powiadomienia.</small></span></label><div className="actions"><button className="btn primary" disabled={busy}>{edit.id ? 'Zapisz' : 'Dodaj'}</button></div></form></Modal>}
    {who && <Readers m={who} onClose={() => setWho(null)} />}
    {rm && <Confirm title={`Usunąć: ${rm.title}?`} text="Podopieczni przestaną to widzieć." action="Usuń materiał" onClose={() => setRm(null)} onYes={() => del(`/materials/${rm.id}`).then(q.reload)} />}</>
}
function Readers({ m, onClose }) {
  const q = useApi(`/materials/${m.id}/reads`)
  return <Modal title={m.title} onClose={onClose}><Load q={q}>{(l) => <ul className="rows">{[...l].sort((a, b) => !!a.opens - !!b.opens || !a.at - !b.at).map((x) => <li key={x.id}><Link to={`/podopieczni/${x.id}`}>{x.name}</Link><span className="muted">{x.at ? `przeczytane ${dShort(x.at)}` : x.opens ? `otworzy się ${dShort(x.opens)}` : 'jeszcze nie'}</span></li>)}</ul>}</Load></Modal>
}
