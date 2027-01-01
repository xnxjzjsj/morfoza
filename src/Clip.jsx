import { useEffect, useRef, useState } from 'react'
import { post } from './lib.js'
import { Icon, IconBtn, Modal, useAction } from './ui.jsx'

// Film z telefonu ma dziesiątki megabajtów, więc przed wysłaniem telefon nagrywa go drugi raz: mniejszy, bez dźwięku, do 30 s
const MAX = 30, SIDE = 854, TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']
export const canClip = !import.meta.env.VITE_PREVIEW && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream
const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Nie udało się odczytać filmu.')); r.readAsDataURL(blob) })
const soon = (el, name, ms = 15e3) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error('Telefon nie zdążył wczytać filmu. Spróbuj ponownie.')), ms)
  el.addEventListener(name, () => { clearTimeout(t); ok() }, { once: true })
})

// vid to odtwarzacz widoczny w oknie: telefony nie wczytują filmów, których nie ma na ekranie
async function shrink(vid, from, seconds, onStep, stopped) {
  onStep(0)
  // Dopiero odtwarzanie każe telefonowi wczytać obraz, a nie sam początek pliku
  if (vid.readyState < 2) { const ready = soon(vid, 'loadeddata'); vid.play().catch(() => {}); await ready }
  vid.pause()
  const at = soon(vid, 'seeked'); vid.currentTime = from; await at
  const k = Math.min(1, SIDE / Math.max(vid.videoWidth, vid.videoHeight)), even = (n) => Math.max(2, Math.round(n * k / 2) * 2)
  const canvas = Object.assign(document.createElement('canvas'), { width: even(vid.videoWidth), height: even(vid.videoHeight) }), g = canvas.getContext('2d')
  // Klatki podajemy sami, bo zajęty telefon potrafi je przy automatycznym nagrywaniu pogubić
  const own = 'CanvasCaptureMediaStreamTrack' in window && 'requestFrame' in CanvasCaptureMediaStreamTrack.prototype, stream = canvas.captureStream(own ? 0 : 24), track = stream.getVideoTracks()[0]
  const draw = () => { g.drawImage(vid, 0, 0, canvas.width, canvas.height); if (own) track.requestFrame() }
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)), mr = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: 1.1e6 }), parts = []
  mr.ondataavailable = (e) => e.data.size && parts.push(e.data)
  const done = new Promise((ok) => { mr.onstop = ok }), quit = () => { if (mr.state !== 'inactive') mr.stop() }
  let took = seconds
  try {
    mr.start(1000); await vid.play()
    await new Promise((ok, no) => {
      let last = -1, stuck = Date.now()
      const step = () => {
        const t = vid.currentTime - from
        if (stopped()) return no(new Error('przerwane'))
        if (t !== last) { last = t; stuck = Date.now() } else if (Date.now() - stuck > 8000) return no(new Error('Nie udało się przygotować filmu. Nie wygaszaj ekranu i spróbuj ponownie.'))
        draw(); onStep(Math.min(1, t / seconds))
        if (vid.ended || t >= seconds) { took = Math.min(seconds, t); return ok() }
        setTimeout(step, 1000 / 24)
      }
      step()
    })
    // Chwila na ostatnią klatkę
    await new Promise((ok) => setTimeout(ok, 250)); draw(); quit(); await done
  } finally { quit(); vid.pause(); stream.getTracks().forEach((t) => t.stop()) }
  const blob = new Blob(parts, { type: mr.mimeType || type || 'video/webm' })
  if (blob.size < 400) throw new Error('Nie udało się przygotować filmu. Spróbuj ponownie.')
  return { blob, seconds: Math.max(1, Math.round(took)) }
}

