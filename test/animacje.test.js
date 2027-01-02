import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { EXERCISES } from '../server/library.js'
import { bounds, gearAt, jointsAt, PACE } from '../src/figures/pose.js'
import { FLOOR } from '../src/figures/rig.js'
import { MOVES } from '../src/figures/moves.js'
import { MUSCLES_OF } from '../src/figures/muscles.js'
import { worksOf, ZONES } from '../src/figures/works.js'

test('każde ćwiczenie wspólne ma animację i żadna nie jest zbędna', () => { assert.deepEqual(Object.keys(MOVES).sort(), EXERCISES.map(([n]) => n).sort()); assert.deepEqual(Object.keys(MUSCLES_OF).sort(), Object.keys(MOVES).sort()) })
test('miniatury: po 12 ćwiczeń na obrazek, w kolejności listy mięśni', () => assert.equal(readdirSync(new URL('../src/figures/mini/', import.meta.url)).filter((f) => f.endsWith('.webp')).length, Math.ceil(Object.keys(MUSCLES_OF).length / 12)))
test('ruch jest płynny i zamknięty w pętlę, a postać nie wpada pod podłogę', () => {
  const keys = ['hip', 'sho', 'head', 'e1', 'a', 'e2', 'b', 'k1', 'f', 'k2', 'g']
  for (const [name] of EXERCISES) {
    const move = MOVES[name], N = Math.round((move.s || PACE) * 30), first = jointsAt(move, 0) // N klatek na cykl, tyle co na ekranie
    let was = first
    for (let i = 1; i <= N; i++) {
      const u = i / N % 1, now = jointsAt(move, u), gear = gearAt(move, now, first, u)
      assert.ok(now.M.every(Number.isFinite), `${name}: postać`); assert.ok(!/null|NaN/.test(JSON.stringify(gear)), `${name}: sprzęt`)
      for (const k of keys) { const jump = Math.hypot(...now.J[k].map((v, j) => v - was.J[k][j])); assert.ok(jump < 14, `${name}: ${k} skacze o ${jump.toFixed(1)} w ${i}/${N}`); assert.ok(now.J[k][1] < FLOOR + 1.5, `${name}: ${k} pod podłogą ${now.J[k][1].toFixed(1)}`) }
      was = now
    }
    assert.ok(bounds(move).flat().every(Number.isFinite), `${name}: kadr`)
  }
})

test('każde ćwiczenie ma opisane mięśnie, zgodne z partią w bibliotece', () => {
  for (const [name, muscle] of EXERCISES) {
    const move = MUSCLES_OF[name], [main, more] = worksOf(move, muscle); assert.ok(main.length, name)
    assert.deepEqual([main, more], move.m, `${name}: partia ${muscle} nie pasuje do głównych mięśni`)
    assert.ok([...main, ...more].every((z) => ZONES[z]), name); assert.equal(new Set([...main, ...more]).size, main.length + more.length, name)
  }
  assert.deepEqual(worksOf(MUSCLES_OF['Pompki'], 'Triceps'), [['triceps'], []], 'animacja użyta do innej partii')
})
