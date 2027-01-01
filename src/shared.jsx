import { canClip, Clip, ClipDialog } from './Clip.jsx'
import { canRecord, RecordRow, useRecorder, VoiceNote } from './Voice.jsx'
import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { fibText, muscleSets, planText, scoreText, setsText, timedText, partAt, real, SET_KINDS, strides, EFFORT, dowText, repText, setText, DAY_KINDS, mealsOn, fold, targetOn, usualKind, put, marks, api, post, patch, del, toJpeg, toFace, swapsFor, DONE, useApi, measured, weekMean, addDays, oneRep, dLong, dShort, dTime, iso, nf, volume, macros, MEASURES, SCORES, SIDES, plural, dMonth, planned, daysFrom, toDate, DOW, DOW2 } from './lib.js'
import { buy, pieces } from './measures.js'
import { FLAGS } from '../server/validate.js'
import { copy, SaveCtx, showText, showTheme, store, textSize, themeAt } from './offline.js'
import { Avatar, Legal, Modal, More, useAsk, IconBtn, useToast, Field, formData, Head, Icon, LineChart, Load, MacroBar, useAction, Empty } from './ui.jsx'
import { Overlay } from './Overlay.jsx'
import { Photo } from './Photos.jsx'
import { CyclePanel } from './Cycle.jsx'
import { sharePoster } from './poster.js'
import { pushState, pushOn, pushOff } from './push.js'
import { install, installWay, watchInstall } from './install.js'

export const linkify = (t) => t.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g).map((x, i) => i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer noopener">{x}</a> : x)
// Zwroty, których trener używa często. Wybrany trafia na koniec pisanego tekstu.
export function Phrases({ text, onPick }) {
  const [open, setOpen] = useState(false)
  return <><button type="button" className="link phr" onClick={() => setOpen(true)}>Gotowe odpowiedzi</button>{open && <PhraseList text={text()} onPick={(x) => { onPick(x); setOpen(false) }} onClose={() => setOpen(false)} />}</>
}
// Kiedy wysłać; godzina jest czasem polskim, tak jak spotkania
export function WhenFields() {
  const [date, setDate] = useState(addDays(iso(), 1)), [time, setTime] = useState('08:00')
  return <><div className="grid2"><Field label="Dzień" name="date" type="date" required min={iso()} max={addDays(iso(), 90)} value={date} onChange={(e) => setDate(e.target.value)} /><Field label="Godzina" name="time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></div><p className="muted">Powiadomienie może przyjść trochę później, jeśli nikt akurat nie używa aplikacji.</p></>
}
function Later({ clientId, text, onSent, tick }) {
  const q = useApi(`/later/${clientId}`), [open, setOpen] = useState(false), [run, busy] = useAction(), list = q.data || []
  useEffect(() => { if (tick) q.reload() }, [tick])
  const add = async (e) => { const b = formData(e); if (await run(() => post('/broadcast', { ids: [clientId], ...b }).then(q.reload), 'Wiadomość zaplanowana')) { setOpen(false); onSent() } }
  return <><button type="button" className="link phr" onClick={() => setOpen(true)}>{list.length ? `Zaplanowane: ${list.length}` : 'Wyślij później'}</button>{open && <Modal title="Wyślij później" onClose={() => setOpen(false)}>
    {list.length > 0 && <ul className="rows phrases">{list.map((l) => <li key={l.id}><span><b>{dLong(iso(new Date(l.at)))}, {dTime(l.at)}</b><small className="clip">{l.text}</small></span><IconBtn n="trash" label={`Usuń zaplanowaną: ${l.text.slice(0, 40)}`} disabled={busy} onClick={() => run(() => del(`/later/${l.id}`).then(q.reload), 'Usunięto')} /></li>)}</ul>}
    <form className="form" onSubmit={add}><Field textarea rows={4} label="Wiadomość" name="text" required maxLength={4000} defaultValue={text()} /><WhenFields /><div className="actions"><button className="btn primary" disabled={busy}>Zaplanuj</button></div></form></Modal>}</>
}
function PhraseList({ text, onPick, onClose }) {
  const q = useApi('/phrases'), [neu, setNeu] = useState(text.trim()), [run, busy] = useAction()
  const save = (phrases, ok) => run(async () => { await put('/phrases', { phrases }); await q.reload() }, ok)
  return <Modal title="Gotowe odpowiedzi" onClose={onClose}><Load q={q}>{(l) => <>{l.length ? <ul className="rows phrases">{l.map((x, i) => <li key={i}><button type="button" className="phrase" onClick={() => onPick(x)}>{x}</button><IconBtn n="trash" label={`Usuń: ${x.slice(0, 40)}`} disabled={busy} onClick={() => save(l.filter((_, k) => k !== i), 'Usunięto')} /></li>)}</ul> : <p className="muted">Zapisz tu zwroty, których często używasz. Potem wstawisz je jednym dotknięciem.</p>}
    <div className="form"><Field textarea label="Nowy zwrot" value={neu} maxLength={1000} onChange={(e) => setNeu(e.target.value)} /><div className="actions"><button type="button" className="btn primary" disabled={busy || !neu.trim() || l.length >= 30 || l.includes(neu.trim())} onClick={async () => { if (await save([...l, neu], 'Zapisano')) setNeu('') }}>Zapisz zwrot</button></div></div></>}</Load></Modal>
}
function ChatSearch({ clientId, onClose }) {
  const [text, setText] = useState(''), [list, setList] = useState(null), t = text.trim()
  useEffect(() => {
    if (t.length < 2) return setList(null)
    let on = true; const w = setTimeout(() => api('GET', `/messages/${clientId}/search?q=${encodeURIComponent(t)}`).then((x) => on && setList(x), () => on && setList([])), 250)
    return () => { on = false; clearTimeout(w) }
  }, [t, clientId])
  return <Modal title="Szukaj w rozmowie" onClose={onClose}><input type="search" autoFocus aria-label="Szukany tekst" placeholder="Co najmniej 2 znaki" maxLength={100} value={text} onChange={(e) => setText(e.target.value)} />
    {list && (list.length ? <ul className="rows found">{list.map((m) => <li key={m.id}><span><small>{m.mine ? 'Ty' : 'Druga strona'}, {dLong(iso(new Date(m.sent)))}</small><span className="pre">{m.text}</span></span></li>)}</ul> : <Empty title="Nic nie znaleziono" />)}</Modal>
}
const PAGE = 200 // tyle wiadomości naraz oddaje serwer
// „Film 0:03” w wiadomości to skok do tej sekundy. Godzina wysłania stoi tam tylko wtedy, gdy potem był już nowszy film.
const AT = /Film (?:z (\d{1,2}:\d\d), )?(\d):(\d\d)(?=:)/
const markText = (sec, sent) => `Film ${sent ? `z ${dTime(sent)}, ` : ''}${Math.floor(sec / 60)}:${String(Math.floor(sec) % 60).padStart(2, '0')}: `
function Words({ text, films, onJump }) {
  return text.split('\n').map((line, k) => { const x = AT.exec(line), f = x && films.findLast((m) => !x[1] || dTime(m.sent) === x[1]); return <Fragment key={k}>{k > 0 && '\n'}{f ? <>{linkify(line.slice(0, x.index))}<button type="button" className="link num" onClick={() => onJump(f.id, x[2] * 60 + Number(x[3]))}>{x[0]}</button>{linkify(line.slice(x.index + x[0].length))}</> : linkify(line)}</Fragment> })
}
export function Chat({ clientId, onRead, trainer }) {
  const q = useApi(`/messages/${clientId}`, 5000), at = useLocation(), nav = useNavigate(), about = at.state?.about
  // Niedokończona wiadomość czeka po wyjściu z czatu
  const key = `czat-${clientId}`, [text, setText] = useState(() => { const was = copy.get(key) || ''; return !about || was.includes(about) ? was : was ? was.trimEnd() + '\n' + about : about }), [pic, setPic] = useState(null), [run, busy] = useAction(), ask = useAsk(), end = useRef(), box = useRef(), tall = useRef(0), [old, setOld] = useState({ list: [], more: true }), [seek, setSeek] = useState(false)
  // W zapasie zostają też wiadomości widoczne teraz, bo nowe wypchną je z ostatniej strony
  const more = (ms) => run(async () => { const l = await api('GET', `/messages/${clientId}?before=${ms[0].id}`); tall.current = box.current?.scrollHeight; setOld({ list: [...l, ...ms], more: l.length === PAGE }) })
  // Dopiero gdy starsze wiadomości są już na stronie, ale przed pokazaniem jej na ekranie
  useLayoutEffect(() => { if (tall.current && box.current) box.current.scrollTop += box.current.scrollHeight - tall.current; tall.current = 0 }, [old.list])
  useEffect(() => { copy.set(key, text || null) }, [key, text])
  useEffect(() => { if (!about) return; nav(at.pathname, { replace: true, state: null }); const f = document.querySelector('.compose textarea'); f?.focus(); f?.setSelectionRange(1e5, 1e5) }, []) // odświeżenie strony nie wpisze tej treści drugi raz
  const n = q.data?.length
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); if (n !== undefined) onRead?.() }, [n])
  // Gdy wysunie się klawiatura, rozmowa zostaje na ostatniej wiadomości; wysłanie nie chowa klawiatury
  useEffect(() => { const b = box.current; if (!b || !window.ResizeObserver) return; let h = b.clientHeight; const o = new ResizeObserver(() => { if (b.scrollHeight - b.scrollTop - h < 60) b.scrollTop = b.scrollHeight; h = b.clientHeight }); o.observe(b); return () => o.disconnect() }, [])
  const send = async (e) => { e?.preventDefault(); if ((text.trim() || pic) && await run(() => post(`/messages/${clientId}`, { text, photo: pic || undefined }, { timeout: pic ? 120e3 : undefined }))) { setText(''); setPic(null); q.reload() } }
  const [film, setFilm] = useState(null), [jump, setJump] = useState(null)
  const mark = (m, sec, newer) => { setText((o) => (o.trim() ? o.trimEnd() + '\n' : '') + markText(sec, newer && m.sent)); const f = document.querySelector('.compose textarea'); f?.focus(); setTimeout(() => f?.setSelectionRange(1e5, 1e5)) }
  const pick = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f?.type.startsWith('video/')) setFilm(f); else if (f) run(async () => setPic(await toJpeg(f))) }
  const rec = useRecorder(), say = () => run(async () => { const voice = await rec.finish(); await post(`/messages/${clientId}`, { text: '', ...voice }, { timeout: 120e3 }); rec.cancel(); q.reload() })
  const shut = useApi(`/messages/${clientId}/block`, 60e3), [flag, setFlag] = useState(null), off = shut.data?.mine || shut.data?.other
  const drop = async (m) => { if (await ask('Usunąć tę wiadomość? Zniknie po obu stronach.', 'Usuń wiadomość')) run(() => del(`/messages/${clientId}/${m.id}`).then(() => { setOld((o) => ({ ...o, list: o.list.filter((x) => x.id !== m.id) })); return q.reload() }), 'Usunięto') }
  return <div className="chat">
    <div className="chatkeys">{n > 0 && <button type="button" className="btn small seek" onClick={() => setSeek(true)}><Icon n="search" size={16} /> Szukaj</button>}{(n > 0 || off) && <button type="button" className="btn small" onClick={() => setFlag({})}><Icon n="alert" size={16} /> Zgłoś lub zablokuj</button>}</div>{flag && <FlagDialog clientId={clientId} m={flag} shut={shut.data} reload={shut.reload} onClose={() => setFlag(null)} />}{seek && <ChatSearch clientId={clientId} onClose={() => setSeek(false)} />}
    <div className="msgs" ref={box} tabIndex={0} aria-label="Wiadomości"><Load q={q}>{(last) => { const ms = [...old.list.filter((m) => m.id < (last[0]?.id ?? Infinity)), ...last]; return <>
      {old.more && last.length === PAGE && <button type="button" className="btn small earlier" disabled={busy} onClick={() => more(ms)}>Pokaż wcześniejsze</button>}
      {!ms.length && <Empty title="Nie ma jeszcze wiadomości">Napisz pierwszą.</Empty>}
      {ms.map((m, i) => { const d = iso(new Date(m.sent)); return <div key={m.id} className="msgrow">
        {(!i || iso(new Date(ms[i - 1].sent)) !== d) && <div className="msgday">{dLong(d)}</div>}
        <div className={'msg' + (m.mine ? ' mine' : '')}>{m.photo && <Photo id={m.photo} label={`Zdjęcie, ${dTime(m.sent)}`} onLoad={() => i === ms.length - 1 && end.current?.scrollIntoView({ block: 'nearest' })} />}{m.video && <Clip id={m.video} seconds={m.seconds} seek={jump?.id === m.id ? jump : null} onMark={off ? null : (sec) => mark(m, sec, ms.slice(i + 1).some((x) => x.video))} />}{m.voice && <VoiceNote id={m.voice} seconds={m.seconds} />}{m.text && <p><Words text={m.text} films={ms.slice(0, i).filter((x) => x.video)} onJump={(id, at) => setJump({ id, at })} /></p>}<small>{dTime(m.sent)}{m.mine ? <>{m.read ? ' · odczytano' : ' · wysłano'} · <button className="link" onClick={() => drop(m)}>Usuń</button></> : <> · <button className="link" onClick={() => setFlag(m)}>Zgłoś</button></>}</small></div></div> })}
      <div ref={end} /></> }}</Load></div>
    {pic && <div className="attached"><img src={pic} alt="Zdjęcie do wysłania" /><button type="button" className="btn small" onClick={() => setPic(null)}>Usuń zdjęcie</button></div>}
    {film && <ClipDialog file={film} clientId={clientId} about={text} onSent={() => { setText(''); q.reload() }} onClose={() => setFilm(null)} />}
    {off && <p className="notice shut" role="status"><Icon n="alert" /><span><b>{shut.data.mine ? 'Rozmowa zablokowana' : 'Druga strona zablokowała rozmowę'}</b><small>{shut.data.mine ? 'Nikt nie może tu teraz pisać.' : 'Nie możesz tu teraz pisać.'}</small></span>{shut.data.mine && <button type="button" className="btn small" disabled={busy} onClick={() => run(() => put(`/messages/${clientId}/block`, { on: false }).then(shut.reload), 'Rozmowa odblokowana')}>Odblokuj</button>}</p>}
    {trainer && !off && <div className="under"><Phrases text={() => text} onPick={(x) => setText((t) => (t.trim() ? t.trimEnd() + ' ' : '') + x)} /><Later clientId={clientId} text={() => text} onSent={() => setText('')} tick={n} /></div>}
    {off ? null : rec.on ? <RecordRow rec={rec} busy={busy} onSend={say} /> : <form className="compose" onSubmit={send}><label className="btn" title={canClip ? 'Dodaj zdjęcie lub film' : 'Dodaj zdjęcie'}><Icon n="image" /><input className="sr" type="file" accept={canClip ? 'image/*,video/*' : 'image/*'} aria-label={canClip ? 'Dodaj zdjęcie lub film' : 'Dodaj zdjęcie'} disabled={busy} onChange={pick} /></label><textarea rows={1} aria-label="Treść wiadomości" placeholder="Napisz wiadomość" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && send(e)} />
      {canRecord && !text.trim() && !pic ? <button type="button" className="btn primary" disabled={busy} aria-label="Nagraj wiadomość głosową" title="Nagraj wiadomość głosową" onClick={rec.start}><Icon n="mic" /></button> : <button className="btn primary" disabled={busy || !(text.trim() || pic)} aria-label="Wyślij" onMouseDown={(e) => e.preventDefault()}><Icon n="send" /></button>}</form>}
  </div>
}

