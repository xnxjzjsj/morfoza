import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, lastWeek, mealsOn, mondayOf, usualKind, weekOf, iso } from '../src/lib.js'

const base = { workouts: [], meals: [], habits: [], reports: [], weights: [], weekly: 2, plan: null }, w = (date, kg = 100) => ({ date, minutes: 45, items: [{ sets: [{ w: kg, r: 10 }] }] })
test('miniony tydzień liczy się od poniedziałku do niedzieli', () => {
  assert.equal(mondayOf('2026-12-28'), '2026-12-28'); assert.equal(mondayOf('2027-01-03'), '2026-12-28'); assert.equal(lastWeek(base, '2026-12-30'), null)
  const x = lastWeek({ ...base, workouts: [w('2026-12-28'), w('2026-12-27'), w('2026-12-21'), w('2026-12-20', 50)], meals: [{ date: '2026-12-22', done: [0, 1], total: 4 }], weights: [{ date: '2026-12-22', value: 70 }, { date: '2026-12-15', value: 71 }], habits: [{ target: 8, logs: { '2026-12-22': 8, '2026-12-23': 7, '2026-12-28': 9 } }] }, '2026-12-30')
  assert.deepEqual([x.from, x.to, x.goal], ['2026-12-21', '2026-12-27', 2]); assert.deepEqual(x.now, { n: 2, kg: 2000, minutes: 90, meals: 0.5, habits: 1, weight: 70 }); assert.deepEqual([x.was.n, x.was.kg, x.was.weight], [1, 500, 71])
})
test('rodzaj dnia i tydzień planu', () => {
  const t = iso(); assert.equal(weekOf(t), 1); assert.equal(weekOf(addDays(t, -6)), 1); assert.equal(weekOf(addDays(t, -7)), 2); assert.equal(weekOf(addDays(t, -200)), 29); assert.equal(weekOf(null), 0)
  assert.equal(usualKind([w(t)], t), 'train'); assert.equal(usualKind([w(addDays(t, -7))], t), 'rest'); assert.equal(usualKind([w(addDays(t, -7)), w(addDays(t, -21))], t), 'train')
  const meals = [{ name: 'A' }, { name: 'B', on: 'train' }, { name: 'C', on: 'rest' }]; assert.deepEqual(mealsOn({ meals }, 'rest').map((m) => m.k), [0, 1, 2]); assert.deepEqual(mealsOn({ meals, rest: {} }, 'rest').map((m) => m.k), [0, 2])
})
