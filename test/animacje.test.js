import test from 'node:test'
import assert from 'node:assert/strict'
import { EXERCISES } from '../server/library.js'
import { draw, joints, PACE, poseAt, worksOf, ZONES } from '../src/figures/draw.js'
import { MOVES } from '../src/figures/moves.js'

test('każde ćwiczenie wspólne ma animację i żadna nie jest zbędna', () => assert.deepEqual(Object.keys(MOVES).sort(), EXERCISES.map(([n]) => n).sort()))
test('ruch jest płynny, zamknięty w pętlę i mieści się w kadrze', () => {
  for (const [name, muscle] of EXERCISES) {
    const move = MOVES[name], N = Math.round((move.s || PACE) * 30), at = (u) => joints(poseAt(move, u), !!move.front), keys = ['hip', 'sho', 'head', 'e1', 'a', 'e2', 'b', 'k1', 'f', 'k2', 'g']
    const shape = (html) => html.replace(/="[^"]*"/g, ''), shapes = {} // Figure.jsx podmienia same liczby, gdy elementów jest tyle samo
    let was = at(0) // N klatek na cykl, tyle co na ekranie
    for (let i = 1; i <= N; i++) {
      const html = draw(move, i / N % 1, muscle), now = at(i / N % 1); assert.ok(!/NaN|undefined|Infinity/.test(html), name); { const s = shape(html); assert.equal(s, shapes[s.split('<').length] ??= s, name) }
      for (const k of keys) { const [x, y] = now[k], jump = Math.hypot(x - was[k][0], y - was[k][1]); assert.ok(jump < 14, `${name}: ${k} skacze o ${jump.toFixed(1)} w ${i}/${N}`); assert.ok(x > -2 && x < 202 && y > -22 && y < 142.5, `${name}: ${k} poza kadrem ${x.toFixed()},${y.toFixed()}`) }
      was = now
    }
  }
})

test('każde ćwiczenie ma opisane mięśnie, zgodne z partią w bibliotece', () => {
  for (const [name, muscle] of EXERCISES) {
    const move = MOVES[name], [main, more] = worksOf(move, muscle); assert.ok(main.length, name)
    assert.deepEqual([main, more], move.m, `${name}: partia ${muscle} nie pasuje do głównych mięśni`)
    assert.ok([...main, ...more].every((z) => ZONES[z]), name); assert.equal(new Set([...main, ...more]).size, main.length + more.length, name)
    assert.ok(draw(move, 0.25, muscle).includes('fg-on'), `${name}: nie widać głównego mięśnia`)
  }
  assert.deepEqual(worksOf(MOVES['Pompki'], 'Triceps'), [['triceps'], []], 'animacja użyta do innej partii')
})
