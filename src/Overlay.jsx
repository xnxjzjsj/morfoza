import { useEffect, useRef, useState } from 'react'
import { Modal } from './ui.jsx'
import { store } from './offline.js'

// Dwa zdjęcia tego samego ujęcia, jedno na drugim: suwak odsłania późniejsze. Zdjęcia robi się z różnej odległości,
// więc późniejsze można przybliżyć i przesunąć, żeby sylwetki się pokryły. Ustawienie zostaje w telefonie.
const KEY = 'morfoza-nakladka', MAX = 4, still = { z: 1, x: 0, y: 0 }
const fit = ({ z, x, y }) => ({ z: Math.min(MAX, Math.max(.5, z)), x: Math.min(100, Math.max(-100, x)), y: Math.min(100, Math.max(-100, y)) })
// Przybliżanie dwoma palcami trzyma w miejscu punkt między palcami; wszystko w procentach ramki, licząc od jej środka
export const pinch = (p, k, at, move = { x: 0, y: 0 }) => { const z = Math.min(MAX, Math.max(.5, p.z * k)), q = z / p.z; return fit({ z, x: at.x - (at.x - p.x) * q + move.x, y: at.y - (at.y - p.y) * q + move.y }) }

export function Overlay({ before, after, title, onClose }) {
  const id = `${before.id}-${after.id}`, box = useRef(), touches = useRef(new Map())
  const [pos, setPos] = useState(() => (store.get(KEY) || {})[id] || still), [cut, setCut] = useState(50), [fix, setFix] = useState(false), [shape, setShape] = useState(.75)
  useEffect(() => { const { [id]: _, ...rest } = store.get(KEY) || {}, changed = pos.z !== 1 || pos.x || pos.y; if (_ || changed) store.set(KEY, Object.fromEntries([...Object.entries(rest).slice(-29), ...(changed ? [[id, pos]] : [])])) }, [pos])
  const spot = (e) => { const r = box.current.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width - .5) * 100, y: ((e.clientY - r.top) / r.height - .5) * 100 } }
  const wipe = (e) => setCut(Math.round(Math.min(100, Math.max(0, spot(e).x + 50))))
  const down = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); touches.current.set(e.pointerId, spot(e)); if (!fix) wipe(e) }
  const move = (e) => {
    const t = touches.current, was = t.get(e.pointerId); if (!was) return
    const now = spot(e); if (!fix) return wipe(e)
    const other = [...t].find(([k]) => k !== e.pointerId)?.[1], far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) || 1, mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    t.set(e.pointerId, now)
    if (other) { const a = mid(was, other), b = mid(now, other); setPos((p) => pinch(p, far(now, other) / far(was, other), a, { x: b.x - a.x, y: b.y - a.y })) } else setPos((p) => fit({ ...p, x: p.x + now.x - was.x, y: p.y + now.y - was.y }))
  }
  const up = (e) => touches.current.delete(e.pointerId)
  const slide = (k, l, min, max, step, say) => <label className="field slider"><span>{l} <small className="muted num">{say(pos[k])}</small></span><input type="range" min={min} max={max} step={step} value={pos[k]} aria-valuetext={say(pos[k])} onChange={(e) => { const v = Number(e.target.value); setPos((p) => fit({ ...p, [k]: v })) }} /></label>
  const pct = (v) => `${Math.round(v)}%`
  return <Modal title={title} onClose={onClose}>
    <div className={'lay' + (fix ? ' fix' : '')} ref={box} style={{ '--r': shape }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <img src={`/api/photos/${before.id}`} alt={before.label} draggable="false" onLoad={(e) => { const i = e.currentTarget; setShape(i.naturalWidth / i.naturalHeight || .75) }} />
      <div className="layer" style={fix ? undefined : { clipPath: `inset(0 0 0 ${cut}%)` }}><img src={`/api/photos/${after.id}`} alt={after.label} draggable="false" style={{ transform: `translate(${pos.x}%, ${pos.y}%) scale(${pos.z})` }} /></div>
      {!fix && <><i className="cut" style={{ left: `${cut}%` }} /><b className="tag l">{before.day}</b><b className="tag r">{after.day}</b></>}
    </div>
    {fix ? <><p className="muted">Przesuwaj późniejsze zdjęcie palcem i przybliżaj dwoma palcami, aż sylwetki się pokryją.</p>
      {slide('z', 'Wielkość', .5, MAX, .01, (v) => pct(v * 100))}{slide('x', 'W bok', -100, 100, .5, pct)}{slide('y', 'W górę i w dół', -100, 100, .5, pct)}
      <div className="actions"><button type="button" className="btn" onClick={() => setPos(still)}>Od nowa</button><button type="button" className="btn primary" onClick={() => setFix(false)}>Gotowe</button></div></>
      : <><label className="field slider"><span className="sr">Ile widać wcześniejszego zdjęcia</span><input type="range" min="0" max="100" value={cut} onChange={(e) => setCut(Number(e.target.value))} /></label>
        <div className="actions"><button type="button" className="btn" onClick={() => setFix(true)}>Wyrównaj zdjęcia</button><button type="button" className="btn primary" onClick={onClose}>Zamknij</button></div></>}
  </Modal>
}
