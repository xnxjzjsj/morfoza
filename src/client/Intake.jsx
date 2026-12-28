import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ACTIVE, dLong, LEVELS, PLACES, put } from '../lib.js'
import { Field, formData, Head, Icon, useAction } from '../ui.jsx'
import { store } from '../offline.js'

const Choice = ({ legend, name, options, value }) => <fieldset className="choice"><legend>{legend}</legend>{options.map(([v, l]) => <label key={v}><input type="radio" name={name} value={v} defaultChecked={String(value) === String(v)} required /><span>{l}</span></label>)}</fieldset>

export function Intake({ d, user, reload }) {
  const key = `morfoza-ankieta-${user.id}`, [old] = useState(() => store.get(key) || d.intake || {}), [run, busy] = useAction(), nav = useNavigate(), year = new Date().getFullYear()
  const keep = (e) => store.set(key, Object.fromEntries(new FormData(e.currentTarget)))
  const submit = async (e) => { const b = formData(e); if (await run(() => put('/my/intake', b), 'Ankieta wysłana')) { store.set(key, null); await reload(); nav('/') } }
  if (!d.consent) return <><Head title="Ankieta startowa" /><div className="notice"><Icon n="alert" /><span><b>Najpierw potwierdź zgodę na dane</b><small>Ankieta pyta o zdrowie, więc trener potrzebuje Twojej zgody.</small></span><Link className="btn small" to="/konto">Przejdź do zgody</Link></div></>
  return <><Head title="Ankieta startowa" sub={d.intake ? `Ostatnia zmiana: ${dLong(d.intake.date)}` : 'Na tej podstawie trener ułoży Twój plan'} /><form className="stack" onSubmit={submit} onInput={keep}>
    <section className="panel form"><h2>O Tobie</h2><Choice legend="Płeć" name="sex" options={[['k', 'Kobieta'], ['m', 'Mężczyzna']]} value={old.sex} />
      <div className="grid2"><Field label="Rok urodzenia" name="born" type="number" inputMode="numeric" min={year - 100} max={year - 13} defaultValue={old.born} required /><Field label="Wzrost, cm" name="cm" type="number" inputMode="numeric" min="120" max="230" defaultValue={old.cm} required /></div>
      <Field textarea rows={2} label="Co chcesz osiągnąć?" suffix="opcjonalnie" name="goal" defaultValue={old.goal} maxLength={2000} /></section>
    <section className="panel form"><h2>Trening</h2><Choice legend="Doświadczenie" name="level" options={LEVELS} value={old.level} /><Choice legend="Gdzie będziesz ćwiczyć?" name="place" options={PLACES} value={old.place} />
      <Choice legend="Ile dni w tygodniu masz na trening?" name="days" options={[1, 2, 3, 4, 5, 6, 7].map((n) => [n, n])} value={old.days} />
      <Choice legend="Aktywność na co dzień" name="active" options={ACTIVE} value={old.active} /><Field textarea rows={2} label="Jaki masz sprzęt?" suffix="opcjonalnie" name="gear" defaultValue={old.gear} maxLength={2000} /></section>
    <section className="panel form"><h2>Zdrowie i jedzenie</h2><Field textarea label="Kontuzje, choroby, leki" suffix="opcjonalnie" name="health" defaultValue={old.health} maxLength={2000} hint="Jeśli masz wątpliwości co do zdrowia, porozmawiaj z lekarzem, zanim zaczniesz." /><Field textarea label="Alergie i produkty, których nie jesz" suffix="opcjonalnie" name="food" defaultValue={old.food} maxLength={2000} />
      <Field textarea label="Coś jeszcze?" suffix="opcjonalnie" name="more" defaultValue={old.more} maxLength={2000} /></section>
    <button className="btn primary big-btn" disabled={busy}>{d.intake ? 'Zapisz zmiany' : 'Wyślij ankietę'}</button></form></>
}