// Zgłoszenie jednej wiadomości albo całej rozmowy; blokada jest osobnym przyciskiem, żeby nikt nie pomylił ich ze sobą
function FlagDialog({ clientId, m, shut, reload, onClose }) {
  const [run, busy] = useAction(), about = m.text || (m.photo ? 'Zdjęcie' : m.video ? 'Film' : m.voice ? 'Nagranie głosowe' : '')
  const send = async (e) => { const b = formData(e); if (await run(() => post(`/messages/${clientId}/flag`, { ...b, message: m.id }), 'Zgłoszenie wysłane')) onClose() }
  return <Modal title={m.id ? 'Zgłoś wiadomość' : 'Zgłoś lub zablokuj'} onClose={onClose}>{m.id && <blockquote className="quoted">{about.slice(0, 300)}</blockquote>}
    <form className="form" onSubmit={send}><fieldset className="kinds"><legend>Co jest nie tak?</legend>{Object.entries(FLAGS).map(([k, l]) => <label className="check" key={k}><input type="radio" name="reason" value={k} required /><span>{l}</span></label>)}</fieldset>
      <Field textarea rows={3} label="Opis" suffix="opcjonalnie" name="note" maxLength={1000} /><p className="muted">Zgłoszenie{m.id ? ' razem z tą wiadomością' : ''} zobaczy osoba prowadząca aplikację. Druga strona się o nim nie dowie.</p><div className="actions"><button className="btn primary" disabled={busy}>Wyślij zgłoszenie</button></div></form>
    {shut && !shut.mine && <div className="blockit"><h3>Zablokuj rozmowę</h3><p className="muted">Żadna strona nie wyśle wtedy wiadomości. Blokadę zdejmiesz w każdej chwili.</p><button type="button" className="btn danger" disabled={busy} onClick={async () => { if (await run(() => put(`/messages/${clientId}/block`, { on: true }).then(reload), 'Rozmowa zablokowana')) onClose() }}>Zablokuj</button></div>}</Modal>
}

