// Wersje posiłku: kolejność, usuwanie, wybór na dany dzień i odczyt z wklejonego jadłospisu
import test from 'node:test'
import assert from 'node:assert/strict'
import { addVersion, canShift, keep, shift } from '../src/meals.js'
import { mealsOn } from '../src/lib.js'
import { readDiet } from '../src/pasteDiet.js'
import { dietData } from '../server/validate.js'

const l = [{ name: 'A', at: '07:00', on: 'train' }, { name: 'A2', alt: true }, { name: 'A3', alt: true }, { name: 'B' }, { name: 'C', at: '19:00' }, { name: 'C2', alt: true }]
const line = (l) => l.map((x) => (x.alt ? '~' : '') + x.name).join(' ')
test('przesuwanie posiłków razem z wersjami', () => {
  assert.equal(line(shift(l, 3, -1)), 'B A ~A2 ~A3 C ~C2'); assert.equal(line(shift(l, 0, 1)), 'B A ~A2 ~A3 C ~C2')
  assert.equal(line(shift(l, 4, -1)), 'A ~A2 ~A3 C ~C2 B'); assert.equal(line(shift(l, 3, 1)), 'A ~A2 ~A3 C ~C2 B')
  assert.equal(line(shift(l, 2, -1)), 'A ~A3 ~A2 B C ~C2')
  const x = shift(l, 1, -1); assert.equal(line(x), 'A2 ~A ~A3 B C ~C2'); assert.deepEqual([x[0].at, x[0].on, x[1].at, x[1].on], ['07:00', 'train', undefined, undefined])
  for (const [g, by] of [[0, -1], [2, 1], [4, 1], [5, 1]]) { assert.equal(canShift(l, g, by), false); assert.equal(shift(l, g, by), l) }
})
test('usuwanie i dodawanie wersji', () => {
  const x = keep(l, (m) => m.name !== 'A'); assert.equal(line(x), 'A2 ~A3 B C ~C2'); assert.equal(x[0].at, '07:00')
  assert.equal(line(keep(l, (m) => !['C', 'C2'].includes(m.name))), 'A ~A2 ~A3 B'); assert.equal(line(addVersion(l, 0, { name: 'N', at: '1' })), 'A ~A2 ~A3 ~N B C ~C2')
})
test('dzień liczy jedną wersję, wybraną albo pierwszą', () => {
  const data = dietData({ target: { kcal: 1, p: 1, f: 1, c: 1 }, rest: { kcal: 1, p: 1, f: 1, c: 1 }, meals: l.map((m) => ({ ...m, items: [] })) })
  assert.deepEqual(data.meals.map((m) => [m.on, m.at]), [['train', '07:00'], ['train', '07:00'], ['train', '07:00'], [undefined, undefined], [undefined, '19:00'], [undefined, '19:00']])
  const names = (kind, c) => mealsOn(data, kind, c).map((m) => m.name)
  assert.deepEqual(names('train'), ['A', 'B', 'C']); assert.deepEqual(names('rest'), ['B', 'C']); assert.deepEqual(names('train', [2, 1, 5]), ['A3', 'B', 'C2']); assert.deepEqual(mealsOn(data, 'train')[0].vers, [0, 1, 2])
  assert.equal(dietData({ target: { kcal: 1, p: 1, f: 1, c: 1 }, meals: [{ name: 'X', alt: true, items: [] }] }).meals[0].alt, undefined, 'pierwszy posiłek nie może być wersją')
})
test('wklejony jadłospis z wersjami', () => {
  const of = (t) => readDiet(t).map((m) => `${m.alt ? '~' : ''}${m.name}: ${m.items.map((i) => i.raw).join('+')}`)
  assert.deepEqual(of('Śniadanie 8:00\nPłatki owsiane 60 g\nlub:\n2 jajka\nChleb 50 g\nObiad\nRyż 80 g'), ['Śniadanie: Płatki owsiane', '~Śniadanie: jajka+Chleb', 'Obiad: Ryż'])
  assert.deepEqual(of('Śniadanie\nOpcja 1: płatki owsiane 60 g, banan 120 g\nOpcja 2:\n2 jajka\nObiad\nRyż 80 g'), ['Śniadanie: płatki owsiane+banan', '~Śniadanie: jajka', 'Obiad: Ryż'])
  assert.deepEqual(of('Śniadanie (wersja 1)\nPłatki owsiane 60 g\nŚniadanie (wersja 2)\n2 jajka\nKolacja - opcja 2\nSkyr 200 g'), ['Śniadanie: Płatki owsiane', '~Śniadanie: jajka', 'Kolacja: Skyr'])
  assert.deepEqual(of('Obiad\nWariant A\nRyż 80 g\nWariant B: Makaron z tuńczykiem\nMakaron 80 g'), ['Obiad: Ryż', '~Makaron z tuńczykiem: Makaron'])
})
