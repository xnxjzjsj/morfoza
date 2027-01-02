// Jedno ćwiczenie gotowe do narysowania: postać, sprzęt, kamera i pracujące mięśnie. Wczytywane dopiero, gdy animację widać.
import { camera, start, ZONE_ORDER } from './gl.js'
import { MOVES } from './moves.js'
import { bounds, gearAt, jointsAt, PACE, phaseOf, stillOf, viewOf } from './pose.js'
import { worksOf } from './works.js'

// tight: ciasny kadr na miniaturę, sprzęt może wyjść poza obrazek
export async function open(name, muscle, tight) {
  const engine = await start(), move = MOVES[name], first = jointsAt(move, 0), points = bounds(move, tight ? [1.8, 0.5, 1.1] : undefined, tight ? stillOf(move) : undefined), view = viewOf(move), glow = new Float32Array(16), [main, more] = worksOf(move, muscle)
  ZONE_ORDER.forEach((z, i) => { glow[i + 1] = main.includes(z) ? 1 : more.includes(z) ? 0.42 : 0 })
  let cam, key
  return {
    soft: engine.soft, pace: move.s || PACE, still: stillOf(move), phase: (u) => phaseOf(move, u),
    // Zwraca false, gdy telefon odebrał aplikacji kartę graficzną
    draw(canvas, u, turn = 0) {
      const { width: w, height: h } = canvas, k = `${w}|${h}|${turn}`
      if (k !== key) { cam = camera(points, view[0] + turn, view[1], w / h, tight ? 1.02 : 1.06); key = k }
      const s = jointsAt(move, u), effort = phaseOf(move, u) === 'effort' ? Math.sin((u % 0.5) * 2 * Math.PI) : 0, img = engine.render(w, h, { M: s.M, prims: gearAt(move, s, first, u), cam, glow, one: move.one, pulse: effort })
      if (img) canvas.getContext('2d').drawImage(img, 0, 0)
      return !!img
    },
  }
}
