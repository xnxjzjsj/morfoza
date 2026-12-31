import { useState } from 'react'
import { fold, plural, post } from '../lib.js'
import { readClients } from '../pasteClients.js'
import { Field, formData, Icon, Modal, useAction } from '../ui.jsx'

// Wklejenie całej listy: tekst, potem podgląd do poprawienia, na końcu linki do rozesłania
export function PasteClients({ have, kits, onDone, onClose, urlOf }) {
  const [text, setText] = useState(''), [list, setList] = useState(null), [made, setMade] = useState(null), [run, busy] = useAction()
  const read = (e) => { e.preventDefault(); setList(readClients(text).map((x) => ({ ...x, on: !have.some((c) => x.email ? c.email === x.email : fold(c.name) === fold(x.name)) }))) }
  const set = (i, p) => setList((l) => l.map((x, n) => n === i ? { ...x, ...p } : x)), pick = list?.filter((x) => x.on) || []
  const add = async (e) => { e.preventDefault(); const { kit } = formData(e), r = await run(() => post('/clients/many', { kit, list: pick.map(({ on, ...x }) => x) }), 'Dodano podopiecznych'); if (r) { setMade(r); onDone() } }
  const copy = (t, ok) => run(() => navigator.clipboard.writeText(t).catch(() => { throw new Error('Nie udało się skopiować.') }), ok)
  if (made) return <Modal title="Wyślij zaproszenia" wide onClose={onClose}><p className="muted">Każda osoba ma własny link i ustawi po nim hasło. Link znajdziesz też później w profilu.</p><ul className="rows">{made.map((x) => <li key={x.id}><b>{x.name}</b><button type="button" className="btn small" aria-label={`Kopiuj link: ${x.name}`} onClick={() => copy(urlOf(x.invite), 'Skopiowano link')}><Icon n="copy" size={16} /> Kopiuj link</button></li>)}</ul>
    <div className="actions"><button type="button" className="btn" onClick={() => copy(made.map((x) => `${x.name}: ${urlOf(x.invite)}`).join('\n'), 'Skopiowano listę')}>Kopiuj wszystkie</button><button type="button" className="btn primary" onClick={onClose}>Gotowe</button></div></Modal>
  if (!list) return <Modal title="Wklej listę osób" wide onClose={onClose}><form className="form" onSubmit={read}><p className="muted">Skopiuj listę z Excela, z eksportu innej aplikacji albo z notatek. Jedna osoba w wierszu: imię i nazwisko, a jeśli masz, także e-mail i telefon.</p>
    <Field textarea rows={9} label="Lista" value={text} required maxLength={100000} onChange={(e) => setText(e.target.value)} placeholder={'Ola Nowak, ola@poczta.pl, 600 700 800\nJan Lis, 601 602 603'} /><div className="actions"><button className="btn primary" disabled={!text.trim()}>Odczytaj</button></div></form></Modal>
  return <Modal title="Sprawdź listę" wide onClose={onClose}><form className="form" onSubmit={add}>{!list.length ? <p>Nie widzę tu żadnej osoby. Wpisz każdą w osobnym wierszu.</p> : <><p className="muted">Popraw, co trzeba. Osoby, które już masz na liście, są odznaczone.</p>
    <ul className="rows pastelist">{list.map((x, i) => <li key={i} className={x.on ? '' : 'off'}><input type="checkbox" className="mealtick" checked={x.on} aria-label={`Dodaj: ${x.name}`} onChange={(e) => set(i, { on: e.target.checked })} /><span className="grid3"><input aria-label={`Osoba ${i + 1}: imię i nazwisko`} value={x.name} required={x.on} maxLength={80} onChange={(e) => set(i, { name: e.target.value })} /><input aria-label={`Osoba ${i + 1}: e-mail`} type="email" placeholder="E-mail" value={x.email} onChange={(e) => set(i, { email: e.target.value })} /><input aria-label={`Osoba ${i + 1}: telefon`} type="tel" placeholder="Telefon" value={x.phone} maxLength={40} onChange={(e) => set(i, { phone: e.target.value })} />{(x.goal || x.tag) && <small className="muted">{[x.goal, x.tag && `grupa: ${x.tag}`].filter(Boolean).join(', ')}</small>}</span></li>)}</ul>
    {kits.length > 0 && <Field label="Zestaw startowy dla wszystkich" suffix="opcjonalnie" name="kit" options={[['', 'Bez zestawu'], ...kits.map((k) => [k.id, k.name])]} />}</>}
    <div className="actions"><button type="button" className="btn" onClick={() => setList(null)}>Popraw tekst</button>{pick.length > 0 && <button className="btn primary" disabled={busy}>Dodaj {plural(pick.length, 'osobę', 'osoby', 'osób')}</button>}</div></form></Modal>
}
