import { useEffect, useState } from 'react'
import { circuitSets, marks, nf, partAt, repText, scoreText, seen, TIMED, timedText } from '../lib.js'
import { Field, Icon, IconBtn, useAsk } from '../ui.jsx'
import { Thumb } from '../Figure.jsx'

const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, READY = 10
// Obwód na czas: jeden zegar, duży przycisk rundy i wynik, z którego same powstają serie. Stan siedzi w szkicu treningu (s.rings), więc przetrwa zamknięcie aplikacji.
export function Circuit({ s, setS, g, timed, lib, workouts, quiet, beep, wakeAudio, onSwap, onStop, hurt, cues = {} }) {
  const key = g[0], { t, n } = timed, ring = s.rings?.[key], [, tick] = useState(0), ask = useAsk(), its = g.map((i) => s.items[i])
  const sec = ring && !ring.score ? (Date.now() - ring.at) / 1000 : 0, limit = t === 'time' ? Infinity : n * 60, minute = t === 'emom' ? Math.max(0, Math.floor(sec / 60)) : 0
  const live = !!ring && !ring.score, ready = live && sec < 0, left = Math.ceil(ready ? -sec : t === 'emom' ? 60 - sec % 60 : limit - sec)
  useEffect(() => { if (!live) return; const x = setInterval(() => tick((k) => k + 1), 200); return () => clearInterval(x) }, [live])
  // Gotowe serie zastępują wiersze ćwiczeń; bez ani jednej rundy ćwiczenie zostaje nietknięte
  const write = (ring, load) => setS((o) => {
    const sets = ring.score ? circuitSets(load, t, { ...ring, rounds: ring.score.rounds, extra: ring.score.extra }) : null
    return { ...o, ...seen(o), rings: { ...o.rings, [key]: ring }, rows: o.rows.map((r, i) => { const k = g.indexOf(i); return k < 0 || !sets ? r : sets[k].map((x) => ({ w: x.w ? String(x.w) : '', r: String(x.r), done: true })) }) }
  })
  const start = () => { wakeAudio(); onStop(); const load = g.map((i) => ({ w: Number(s.rows[i][0]?.w) || 0, r: Number(s.rows[i][0]?.r) || parseInt(s.items[i].reps) || 1 })); write({ at: Date.now() + READY * 1000, rounds: 0, missed: [], load }) }
  const end = (x = ring, at = sec) => { const mins = t === 'emom' ? Math.min(n, at >= limit ? n : Math.floor(at / 60)) : 0, missed = x.missed.filter((m) => m < mins); write({ ...x, mins, missed, score: { t, n, rounds: t === 'emom' ? mins - missed.length : x.rounds, extra: 0, sec: t === 'time' ? Math.round(at) : at < limit ? Math.floor(at) : 0 } }, x.load) }
  const lap = () => { const x = { ...ring, rounds: ring.rounds + 1 }; navigator.vibrate?.(40); if (t === 'time' && x.rounds >= n) { if (!quiet) beep(); end(x) } else write(x) }
  const fix = (p) => write({ ...ring, score: { ...ring.score, ...p } }, ring.load)
  const again = async () => { if (!ring.score || await ask('Zacząć obwód od nowa? Ten wynik zniknie.', 'Od nowa')) setS((o) => { const { [key]: _, ...rings } = o.rings; return { ...o, rings, rows: o.rows.map((r, i) => { const x = ring.load[g.indexOf(i)]; return x ? [{ w: x.w ? String(x.w) : '', r: String(x.r), done: false }] : r }) } }) }
  useEffect(() => { if (live && sec >= limit) { navigator.vibrate?.(500); if (!quiet) beep(); end() } })
  useEffect(() => { if (live && !quiet && left <= 3 && left > 0 && (ready || t !== 'time')) beep([0]) }, [live && left])
  useEffect(() => { if (live && !ready && (t === 'emom' || !minute)) { navigator.vibrate?.(200); if (!quiet) beep([0, 0.25]) } }, [live && !ready, minute])
  const before = workouts.flatMap((w) => w.items).find((x) => x.score?.t === t && x.score.n === n && x.exerciseId === its[0].exerciseId)?.score
  const all = ring ? ring.load.reduce((a, x) => a + x.r, 0) : 0, now = minute % g.length, off = ring?.missed.includes(minute), part = partAt(s.items, key)
  const pain = (i, it) => <button type="button" className="link" aria-pressed={!!hurt.pains[i]} aria-label={`Boli: ${it.name}`} onClick={() => hurt.hurts(i)}>{hurt.pains[i] ? 'Zgłoszony ból' : 'Boli'}</button>
  return <section className="panel ex circuit">{part && <p className="mini-tag part">{part}</p>}<h2>{timedText(timed)}</h2><p className="rule">{TIMED[t][1]}</p>
    {live && <div className={'bigclock' + (ready ? ' ready' : t !== 'time' && left <= 10 ? ' low' : '')}><span>{ready ? 'Przygotuj się' : t === 'emom' ? `Minuta ${minute + 1} z ${n}` : t === 'time' ? `Runda ${ring.rounds + 1} z ${n}` : `Runda ${ring.rounds + 1}`}</span><b role="timer">{ready ? left : clock(t === 'time' ? Math.floor(sec) : left)}</b>{!ready && t === 'emom' && <span>{its[now].name}</span>}</div>}
    {live && !ready && (t === 'emom' ? <button type="button" className="btn lap" aria-pressed={off} onClick={() => write({ ...ring, missed: off ? ring.missed.filter((m) => m !== minute) : [...ring.missed, minute] })}>{off ? 'Cofnij: minuta udana' : 'Nie udało się w tej minucie'}</button> : <button type="button" className="btn primary lap" onClick={lap}><Icon n="check" /> Runda gotowa</button>)}
    {ring?.score && <><p className="score" role="status">{scoreText(ring.score)}</p>{t !== 'emom' && <div className="stepper"><IconBtn n="minus" label="Runda mniej" disabled={!ring.score.rounds} onClick={() => fix({ rounds: ring.score.rounds - 1 })} /><b className="num">{ring.score.rounds}<small>rundy</small></b><IconBtn n="plus" label="Runda więcej" disabled={ring.score.rounds >= 60} onClick={() => fix({ rounds: ring.score.rounds + 1 })} /></div>}{t === 'amrap' && all > 1 && <Field label="Powtórzenia z niepełnej rundy" type="number" inputMode="numeric" min="0" max={all - 1} value={ring.score.extra || ''} placeholder="0" onChange={(e) => fix({ extra: Math.min(all - 1, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} />}</>}
    <ul className="moves">{its.map((it, k) => { const i = g[k], info = lib?.find((x) => x.id === it.exerciseId) || { name: it.name }, row = s.rows[i][0]
      return <li key={i} className={live && !ready && t === 'emom' && k === now ? 'now' : ''}><Thumb x={info} /><span><b>{marks(s.items)[i]}. {it.name}</b><small>{repText(ring ? nf(ring.load[k].r) : it.reps, it.u)}{!it.u && ' powt.'}{ring?.load[k].w > 0 && `, ${nf(ring.load[k].w, 2)} kg`}</small>{it.note && <small>{it.note}</small>}{cues[it.exerciseId] && <small className="cued"><Icon n="pin" size={13} /> {cues[it.exerciseId]}</small>}{!ring ? <details className="moremove"><summary aria-label={`Więcej: ${it.name}`}>Więcej</summary>{info.tip && <p>{info.tip}</p>}<span className="movekeys">{onSwap && <button type="button" className="link" aria-label={`Zamień: ${it.name}`} onClick={() => onSwap(i)}>Zamień</button>}{pain(i, it)}</span></details> : !live && <span className="movekeys">{pain(i, it)}</span>}</span>
        {!ring && <label>kg<input type="number" min="0" max="1000" step="any" inputMode="decimal" aria-label={`${it.name}, ciężar`} placeholder="0" value={row?.w || ''} onChange={(e) => { const w = e.target.value; setS((o) => ({ ...o, rows: o.rows.map((r, a) => a === i ? [{ ...r[0], w }] : r) })) }} /></label>}</li> })}</ul>
    {before && !live && <p className="muted">Ostatnio: {scoreText(before)}</p>}
    <div className="actions gap">{!ring ? <button type="button" className="btn primary big-btn" onClick={start}><Icon n="play" /> Start</button> : live ? <><button type="button" className="btn" onClick={() => ready || sec < 1 ? again() : end()}>{ready ? 'Anuluj' : 'Zakończ obwód'}</button></> : <button type="button" className="btn" onClick={again}>Od nowa</button>}</div></section>
}
