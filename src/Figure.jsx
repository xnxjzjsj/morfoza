import { useEffect, useMemo, useRef, useState } from 'react'
import { draw, PACE, phaseOf, worksOf, ZONES } from './figures/draw.js'
import { MOVES } from './figures/moves.js'
import { Modal } from './ui.jsx'

export const FIGURES = Object.keys(MOVES).sort((a, b) => a.localeCompare(b, 'pl'))
// Która animacja pasuje do ćwiczenia: wskazana przez trenera, a bez niej ta o tej samej nazwie
export const figureOf = (x) => [x?.figure, x?.name].find((n) => n && Object.hasOwn(MOVES, n))
// Kadr dopasowany do ruchu: ćwiczenia na podłodze nie potrzebują pustego miejsca nad postacią
function frame(html) {
  const x = [], y = []
  for (const [, d] of html.matchAll(/ d="([^"]+)"/g)) d.match(/-?\d+(\.\d+)?/g).forEach((n, i) => (i % 2 ? y : x).push(Number(n)))
  for (const [, a, b, r] of html.replace(/<ellipse[^>]*>/g, '').matchAll(/cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)) { x.push(a - r, Number(a) + Number(r)); y.push(b - r, Number(b) + Number(r)) }
  return [Math.min(...x), Math.min(...y), Math.max(...x)]
}
const boxes = new Map()
function boxOf(name) {
  if (!boxes.has(name)) { const top = Math.min(...[0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map((u) => frame(draw(MOVES[name], u))[1])), y = Math.round(Math.min(40, Math.max(-32, top - 10))); boxes.set(name, `0 ${y} 200 ${146 - y}`) }
  return boxes.get(name)
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Przesuwa istniejące linie zamiast budować rysunek od nowa: kilka razy mniej pracy dla telefonu
const TAG = /<\w+ ([^>]*?)\/?>/g, ATTR = /([\w-]+)="([^"]*)"/g
function paint(g, html) {
  const next = [...html.matchAll(TAG)]
  if (next.length !== g.children.length) { g.innerHTML = html; return }
  next.forEach(([, a], i) => { const el = g.children[i]; if (el.was === a) return; for (const [, k, v] of a.matchAll(ATTR)) if (el.getAttribute(k) !== v) el.setAttribute(k, v); el.was = a })
}
// Rusza się tylko, gdy ją widać (co najmniej w dwóch trzecich); dotknięcie zatrzymuje i wznawia. Przy ograniczonym ruchu w telefonie startuje dopiero po dotknięciu.
const CUE = { effort: 'Wysiłek: wydech', back: 'Powrót: wdech' }
export function Figure({ x, cue, slow }) {
  const name = figureOf(x), move = MOVES[name], muscle = x?.muscle, g = useRef(), box = useRef(), at = useRef(0), say = useRef(), rate = useRef(1), [on, setOn] = useState(() => !calm())
  const first = useMemo(() => ({ __html: move ? draw(move, calm() ? 0.5 : 0, muscle) : '' }), [name, muscle])
  rate.current = slow ? 0.4 : 1
  useEffect(() => {
    if (!on || !move) return
    let raf, last = 0
    const tick = (t) => {
      raf = requestAnimationFrame(tick)
      if (t - last < 30) return
      at.current = (at.current + Math.min(t - last, 100) / 1000 * rate.current / (move.s || PACE)) % 1; last = t
      if (g.current) paint(g.current, draw(move, at.current, muscle))
      if (say.current) { const w = CUE[phaseOf(move, at.current)] || ''; if (say.current.textContent !== w) say.current.textContent = w }
    }
    const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.intersectionRatio > 0.6) raf = requestAnimationFrame(tick) }, { threshold: [0, 0.65, 1] })
    seen.observe(box.current)
    return () => { seen.disconnect(); cancelAnimationFrame(raf) }
  }, [on, name, muscle])
  return move ? <button type="button" className="figure" ref={box} aria-pressed={!on} aria-label={`Animacja: ${name}. ${on ? 'Zatrzymaj' : 'Odtwórz'}`} onClick={() => setOn(!on)}><svg className="fg" viewBox={boxOf(name)} aria-hidden="true"><g ref={g} dangerouslySetInnerHTML={first} /></svg>{cue && phaseOf(move, 0) && <span className="breath" ref={say} aria-hidden="true">{CUE[phaseOf(move, 0)]}</span>}{!on && <span className="play" aria-hidden="true" />}</button> : null
}
// Nieruchoma miniatura na listy; bez animacji zostaje puste miejsce, żeby nazwy stały równo
export function Thumb({ x }) {
  const name = figureOf(x), [html, box] = useMemo(() => { const h = name ? draw({ ...MOVES[name], floor: false }, MOVES[name].loop ? 0.25 : 0.5, x.muscle) : '', [a, b, c] = name ? frame(h) : [0, 0, 100], y = Math.max(-32, b - 8), size = Math.max(c - a + 16, 84); return [{ __html: h }, `${(a + c - size) / 2} ${y} ${size} ${Math.max(146 - y, 60)}`] }, [name, x?.muscle])
  return <svg className="fg thumb" viewBox={box} aria-hidden="true" dangerouslySetInnerHTML={html} />
}
// Partie na rysunku: pełna czerwień to główne mięśnie, jaśniejsza to pomocnicze
function Works({ x }) {
  const name = figureOf(x), [main, more] = name ? worksOf(MOVES[name], x.muscle) : [[], []], row = (l, c, t) => l.length > 0 && <span className={'works ' + c}><b>{t}</b> {l.map((z) => ZONES[z]).join(', ')}</span>
  return main.length > 0 && <p className="worksbox">{row(main, '', 'Głównie:')}{row(more, 'aid', 'Pomagają:')}</p>
}
export function Demo({ x, onClose }) {
  const [slow, setSlow] = useState(false), moving = figureOf(x)
  return <Modal title={x.name} onClose={onClose}><div className="bigfig"><Figure x={x} cue slow={slow} />{moving && <button type="button" className="btn sm slowbtn" aria-pressed={slow} onClick={() => setSlow(!slow)}>{slow ? 'Normalne tempo' : 'Zwolnij ruch'}</button>}</div><Works x={x} />{x.muscle && <p className="muted">{[x.muscle, x.equipment].filter(Boolean).join(', ')}</p>}{x.tip && <p>{x.tip}</p>}{x.video && <p><a href={x.video} target="_blank" rel="noreferrer">Zobacz film</a></p>}{!figureOf(x) && !x.tip && !x.video && <p className="muted">To ćwiczenie nie ma jeszcze opisu.</p>}</Modal>
}
