import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ago, dLong, dMonth, dShort, nf, toDate, useApi } from '../lib.js'
import { Avatar, Empty, Head, LineChart, Load, More, Spark } from '../ui.jsx'

const week = (d) => `7 dni do ${dLong(d)}`, change = (n, unit = '') => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), 0)}${unit}`
const SERIES = {
  workouts: { tone: 'p', title: 'Treningi', sub: 'Ukończone w ostatnich 7 dniach', chart: 'Ukończone treningi, tydzień po tygodniu', unit: '', whole: true, when: week, tick: dShort, prev: 'poprzednie 7 dni' },
  reports: { tone: 'c', title: 'Raporty', sub: 'Wysłane w ostatnich 7 dniach', chart: 'Wysłane raporty, tydzień po tygodniu', unit: '', whole: true, when: week, tick: dShort, prev: 'poprzednie 7 dni' },
  income: { tone: 'f', title: 'Wpływy', sub: 'Opłacone w tym miesiącu', chart: 'Opłacone płatności, miesiąc po miesiącu', unit: 'zł', when: dMonth, tick: (d) => toDate(d).toLocaleDateString('pl-PL', { month: 'short' }), prev: 'cały poprzedni miesiąc' },
}
// Wszyscy naraz, od osób, którym poszło najsłabiej; przerwa na końcu, bo nic nie mówi o zaangażowaniu
const care = (x) => { const l = [x.goal ? Math.min(100, x.workouts.now / x.goal * 100) : null, x.meals.now, x.habits.now].filter((v) => v !== null); return x.away ? 300 : l.length ? l.reduce((s, v) => s + v, 0) / l.length : x.workouts.now ? 100 : 200 }
const pct = (v) => v === null ? '–' : `${v}%`
function WeekAll() {
  const q = useApi('/week'), list = [...(q.data || [])].sort((a, b) => care(a) - care(b)), diff = (x) => x.now !== null && x.was !== null && Math.round((x.now - x.was) * 10) / 10
  if (!list.length) return null
  const col = (l, now, was, hit) => <span className="wkcol"><small>{l}</small><b className={'num' + (hit ? ' hit' : '')}>{now}</b><small className="num">{was}</small></span>
  return <section className="panel weekall"><h2>Ostatnie 7 dni</h2><p className="muted">Najpierw osoby, którym poszło najsłabiej. Pod spodem poprzednie 7 dni.</p><More list={list} first={10} what="Pokaż więcej" className="weeklist">{(x) => { const kg = diff(x.weight); return <Link key={x.id} className="wkrow" to={`/podopieczni/${x.id}`}><span className="wkwho"><Avatar name={x.name} photo={x.photo} /><span><b>{x.name}</b>{x.away && <small>przerwa do {dShort(x.away)}</small>}</span></span>
    {col('Treningi', x.goal ? `${x.workouts.now} z ${x.goal}` : x.workouts.now, `było ${x.workouts.was}`, x.goal > 0 && x.workouts.now >= x.goal)}{col('Dieta', pct(x.meals.now), x.meals.was !== null && `było ${x.meals.was}%`, x.meals.now >= 80)}{col('Nawyki', pct(x.habits.now), x.habits.was !== null && `było ${x.habits.was}%`, x.habits.now >= 80)}{col('Śr. waga', x.weight.now === null ? '–' : nf(x.weight.now), kg !== false && (kg ? `${kg > 0 ? '+' : '−'}${nf(Math.abs(kg))} kg` : 'bez zmian'))}</Link> }}</More></section>
}
export function Stats() {
  const q = useApi('/dashboard'), [k, setK] = useState('workouts'), s = SERIES[k]
  return <><Head title="Statystyki" about="Treningi, raporty i wpływy" /><Load q={q}>{(d) => !d.clients ? <Empty title="Zacznij od dodania podopiecznego">Pierwsze liczby pojawią się po treningach i raportach.</Empty> : <><div className="stats">{Object.entries(SERIES).map(([key, x]) => { const v = d.series[key].map((p) => p.value), now = v.at(-1), was = v.at(-2)
    return <button key={key} className={'stat t-' + x.tone} aria-pressed={k === key} onClick={() => setK(key)}><span className="stat-title">{x.title}</span><small>{x.sub}</small><b className="num">{nf(now, 0)}{x.unit && <i> {x.unit}</i>}</b>
      <small>{key === 'income' ? `${nf(was, 0)} zł` : <em className={now < was ? 'down' : now > was ? 'up' : ''}>{change(now - was)}</em>} {key === 'income' ? x.prev : `vs ${x.prev}`}</small><Spark values={v} tone={x.tone} /></button> })}</div>
    <WeekAll />
    <div className="split"><section className="panel"><h2>{s.title}</h2><p className="muted">{s.chart}</p><LineChart key={k} points={d.series[k]} label={s.chart} zero height={330} {...s} /></section>
      <section className="panel"><div className="between"><h2>Waga podopiecznych</h2><Link to="/podopieczni">Wszyscy ({d.clients})</Link></div><p className="muted">Z ostatnich raportów</p>{!d.people.length ? <Empty title="Lista jest pusta" /> : <ul className="rows links trend">{d.people.slice(0, 8).map((c) => { const v = c.weight.map((p) => p.value)
        return <li key={c.id}><Link to={`/podopieczni/${c.id}/postepy`}><Avatar name={c.name} photo={c.photo} /><span><b>{c.name}</b><small>trening: {ago(c.workout)}</small></span><span className="tspark"><Spark values={v} fill={false} /></span><span className="tval">{v.length ? <><b className="num">{nf(v.at(-1))} kg</b>{v.length > 1 && <small>{v.at(-1) - v[0] > 0 ? '+' : ''}{nf(v.at(-1) - v[0])} kg</small>}</> : <small>brak raportu</small>}</span></Link></li> })}</ul>}</section></div></>}</Load></>
}