export function ClipDialog({ file, clientId, about = '', onSent, onClose }) {
  const [url, setUrl] = useState(null), [len, setLen] = useState(0), [from, setFrom] = useState(0), [text, setText] = useState(about), [step, setStep] = useState(null), [bad, setBad] = useState(false), [run, busy] = useAction(), vid = useRef(), off = useRef(false), ready = useRef(null)
  useEffect(() => { off.current = false; const u = URL.createObjectURL(file); setUrl(u); return () => { off.current = true; URL.revokeObjectURL(u) } }, [file])
  const cut = (v) => { setFrom(v); ready.current = null; if (vid.current) { vid.current.pause(); vid.current.currentTime = v } }
  const send = () => run(async () => {
    vid.current?.pause()
    // Po nieudanej wysyłce nie zmniejszamy filmu drugi raz
    const c = ready.current ||= await shrink(vid.current, from, Math.min(MAX, len - from), setStep, () => off.current).catch((e) => { setStep(null); throw e })
    setStep(1)
    try { await post(`/messages/${clientId}`, { text, video: await dataUrl(c.blob), seconds: c.seconds }, { timeout: 180e3 }) } finally { setStep(null) }
    onSent?.(); onClose()
  }, 'Film wysłany')
  return <Modal title="Film z techniką" onClose={onClose}>
    {bad ? <p className="err">Telefon nie potrafi odczytać tego filmu. Nagraj go aparatem jeszcze raz.</p> : url && <video ref={vid} className="clip-big" src={url} controls={!busy} playsInline muted preload="auto" onLoadedMetadata={(e) => setLen(Number.isFinite(e.target.duration) ? e.target.duration : MAX)} onError={() => setBad(true)} />}
    {len > MAX + 0.5 && <label className="field"><span>Wyślij 30 sekund od: {Math.floor(from / 60)}:{String(Math.floor(from % 60)).padStart(2, '0')}</span><input type="range" min="0" max={Math.floor(len - MAX)} step="1" value={from} disabled={busy} onChange={(e) => cut(Number(e.target.value))} /></label>}
    <label className="field"><span>Opis <small className="muted">opcjonalnie</small></span><input value={text} maxLength={500} disabled={busy} onChange={(e) => setText(e.target.value)} /></label>
    {step !== null && <div className="meter" role="progressbar" aria-label="Przygotowanie filmu" aria-valuenow={Math.round(step * 100)} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${step * 100}%` }} /></div>}
    <p className="muted">{step === null ? 'Film pójdzie bez dźwięku i zmniejszony, więc szybciej się wyśle.' : step < 1 ? 'Przygotowuję film. Nie wygaszaj ekranu.' : 'Wysyłam…'}</p>
    <div className="actions"><button type="button" className="btn" onClick={onClose}>Anuluj</button><button type="button" className="btn primary" disabled={busy || bad || !len} onClick={send}>Wyślij film</button></div></Modal>
}

// Film w rozmowie pobiera się dopiero po dotknięciu; z pamięci, bo iPhone nie odtworzy pliku bez pobierania kawałkami.
// Pod filmem: zwolnienie, krok o klatkę i komentarz do tej chwili. seek: { at } po dotknięciu czasu w wiadomości.
const FRAME = 1 / 30
export function Clip({ id, seconds, onMark, seek }) {
  const [url, setUrl] = useState(null), [run, busy] = useAction(), vid = useRef(), [rate, setRate] = useState(1)
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const open = () => run(async () => { const r = await fetch(`/api/photos/${id}`).catch(() => null); if (!r?.ok) throw new Error('Nie udało się pobrać filmu. Spróbuj ponownie.'); setUrl(URL.createObjectURL(await r.blob())) })
  const hold = (at) => { const v = vid.current; if (!v) return; v.pause(); v.currentTime = Math.max(0, Math.min(Number.isFinite(v.duration) ? v.duration - .01 : seconds, at)) }
  useEffect(() => { if (!seek) return; if (!url) open(); else { hold(seek.at); vid.current.scrollIntoView({ block: 'center', behavior: 'smooth' }) } }, [seek])
  const speed = (x) => { setRate(x); if (vid.current) { vid.current.defaultPlaybackRate = vid.current.playbackRate = x; vid.current.play().catch(() => {}) } }
  if (!url) return <button type="button" className="clip-in off" disabled={busy} aria-label={`Odtwórz film, ${seconds} s`} onClick={open}><Icon n="play" size={30} /><small className="num">{busy ? 'Pobieram…' : `Film, ${seconds} s`}</small></button>
  return <div className="clipbox"><video ref={vid} className="clip-in" src={url} controls autoPlay={!seek} loop muted playsInline aria-label="Film z techniką" onLoadedMetadata={() => seek && hold(seek.at)} />
    <div className="cliptools"><div className="seg" role="group" aria-label="Szybkość">{[[1, '1×'], [.5, '½×'], [.25, '¼×']].map(([x, l]) => <button type="button" key={x} aria-pressed={rate === x} aria-label={`Szybkość ${l}`} onClick={() => speed(x)}>{l}</button>)}</div>
      <IconBtn n="left" label="Klatka wstecz" onClick={() => hold(vid.current.currentTime - FRAME)} /><IconBtn n="right" label="Klatka dalej" onClick={() => hold(vid.current.currentTime + FRAME)} /></div>
    {onMark && <button type="button" className="btn small" onClick={() => { vid.current.pause(); onMark(vid.current.currentTime) }}><Icon n="pin" size={16} /> Skomentuj tę chwilę</button>}</div>
}
