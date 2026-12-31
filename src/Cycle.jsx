// Cykl: włącza go i wpisuje wyłącznie podopieczny, trener widzi go tylko za zgodą. Na wykresie wagi widać, które wahania mogą z niego wynikać.
import { useState } from 'react'
import { cycleNow, dLong, dShort, iso, plural, put } from './lib.js'
import { Field, formData, Icon, IconBtn, Modal, useAction, useAsk } from './ui.jsx'

const say = (n) => plural(n, 'dzień', 'dni', 'dni')
export function CycleSettings({ cycle, reload }) {
  const ask = useAsk(), [run, busy] = useAction(), mode = cycle ? cycle.shared ? 2 : 1 : 0
  const set = async (m) => { if (m === mode || (!m && cycle.list.length && !await ask('Wyłączyć zapisywanie cyklu? Twoje wpisy znikną.', 'Wyłącz i usuń'))) return; run(() => put('/my/cycle', { mode: m }).then(reload), m === 2 ? 'Trener zobaczy cykl' : m ? 'Widzisz to tylko Ty' : 'Wyłączono') }
  return <section className="panel" id="cykl"><h2>Cykl miesiączkowy</h2><p className="muted">Zaznacz pierwszy dzień miesiączki, a na wykresie wagi zobaczysz, które wahania mogą z niej wynikać. To dobrowolne.</p>
    <div className="seg" role="group" aria-label="Kto widzi cykl">{['Wyłączone', 'Tylko ja', 'Ja i trener'].map((l, m) => <button key={l} type="button" disabled={busy} aria-pressed={mode === m} onClick={() => set(m)}>{l}</button>)}</div></section>
}
export function CyclePanel({ cycle, edit, reload }) {
  const [form, setForm] = useState(null), [run, busy] = useAction(), now = cycleNow(cycle.list)
  const save = (b, ok) => run(() => put('/my/cycle', b).then(reload), ok)
  return <section className="panel cycle"><div className="between"><h2>Cykl</h2><small className="muted">{!edit ? 'Dane od podopiecznego' : cycle.shared ? 'Widzi to też trener' : 'Widzisz to tylko Ty'}</small></div>
    {now?.day ? <p className="big"><b className="num">{now.day}.</b> dzień cyklu</p> : <p className="muted">{cycle.list.length ? `Ostatni wpis: ${dLong(cycle.list.at(-1).date)}` : 'Nie ma jeszcze wpisów.'}</p>}
    {now?.next && <p className="muted">Zwykle trwa {say(now.mean)}. Następna miesiączka około {dLong(now.next)}.</p>}
    {edit && <div className="actions start"><button type="button" className="btn small" onClick={() => setForm({ date: iso(), days: cycle.list.at(-1)?.days || 5, fresh: true })}><Icon n="plus" size={16} /> Zaznacz pierwszy dzień</button></div>}
    {cycle.list.length > 0 && <details><summary>Wpisy ({cycle.list.length})</summary><ul className="rows">{[...cycle.list].reverse().map((x) => <li key={x.date}><span><b>{dLong(x.date)}</b><small>{say(x.days)}</small></span>{edit && <><IconBtn n="edit" label={`Popraw: ${dShort(x.date)}`} onClick={() => setForm(x)} /><IconBtn n="trash" label={`Usuń: ${dShort(x.date)}`} onClick={() => save({ date: x.date, days: 0 }, 'Usunięto')} /></>}</li>)}</ul></details>}
    {form && <Modal title={form.fresh ? 'Pierwszy dzień miesiączki' : dLong(form.date)} onClose={() => setForm(null)}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await save({ date: form.date, ...b }, 'Zapisano')) setForm(null) }}>
      <div className="grid2">{form.fresh && <Field label="Data" name="date" type="date" max={iso()} defaultValue={form.date} required />}<Field label="Ile dni trwała" suffix="możesz poprawić później" name="days" type="number" inputMode="numeric" min="1" max="14" defaultValue={form.days} required /></div><div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>}</section>
}
