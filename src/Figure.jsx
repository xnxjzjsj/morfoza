import { useEffect, useRef, useState } from 'react'
import { MUSCLES_OF } from './figures/muscles.js'
import { worksOf, ZONES } from './figures/works.js'
import { Modal } from './ui.jsx'

const ORDER = Object.keys(MUSCLES_OF), MINI = Object.values(import.meta.glob('./figures/mini/*.webp', { eager: true, query: '?url', import: 'default' }))
export const FIGURES = [...ORDER].sort((a, b) => a.localeCompare(b, 'pl'))
// Która animacja pasuje do ćwiczenia: wskazana przez trenera, a bez niej ta o tej samej nazwie
export const figureOf = (x) => [x?.figure, x?.name].find((n) => n && Object.hasOwn(MUSCLES_OF, n))
// Gotowe miniatury: po 12 na obrazek, 4 w rzędzie, w kolejności z listy ćwiczeń
const mini = (name) => { const i = ORDER.indexOf(name), k = i % 12; return { backgroundImage: `url("${MINI[Math.floor(i / 12)]}")`, backgroundPosition: `${k % 4 * 100 / 3}% ${Math.floor(k / 4) * 50}%` } }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
// Ostrość obrazu: gdy telefon nie nadąża, rysujemy w mniejszej i rzadziej; wspólna dla wszystkich animacji, żeby nie zaczynać od nowa
const SHARP = [2.5, 1.5, 1, 0.7]; let level = 0
const CUE = { effort: 'Wysiłek: wydech', back: 'Powrót: wdech' }

// Rusza się tylko, gdy ją widać (co najmniej w dwóch trzecich); dotknięcie zatrzymuje i wznawia, a przesunięcie palcem w bok obraca postać.
// Przy ograniczonym ruchu w telefonie startuje dopiero po dotknięciu. Bez karty graficznej zostaje sam obrazek.
export function Figure({ x, cue, slow }) {
  const name = figureOf(x), muscle = x?.muscle, box = useRef(), cv = useRef(), say = useRef(), at = useRef(0), turn = useRef(0), rate = useRef(1), paint = useRef(() => {}), drag = useRef(null)
  const [on, setOn] = useState(() => !calm()), [scene, setScene] = useState(null), [flat, setFlat] = useState(false)
  rate.current = slow ? 0.4 : 1
  useEffect(() => {
    let off = false; setScene(null); setFlat(false); at.current = turn.current = 0
    if (name) import('./figures/scene.js').then((m) => m.open(name, muscle)).then((s) => { if (off) return; if (s.soft) level = Math.max(level, 2); if (calm()) at.current = s.still; setScene(s) }).catch(() => { if (!off) setFlat(true) })
    return () => { off = true }
  }, [name, muscle])
  useEffect(() => {
    if (!scene) return
    const c = cv.current, size = () => { const k = Math.min(devicePixelRatio || 1, SHARP[level]), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h } return w && h }
    paint.current = () => { if (!size()) return; if (!scene.draw(c, at.current, turn.current)) { setScene(null); setFlat(true); return } c.dataset.at = at.current.toFixed(3); if (say.current) { const t = CUE[scene.phase(at.current)] || ''; if (say.current.textContent !== t) say.current.textContent = t; say.current.hidden = !t } }
    paint.current()
    const grown = new ResizeObserver(() => paint.current()); grown.observe(c)
    return () => { grown.disconnect(); paint.current = () => {} }
  }, [scene])
  useEffect(() => {
    if (!on || !scene) return
    let raf, last = 0, cost = scene.soft ? 50 : 12, rest = cost, n = 0
    const tick = (t) => {
      raf = requestAnimationFrame(tick)
      if (t - last < rest) return
      at.current = (at.current + Math.min(t - last, 250) / 1000 * rate.current / scene.pace) % 1; last = t
      // Przerwa między klatkami zależy od tego, ile trwało rysowanie, żeby przyciski zawsze reagowały od razu
      const was = performance.now(); paint.current(); if (++n > 3) cost += (performance.now() - was - cost) * 0.3; rest = Math.min(1200, Math.max(14, cost * 3)) // pierwsze klatki są wolniejsze z natury
      if (n > 8 && cost > 16 && level < SHARP.length - 1) { level++; n = 0; cost = 12 }
    }
    const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); last = performance.now(); if (e.intersectionRatio > 0.6) raf = requestAnimationFrame(tick) }, { threshold: [0, 0.65, 1] })
    seen.observe(box.current)
    return () => { seen.disconnect(); cancelAnimationFrame(raf) }
  }, [on, scene])
  const down = (e) => { drag.current = { x: e.clientX, turn: turn.current, far: false } }
  const move = (e) => { const d = drag.current; if (!d || !scene) return; const by = e.clientX - d.x; if (!d.far && Math.abs(by) < 8) return; if (!d.far) { d.far = true; box.current.setPointerCapture?.(e.pointerId) } turn.current = d.turn + by * 0.6; if (!on) paint.current() }
  const click = () => { if (drag.current?.far) { drag.current = null; return } drag.current = null; setOn(!on) }
  return name ? <button type="button" className="figure" ref={box} aria-pressed={!on} aria-label={`Animacja: ${name}. ${flat ? 'Obrazek' : on ? 'Zatrzymaj' : 'Odtwórz'}`} onClick={click} onPointerDown={down} onPointerMove={move} onPointerCancel={() => { drag.current = null }}>
    {scene ? <canvas ref={cv} aria-hidden="true" /> : <span className="still" style={mini(name)} aria-hidden="true" />}
    {cue && scene && <span className="breath" ref={say} aria-hidden="true" />}{!on && !flat && <span className="play" aria-hidden="true" />}</button> : null
}
// Nieruchoma miniatura na listy; bez animacji zostaje puste miejsce, żeby nazwy stały równo
export function Thumb({ x }) { const name = figureOf(x); return <span className={name ? 'thumb' : 'thumb none'} style={name ? mini(name) : undefined} aria-hidden="true" /> }
// Partie na rysunku: mocny niebieski to główne mięśnie, jaśniejszy to pomocnicze
function Works({ x }) {
  const name = figureOf(x), [main, more] = name ? worksOf(MUSCLES_OF[name], x.muscle) : [[], []], row = (l, c, t) => l.length > 0 && <span className={'works ' + c}><b>{t}</b> {l.map((z) => ZONES[z]).join(', ')}</span>
  return main.length > 0 && <p className="worksbox">{row(main, '', 'Głównie:')}{row(more, 'aid', 'Pomagają:')}</p>
}
export function Demo({ x, onClose }) {
  const [slow, setSlow] = useState(false), moving = figureOf(x)
  return <Modal title={x.name} onClose={onClose}><div className="bigfig"><Figure x={x} cue slow={slow} />{moving && <p><small>Przesuń palcem w bok, żeby obrócić</small><button type="button" className="btn sm slowbtn" aria-pressed={slow} onClick={() => setSlow(!slow)}>{slow ? 'Normalne tempo' : 'Zwolnij ruch'}</button></p>}</div><Works x={x} />{x.muscle && <p className="muted">{[x.muscle, x.equipment].filter(Boolean).join(', ')}</p>}{x.tip && <p>{x.tip}</p>}{x.video && <p><a href={x.video} target="_blank" rel="noreferrer">Zobacz film</a></p>}{!figureOf(x) && !x.tip && !x.video && <p className="muted">To ćwiczenie nie ma jeszcze opisu.</p>}</Modal>
}
