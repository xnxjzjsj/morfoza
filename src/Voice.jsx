import { useEffect, useRef, useState } from 'react'
import { Icon, IconBtn, useToast } from './ui.jsx'

// Wiadomości głosowe: nagrywanie w czacie i odtwarzanie. MP4 najpierw, bo odtworzy je każdy telefon, także starszy iPhone.
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'], MAX = 120
export const canRecord = !import.meta.env.VITE_PREVIEW && !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
const pickType = () => TYPES.find((t) => MediaRecorder.isTypeSupported?.(t))
const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Nie udało się odczytać nagrania.')); r.readAsDataURL(blob) })

export function useRecorder() {
  const [at, setAt] = useState(null), [now, setNow] = useState(0), rec = useRef(null), toast = useToast() // at: czas startu, 0 = prosimy o mikrofon
  const free = () => { rec.current?.stream.getTracks().forEach((t) => t.stop()); rec.current = null }
  useEffect(() => () => { const r = rec.current; if (r) { r.done = null; if (r.mr.state !== 'inactive') r.mr.stop(); free() } }, [])
  useEffect(() => { if (!at) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [at])
  const seconds = at ? Math.max(0, Math.min(MAX, Math.floor((now - at) / 1000))) : 0
  async function start() {
    setAt(0)
    let stream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch (e) {
      setAt(null); toast(e.name === 'NotAllowedError' ? 'Zezwól na mikrofon w ustawieniach telefonu lub przeglądarki.' : 'Nie znaleziono mikrofonu.', true); return
    }
    const type = pickType(), mr = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32e3 }), parts = [], r = { mr, stream, done: null }
    mr.ondataavailable = (e) => e.data.size && parts.push(e.data)
    mr.onstop = () => { r.blob = new Blob(parts, { type: mr.mimeType || type || 'audio/webm' }); r.end ||= Date.now(); stream.getTracks().forEach((t) => t.stop()); r.done?.() }
    rec.current = r; mr.start(1000); r.at = Date.now(); setNow(r.at); setAt(r.at)
    // Limit długości: nagranie samo się kończy i czeka na wysłanie
    setTimeout(() => { if (mr.state !== 'inactive') mr.stop() }, MAX * 1000)
  }
  const cancel = () => { const r = rec.current; if (r) { r.done = null; if (r.mr.state !== 'inactive') r.mr.stop() } free(); setAt(null) }
  // Nagranie gotowe do wysłania; zostaje w pamięci, dopóki wysyłka się nie uda
  async function finish() {
    const r = rec.current
    if (!r.blob) await new Promise((ok) => { r.done = ok; if (r.mr.state !== 'inactive') r.mr.stop() })
    if (r.blob.size < 200 || r.end - r.at < 700) { cancel(); throw new Error('Nagranie jest za krótkie.') }
    return { audio: await dataUrl(r.blob), seconds: Math.max(1, Math.min(MAX, Math.round((r.end - r.at) / 1000))) }
  }
  return { on: at !== null, ready: !!at, seconds, full: seconds >= MAX, start, cancel, finish }
}
export const RecordRow = ({ rec, busy, onSend }) => <div className="recrow" role="group" aria-label="Nagrywanie">
  <IconBtn n="trash" label="Odrzuć nagranie" disabled={busy} onClick={rec.cancel} /><span role="status">{!rec.ready ? 'Czekam na mikrofon' : rec.full ? 'Koniec limitu 2 minut' : 'Nagrywam'}</span>{rec.ready && <b className="num"><i className={rec.full ? '' : 'live'} />{mmss(rec.seconds)}</b>}
  <button type="button" className="btn primary" disabled={busy || !rec.ready} aria-label="Wyślij nagranie" onClick={onSend}><Icon n="send" /></button></div>

let playing = null // tylko jedno nagranie gra naraz
const RATES = [1, 1.5, 2]
export function VoiceNote({ id, seconds }) {
  const a = useRef(null), [on, setOn] = useState(false), [pos, setPos] = useState(0), [rate, setRate] = useState(1), [wait, setWait] = useState(false), toast = useToast()
  useEffect(() => () => { if (a.current) { a.current.pause(); URL.revokeObjectURL(a.current.src) } }, [])
  const load = async () => {
    if (a.current) return a.current
    const r = await fetch(`/api/photos/${id}`)
    if (!r.ok) throw new Error('Nie udało się pobrać nagrania. Spróbuj ponownie.')
    const x = new Audio(URL.createObjectURL(await r.blob()))
    x.ontimeupdate = () => setPos(x.currentTime); x.onpause = () => setOn(false); x.onplay = () => setOn(true); x.onended = () => { setPos(0); x.currentTime = 0 }
    return a.current = x
  }
  const toggle = async () => {
    if (on) return a.current.pause()
    setWait(true)
    try { const x = await load(); if (playing !== x) playing?.pause(); playing = x; x.playbackRate = rate; await x.play() } catch (e) {
      if (e.name === 'NotSupportedError') toast('Ten telefon nie odtworzy tego nagrania.', true)
      else if (e.name === 'NotAllowedError') toast('Nagranie gotowe. Dotknij jeszcze raz, żeby posłuchać.')
      else if (e.name !== 'AbortError') toast(e instanceof TypeError ? 'Brak połączenia. Spróbuj ponownie.' : e.message, true)
    } finally { setWait(false) }
  }
  const seek = async (v) => { try { const x = await load(); x.currentTime = v; setPos(v) } catch { /* bez sieci pasek zostaje na miejscu */ } }
  const faster = () => { const r = RATES[(RATES.indexOf(rate) + 1) % 3]; setRate(r); if (a.current) a.current.playbackRate = r }
  return <div className="voice"><button type="button" className="vplay" aria-label={on ? 'Zatrzymaj nagranie' : `Odtwórz nagranie, ${mmss(seconds)}`} disabled={wait} onClick={toggle}><Icon n={on ? 'pause' : 'play'} size={20} /></button>
    <input type="range" min="0" max={seconds} step="0.1" value={Math.min(pos, seconds)} aria-label="Miejsce w nagraniu" aria-valuetext={`${mmss(Math.floor(pos))} z ${mmss(seconds)}`} style={{ '--at': `${Math.min(100, pos / seconds * 100)}%` }} onChange={(e) => seek(Number(e.target.value))} />
    <span className="num">{mmss(on || pos ? Math.floor(pos) : seconds)}</span><button type="button" className="vrate num" aria-label={`Szybkość ${String(rate).replace('.', ',')}`} onClick={faster}>{String(rate).replace('.', ',')}×</button></div>
}
