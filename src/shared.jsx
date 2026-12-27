import { useEffect, useRef, useState } from 'react'
import { post, patch, useApi, dLong, dShort, dTime, iso, nf, volume, macros, MEASURES, SCORES, SIDES, plural } from './lib.js'
import { Field, formData, Head, Icon, LineChart, Load, MacroBar, useAction, Empty } from './ui.jsx'

export function Chat({ clientId, onRead }) {
  const q = useApi(`/messages/${clientId}`, 5000)
  const [text, setText] = useState(''), [run, busy] = useAction(), end = useRef()
  const n = q.data?.length
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); if (n !== undefined) onRead?.() }, [n])
  const send = async (e) => { e?.preventDefault(); if (text.trim() && await run(() => post(`/messages/${clientId}`, { text }))) { setText(''); q.reload() } }
  return <div className="chat">
    <div className="msgs" tabIndex={0} aria-label="Wiadomości"><Load q={q}>{(ms) => <>
      {!ms.length && <Empty title="Nie ma jeszcze wiadomości">Napisz pierwszą.</Empty>}
      {ms.map((m, i) => { const d = iso(new Date(m.sent)); return <div key={m.id} className="msgrow">
        {(!i || iso(new Date(ms[i - 1].sent)) !== d) && <div className="msgday">{dLong(d)}</div>}
        <div className={'msg' + (m.mine ? ' mine' : '')}><p>{m.text}</p><small>{dTime(m.sent)}{m.mine ? m.read ? ' · odczytano' : ' · wysłano' : ''}</small></div></div> })}
      <div ref={end} /></>}</Load></div>
    <form className="compose" onSubmit={send}><textarea rows={1} aria-label="Treść wiadomości" placeholder="Napisz wiadomość" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && send(e)} />
      <button className="btn primary" disabled={busy || !text.trim()} aria-label="Wyślij"><Icon n="send" /></button></form>
  </div>
}

export function Progress({ reports, workouts }) {
  const [m, setM] = useState('weight'), [exId, setEx] = useState('')
  const asc = [...reports].reverse(), pts = asc.filter((r) => r.data[m] != null).map((r) => ({ date: r.date, value: r.data[m] }))
  const lifts = new Map()
  for (const w of [...workouts].reverse()) for (const i of w.items) {
    const top = Math.max(...i.sets.map((s) => s.w))
    if (top > 0) lifts.set(i.exerciseId, { name: i.name, pts: [...(lifts.get(i.exerciseId)?.pts || []), { date: w.date, value: top }] })
  }
  const options = [...lifts].sort((a, b) => b[1].pts.length - a[1].pts.length), lift = lifts.get(Number(exId)) || options[0]?.[1]
  const diff = pts.length > 1 && pts.at(-1).value - pts[0].value
  return <div className="stack">
    <section className="panel"><div className="between"><h2>Pomiary</h2><div className="seg" role="group" aria-label="Pomiar">{Object.entries(MEASURES).map(([k, [l]]) => <button key={k} aria-pressed={m === k} onClick={() => setM(k)}>{l}</button>)}</div></div>
      {pts.length > 0 && <p className="big"><b className="num">{nf(pts.at(-1).value)}</b> {MEASURES[m][1]} {diff !== false && <span className="muted">{diff > 0 ? '+' : ''}{nf(diff)} od {dShort(pts[0].date)}</span>}</p>}
      <LineChart points={pts} unit={MEASURES[m][1]} label={MEASURES[m][0]} />
      {asc.length > 0 && <details><summary>Wszystkie pomiary</summary><div className="scroll"><table><thead><tr><th>Data</th>{Object.entries(MEASURES).map(([k, [l, u]]) => <th key={k} className="r">{l}, {u}</th>)}</tr></thead>
        <tbody>{reports.map((r) => <tr key={r.id}><td>{dLong(r.date)}</td>{Object.keys(MEASURES).map((k) => <td key={k} className="r">{r.data[k] == null ? '–' : nf(r.data[k])}</td>)}</tr>)}</tbody></table></div></details>}</section>
    <section className="panel"><div className="between"><h2>Siła</h2>{lift && <select aria-label="Ćwiczenie" value={exId || options[0][0]} onChange={(e) => setEx(e.target.value)}>{options.map(([id, o]) => <option key={id} value={id}>{o.name}</option>)}</select>}</div>
      {lift ? <><p className="muted">Największy ciężar w serii na każdym treningu</p><LineChart points={lift.pts} unit="kg" label={lift.name} /></> : <p className="muted">Wykres pojawi się po pierwszych treningach z ciężarem.</p>}</section>
    <Compare reports={reports} />
  </div>
}
function Compare({ reports }) {
  const withP = reports.filter((r) => r.photos.length)
  const [a, setA] = useState(), [b, setB] = useState()
  if (!withP.length) return null
  const first = withP.find((r) => r.id === Number(a)) || withP.at(-1), last = withP.find((r) => r.id === Number(b)) || withP[0]
  const opts = withP.map((r) => <option key={r.id} value={r.id}>{dLong(r.date)}</option>)
  return <section className="panel"><h2>Porównanie zdjęć</h2><div className="cmp">
    {[[first, setA, 'Pierwsza data'], [last, setB, 'Druga data']].map(([r, set, l]) => <div key={l}><select aria-label={l} value={r.id} onChange={(e) => set(e.target.value)}>{opts}</select>
      {Object.keys(SIDES).map((s) => { const p = r.photos.find((x) => x.side === s); return p && <figure key={s}><img src={`/api/photos/${p.id}`} alt={`${SIDES[s]}, ${dLong(r.date)}`} loading="lazy" /><figcaption>{SIDES[s]}</figcaption></figure> })}</div>)}
  </div></section>
}