const LIFT = { top: ['Ciężar', 'Największy ciężar w serii na każdym treningu', (sets) => Math.max(...sets.map((s) => s.w))], one: ['1RM', 'Szacowany ciężar na jedno powtórzenie, liczony z serii do 12 powtórzeń', (sets) => Math.round(Math.max(...sets.map(oneRep)) * 2) / 2], vol: ['Objętość', 'Suma ciężaru ze wszystkich serii na każdym treningu', (sets) => sets.reduce((s, x) => s + x.w * x.r, 0)] }
// Droga od pierwszego pomiaru do wagi docelowej; działa w obie strony
export function goalWay(pts, goal) {
  if (!goal || !pts.length) return null
  const from = pts[0].value, now = weekMean(pts)?.value ?? pts.at(-1).value, all = goal - from, left = Math.round((goal - now) * 10) / 10
  const done = Math.abs(left) < 0.05 || (all && (goal - now) * all <= 0)
  return { left: Math.abs(left), done: !!done, part: done ? 1 : all ? Math.min(1, Math.max(0, (now - from) / all)) : 0 }
}
const Way = ({ way, goal }) => <div className="way"><div className="between"><span>{way.done ? <b>Cel osiągnięty</b> : <>Do celu: <b className="num">{nf(way.left)} kg</b></>}</span><span className="muted">{nf(goal)} kg</span></div><div className="bar" aria-hidden="true"><i style={{ width: `${Math.round(way.part * 100)}%` }} /></div></div>
// Pomiar z jednego dnia bez całego raportu; zmiana daty pokazuje to, co już zapisano na ten dzień
function MeasureForm({ d, path, date, reload, onClose }) {
  const [day, setDay] = useState(date || iso()), [run, busy] = useAction(), was = { weight: d.weights?.find((x) => x.date === day)?.value, ...d.sizes?.find((x) => x.date === day) }
  const send = (data, ok) => run(() => put(path, { date: day, data }).then(reload), ok).then((r) => r && onClose()), old = Object.keys(MEASURES).some((k) => was[k] != null)
  return <Modal title={date ? 'Popraw pomiar' : 'Dodaj pomiar'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); const x = [...e.currentTarget.elements].filter((i) => i.name in MEASURES && i.value !== i.defaultValue); if (x.length) send(Object.fromEntries(x.map((i) => [i.name, i.value])), 'Zapisano pomiar'); else onClose() }}>
    <Field label="Data" name="date" type="date" max={iso()} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} required />
    <div className="grid2" key={day}>{Object.entries(MEASURES).map(([k, [l, u]]) => <Field key={k} label={l} suffix={u} name={k} type="number" step="0.1" min={k === 'weight' ? 20 : 5} max="400" inputMode="decimal" defaultValue={was[k] ?? ''} />)}</div>
    <p className="muted">Wpisz to, co zmierzono. Reszta może zostać pusta.</p>
    <div className="actions">{old && <button type="button" className="btn danger" disabled={busy} onClick={() => send({}, 'Usunięto pomiar')}>Usuń pomiar</button>}<button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>
}
// Wszystkie wyniki jednego ćwiczenia, od najnowszych, razem z notatkami
// Stała karteczka przy ćwiczeniu: dotknięcie otwiera poprawkę, puste pole ją usuwa
export function Cue({ text, x, edit }) {
  const [open, setOpen] = useState(false), save = useContext(SaveCtx), body = <><Icon n="pin" size={16} /><span className="pre">{text}</span></>
  if (!text) return null
  if (!edit) return <p className="cue">{body}</p>
  const put = (t) => { save(`/my/cues/${x.exerciseId}`, { text: t }); setOpen(false) }
  return <><button type="button" className="cue" aria-label={`Popraw karteczkę: ${text}`} onClick={() => setOpen(true)}>{body}</button>{open && <Modal title={`Karteczka: ${x.name}`} onClose={() => setOpen(false)}><form className="form" onSubmit={(e) => { e.preventDefault(); put(formData(e).text) }}><Field textarea rows={3} label="Widoczna przy każdym treningu" name="text" defaultValue={text} maxLength={300} autoFocus /><div className="actions"><button type="button" className="btn" onClick={() => put('')}>Usuń karteczkę</button><button className="btn primary">Zapisz</button></div></form></Modal>}</>
}
export function Past({ workouts, item, cue, onClose }) {
  const list = workouts.flatMap((w) => w.items.filter((i) => i.exerciseId === item.exerciseId).map((i) => ({ date: w.date, reply: w.reply, hurt: w.pain?.includes(i.name), ...i })))
  return <Modal title={item.name} onClose={onClose}><Cue text={cue} />{list.length ? <More list={list} first={10} className="pastlist">{(x, i) => <div key={i}><b>{dLong(x.date)}</b><span>{setsText(x.sets, x.u)}</span>{x.was && <small>Zamiast: {x.was}</small>}{x.hurt && <small className="hurt">Bolało</small>}{x.note && <small>Notatka: {x.note}</small>}{x.reply && <small>Trener: {x.reply}</small>}</div>}</More> : <Empty title="To będzie pierwszy raz">Wyniki pojawią się tu po treningu.</Empty>}</Modal>
}
export function Progress({ name, reports, workouts, weights, sizes = [], goal_kg, cycle, oldBest = [], path, reload }) {
  const [m, setM] = useState('weight'), [exId, setEx] = useState(''), [how, setHow] = useState('top'), [form, setForm] = useState(null), [past, setPast] = useState(null)
  const all = { reports, weights, sizes }, pts = measured(m, all)
  const table = [...reports.map((r) => ({ id: r.id, date: r.date, ...r.data })), ...sizes.filter((x) => !reports.some((r) => r.date === x.date)).map((x) => ({ weight: weights?.find((w) => w.date === x.date)?.value, ...x, own: true }))].sort((a, b) => b.date.localeCompare(a.date))
  const mean = m === 'weight' && weekMean(pts), before = mean && weekMean(pts, addDays(iso(), -7))
  const lifts = new Map(), way = m === 'weight' && goalWay(pts, goal_kg), best = new Map(oldBest.map((x) => [x.id, x]))
  for (const w of [...workouts].reverse()) for (const i of w.items) {
    const done = real(i.sets), top = LIFT[how][2](done)
    for (const s of done) if (s.w > 0 && (s.w > (best.get(i.exerciseId)?.w || 0) || (s.w === best.get(i.exerciseId).w && s.r > best.get(i.exerciseId).r))) best.set(i.exerciseId, { ...s, name: i.name, date: w.date, u: i.u })
    if (top > 0) lifts.set(i.exerciseId, { name: i.name, pts: [...(lifts.get(i.exerciseId)?.pts || []), { date: w.date, value: top }] })
  }
  const moves = strides(workouts)
  const options = [...lifts].sort((a, b) => b[1].pts.length - a[1].pts.length), liftId = lifts.has(Number(exId)) ? Number(exId) : options[0]?.[0], lift = lifts.get(liftId)
  const diff = pts.length > 1 && pts.at(-1).value - pts[0].value
  return <div className="stack">
    <section className="panel"><div className="between"><h2>Pomiary</h2><div className="seg six" role="group" aria-label="Pomiar">{Object.entries(MEASURES).map(([k, [l]]) => <button key={k} aria-pressed={m === k} onClick={() => setM(k)}>{l}</button>)}</div></div>
      {pts.length > 0 && <p className="big"><b className="num">{nf(pts.at(-1).value)}</b> {MEASURES[m][1]} {diff !== false && <span className="muted">{diff > 0 ? '+' : ''}{nf(diff)} od {dShort(pts[0].date)}</span>}</p>}
      {mean && mean.n > 1 && <p className="muted">Średnia z 7 dni: {nf(mean.value)} kg{before && `, w poprzednich 7 dniach ${nf(before.value)} kg`}</p>}
      {way && <Way way={way} goal={goal_kg} />}
      <LineChart points={pts} unit={MEASURES[m][1]} label={MEASURES[m][0]} goal={m === 'weight' ? goal_kg : null} bands={m === 'weight' && cycle ? cycle.list : []} />{m === 'weight' && pts.length > 1 && cycle?.list.some((x) => x.date <= pts.at(-1).date && addDays(x.date, x.days) > pts[0].date) && <p className="muted bandkey"><i /> Miesiączka</p>}
      {path && <div className="actions start"><button className="btn small" onClick={() => setForm({})}><Icon n="plus" size={16} /> Dodaj pomiar</button></div>}{form && <MeasureForm d={all} path={path} date={form.date} reload={reload} onClose={() => setForm(null)} />}
      {table.length > 0 && <details><summary>Wszystkie pomiary</summary><div className="scroll"><table><thead><tr><th>Data</th>{Object.entries(MEASURES).map(([k, [l, u]]) => <th key={k} className="r">{l}, {u}</th>)}</tr></thead>
        <tbody>{table.map((r) => <tr key={r.id || r.date}><td>{r.own && path ? <button type="button" className="hname" aria-label={`Popraw pomiar: ${dLong(r.date)}`} onClick={() => setForm({ date: r.date })}>{dLong(r.date)}<Icon n="edit" size={14} /></button> : dLong(r.date)}</td>{Object.keys(MEASURES).map((k) => <td key={k} className="r">{r[k] == null ? '–' : nf(r[k])}</td>)}</tr>)}</tbody></table></div></details>}</section>
    {cycle && <CyclePanel cycle={cycle} edit={path === '/my/measures'} reload={reload} />}
    <section className="panel"><div className="between"><h2>Siła</h2>{lift && <div className="seg" role="group" aria-label="Miara">{Object.entries(LIFT).map(([k, [l]]) => <button key={k} aria-pressed={how === k} onClick={() => setHow(k)}>{l}</button>)}</div>}{lift && <select aria-label="Ćwiczenie" value={exId || options[0][0]} onChange={(e) => setEx(e.target.value)}>{options.map(([id, o]) => <option key={id} value={id}>{o.name}</option>)}</select>}</div>
      {lift ? <><p className="muted">{LIFT[how][1]}</p><LineChart points={lift.pts} unit="kg" label={lift.name} /><div className="actions start"><button type="button" className="btn small" onClick={() => setPast({ exerciseId: liftId, name: lift.name })}>Wszystkie serie</button></div>{past && <Past workouts={workouts} item={past} onClose={() => setPast(null)} />}</> : <p className="muted">Wykres pojawi się po pierwszych treningach z ciężarem.</p>}
      {moves.length > 0 && <details><summary>Zmiana siły w 4 tygodnie</summary><p className="muted">Szacowany ciężar na jedno powtórzenie, w porównaniu z poprzednimi 4 tygodniami.</p><ul className="rows">{moves.map((x) => <li key={x.id}><span><b>{x.name}</b><small>około {nf(x.now, 0)} kg</small></span><b className={'num move' + (x.diff > 0 ? ' up' : '')}>{x.diff ? `${x.diff > 0 ? '+' : '−'}${Math.abs(x.diff)}%` : 'bez zmian'}</b></li>)}</ul></details>}
      {best.size > 0 && <details><summary>Rekordy ({best.size})</summary><ul className="rows">{[...best.values()].sort((a, b) => b.date.localeCompare(a.date) || b.w - a.w).map((x) => <li key={x.name}><span><b>{x.name}</b><small>{dLong(x.date)}</small></span><b className="num">{setText(x, x.u)}</b></li>)}</ul></details>}</section>
    <MuscleSets workouts={workouts} />
    <AnswerChart reports={reports} />
    <Compare reports={reports} />
    <Results name={name} all={all} workouts={workouts} />
  </div>
}
// Ile serii na partię naprawdę wykonano; lista ćwiczeń z telefonu, żeby działało bez zasięgu
const KNOWN = { get: () => copy.get('cwiczenia'), set: (d) => copy.set('cwiczenia', d) }
function MuscleSets({ workouts }) {
  const lib = useApi('/exercises', 0, KNOWN).data, list = lib ? muscleSets(workouts, lib) : [], top = Math.max(1, ...list.map((x) => Math.max(x.now, x.was || 0))), had = list.some((x) => x.was !== null)
  if (!list.length) return null
  return <section className="panel"><h2>Serie na partię</h2><p className="muted">Ostatnie 7 dni, bez rozgrzewki{had && '. Kreska to średnia tygodniowa z poprzednich 4 tygodni'}.</p>
    <dl className="vol sofar">{list.map((x) => <div key={x.m}><dt>{x.m}</dt><dd><span className="lane"><i style={{ width: x.now / top * 100 + '%' }} />{x.was > 0 && <u style={{ left: x.was / top * 100 + '%' }} />}</span><b className="num">{x.now}</b>{had && <small className="num">śr. {x.was}</small>}</dd></div>)}</dl></section>
}
// Dzień tygodnia do zaznaczenia: plan treningowy i nawyki
export const DowPick = ({ value = [], label, onChange }) => <div className="dow" role="group" aria-label={label}>{DOW.map((l, n) => { const has = value.includes(n + 1); return <button key={l} type="button" aria-pressed={has} aria-label={l} title={l} onClick={() => onChange(has ? value.filter((y) => y !== n + 1) : [...value, n + 1].sort())}>{['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'][n]}</button> })}</div>

