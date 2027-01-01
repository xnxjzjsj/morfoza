import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CUTOFF, del, dWeek, groupsOf, iso, post, put, seatsText } from '../lib.js'
import { Confirm, Field, formData, Icon, Modal, useAction, useAsk } from '../ui.jsx'

// Termin w kalendarzu: wolny ma przerywaną ramkę, przy zajęciach grupowych widać liczbę osób
export const SlotBtn = ({ s, onClick }) => <button className={'ev slot' + (s.people.length ? '' : ' open')} onClick={onClick}><b className="num">{s.time}</b><span>{s.title}</span><small>{s.seats > 1 ? `${s.people.length} z ${s.seats} miejsc` : s.people[0]?.name || (s.busy ? 'masz inne spotkanie' : 'wolny')}</small></button>

export function SlotBox({ s, clients, reload, onClose }) {
  const [edit, setEdit] = useState(!s.id), [rm, setRm] = useState(false), [run, busy] = useAction(), ask = useAsk(), groups = groupsOf(clients), here = clients.filter((c) => !c.archived && !s.people?.some((p) => p.id === c.id))
  const save = async (e) => {
    const b = formData(e), x = { ...b, pack: 'pack' in b || !clients.some((c) => c.packs), tell: 'tell' in b }
    if (await run(() => s.id ? put(`/slots/${s.id}`, x) : post('/slots', x), s.id ? 'Zapisano zmiany' : 'Terminy dodane')) { reload(); onClose() }
  }
  const off = async (p) => { if (await ask(`Wypisać: ${p.name}?`, 'Wypisz')) run(() => del(`/events/${p.event}`).then(reload), 'Wypisano') }
  if (rm) return <Confirm title="Usunąć termin?" text={`${s.title}, ${dWeek(s.date)}, ${s.time}.${s.people.length && s.date >= iso() ? ' Zapisane osoby stracą termin i dostaną powiadomienie.' : ''}`} action={s.series ? 'Tylko ten' : 'Usuń termin'} onClose={onClose} onYes={() => del(`/slots/${s.id}`).then(reload)} rest={s.series && { action: 'Ten i kolejne', onYes: () => del(`/slots/${s.id}?rest=1`).then(reload) }} />
  if (edit) return <Modal title={s.id ? 'Edytuj termin' : 'Wolne terminy'} onClose={onClose}>{!s.id && <p className="muted">Podopieczni zobaczą je w zakładce Spotkania i sami się zapiszą.</p>}<form className="form" onSubmit={save}><Field label="Nazwa" name="title" defaultValue={s.title || 'Trening personalny'} required maxLength={120} />
    <div className="grid2"><Field label="Data" name="date" type="date" min={s.id ? undefined : iso()} defaultValue={s.date} required /><Field label="Godzina" name="time" type="time" defaultValue={s.time || '16:00'} required /><Field label="Czas trwania" suffix="min" name="minutes" type="number" inputMode="numeric" min="5" max="1440" defaultValue={s.minutes || 60} required /><Field label="Liczba miejsc" name="seats" type="number" inputMode="numeric" min={Math.max(1, s.people?.length || 0)} max="100" defaultValue={s.seats || 1} required />
      {!s.id && <><Field label="Ile terminów po kolei" name="row" type="number" inputMode="numeric" min="1" max="16" defaultValue="1" required /><Field label="Przez ile tygodni" name="weeks" type="number" inputMode="numeric" min="1" max="26" defaultValue="1" required /></>}</div>
    {!s.id && <p className="muted">Na przykład 4 terminy po 60 min od 16:00 to 16:00, 17:00, 18:00 i 19:00.</p>}
    <Field label="Rezygnacja możliwa" name="cutoff" defaultValue={s.cutoff ?? 12} options={CUTOFF} />
    {groups.length > 0 ? <Field label="Dla kogo" name="tag" defaultValue={s.tag || ''} options={[['', 'Wszyscy podopieczni'], ...groups.map((g) => [g, `Grupa: ${g}`])]} /> : <input type="hidden" name="tag" value={s.tag || ''} />}
    {clients.some((c) => c.packs) && <label className="check"><input type="checkbox" name="pack" defaultChecked={s.counts !== 0} /><span>Odlicz z pakietu spotkań</span></label>}
    {!s.id && <label className="check"><input type="checkbox" name="tell" /><span>Wyślij powiadomienie o nowych terminach</span></label>}
    <div className="actions"><button className="btn primary" disabled={busy}>{s.id ? 'Zapisz' : 'Wystaw terminy'}</button></div></form></Modal>
  const free = s.seats - s.people.length
  return <Modal title={s.title} onClose={onClose}><p>{dWeek(s.date)}, {s.time}, {s.minutes} min{s.tag && <><br />Tylko grupa: {s.tag}</>}</p>{s.busy && free > 0 && <p className="muted">Podopieczni nie widzą tego terminu, bo masz wtedy inne spotkanie.</p>}
    {s.people.length > 0 ? <ul className="rows signed">{s.people.map((p) => <li key={p.event}><span><Link to={`/podopieczni/${p.id}`}>{p.name}</Link>{!p.answer && <small>Bez potwierdzenia</small>}</span><span className="ops">{s.date <= iso() && <Link className="btn small" to={`/podopieczni/${p.id}/trening`} state={{ live: { date: s.date, minutes: s.minutes } }}>Zapisz trening</Link>}<button type="button" className="btn small" disabled={busy} onClick={() => off(p)}>Wypisz</button></span></li>)}</ul> : <p className="muted">Nikt się jeszcze nie zapisał.</p>}
    {free > 0 && here.length > 0 && <form className="addperson" onSubmit={(e) => { const b = formData(e); run(() => post(`/slots/${s.id}/people`, b).then(reload), 'Zapisano osobę') }}><Field label={`Dopisz osobę (${seatsText(free)})`} name="clientId" required options={[['', 'Wybierz'], ...here.map((c) => [c.id, c.name])]} /><button className="btn" disabled={busy}><Icon n="plus" size={16} /> Dopisz</button></form>}
    <div className="actions"><button type="button" className="btn danger" onClick={() => setRm(true)}>Usuń</button><button type="button" className="btn primary" onClick={() => setEdit(true)}>Edytuj</button></div></Modal>
}
