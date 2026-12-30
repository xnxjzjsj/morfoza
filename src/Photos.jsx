import { useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { IconBtn } from './ui.jsx'

// Zdjęcie na cały ekran wewnątrz aplikacji: przesunięcie palcem lub strzałki zmieniają zdjęcie, dotknięcie powiększa.
// list: [{ id, label }]
export function Viewer({ list, start = 0, onClose }) {
  const [at, setAt] = useState(start), [zoom, setZoom] = useState(false), box = useRef(), ref = useRef(), from = useRef(null), x = list[at]
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  const go = (n) => { if (list[at + n]) { setZoom(false); setAt(at + n) } }
  const tap = (e) => {
    if (from.current === 'przesunięte') { from.current = null; return }
    const b = box.current, r = b.getBoundingClientRect(), px = (e.clientX - r.left + b.scrollLeft) / b.scrollWidth, py = (e.clientY - r.top + b.scrollTop) / b.scrollHeight
    flushSync(() => setZoom(!zoom)); if (!zoom) b.scrollTo(px * b.scrollWidth - r.width / 2, py * b.scrollHeight - r.height / 2)
  }
  const up = (e) => { const f = from.current; from.current = null; if (!f?.x || zoom) return; const dx = e.clientX - f.x; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - f.y)) { go(dx < 0 ? 1 : -1); if (e.pointerType === 'mouse') from.current = 'przesunięte' } }
  return createPortal(<dialog ref={ref} className="view" aria-label={x.label} onClose={(e) => { e.stopPropagation(); if (e.target === ref.current) onClose() }} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose() }} onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1) }}>
    <header><span aria-live="polite"><b>{x.label}</b>{list.length > 1 && <small className="num">{at + 1} z {list.length}</small>}</span><IconBtn n="x" label="Zamknij zdjęcie" onClick={onClose} /></header>
    <div className={'vbox' + (zoom ? ' in' : '')} ref={box} onPointerDown={(e) => { from.current = { x: e.clientX, y: e.clientY } }} onPointerUp={up} onClick={tap}><img key={x.id} src={`/api/photos/${x.id}`} alt={x.label} draggable="false" /></div>
    {list.length > 1 && <footer><IconBtn n="left" label="Poprzednie zdjęcie" disabled={!at} onClick={() => go(-1)} /><IconBtn n="right" label="Następne zdjęcie" disabled={at === list.length - 1} onClick={() => go(1)} /></footer>}
  </dialog>, document.body)
}
// Miniatura, która otwiera podgląd; bez list pokazuje tylko siebie
export function Photo({ id, label, list = [{ id, label }], ...p }) {
  const [open, setOpen] = useState(false)
  return <><button type="button" className="shot" aria-label={`Powiększ: ${label}`} onClick={() => setOpen(true)}><img src={`/api/photos/${id}`} alt={label} {...p} /></button>{open && <Viewer list={list} start={Math.max(0, list.findIndex((x) => x.id === id))} onClose={() => setOpen(false)} />}</>
}