// Dwa raporty obok siebie: zdjęcia i zmiana każdego pomiaru
function Compare({ reports }) {
  const withP = reports.filter((r) => r.photos.length), base = withP.length > 1 ? withP : reports
  const [a, setA] = useState(), [b, setB] = useState(), [lay, setLay] = useState(null)
  if (reports.length < 2) return null
  const first = reports.find((r) => r.id === Number(a)) || base.at(-1), last = reports.find((r) => r.id === Number(b)) || base[0]
  // W podglądzie to samo ujęcie z obu dat jest obok siebie, więc widać zmianę po jednym przesunięciu
  const pairOf = (side) => [first, last].flatMap((r) => r.photos.filter((x) => x.side === side).map((x) => ({ id: x.id, label: `${SIDES[side]}, ${dLong(r.date)}` })))
  const rows = Object.entries(MEASURES).filter(([k]) => first.data[k] != null && last.data[k] != null)
  const both = first.id === last.id ? [] : Object.keys(SIDES).filter((s) => [first, last].every((r) => r.photos.some((x) => x.side === s)))
  const one = (r, s) => ({ id: r.photos.find((x) => x.side === s).id, label: `${SIDES[s]}, ${dLong(r.date)}`, day: toDate(r.date).toLocaleDateString('pl-PL') })
  const [old, late] = first.date > last.date ? [last, first] : [first, last]
  const opts = reports.map((r) => <option key={r.id} value={r.id}>{toDate(r.date).toLocaleDateString('pl-PL')}</option>)
  return <section className="panel"><h2>Porównaj raporty</h2><div className="cmp">
    {[[first, setA, 'Pierwsza data'], [last, setB, 'Druga data']].map(([r, set, l]) => <div key={l}><select aria-label={l} value={r.id} onChange={(e) => set(e.target.value)}>{opts}</select>
      {Object.keys(SIDES).map((s) => { const p = r.photos.find((x) => x.side === s); return p && <figure key={s}><Photo id={p.id} label={`${SIDES[s]}, ${dLong(r.date)}`} list={pairOf(s)} loading="lazy" /><figcaption>{SIDES[s]}</figcaption></figure> })}</div>)}
  </div>{both.length > 0 && <div className="actions start gap">{both.map((s) => <button key={s} type="button" className="btn small" aria-label={`Nałóż zdjęcia na siebie: ${SIDES[s]}`} onClick={() => setLay(s)}>Nałóż{both.length > 1 ? `: ${SIDES[s].toLowerCase()}` : ' zdjęcia na siebie'}</button>)}</div>}{lay && both.includes(lay) && <Overlay title={SIDES[lay]} before={one(old, lay)} after={one(late, lay)} onClose={() => setLay(null)} />}
  {rows.length > 0 && <dl className="versus">{rows.map(([k, [l, u]]) => { const x = last.data[k] - first.data[k]; return <div key={k}><dt>{l}</dt><dd><span className="num">{nf(first.data[k])}</span><b className="num">{Math.abs(x) < 0.05 ? 'bez zmian' : `${x > 0 ? '+' : '−'}${nf(Math.abs(x))} ${u}`}</b><span className="num">{nf(last.data[k])}</span></dd></div> })}</dl>}</section>
}

// Odpowiedź na własne pytanie trenera; przy liczbach i skali widać zmianę od poprzedniego raportu
function Said({ x, was }) {
  const n = ['scale', 'number'].includes(x.kind) ? Number(x.a) : null, d = n !== null && was ? n - Number(was.a) : 0
  return <div className="said"><small>{x.q}</small><p className="pre">{n === null ? x.kind === 'yes' ? <b>{x.a === 'tak' ? 'Tak' : 'Nie'}</b> : x.a : <>{x.kind === 'scale' && <span className="pips" aria-hidden="true">{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= n ? 'on' : ''} />)}</span>}<b className="num">{nf(n, 2)}</b>{x.kind === 'scale' && ' z 5'}{Math.abs(d) >= .005 && <small> {d > 0 ? '+' : '−'}{nf(Math.abs(d), 2)}</small>}</>}</p></div>
}
// Odpowiedzi z liczbą i skalą w czasie, każde pytanie osobno
function AnswerChart({ reports }) {
  const by = new Map(), [at, setAt] = useState('')
  for (const r of [...reports].reverse()) for (const x of r.data.answers || []) if (['scale', 'number'].includes(x.kind)) by.set(x.q, { kind: x.kind, pts: [...(by.get(x.q)?.pts || []).filter((p) => p.date !== r.date), { date: r.date, value: Number(x.a) }] })
  const list = [...by].filter(([, x]) => x.pts.length > 1), now = list.find(([q]) => q === at) || list[0]
  return now ? <section className="panel"><div className="between"><h2>Odpowiedzi z raportów</h2>{list.length > 1 && <select aria-label="Pytanie" value={now[0]} onChange={(e) => setAt(e.target.value)}>{list.map(([q]) => <option key={q}>{q}</option>)}</select>}</div>{list.length < 2 && <p className="muted">{now[0]}</p>}<LineChart points={now[1].pts} unit={now[1].kind === 'scale' ? 'z 5' : ''} label={now[0]} /></section> : null
}
// Uwaga trenera przy jednej odpowiedzi. mark: { all, set } tylko wtedy, gdy trener właśnie odpowiada
function Mark({ k, l, all, set, name }) {
  if (set && all[k] !== undefined) return <label className="rnote edit">{name ? <b>{l}</b> : <span className="sr">Uwaga: {l}</span>}<input value={all[k]} maxLength={500} autoFocus={!all[k]} aria-label={`Uwaga: ${l}`} placeholder={name ? 'Uwaga do tej oceny' : 'Uwaga do tej odpowiedzi'} onChange={(e) => set({ ...all, [k]: e.target.value })} /><IconBtn n="x" type="button" label={`Usuń uwagę: ${l}`} onClick={() => { const { [k]: _, ...rest } = all; set(rest) }} /></label>
  if (set) return name ? null : <button type="button" className="link" aria-label={`Dodaj uwagę: ${l}`} onClick={() => set({ ...all, [k]: '' })}>Dodaj uwagę</button>
  return all?.[k] ? <p className="rnote"><Icon n="chat" size={16} /><span className="sr">Uwaga trenera: </span><span>{name && <b>{l}: </b>}{all[k]}</span></p> : null
}
// Odpowiedź na komentarz trenera to zwykła wiadomość na czacie, zaczęta od cytatu
function Talk({ what, text }) {
  const nav = useNavigate(), t = text.replace(/\s+/g, ' ')
  return <button type="button" className="btn small talk" onClick={() => nav('/czat', { state: { about: `${what}: „${t.length > 120 ? t.slice(0, 117).trimEnd() + '…' : t}”\n` } })}><Icon n="chat" size={16} /> Odpowiedz</button>
}
export function ReportCard({ r, prev, children, onEdit, mark, talk }) {
  const m = mark || { all: r.marks }, scores = Object.entries(SCORES), free = scores.filter(([k]) => m.all?.[k] === undefined)
  return <article className="panel report"><h2>{dLong(r.date)}</h2>
    <dl className="facts">{Object.entries(MEASURES).filter(([k]) => r.data[k] != null).map(([k, [l, u]]) => { const d = prev?.data[k] != null ? r.data[k] - prev.data[k] : 0
      return <div key={k}><dt>{l}</dt><dd><b className="num">{nf(r.data[k])}</b> {u}{Math.abs(d) >= 0.05 && <small> {d > 0 ? '+' : ''}{nf(d)}</small>}</dd></div> })}</dl>
    <dl className="scores">{Object.entries(SCORES).map(([k, l]) => <div key={k}><dt>{l}</dt><dd><span className="pips" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= r.data[k] ? 'on' : ''} />)}</span>{r.data[k]}/5</dd></div>)}</dl>
    {scores.map(([k, l]) => <Mark key={k} k={k} l={l} name {...m} />)}
    {m.set && free.length > 0 && <div className="rnotes" role="group" aria-label="Dodaj uwagę do oceny"><small className="muted">Uwaga do:</small>{free.map(([k, l]) => <button key={k} type="button" className="btn small" aria-label={`Dodaj uwagę: ${l}`} onClick={() => m.set({ ...m.all, [k]: '' })}>{l}</button>)}</div>}
    {r.data.answers?.map((x, i) => <div key={i}><Said x={x} was={prev?.data.answers?.find((y) => y.q === x.q && y.kind === x.kind)} /><Mark k={`a${i}`} l={x.q} {...m} /></div>)}
    {r.note && <><p className="quote">{r.note}</p><Mark k="note" l="Notatka" {...m} /></>}
    {r.photos.length > 0 && <div className="photos">{r.photos.map((p) => <Photo key={p.id} id={p.id} label={SIDES[p.side]} list={r.photos.map((x) => ({ id: x.id, label: `${SIDES[x.side]}, ${dLong(r.date)}` }))} loading="lazy" />)}</div>}
    {r.reply && <div className="reply"><strong>{onEdit ? 'Twoja odpowiedź' : 'Odpowiedź trenera'}</strong><p>{r.reply}</p>{onEdit && <button className="btn small" onClick={onEdit}>Popraw</button>}{talk && <Talk what={`Raport z ${dLong(r.date)}`} text={r.reply} />}</div>}{children}</article>
}
// Komentarze trenera, których podopieczny jeszcze nie widział na tym telefonie: kind 'w' to treningi, 'r' raporty
const SEEN = 'morfoza-komentarze'
export const unseen = (kind, list) => { const at = store.get(SEEN)?.[kind] || ''; return list.filter((x) => x.replied > at && x.reply && x.replied > addDays(iso(), -7)) }
export function useSeen(kind, list) {
  const [fresh] = useState(() => unseen(kind, list).map((x) => x.id)), last = list.reduce((m, x) => x.replied > m ? x.replied : m, '')
  useEffect(() => { if (last) store.set(SEEN, { ...store.get(SEEN), [kind]: last }) }, [last])
  return fresh
}
export const Seen = ({ kind, list }) => { useSeen(kind, list); return null }
export const WorkoutCard = ({ w, open, children, talk }) => {
  const { hash } = useLocation(), here = hash === `#trening-${w.id}`, box = useRef()
  useEffect(() => { if (!here) return; const t = setTimeout(() => box.current?.scrollIntoView({ block: 'center' }), 60); return () => clearTimeout(t) }, [here])
  return <details className="panel wcard" id={`trening-${w.id}`} ref={box} open={here || open || undefined}><summary><span><b>{w.day}</b><span className="muted">{dLong(w.date)}</span></span><span className="muted">{w.minutes != null && `${w.minutes} min · `}{plural(w.items.reduce((s, i) => s + real(i.sets).length, 0), 'seria', 'serie', 'serii')}{volume(w) > 0 && ` · ${nf(volume(w), 0)} kg`}{w.effort && ` · ${EFFORT[w.effort]}`}{w.records?.length > 0 && <span className="tag top"><Icon n="cup" size={13} /> rekord</span>}{w.waiting && <span className="tag">czeka na wysłanie</span>}{!!w.by_trainer && <span className="tag">zapisał trener</span>}{w.reply && <span className="tag">komentarz trenera</span>}</span></summary>
  <ul className="plain">{w.items.map((i, k) => <li key={k}>{i.score && <small className="block score">{scoreText(i.score)}</small>}<b>{i.name}</b> {i.was && <small>zamiast: {i.was} </small>}<span className="muted">{setsText(i.sets, i.u)}</span>{i.note && <small className="block">{i.note}</small>}</li>)}</ul>{w.pain?.length > 0 && <p className="hurt"><Icon n="alert" size={16} /> Bolało: {w.pain.join(', ')}</p>}{w.records?.length > 0 && <p className="tops"><Icon n="cup" size={16} /> {w.records.map((r) => `${r.name} ${nf(r.w, 2)} kg`).join(', ')}</p>}{w.note && <p className="quote">{w.note}</p>}{w.reply && <div className="reply"><strong>Komentarz trenera</strong><p className="pre">{w.reply}</p>{talk && <Talk what={`${w.day}, ${dLong(w.date)}`} text={w.reply} />}</div>}{children}</details>
}

