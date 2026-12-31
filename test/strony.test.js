// Lewa i prawa strona osobno: numery serii, rozdzielanie, łączenie, ciężar i wynik z poprzedniego razu
import test from 'node:test'
import assert from 'node:assert/strict'
import { addSet, alike, blankSets, dropLast, joinSides, nextLoad, oneSided, prevOf, setCount, setLabel, setLoad, setNumber, setText, splitSides } from '../src/lib.js'

const done = (x) => x.done, s = (w, side, more) => ({ w, r: 8, ...(side && { side }), ...more }), say = (l) => l.map((x) => `${x.w}${x.side || ''}`).join(' ')
test('para lewa i prawa to jedna seria', () => {
  const l = [s(5, '', { t: 'w' }), s(10, 'l'), s(12, 'r'), s(10, 'l'), s(12, 'r'), s(20)]
  assert.equal(setCount(l), 4); assert.deepEqual([1, 2, 3, 4, 5].map((n) => setNumber(l, n)), [1, 1, 2, 2, 3]); assert.equal(setLabel(l, 2), 'seria 1, prawa')
  assert.equal(setCount([s(1, 'l'), s(1, 'l'), s(1, 'r'), s(1, 'r')]), 3, 'sama lewa albo sama prawa to też seria'); assert.equal(setLabel([s(5, '', { t: 'w' }), s(9)], 1), 'seria 2')
  assert.match(setText(s(10, 'l', { t: 'd' })), /\(lewa, drop set\)$/)
})
test('rozdzielanie i łączenie omija zrobione serie', () => {
  const l = splitSides([s(10, '', { done: true }), s(12), s(5, '', { t: 'w' })], done)
  assert.equal(say(l), '10 12l 12r 5'); assert.equal(say(joinSides(l, done)), '10 12 5')
  assert.equal(say(joinSides([s(10, 'l', { done: true }), s(11, 'r'), s(12, 'l'), s(13, 'r')], done)), '10l 11r 12')
})
test('dodanie i usunięcie serii bierze obie strony', () => {
  const make = (x) => ({ w: x?.w || '' })
  assert.equal(say(addSet([s(10, 'l'), s(12, 'r')], make)), '10l 12r 10l 12r'); assert.equal(say(addSet([], make)), ''); assert.equal(addSet([], make).length, 1)
  assert.equal(say(dropLast([s(1), s(10, 'l'), s(12, 'r')], done)), '1'); assert.equal(say(dropLast([s(10, 'l', { done: true }), s(12, 'r')], done)), '10l')
})
test('zmieniony ciężar przechodzi tylko na tę samą stronę', () => {
  const l = [s(10, 'l'), s(12, 'r'), s(10, 'l'), s(12, 'r'), s(11, 'l')]
  assert.equal(alike(l, 0, done), 2); assert.equal(say(setLoad(l, 0, 14, 2, done)), '14l 12r 14l 12r 11l')
})
test('następny trening pamięta strony i ich ciężary', () => {
  const p = [s(10, 'l'), s(12, 'r'), s(11, 'l'), s(13, 'r')], l = blankSets(3, p, 'd')
  assert.equal(say(l), '10l 12r 11l 13r 11l 13r'); assert.deepEqual(l.map((x) => x.t), [undefined, undefined, undefined, undefined, 'd', 'd']); assert.equal(say(blankSets(2, [s(9)])), '9 9')
  assert.equal(prevOf(p, l, 3).w, 13); assert.equal(prevOf(p, l, 4), undefined); assert.equal(prevOf([s(20), s(21)], l, 3).w, 21); assert.equal(prevOf(p, [s(1), s(1)], 1).w, 11)
  assert.equal(nextLoad({ sets: 4, reps: '8' }, p.map((x) => ({ ...x, w: 10 }))), null, 'dwie serie po dwie strony to nie cztery'); assert.equal(nextLoad({ sets: 2, reps: '8' }, p.map((x) => ({ ...x, w: 10 }))).to, 12.5)
})
test('ćwiczenia jednostronne po nazwie', () => { for (const n of ['Wiosłowanie jednorącz na wyciągu', 'Wspięcia na palce jednonóż', 'Przysiad bułgarski', 'Wykrok chodzony']) assert.ok(oneSided(n), n); assert.ok(!oneSided('Przysiad ze sztangą')) })
