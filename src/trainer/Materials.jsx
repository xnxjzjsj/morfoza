import { useState } from 'react'
import { del, dLong, post, put, useApi } from '../lib.js'
import { Confirm, Empty, Field, formData, Icon, IconBtn, Load, Modal, useAction } from '../ui.jsx'

// Poradniki, linki i zasady, które widzą wszyscy podopieczni trenera
export function Materials() {
  const q = useApi('/materials'), [edit, setEdit] = useState(null), [rm, setRm] = useState(null), [run, busy] = useAction()
  const save = async (e) => { const { tell, ...b } = formData(e); if (await run(async () => { const { id = edit.id } = await (edit.id ? put(`/materials/${edit.id}`, b) : post('/materials', b)); setEdit((x) => x && { ...x, id }); if (tell) await post(`/materials/${id}/tell`); await q.reload() }, edit.id ? 'Zapisano zmiany' : 'Dodano materiał')) setEdit(null) }
  return <><div className="actions start"><button className="btn primary" onClick={() => setEdit({})}><Icon n="plus" /> Dodaj materiał</button></div>
    <Load q={q}>{(list) => list.length ? <section className="panel"><ul className="rows">{list.map((x) => <li key={x.id}><span><b>{x.title}</b><small className="clip">{x.text || x.url}</small><small>zmieniono {dLong(x.updated)}</small></span><IconBtn n="edit" label={`Edytuj: ${x.title}`} onClick={() => setEdit(x)} /><IconBtn n="trash" label={`Usuń: ${x.title}`} onClick={() => setRm(x)} /></li>)}</ul></section>
      : <Empty title="Nie masz jeszcze materiałów">Dodaj na przykład zasady współpracy, poradnik o zakupach albo link do filmu. Zobaczą je wszyscy podopieczni.</Empty>}</Load>
    {edit && <Modal title={edit.id ? 'Edytuj materiał' : 'Nowy materiał'} wide onClose={() => setEdit(null)}><form className="form" onSubmit={save}><Field label="Tytuł" name="title" defaultValue={edit.title} required maxLength={120} /><Field textarea rows={10} label="Treść" suffix="opcjonalnie" name="text" defaultValue={edit.text} maxLength={10000} /><Field label="Link" suffix="opcjonalnie" name="url" type="url" placeholder="https://" defaultValue={edit.url} />
      <label className="check"><input type="checkbox" name="tell" defaultChecked={!edit.id} /><span>Powiadom podopiecznych<small>Materiał zobaczą wszyscy. Powiadomienie dostaną osoby, które mają je włączone.</small></span></label><div className="actions"><button className="btn primary" disabled={busy}>{edit.id ? 'Zapisz' : 'Dodaj'}</button></div></form></Modal>}
    {rm && <Confirm title={`Usunąć: ${rm.title}?`} text="Podopieczni przestaną to widzieć." action="Usuń materiał" onClose={() => setRm(null)} onYes={() => del(`/materials/${rm.id}`).then(q.reload)} />}</>
}