// Urlop albo choroba: na ten czas znikają przypomnienia i alarmy, a termin raportu przesuwa się na powrót
export function Away({ at, path, reload, trainer }) {
  const [open, setOpen] = useState(false), [from, setFrom] = useState(''), [run, busy] = useAction(), on = at?.to >= iso(), now = on && at.from <= iso()
  const save = async (b, ok) => { if (await run(() => put(path, b).then(reload), ok)) setOpen(false) }
  const show = () => { setFrom(on ? at.from : iso()); setOpen(true) }
  return <section className="panel away"><div className="between"><span><h2>{now ? `Przerwa do ${dLong(at.to)}` : on ? 'Zaplanowana przerwa' : 'Urlop albo choroba?'}</h2><small className="muted">{on && !now ? `Od ${dLong(at.from)} do ${dLong(at.to)}` : now ? 'Bez przypomnień o treningu i raporcie' : trainer ? 'Na czas przerwy znikną alarmy i przypomnienia' : 'Na czas przerwy wyłączymy przypomnienia'}</small></span><button type="button" className="btn small" onClick={show}>{on ? 'Zmień' : 'Ustaw przerwę'}</button></div>
    {open && <Modal title="Przerwa" onClose={() => setOpen(false)}><form className="form" onSubmit={(e) => { const b = formData(e); save({ from: b.from, to: b.to }, 'Zapisano przerwę') }}>
      <div className="grid2"><Field label="Od" name="from" type="date" required min={addDays(iso(), -60)} max={addDays(iso(), 365)} value={from} onChange={(e) => setFrom(e.target.value)} /><Field label="Do" name="to" type="date" required min={from > iso() ? from : iso()} max={from ? addDays(from, 180) : undefined} defaultValue={on ? at.to : ''} /></div>
      <p className="muted">Termin raportu przejdzie na dzień po powrocie, a seria tygodni się nie przerwie. Gdy przerwa potrwa co najmniej 4 dni, tygodnie planu poczekają na powrót.{!trainer && ' Trener dostanie wiadomość na czacie.'}</p>
      <div className="actions">{on && <button type="button" className="btn" disabled={busy} onClick={() => save({ from: null }, now ? 'Przerwa zakończona' : 'Odwołano przerwę')}>{now ? 'Zakończ teraz' : 'Odwołaj przerwę'}</button>}<button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>}</section>
}

export function ShareWorkout({ w, className = 'btn small' }) {
  const [run, busy] = useAction(), toast = useToast()
  if (import.meta.env.VITE_PREVIEW) return null // tam nie da się zapisać pliku
  return <button type="button" className={className} disabled={busy} onClick={() => run(async () => { const ok = await sharePoster(w); if (ok) toast(ok) })}><Icon n="share" size={16} /> Udostępnij</button>
}

// Miesiąc z zaznaczonymi treningami; dotknięcie dnia zawęża listę pod spodem (children) do tego dnia. days: plan ze stałymi dniami tygodnia.
export function Month({ workouts, days = [], children }) {
  const today = iso(), now = today.slice(0, 7), oldest = workouts.at(-1)?.date.slice(0, 7) || now, [m, setM] = useState(now), [at, setAt] = useState(null)
  const first = `${m}-01`, next = addDays(first, 32).slice(0, 7), all = Array.from({ length: daysFrom(first) - daysFrom(`${next}-01`) }, (_, i) => addDays(first, i)), on = (d) => workouts.filter((w) => w.date === d), n = workouts.filter((w) => w.date.startsWith(m)).length
  const go = (x) => { setAt(null); setM(x) }
  return <><section className="panel month" aria-label="Kalendarz treningów"><div className="between"><IconBtn n="left" label="Poprzedni miesiąc" disabled={m <= oldest} onClick={() => go(addDays(first, -1).slice(0, 7))} /><h3>{dMonth(first)}<small>{plural(n, 'trening', 'treningi', 'treningów')}</small></h3><IconBtn n="right" label="Następny miesiąc" disabled={m >= now} onClick={() => go(next)} /></div>
    <div className="mgrid"><>{DOW2.map((x) => <small key={x} aria-hidden="true">{x.replace('.', '')}</small>)}</>{all.map((d, i) => { const l = on(d), style = i ? undefined : { gridColumnStart: (toDate(d).getDay() + 6) % 7 + 1 }, plan = !l.length && d >= today && planned(days, d), cls = `${d === today ? 'now' : ''} ${plan ? 'plan' : ''}`
      return l.length ? <button type="button" key={d} style={style} className={cls} aria-pressed={at === d} aria-label={`${dLong(d)}: ${l.map((w) => w.day).join(', ')}`} onClick={() => setAt(at === d ? null : d)}>{i + 1}</button> : <span key={d} style={style} className={cls}>{i + 1}{plan && <span className="sr"> trening w planie</span>}</span> })}</div></section>
    {children(at && on(at).length ? on(at) : workouts)}{at && <button type="button" className="link center" onClick={() => setAt(null)}>Pokaż wszystkie treningi</button>}</>
}

