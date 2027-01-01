import { useState } from 'react'
import { FLAGS } from '../../server/validate.js'
import { del, dLong, iso, nf, post, put, useApi } from '../lib.js'
import { Field, formData, Icon, Modal, useAction, useAsk } from '../ui.jsx'

const when = (t) => dLong(iso(new Date(t)))
// Podopieczni, którzy sami usunęli konto: zostają nazwisko i opłacone płatności do rozliczeń
export function Gone() {
  const q = useApi('/gone'), [run, busy] = useAction(), ask = useAsk()
  if (!q.data?.length) return null
  return <section className="panel"><h2>Usunięte konta</h2><p className="muted">Te osoby same usunęły konto. Opłacone płatności zostają do rozliczeń z urzędem. Gdy ich nie potrzebujesz, usuń wpis.</p>
    <ul className="rows">{q.data.map((g) => <li key={g.id} className="gonerow"><span><b>{g.name}</b><small>{when(g.at)}</small>{g.paid.length > 0 ? <details><summary>Opłacone płatności ({g.paid.length})</summary><ul className="plain">{g.paid.map((p, i) => <li key={i}>{dLong(p.paid)}, {p.title}: <b className="num">{nf(p.amount / 100, 2)} zł</b></li>)}</ul></details> : <small>bez opłaconych płatności</small>}</span>
      <button className="btn small" disabled={busy} onClick={async () => { if (!g.paid.length || await ask('Usunąć wpis razem z listą płatności?', 'Usuń wpis')) run(() => del(`/gone/${g.id}`).then(q.reload), 'Usunięto wpis') }}>Usuń wpis</button></li>)}</ul></section>
}
// Tylko właściciel aplikacji: zgłoszenia, publiczny kontakt i konto testowe dla sklepu
export function Owner() {
  const q = useApi('/owner'), [run, busy] = useAction(), ask = useAsk(), [login, setLogin] = useState(null), d = q.data
  if (!d) return null
  const make = (keep) => run(async () => { const r = await post('/owner/store', { keep }); if (r.password) setLogin(r); await q.reload() }, keep ? 'Dane odświeżone, hasło bez zmian' : undefined)
  return <>{d.flags.length > 0 && <section className="panel"><h2>Zgłoszenia ({d.flags.length})</h2><p className="muted">Sprawdź i zareaguj: porozmawiaj, usuń treść albo konto. Potem zamknij zgłoszenie.</p>
    <ul className="rows">{d.flags.map((f) => <li key={f.id} className="gonerow"><span><b>{FLAGS[f.reason]}</b><small>{f.reporter} o: {f.about}, {when(f.created)}</small>{f.text && <span className="quoted">{f.text}</span>}{f.note && <span className="pre">{f.note}</span>}</span><button className="btn small" disabled={busy} onClick={() => run(() => del(`/owner/flags/${f.id}`).then(q.reload), 'Zgłoszenie zamknięte')}>Zamknij</button></li>)}</ul></section>}
    {d.ideas.length > 0 && <section className="panel"><div className="between"><h2>Uwagi o aplikacji ({d.ideas.length})</h2><button type="button" className="btn small" onClick={() => run(() => navigator.clipboard.writeText(d.ideas.map((x) => `${when(x.created)}, ${x.phone}\n${x.note}`).join('\n\n')), 'Skopiowano')}>Kopiuj</button></div><p className="muted">Google pyta przed publikacją, co powiedzieli testerzy. Skopiuj uwagi, zanim je usuniesz. Kopia nie zawiera nazwisk.</p>
      <ul className="rows">{d.ideas.map((x) => <li key={x.id} className="gonerow"><span><span className="pre">{x.note}</span><small>{[x.reporter, when(x.created), x.phone].filter(Boolean).join(', ')}</small></span><button type="button" className="btn small" disabled={busy} onClick={async () => { if (await ask('Usunąć tę uwagę?', 'Usuń uwagę')) run(() => del(`/owner/flags/${x.id}`).then(q.reload), 'Usunięto uwagę') }}>Usuń</button></li>)}</ul></section>}
    <form className="panel form" key={d.contact} onSubmit={(e) => { const b = formData(e); run(() => put('/owner/contact', b).then(q.reload), 'Zapisano') }}><h2>Kontakt na publicznych stronach</h2><p className="muted">Zobaczy go każdy, bez logowania, w polityce prywatności i na stronie usuwania konta. Wymaga go Google Play.</p>
      <Field textarea rows={3} label="Kto prowadzi aplikację" name="contact" defaultValue={d.contact} maxLength={500} placeholder={'Imię i nazwisko lub firma\nAdres\nE-mail'} /><div className="between"><span className="legal"><a href="/prywatnosc">Polityka prywatności</a><a href="/zasady">Zasady</a><a href="/usun-konto">Usuwanie konta</a></span><button className="btn primary" disabled={busy}>Zapisz</button></div></form>
    <section className="panel"><h2>Konto testowe dla sklepu</h2><p className="muted">Google sprawdza aplikację od środka. Dostanie osobnego trenera z fikcyjnymi podopiecznymi, bez wglądu w Twoje prawdziwe dane.</p>
      {d.store && <p>Trener: <b>{d.store.trainer}</b><br />Podopieczny: <b>{d.store.client}</b></p>}
      <div className="actions start gap">{d.store ? <><button className="btn" disabled={busy} onClick={() => make(true)}>Odśwież dane</button><button className="btn" disabled={busy} onClick={async () => { if (await ask('Ustawić nowe hasło? Stare, podane w Google Play, przestanie działać.', 'Nowe hasło')) make(false) }}>Nowe hasło</button><button className="btn danger" disabled={busy} onClick={async () => { if (await ask('Usunąć konto testowe?', 'Usuń')) run(() => del('/owner/store').then(q.reload), 'Usunięto konto testowe') }}>Usuń</button></> : <button className="btn primary" disabled={busy} onClick={() => make(false)}><Icon n="plus" size={18} /> Utwórz konto testowe</button>}</div></section>
    {login && <Modal title="Dane do Google Play" onClose={() => setLogin(null)}><p>Trener: <b>{login.trainer}</b><br />Podopieczny: <b>{login.client}</b><br />Hasło do obu:</p><p className="code num">{login.password}</p><p className="muted">Hasło zobaczysz tylko teraz.</p><div className="actions"><button className="btn" onClick={() => run(() => navigator.clipboard.writeText(`Trener: ${login.trainer}\nPodopieczny: ${login.client}\nHasło do obu: ${login.password}`), 'Skopiowano')}>Kopiuj</button><button className="btn primary" onClick={() => setLogin(null)}>Gotowe</button></div></Modal>}</>
}