export function ReportCard({ r, prev, children }) {
  return <article className="panel report"><h3>{dLong(r.date)}</h3>
    <dl className="facts">{Object.entries(MEASURES).filter(([k]) => r.data[k] != null).map(([k, [l, u]]) => { const d = prev?.data[k] != null ? r.data[k] - prev.data[k] : 0
      return <div key={k}><dt>{l}</dt><dd><b className="num">{nf(r.data[k])}</b> {u}{Math.abs(d) >= 0.05 && <small> {d > 0 ? '+' : ''}{nf(d)}</small>}</dd></div> })}</dl>
    <dl className="scores">{Object.entries(SCORES).map(([k, l]) => <div key={k}><dt>{l}</dt><dd><span className="pips" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= r.data[k] ? 'on' : ''} />)}</span>{r.data[k]}/5</dd></div>)}</dl>
    {r.note && <p className="quote">{r.note}</p>}
    {r.photos.length > 0 && <div className="photos">{r.photos.map((p) => <a key={p.id} href={`/api/photos/${p.id}`} target="_blank" rel="noreferrer"><img src={`/api/photos/${p.id}`} alt={SIDES[p.side]} loading="lazy" /></a>)}</div>}
    {r.reply && <div className="reply"><strong>Odpowiedź trenera</strong><p>{r.reply}</p></div>}{children}</article>
}
export const WorkoutCard = ({ w }) => <details className="panel wcard"><summary><span><b>{w.day}</b><span className="muted">{dLong(w.date)}</span></span><span className="muted">{w.minutes != null && `${w.minutes} min · `}{plural(w.items.reduce((s, i) => s + i.sets.length, 0), 'seria', 'serie', 'serii')} · {nf(volume(w), 0)} kg</span></summary>
  <ul className="plain">{w.items.map((i, k) => <li key={k}><b>{i.name}</b> <span className="muted">{i.sets.map((s) => s.w ? `${nf(s.w, 2)} kg × ${nf(s.r)}` : nf(s.r)).join(', ')}</span></li>)}</ul>{w.note && <p className="quote">{w.note}</p>}</details>

export const DietView = ({ diet }) => <div className="stack">
  <section className="panel"><h2>{diet.name}</h2><MacroBar sum={macros(diet.data.meals.flatMap((m) => m.items))} target={diet.data.target} />{diet.data.note && <p className="quote">{diet.data.note}</p>}</section>
  {diet.data.meals.map((m, k) => <section className="panel" key={k}><div className="between"><h3>{m.name}</h3><span className="muted">{nf(macros(m.items).kcal, 0)} kcal</span></div>
    <ul className="ingredients">{m.items.map((i, j) => <li key={j}><span>{i.name}</span><b>{nf(i.grams)} g</b></li>)}</ul>{m.recipe && <p className="muted pre">{m.recipe}</p>}</section>)}</div>

export function Account({ user, setUser, onLogout }) {
  const [run, busy] = useAction()
  const save = (e) => { const f = e.currentTarget, b = formData(e); run(async () => { setUser(await patch('/me', b)); f.password.value = f.newPassword.value = '' }, 'Zapisano') }
  return <><Head icon="user" title="Konto" sub={user.trainer ? `${user.email} · trener: ${user.trainer}` : user.email} />
    <form className="panel narrow form" onSubmit={save}><Field label="Imię i nazwisko" name="name" defaultValue={user.name} required maxLength={80} />
      <h2>Zmiana hasła</h2><Field label="Obecne hasło" name="password" type="password" autoComplete="current-password" /><Field label="Nowe hasło" name="newPassword" type="password" autoComplete="new-password" minLength={8} hint="Co najmniej 8 znaków. Zostaw puste, żeby nie zmieniać. Zmiana wyloguje inne urządzenia." />
      <div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form>
    <button className="btn" onClick={onLogout}><Icon n="out" /> Wyloguj się</button></>
}
