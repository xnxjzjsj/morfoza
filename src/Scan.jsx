import { useEffect, useRef, useState } from 'react'
import { readImage, validCode } from './barcode.js'
import { get } from './lib.js'
import { Field, Icon, useToast } from './ui.jsx'

export const canScan = !import.meta.env.VITE_PREVIEW
// Podgląd z aparatu, który sam odczytuje kod; obraz nie opuszcza telefonu. Bez aparatu zostają cyfry spod kodu.
// Kod → produkt. Gdy go nie znamy albo brakuje wartości, onLabel dostaje to, co wiadomo, a resztę człowiek przepisze z etykiety.
export function useCode(onFound, onLabel) {
  const [busy, setBusy] = useState(false), toast = useToast()
  return [busy, async (code) => {
    setBusy(true)
    try { const x = await get(`/codes/${code}`); (x.partial ? onLabel : onFound)({ ...x, code }) } catch (e) { toast(e.status ? e.message : 'Brak internetu. Przepisz wartości z etykiety.', e.status !== 404); onLabel({ code }) } finally { setBusy(false) }
  }]
}
export const Source = () => <small className="muted">Dane: <a href="https://pl.openfoodfacts.org" target="_blank" rel="noreferrer noopener">Open Food Facts</a>, licencja ODbL. Wpisują je ludzie, więc zerknij na opakowanie.</small>
export function Scan({ onCode, busy }) {
  const video = useRef(null), done = useRef(onCode), [state, setState] = useState(navigator.mediaDevices?.getUserMedia ? 'wait' : 'none'), [text, setText] = useState(''), [bad, setBad] = useState(false)
  useEffect(() => { done.current = onCode })
  useEffect(() => {
    if (busy || !navigator.mediaDevices?.getUserMedia) return
    let stream, timer, off = false, asked = false
    const hit = (code) => { if (off || !validCode(code)) return; off = true; navigator.vibrate?.(60); done.current(code) }
    const native = (() => { try { return window.BarcodeDetector ? new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] }) : null } catch { return null } })(), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })
    const look = () => {
      if (off) return
      const v = video.current, w = v?.videoWidth, h = v?.videoHeight
      if (w && h && !document.hidden) {
        // Tylko środek kadru, tam gdzie ramka
        const cw = Math.round(w * .92), ch = Math.round(h * .6), k = Math.min(1, 1280 / Math.max(cw, ch)); canvas.width = Math.round(cw * k); canvas.height = Math.round(ch * k)
        ctx.drawImage(v, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height)
        const code = readImage(ctx.getImageData(0, 0, canvas.width, canvas.height))
        if (code) return hit(code)
        // Wbudowany czytnik działa obok, bo w niektórych przeglądarkach nigdy nie odpowiada
        if (native && !asked) { asked = true; native.detect(canvas).then((l) => { asked = false; for (const x of l) hit(x.rawValue) }).catch(() => {}) }
      }
      timer = setTimeout(look, 120)
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }).then(async (s) => {
      stream = s; if (off) return s.getTracks().forEach((t) => t.stop())
      video.current.srcObject = s; setState('on')
      await video.current.play().catch(() => {}); look()
    }).catch((e) => { if (!off) setState(e.name === 'NotAllowedError' ? 'denied' : 'none') })
    return () => { off = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [busy])
  return <>
    {(state === 'wait' || state === 'on') && <div className="scan dark"><video ref={video} muted playsInline aria-label="Obraz z aparatu" /><i aria-hidden="true" /><p role="status">{busy ? 'Szukam produktu…' : state === 'on' ? 'Ustaw kod kreskowy w ramce' : 'Uruchamiam aparat…'}</p></div>}
    {state === 'denied' && <p className="notice plain"><Icon n="alert" /><span>Aparat jest zablokowany. Zezwól na niego w ustawieniach telefonu albo wpisz cyfry spod kodu.</span></p>}
    {state === 'none' && <p className="notice plain"><Icon n="alert" /><span>Nie znaleziono aparatu. Wpisz cyfry spod kodu.</span></p>}
    <form className="form" onSubmit={(e) => { e.preventDefault(); const c = text.replace(/\D/g, ''); setBad(!validCode(c)); if (validCode(c)) onCode(c) }}><Field label="Cyfry spod kodu" inputMode="numeric" autoComplete="off" maxLength={20} value={text} onChange={(e) => { setText(e.target.value); setBad(false) }} aria-invalid={bad || undefined} />{bad && <p className="error" role="alert">Te cyfry nie tworzą poprawnego kodu. Sprawdź, czy żadnej nie brakuje.</p>}<div className="actions"><button className="btn" disabled={busy || !text.trim()}>Szukaj</button></div></form>
  </>
}