// Rodzaj dnia wybrany dzisiaj na tym telefonie, a bez wyboru zgadnięty z historii treningów
export function useKind(d) {
  const key = 'morfoza-dzien', today = iso(), [pick, setPick] = useState(() => store.get(key))
  return [pick?.date === today && pick.id === d.diet?.id ? pick.kind : usualKind(d.workouts, today, d.plan?.data.days), (kind) => { const x = { date: today, id: d.diet.id, kind }; store.set(key, x); setPick(x) }]
}
export const KindPick = ({ kind, onPick }) => <div className="seg kind" role="group" aria-label="Rodzaj dnia">{Object.entries(DAY_KINDS).map(([k, l]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => onPick(k)}>{l}</button>)}</div>
function Shopping({ diet, chosen, kind, week, onClose }) {
  // Odhaczone w sklepie zostaje po zamknięciu okna, przez cztery dni i dla tej samej diety
  const [was] = useState(() => { const x = copy.get('zakupy'); return x?.id === diet.id && Date.now() - x.at < 4 * 864e5 ? x : { days: 3, done: [] } })
  const [days, pickDays] = useState(was.days), [done, setDone] = useState(was.done), [run] = useAction(), sum = new Map()
  const keep = (days, done) => { pickDays(days); setDone(done); copy.set('zakupy', { id: diet.id, at: Date.now(), days, done }) }, setDays = (n) => keep(n, done), text = () => list.filter(([n]) => !done.includes(n)).map(([n, g]) => `${n}: ${amount(g)}${buy(n, g) && `, ${buy(n, g)}`}`).join('\n')
  const split = !!diet.data.rest, train = days === 1 ? Number(kind === 'train') : Math.min(days, Math.max(1, Math.round(days * week / 7)))
  for (const [k, n] of split ? [['train', train], ['rest', days - train]] : [['train', days]]) for (const i of mealsOn(diet.data, k, chosen).flatMap((m) => m.items)) sum.set(i.name, (sum.get(i.name) || 0) + i.grams * n)
  const list = [...sum].filter(([, g]) => g > 0).sort((a, b) => a[0].localeCompare(b[0], 'pl')), amount = (g) => g >= 1000 ? `${nf(g / 1000, 2)} kg` : `${nf(g, 0)} g`
  return <Modal title="Lista zakupów" onClose={onClose}><div className="between"><span id="days">Na ile dni?</span><div className="seg" role="group" aria-labelledby="days">{[1, 3, 5, 7].map((n) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n}</button>)}</div></div>{split && <p className="muted">Dni treningowe: {train}, wolne: {days - train}.</p>}
    <ul className="shop">{list.map(([n, g]) => <li key={n}><label><input type="checkbox" checked={done.includes(n)} onChange={(e) => keep(days, e.target.checked ? [...done, n] : done.filter((x) => x !== n))} /><span>{n}</span><b className="num">{amount(g)}{buy(n, g) && <small>{buy(n, g)}</small>}</b></label></li>)}</ul><div className="actions">{done.length > 0 && <button type="button" className="btn" onClick={() => keep(days, [])}>Odznacz wszystko</button>}<button className="btn primary" onClick={() => navigator.share ? run(() => navigator.share({ title: 'Lista zakupów', text: text() }).catch((e) => { if (e.name !== 'AbortError') throw new Error('Nie udało się otworzyć udostępniania.') })) : run(() => navigator.clipboard.writeText(text()), 'Skopiowano listę')}><Icon n="copy" size={18} /> {navigator.share ? 'Wyślij listę' : 'Kopiuj listę'}</button></div></Modal>
}
// Czysta, jasna kartka do druku albo zapisania jako PDF; na ekranie jej nie widać (.print w styles.css)
function Paper({ title, className = 'btn topaper', label = 'Drukuj lub PDF', children }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!n) return
    const was = document.title; document.title = title
    window.print()
    const t = setTimeout(() => { document.title = was }, 1000); return () => clearTimeout(t)
  }, [n])
  if (import.meta.env.VITE_PREVIEW) return null
  return <><button type="button" className={className} onClick={() => setN(n + 1)}><Icon n="print" size={18} /> {label}</button>{n > 0 && createPortal(<div className="print"><h1>{title}</h1>{children}</div>, document.body)}</>
}
// Podsumowanie całej współpracy na jednej kartce: pomiary, treningi i siła na początku i teraz
function Results({ name, all, workouts }) {
  const diff = (a, b, u) => a === b ? 'bez zmian' : `${b > a ? '+' : '−'}${nf(Math.abs(b - a))} ${u}`
  const sizes = Object.entries(MEASURES).map(([k, [l, u]]) => { const p = measured(k, all); return p.length > 1 && { l, u, a: p[0], b: p.at(-1) } }).filter(Boolean)
  const lifts = new Map(), top = (sets) => sets.reduce((a, x) => x.w > a.w || (x.w === a.w && x.r > a.r) ? x : a)
  for (const w of [...workouts].reverse()) for (const i of w.items) { const done = real(i.sets); if (!done.some((x) => x.w > 0)) continue; const t = top(done), o = lifts.get(i.exerciseId); lifts.set(i.exerciseId, o ? { ...o, n: o.n + 1, b: top([o.b, t]) } : { name: i.name, u: i.u, n: 1, a: t, b: t }) }
  const strong = [...lifts.values()].filter((x) => x.n > 1).sort((x, y) => y.n - x.n).slice(0, 15), from = [sizes[0]?.a.date, workouts.at(-1)?.date].filter(Boolean).sort()[0]
  if (!sizes.length && !strong.length) return null
  return <div className="actions start"><Paper title={`Postępy: ${name}`} label="Drukuj postępy lub PDF"><p>Od {dLong(from)} do {dLong(iso())}. Zapisane treningi: {workouts.length}{workouts.length === 200 && ' ostatnich'}.</p>
    {sizes.length > 0 && <section><h2>Pomiary</h2><table><thead><tr><th>Pomiar</th><th>Na początku</th><th>Teraz</th><th>Zmiana</th></tr></thead><tbody>{sizes.map((x) => <tr key={x.l}><td>{x.l}</td><td>{nf(x.a.value)} {x.u}<small>{dLong(x.a.date)}</small></td><td>{nf(x.b.value)} {x.u}<small>{dLong(x.b.date)}</small></td><td>{diff(x.a.value, x.b.value, x.u)}</td></tr>)}</tbody></table></section>}
    {strong.length > 0 && <section><h2>Siła</h2><table><thead><tr><th>Ćwiczenie</th><th>Pierwszy trening</th><th>Najlepsza seria</th><th>Ciężar</th></tr></thead><tbody>{strong.map((x) => <tr key={x.name}><td>{x.name}</td><td>{setText(x.a, x.u)}</td><td>{setText(x.b, x.u)}</td><td>{diff(x.a.w, x.b.w, 'kg')}</td></tr>)}</tbody></table></section>}</Paper></div>
}
export function PrintBtn({ doc, plan, className }) {
  const d = doc.data, m = (items) => { const s = macros(items); return `${nf(s.kcal, 0)} kcal · B ${nf(s.p, 0)} · T ${nf(s.f, 0)} · W ${nf(s.c, 0)} g${s.fib === undefined ? '' : ` · błonnik ${fibText(s)}`}` }
  return <Paper title={doc.name} className={className}>{!plan && (d.rest ? Object.entries(DAY_KINDS).map(([k, l]) => <p key={k}>{l}: {m(mealsOn(d, k).flatMap((x) => x.items))}</p>) : <p>{m(mealsOn(d, 'train').flatMap((x) => x.items))}</p>)}{d.note && <p className="pre">{d.note}</p>}
    {plan ? d.days.map((x, k) => <section key={k}><h2>{x.name}{dowText(x) && `, ${dowText(x)}`}</h2><table><thead><tr><th>Ćwiczenie</th><th>Serie × powt.</th><th>RIR</th><th>Przerwa</th><th className="w">Ciężar i powtórzenia</th></tr></thead><tbody>{x.items.map((i, j) => <tr key={j}><td>{partAt(x.items, j) && <small><b>{partAt(x.items, j)}</b></small>}{i.timed && <small><b>{timedText(i.timed)}</b></small>}{marks(x.items)[j]}. {i.name}{i.tempo && <small>Tempo {i.tempo}</small>}{i.last && <small>Ostatnia seria: {SET_KINDS[i.last][3]}</small>}{i.weeks?.length > 0 && <small>{i.weeks.map((w, n) => `${n + 2}. tydzień: ${w.sets} × ${repText(w.reps, i.u)}${w.rir && `, RIR ${w.rir}`}`).join('; ')}</small>}{i.note && <small>{i.note}</small>}</td><td>{planText(x.items, j)}</td><td>{i.rir || '–'}</td><td>{Number(i.rest) ? `${i.rest} s` : '–'}</td><td /></tr>)}</tbody></table></section>)
      : d.meals.map((x, k) => <section key={k}><h2>{k > 0 && x.alt ? 'Albo: ' : x.at && `${x.at}, `}{x.name}{d.rest && x.on && ` (${DAY_KINDS[x.on].toLowerCase()})`}</h2><table><tbody>{x.items.map((i, j) => <tr key={j}><td>{i.name}</td><td className="r">{pieces(i.name, i.grams) && <small>{pieces(i.name, i.grams)}</small>}{nf(i.grams)} g</td></tr>)}</tbody></table><p>{m(x.items)}</p>{x.recipe && <p className="pre">{x.recipe}</p>}</section>)}{d.supps?.length > 0 && <section><h2>Suplementy</h2><table><tbody>{d.supps.map((x, i) => <tr key={i}><td>{x.name}</td><td>{x.dose}</td><td>{x.when}</td></tr>)}</tbody></table></section>}</Paper>
}
// Posiłek zjedzony dzisiaj: podopieczny zaznacza go na Dziś i w Diecie, trener widzi wynik w Przeglądzie
export function MealCheck({ diet, meals, k, kind }) {
  const today = iso(), save = useContext(SaveCtx)
  return <input type="checkbox" className="mealtick" checked={DONE(meals, diet.id, today).includes(k)} aria-label={`Zjedzone: ${diet.data.meals[k].name}`} onChange={(e) => save('/my/meals', { date: today, meal: k, on: e.target.checked, kind, diet: diet.id })} />
}
// Wersja posiłku wybrana na tym urządzeniu; ta odhaczona dzisiaj ma pierwszeństwo, a odhaczenie idzie za zmianą wyboru
export function useVersions(diet, meals, kind) {
  const save = useContext(SaveCtx), key = `${diet.id}.${diet.updated}`, [mine, set] = useState(() => copy.get('wersje')), own = mine?.key === key ? mine.ks : [], done = DONE(meals, diet.id, iso())
  const choose = (k, vers) => { const x = { key, ks: [k, ...own.filter((y) => !vers.includes(y))] }; set(x); copy.set('wersje', x); if (!done.includes(k) && vers.some((y) => done.includes(y))) save('/my/meals', { date: iso(), meal: k, on: true, kind, diet: diet.id }) }
  return [[...done, ...own], choose]
}
const PRODUCTS = { get: () => copy.get('produkty'), set: (d) => copy.set('produkty', d) }
function Swaps({ item, onClose }) {
  const q = useApi('/my/products', 0, PRODUCTS)
  return <Modal title={`Zamiast: ${item.name}, ${nf(item.grams)} g`} onClose={onClose}><p className="muted">Tyle samo kalorii i podobny skład. Omijaj produkty, na które masz alergię lub nietolerancję.</p><Load q={q}>{(all) => { const list = swapsFor(item, all); return list.length ? <ul className="rows">{list.map((x) => <li key={x.id}><span><b>{x.name}</b><small>B {nf(x.p * x.grams / 100, 0)} · T {nf(x.f * x.grams / 100, 0)} · W {nf(x.c * x.grams / 100, 0)} g</small></span><b className="num amount">{nf(x.grams, 0)} g<small>{pieces(x.name, x.grams)}</small></b></li>)}</ul> : <Empty title="Nie znamy dobrego zamiennika">Napisz do trenera, czym możesz to zastąpić.</Empty> }}</Load></Modal>
}
// Gdy każda wersja ma własną nazwę, widać nazwy; inaczej numery
const verName = (meals, vers, n) => new Set(vers.map((k) => fold(meals[k].name.trim()))).size === vers.length ? meals[vers[n]].name : `Wersja ${n + 1}`
export const DietView = ({ diet, meals, kind, setKind, week }) => { const [shop, setShop] = useState(false), [swap, setSwap] = useState(null), [chosen, choose] = useVersions(diet, meals, kind), list = mealsOn(diet.data, kind, chosen); return <div className="stack">
  <section className="panel"><div className="between"><h2>{diet.name}</h2><button className="btn small" onClick={() => setShop(true)}><Icon n="cart" size={18} /> Lista zakupów</button></div>{shop && <Shopping diet={diet} chosen={chosen} kind={kind} week={week} onClose={() => setShop(false)} />}{diet.data.rest && <KindPick kind={kind} onPick={setKind} />}<MacroBar sum={macros(list.flatMap((m) => m.items))} target={targetOn(diet.data, kind)} />{swap && <Swaps item={swap} onClose={() => setSwap(null)} />}{diet.data.note && <p className="quote">{diet.data.note}</p>}</section>
  {list.map(({ k, vers, ...m }) => <section className="panel" key={vers?.[0] ?? k}>{vers && <div className="seg vers" role="group" aria-label={`Wersje: ${diet.data.meals[vers[0]].name}`}>{vers.map((x, n) => <button key={x} type="button" aria-pressed={x === k} onClick={() => choose(x, vers)}>{verName(diet.data.meals, vers, n)}</button>)}</div>}<div className="between"><label className="mealhead"><MealCheck diet={diet} meals={meals} k={k} kind={kind} /><h3>{m.at && <time className="num">{m.at}</time>}{m.name}</h3></label><span className="muted">{nf(macros(m.items).kcal, 0)} kcal</span></div>
    <ul className="ingredients">{m.items.map((i, j) => <li key={j}><button type="button" className="ing" title="Pokaż zamienniki" onClick={() => setSwap(i)}><span>{i.name}</span><Icon n="swap" size={15} /></button><b className="amount">{nf(i.grams)} g<small>{pieces(i.name, i.grams)}</small></b></li>)}</ul>{m.recipe && <p className="muted pre">{m.recipe}</p>}</section>)}
  {diet.data.supps?.length > 0 && <section className="panel"><h2>Suplementy</h2><ul className="rows">{diet.data.supps.map((x, i) => <li key={i}><span><b>{x.name}</b>{x.when && <small>{x.when}</small>}</span><span className="num">{x.dose}</span></li>)}</ul></section>}</div> }

