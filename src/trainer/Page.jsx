import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ago, del, put, useApi } from '../lib.js'
import { COLORS } from '../color.js'
import { Field, formData, Icon, useAction, useAsk } from '../ui.jsx'

// Strona dla osób, które dopiero chcą zacząć: trener wrzuca link na Instagram albo wysyła go znajomym
export function PagePanel() {
  const q = useApi('/page'), [run, busy] = useAction(), { hash } = useLocation(), box = useRef(), d = q.data
  useEffect(() => { if (d && hash === '#strona') box.current?.scrollIntoView({ block: 'start' }) }, [hash, !d])
  if (!d) return null
  const url = `${location.origin}/trener/${d.code}`, save = (b, ok) => run(() => put('/page', { ...d, ...b }).then(() => q.reload()), ok)
  const share = () => navigator.share({ url }).catch((e) => { if (e.name !== 'AbortError') throw new Error('Nie udało się otworzyć udostępniania. Skopiuj link.') })
  return <section className="panel" id="strona" ref={box}><h2>Strona dla nowych osób</h2><p className="muted">Twoje imię, zdjęcie, kilka słów i formularz „Chcę zacząć”. Wrzuć link na Instagram, a zgłoszenia znajdziesz w Podopiecznych.</p>
    {d.on && <div className="pageurl"><Link to={`/trener/${d.code}`}>{import.meta.env.VITE_PREVIEW ? 'Zobacz stronę' : url.replace(/^https?:\/\//, '')}</Link><div className="actions start gap">{!import.meta.env.VITE_PREVIEW && <button type="button" className="btn primary" onClick={() => run(() => navigator.clipboard.writeText(url).catch(() => { throw new Error('Zaznacz link i skopiuj go ręcznie.') }), 'Skopiowano link')}><Icon n="copy" size={18} /> Kopiuj link</button>}{!import.meta.env.VITE_PREVIEW && !!navigator.share && <button type="button" className="btn" onClick={() => run(share)}><Icon n="send" size={18} /> Udostępnij</button>}<button type="button" className="btn" disabled={busy} onClick={() => save({ on: false }, 'Strona wyłączona')}>Wyłącz</button></div></div>}
    <form className="form" key={d.code + d.on} onSubmit={(e) => save({ ...formData(e), on: true }, d.on ? 'Zapisano' : 'Strona włączona')}><Field textarea rows={5} label="Kilka słów o Tobie" name="text" defaultValue={d.text} maxLength={1500} placeholder="Komu pomagasz, jak wygląda współpraca, ile kosztuje" /><Field label="Końcówka adresu" name="code" defaultValue={d.code} required minLength={3} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck="false" hint={d.on ? 'Po zmianie stary link przestanie działać.' : 'Litery, cyfry i myślniki.'} />
      <div className="actions"><button className={'btn' + (d.on ? '' : ' primary')} disabled={busy}>{d.on ? 'Zapisz' : 'Włącz stronę'}</button></div></form></section>
}
// Zgłoszenia ze strony: odpisać, dodać jednym dotknięciem albo usunąć
export function Leads({ q, onAdd }) {
  const [run, busy] = useAction(), ask = useAsk(), [all, setAll] = useState(false), list = q.data || []
  if (!list.length) return null
  return <section className="panel leads"><h2>Chcą zacząć ({list.length})</h2><ul className="rows">{list.slice(0, all ? undefined : 3).map((l) => <li key={l.id}><div><b>{l.name}</b><small>{ago(l.created.slice(0, 10))}</small>{l.text && <p className="pre">{l.text}</p>}<p className="leadto">{l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}{l.phone && <a href={`tel:${l.phone.replace(/[^+\d]/g, '')}`}>{l.phone}</a>}</p></div>
    <div className="actions start gap"><button className="btn small primary" onClick={() => onAdd(l)}><Icon n="plus" size={16} /> Dodaj</button><button className="btn small" disabled={busy} onClick={async () => { if (await ask(`Usunąć zgłoszenie? ${l.name} nie dostanie żadnej wiadomości.`, 'Usuń')) run(() => del(`/leads/${l.id}`).then(q.reload), 'Usunięto zgłoszenie') }}>Usuń</button></div></li>)}</ul>
    {list.length > 3 && !all && <button className="link" onClick={() => setAll(true)}>Pokaż wszystkie</button>}<p className="muted">Zgłoszenia znikają same po 90 dniach.</p></section>
}
// Barwa aplikacji u trenera i u wszystkich jego podopiecznych
export function ColorPick({ user, setUser }) {
  const [run, busy] = useAction(), own = user.color && !COLORS.some(([c]) => c === user.color), set = (color) => run(() => put('/color', { color }).then(() => setUser({ ...user, color })), 'Zmieniono kolor')
  return <section className="panel" id="kolor"><h2>Kolor aplikacji</h2><p className="muted">Twój i wszystkich podopiecznych.</p><div className="colors" role="group" aria-label="Kolor">{COLORS.map(([c, l]) => <button type="button" key={l} disabled={busy} aria-pressed={(user.color || '') === c} aria-label={l} title={l} style={{ '--c1': c || '#2b7bf0', '--c2': c || '#1fae68' }} onClick={() => set(c)}>{(user.color || '') === c && <Icon n="check" size={18} />}</button>)}
    <label className={'btn small' + (own ? ' on' : '')}><input type="color" key={user.color} defaultValue={user.color || '#2b7bf0'} aria-label="Własny kolor" ref={(x) => { if (x) x.onchange = () => set(x.value) }} /> Własny</label></div></section>
}