const dl = (path, label, cls = 'btn') => !import.meta.env.VITE_PREVIEW && <a className={cls} href={'/api' + path} download>{label}</a>
export { dl as DownloadLink }

const HOWTO = 'W Safari dotknij Udostępnij, potem „Do ekranu początkowego”. Otwórz Morfozę z nowej ikony i włącz powiadomienia tutaj.'
const WHY = 'Własna ikona, pełny ekran bez paska przeglądarki i działanie bez zasięgu.'
const STEPS = ['Otwórz Morfozę w Safari.', 'Dotknij Udostępnij, czyli kwadratu ze strzałką w górę.', 'Wybierz „Do ekranu początkowego”, potem „Dodaj”.', 'Otwieraj Morfozę z nowej ikony i zaloguj się w niej.']
const useInstall = () => useSyncExternalStore(watchInstall, () => import.meta.env.VITE_PREVIEW ? '' : installWay())
const Steps = ({ onClose }) => <Modal title="Morfoza na iPhonie" onClose={onClose}><ol className="steps">{STEPS.map((x) => <li key={x}>{x}</li>)}</ol><p className="muted">Bez App Store i bez opłat. Od tej chwili Morfoza działa jak każda inna aplikacja.</p></Modal>
function InstallBtn({ way, small }) {
  const [how, setHow] = useState(false)
  return <><button className={small ? 'btn small' : 'btn primary'} onClick={() => way === 'ios' ? setHow(true) : install().catch(() => {})}>{small ? (way === 'ios' ? 'Pokaż jak' : 'Zainstaluj') : <><Icon n="plus" size={18} /> {way === 'ios' ? 'Pokaż, jak zainstalować' : 'Zainstaluj aplikację'}</>}</button>{how && <Steps onClose={() => setHow(false)} />}</>
}
const InstallPanel = () => { const way = useInstall(); return way && <section className="panel"><h2>Aplikacja na telefon</h2><p className="muted">{WHY}</p><div className="actions start gap"><InstallBtn way={way} /></div></section> }
function usePush(user) {
  const [state, set] = useState(null), [run, busy] = useAction()
  const check = () => pushState().then(set, () => set('none'))
  useEffect(() => { if (user.push) check() }, [])
  const go = (fn, ok) => run(async () => { try { await fn() } finally { await check() } }, ok)
  return { state: user.push ? state : 'none', busy, on: () => go(() => pushOn(user.push), 'Powiadomienia włączone'), off: () => go(pushOff, 'Powiadomienia wyłączone'), test: () => go(() => post('/push/test'), 'Wysłano') }
}
const seen = (id) => `morfoza-powiadomienia-${id}`
// Zachęta na ekranie startowym; po zamknięciu nie wraca
// Najpierw instalacja, potem powiadomienia: na iPhonie działają one dopiero w zainstalowanej aplikacji
export function PushNotice({ user }) {
  const way = useInstall(), key = 'morfoza-instalacja', [no, setNo] = useState(() => !!store.get(key))
  if (!way || no || !matchMedia('(pointer: coarse)').matches) return <PushAsk user={user} />
  return <section className="notice push" aria-label="Instalacja"><Icon n="plus" /><span><b>Zainstaluj Morfozę na telefonie</b><small>{WHY}</small></span><InstallBtn way={way} small /><IconBtn n="x" label="Nie pokazuj więcej" onClick={() => { store.set(key, 1); setNo(true) }} /></section>
}
function PushAsk({ user }) {
  const p = usePush(user), [hidden, setHidden] = useState(() => { try { return !!localStorage.getItem(seen(user.id)) } catch { return false } })
  if (hidden || p.state !== 'off') return null // iPhone przed instalacją dostaje zamiast tego zachętę do instalacji
  return <section className="notice push" aria-label="Powiadomienia"><Icon n="bell" /><span><b>Włącz powiadomienia</b><small>{user.role === 'trainer' ? 'Dowiesz się od razu o wiadomości i raporcie od podopiecznego.' : 'Dowiesz się o odpowiedzi trenera, nowym planie i końcu przerwy przy zgaszonym ekranie.'}</small></span>
    <button className="btn small" disabled={p.busy} onClick={p.on}>Włącz</button><IconBtn n="x" label="Nie pokazuj więcej" onClick={() => { try { localStorage.setItem(seen(user.id), 1) } catch { /* zniknie do odświeżenia */ } setHidden(true) }} /></section>
}
const PUSH_KINDS = { trainer: { chat: 'Wiadomości', report: 'Raporty i ankiety', event: 'Odpowiedzi na spotkania', day: 'Rano: kto wczoraj trenował' }, client: { chat: 'Wiadomości od trenera', plan: 'Nowy plan lub dieta', train: 'Trening w dniu z planu', report: 'Termin raportu i odpowiedź trenera', event: 'Spotkania', pay: 'Płatności', guide: 'Materiały', task: 'Zadania i nawyki' } }
function PushPanel({ user, setUser }) {
  const p = usePush(user), [run, busy] = useAction()
  const pick = (k, on) => run(async () => { const muted = await put('/push/kinds', { muted: on ? user.muted.filter((x) => x !== k) : [...user.muted, k] }); setUser({ ...user, muted }) })
  if (!user.push || !p.state) return null
  return <section className="panel"><h2>Powiadomienia</h2><p className="muted">{{
    on: 'Włączone na tym urządzeniu. Na ekranie blokady widać, od kogo jest wiadomość, ale nie jej treść.',
    off: user.role === 'trainer' ? 'Dostaniesz znać o nowej wiadomości i raporcie. Włącz je osobno na każdym urządzeniu.' : 'Dostaniesz znać o wiadomości od trenera, nowym planie, odpowiedzi na raport i terminie raportu.',
    denied: 'Zablokowane w ustawieniach. Zezwól Morfozie na powiadomienia w ustawieniach przeglądarki lub telefonu, a potem odśwież stronę.',
    ios: HOWTO, none: 'Ta przeglądarka nie obsługuje powiadomień.' }[p.state]}</p>
    {['on', 'off'].includes(p.state) && <div className="actions start gap">{p.state === 'off' ? <button className="btn primary" disabled={p.busy} onClick={p.on}><Icon n="bell" size={18} /> Włącz powiadomienia</button> : <><button className="btn" disabled={p.busy} onClick={p.test}>Wyślij próbne</button><button className="btn" disabled={p.busy} onClick={p.off}>Wyłącz</button></>}</div>}
    {p.state === 'on' && user.muted && <fieldset className="kinds"><legend>O czym powiadamiać</legend>{Object.entries(PUSH_KINDS[user.role]).map(([k, l]) => <label className="check" key={k}><input type="checkbox" checked={!user.muted.includes(k)} disabled={busy} onChange={(e) => pick(k, e.target.checked)} /><span>{l}</span></label>)}<p className="muted">Wybór obowiązuje na wszystkich Twoich urządzeniach.</p></fieldset>}</section>
}
function TextPanel() {
  const [at, setAt] = useState(textSize), pick = (k) => { store.set('morfoza-tekst', k || null); showText(k); setAt(k) }
  const [look, setLook] = useState(themeAt), wear = (k) => { store.set('morfoza-wyglad', k || null); showTheme(k); setLook(k) }
  return <section className="panel"><h2>Wygląd</h2><p className="muted">Dotyczy tylko tego urządzenia.</p><div className="seg looks" role="group" aria-label="Kolory">{[['', 'Jak telefon'], ['light', 'Jasny'], ['dark', 'Ciemny']].map(([k, l]) => <button key={k} type="button" aria-pressed={look === k} onClick={() => wear(k)}>{l}</button>)}</div><h3>Wielkość tekstu</h3><div className="seg" role="group" aria-label="Wielkość tekstu">{[['', 'Zwykły'], ['l', 'Większy'], ['xl', 'Duży']].map(([k, l]) => <button key={k} type="button" aria-pressed={at === k} onClick={() => pick(k)}>{l}</button>)}</div></section>
}
// Uwagi o samej aplikacji trafiają do jej właściciela, a nie do trenera
function Feedback() {
  const [open, setOpen] = useState(false), [run, busy] = useAction()
  const send = async (e) => { const b = formData(e); if (await run(() => post('/feedback', b), 'Dziękujemy, uwaga wysłana')) setOpen(false) }
  return <section className="panel"><h2>Uwagi o aplikacji</h2><p className="muted">Coś nie działa albo czegoś brakuje? Napisz, co poprawić.</p><div className="actions start gap"><button type="button" className="btn" onClick={() => setOpen(true)}>Wyślij uwagę</button></div>
    {open && <Modal title="Uwaga o aplikacji" onClose={() => setOpen(false)}><form className="form" onSubmit={send}><Field textarea rows={5} label="Co poprawić?" name="text" required maxLength={2000} hint="Napisz, na którym ekranie i co się stało." /><p className="muted">Zobaczy ją osoba prowadząca aplikację, razem z Twoim imieniem i nazwiskiem oraz typem telefonu.</p><div className="actions"><button className="btn primary" disabled={busy}>Wyślij</button></div></form></Modal>}</section>
}
// Zdjęcia posiłków z jednego dnia; onDelete tylko u podopiecznego
export function Dishes({ list, onDelete }) {
  const all = list.map((x) => ({ id: x.id, label: iso(new Date(x.at)) === x.date ? `Posiłek, ${dTime(x.at)}` : 'Posiłek' }))
  return list.length > 0 && <ul className="dishes">{all.map((x) => <li key={x.id}><Photo id={x.id} label={x.label} list={all} loading="lazy" /><small>{x.label.split(', ')[1] || ''}</small>{onDelete && <IconBtn n="x" label="Usuń zdjęcie" onClick={() => onDelete(x.id)} />}</li>)}</ul>
}
export function Account({ user, setUser, onLogout, children, page, foot }) {
  const [run, busy] = useAction(), [m, setM] = useState(null), toast = useToast(), trainer = user.role === 'trainer'
  const save = (e) => { const f = e.currentTarget, b = formData(e); run(async () => { setUser(await patch('/me', b)); if (f.newPassword) f.reset() }, 'Zapisano') }
  const secure = (fn) => (e) => { const b = formData(e); run(() => fn(b)) }
  return <><Head title="Konto" sub={user.trainer ? `${user.email} · trener: ${user.trainer}` : user.email}><button className="btn" onClick={onLogout}><Icon n="out" size={18} /> Wyloguj się</button></Head>{children}
    <div className="cards acc">
      <form className="panel form" onSubmit={save}><h2>Twoje dane</h2><FacePick user={user} setUser={setUser} /><Field label="Imię i nazwisko" name="name" defaultValue={user.name} required maxLength={80} /><div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form>
      <form className="panel form" onSubmit={save}><h2>Zmiana hasła</h2><input type="hidden" name="name" value={user.name} /><Field label="Obecne hasło" name="password" type="password" autoComplete="current-password" required /><Field label="Nowe hasło" name="newPassword" type="password" autoComplete="new-password" minLength={8} required hint="Co najmniej 8 znaków. Zmiana wyloguje inne urządzenia." /><div className="actions"><button className="btn primary" disabled={busy}>Zmień hasło</button></div></form>
      {page}<CalendarPanel user={user} setUser={setUser} /><TextPanel /><InstallPanel /><PushPanel user={user} setUser={setUser} />
      {trainer && <section className="panel"><h2>Kod odzyskiwania</h2><p className="muted">{user.recovery ? 'Kod jest ustawiony. Nowy unieważni poprzedni.' : 'Bez tego kodu nie odzyskasz konta, jeśli zapomnisz hasła.'}</p><div className="actions start gap"><button className={'btn' + (user.recovery ? '' : ' primary')} onClick={() => setM('code')}>{user.recovery ? 'Utwórz nowy kod' : 'Utwórz kod'}</button></div></section>}
      {trainer && <Questions />}
      {trainer && <PrivacyText />}
      <section className="panel"><h2>Urządzenia i dane</h2><p className="muted">{trainer ? 'Dane podopiecznego pobierzesz z jego profilu, w oknie „Edytuj dane”.' : 'Kopia zawiera plany, treningi, raporty i wiadomości, bez zdjęć.'}</p>
        <div className="actions start gap"><button className="btn" disabled={busy} onClick={() => run(async () => { const { count } = await post('/me/logout-others'); toast(count ? 'Wylogowano inne urządzenia' : 'Nie ma innych zalogowanych urządzeń') })}>Wyloguj inne urządzenia</button>{!trainer && dl('/my/export', 'Pobierz moje dane')}<button className="btn danger" onClick={() => setM('del')}>Usuń konto</button></div><Legal /></section>
      {foot}{!user.owner && <Feedback />}
    </div>
    {m === 'code' && <Modal title="Kod odzyskiwania" onClose={() => setM(null)}><form className="form" onSubmit={secure(async (b) => { const r = await post('/me/recovery', b); setUser({ ...user, recovery: true }); setM(r) })}><Field label="Potwierdź hasłem" name="password" type="password" autoComplete="current-password" required /><div className="actions"><button className="btn primary" disabled={busy}>Pokaż kod</button></div></form></Modal>}
    {m?.code && <Modal title="Zapisz ten kod" onClose={() => setM(null)}><p className="code num">{m.code}</p><p>Zobaczysz go tylko teraz. Trzymaj go poza telefonem, na przykład w menedżerze haseł. Działa jeden raz.</p><div className="actions"><button className="btn" onClick={() => run(() => navigator.clipboard.writeText(m.code), 'Skopiowano kod')}>Kopiuj</button><button className="btn primary" onClick={() => setM(null)}>Kod zapisany</button></div></Modal>}
    {m === 'del' && <Modal title={trainer ? 'Usunąć konto trenera?' : 'Usunąć konto?'} onClose={() => setM(null)}><p>{trainer ? 'Znikną wszyscy podopieczni, ich treningi, raporty, zdjęcia i wiadomości. Tego nie da się cofnąć.' : 'Znikną Twoje plany, treningi, dieta, raporty, pomiary, zdjęcia i wiadomości. Tego nie da się cofnąć.'}</p>{!trainer && <p className="muted">Trener dowie się, że konto zniknęło. Zostaną mu tylko Twoje imię i nazwisko oraz lista opłaconych płatności, bo wymagają tego przepisy podatkowe.</p>}<form className="form" onSubmit={secure(async (b) => { await api('DELETE', '/me', b); setUser(null) })}><Field label="Potwierdź hasłem" name="password" type="password" autoComplete="current-password" required /><div className="actions"><button type="button" className="btn" onClick={() => setM(null)}>Anuluj</button><button className="btn danger" disabled={busy}>Usuń konto na stałe</button></div></form></Modal>}</>
}
// Spotkania i treningi w kalendarzu telefonu: tajny adres, który kalendarz odświeża sam
function CalendarPanel({ user, setUser }) {
  const [run, busy] = useAction(), ask = useAsk(), trainer = user.role === 'trainer', url = user.feed && `${location.host}/cal/${user.feed}.ics`, apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent), { hash } = useLocation(), box = useRef()
  useEffect(() => { if (hash === '#kalendarz') box.current?.scrollIntoView({ block: 'start' }) }, [hash])
  const turn = (on, ok) => run(async () => setUser({ ...user, feed: (await put('/me/calendar', { on })).feed }), ok)
  if (import.meta.env.VITE_PREVIEW) return null
  return <section className="panel" id="kalendarz" ref={box}><h2>Kalendarz w telefonie</h2><p className="muted">{trainer ? 'Spotkania z podopiecznymi' : 'Spotkania i treningi z planu'} w Kalendarzu Google albo Apple, obok innych zajęć. Trafiają tam tylko nazwy i godziny{trainer && ', razem z imieniem i nazwiskiem podopiecznego'}.</p>
    {!url ? <div className="actions start"><button type="button" className="btn" disabled={busy} onClick={() => turn(true, 'Kalendarz włączony')}><Icon n="cal" size={18} /> Włącz</button></div>
      : <>{apple ? <div className="actions start"><a className="btn primary" href={`webcal://${url}`}><Icon n="cal" size={18} /> Dodaj do Kalendarza Apple</a></div> : <p>Skopiuj adres, otwórz Kalendarz Google w przeglądarce, najlepiej na komputerze, i wybierz „Inne kalendarze”, „Z adresu URL”. Potem zobaczysz go też w telefonie.</p>}
        <div className="actions start gap"><button type="button" className={'btn' + (apple ? '' : ' primary')} onClick={() => run(() => navigator.clipboard.writeText(`https://${url}`), 'Skopiowano adres')}><Icon n="copy" size={18} /> Kopiuj adres</button><button type="button" className="btn" disabled={busy} onClick={async () => { if (await ask('Obecny adres przestanie działać i trzeba będzie dodać kalendarz od nowa.', 'Nowy adres')) turn(true, 'Nowy adres gotowy') }}>Nowy adres</button><button type="button" className="btn" disabled={busy} onClick={() => turn(false, 'Kalendarz wyłączony')}>Wyłącz</button></div>
        <p className="muted">Kto zna ten adres, widzi kalendarz, więc nikomu go nie wysyłaj. Zmiany pojawiają się z opóźnieniem, czasem nawet po dobie.</p></>}</section>
}
function FacePick({ user, setUser }) {
  const [run, busy] = useAction()
  const pick = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) run(async () => setUser({ ...user, ...await put('/me/photo', { photo: await toFace(f) }) }), 'Zapisano zdjęcie') }
  return <div className="facepick"><Avatar name={user.name} photo={user.photo} className="face" /><span><label className="btn small" aria-disabled={busy}><Icon n="image" size={16} /> {user.photo ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}<input type="file" accept="image/*" className="sr" aria-label="Zdjęcie profilowe" disabled={busy} onChange={pick} /></label>{user.photo && <button type="button" className="link" disabled={busy} onClick={() => run(async () => { await del('/me/photo'); setUser({ ...user, photo: undefined }) }, 'Usunięto zdjęcie')}>Usuń zdjęcie</button>}<small>{user.role === 'trainer' ? 'Widzą je Twoi podopieczni.' : 'Widzi je tylko Twój trener.'}</small></span></div>
}
function PrivacyText() {
  const q = useApi('/privacy'), [run, busy] = useAction(), save = (text, ok) => run(() => put('/privacy', { text }).then(q.reload), ok)
  return <form className="panel form" key={q.data?.text} onSubmit={(e) => save(formData(e).text, 'Zapisano')}><h2>Informacja o danych (RODO)</h2><p className="muted">Podopieczny czyta ją i wyraża zgodę, zanim założy konto. To wzór, nie porada prawna: uzupełnij go i pokaż prawnikowi.</p>
    <Field textarea rows={8} label="Treść" name="text" defaultValue={q.data?.text} disabled={!q.data} maxLength={20000} required /><div className="actions start gap">{q.data?.own && <button type="button" className="btn" disabled={busy} onClick={() => save('', 'Przywrócono wzór')}>Przywróć wzór</button>}<button className="btn primary" disabled={busy || !q.data}>Zapisz treść</button></div></form>
}
function Questions() {
  const q = useApi('/questions?kinds=1'), [list, setList] = useState(null), [run, busy] = useAction(), l = list || q.data || []
  return <form className="panel form" onSubmit={(e) => { e.preventDefault(); const questions = l.map((x) => ({ ...x, q: x.q.trim() })).filter((x, i, a) => x.q && a.findIndex((y) => y.q === x.q) === i); run(async () => { await put('/questions', { questions }); setList(questions) }, 'Zapisano pytania') }}><h2>Własne pytania w raporcie</h2><p className="muted">Podopieczni zobaczą je w każdym raporcie, obok pomiarów i ocen. Liczby i skala trafiają też na wykres w Postępach.</p>
    {l.map((x, i) => <div className="qrow" key={i}><span><input aria-label={`Pytanie ${i + 1}`} value={x.q} maxLength={200} placeholder="Na przykład: Jak trawienie?" onChange={(e) => setList(l.map((y, k) => k === i ? { ...y, q: e.target.value } : y))} /><select aria-label={`Rodzaj odpowiedzi ${i + 1}`} value={x.kind} onChange={(e) => setList(l.map((y, k) => k === i ? { ...y, kind: e.target.value } : y))}>{[['', 'Odpowiedź słowami'], ['scale', 'Skala od 1 do 5'], ['number', 'Liczba'], ['yes', 'Tak albo nie']].map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></span><IconBtn n="trash" label={`Usuń pytanie ${i + 1}`} onClick={() => setList(l.filter((_, k) => k !== i))} /></div>)}
    <div className="actions start"><button type="button" className="btn" disabled={!q.data || l.length >= 10} onClick={() => setList([...l, { q: '', kind: '' }])}><Icon n="plus" size={18} /> Dodaj pytanie</button><button className="btn primary" disabled={busy || !list}>Zapisz pytania</button></div></form>
}
