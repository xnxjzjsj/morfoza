import test from 'node:test'
import assert from 'node:assert/strict'
import { nextOn, missedOn, planned, weekGoal, active, seen, lately, habitScore, addDays, daysIn, lastWeek, mealNow, mealsOn, mondayOf, usualKind, weekOf, planWeek, iso, alike, setLoad, nextDay, perWeek, upcoming, dowText, plates, warmup, strides } from '../src/lib.js'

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
test('wartości ćwiczeń na dany tydzień planu', () => {
  const days = [{ name: 'A', items: [{ sets: 3, reps: '8', rir: '2', rest: 90, weeks: [{ sets: 4, reps: '6', rir: '1' }, { sets: 2, reps: '5', rir: '' }] }, { sets: 3, reps: '12' }] }], at = (w) => daysIn(days, w)[0].items.map((i) => [i.sets, i.reps, i.rir, i.rest])
  for (const w of [0, 1]) assert.deepEqual(at(w)[0], [3, '8', '2', 90])
  assert.deepEqual(at(2)[0], [4, '6', '1', 90]); assert.deepEqual(at(3)[0], [2, '5', '', 90]); assert.deepEqual(at(9)[0], [2, '5', '', 90]); assert.deepEqual(at(9)[1], [3, '12', undefined, undefined]); assert.equal(daysIn(days, 2)[0].items[0].weeks, undefined)
})

test('zmiana ciężaru przechodzi na kolejne takie same, niewykonane serie', () => {
  const s = (...l) => l.map(([w, done]) => ({ w, done })), done = (x) => !!x.done, w = (l) => l.map((x) => x.w).join()
  assert.equal(alike(s(['60'], ['60'], ['50'], ['60']), 0, done), 1)
  assert.equal(alike(s(['60'], ['60', 1], ['60']), 0, done), 0)
  assert.equal(w(setLoad(s(['60'], ['60'], ['60']), 1, '65', 1, done)), '60,65,65')
  assert.equal(w(setLoad(s(['60'], ['60', 1], ['60']), 0, '65', 2, done)), '65,60,65')
})

test('dni tygodnia w planie', () => {
  const items = [1], A = { name: 'A', items, dow: [1, 4] }, B = { name: 'B', items, dow: [3] }, C = { name: 'C', items: [], dow: [2] }, days = [A, B, C], mon = '2026-12-28', did = (date, day) => ({ date, day })
  assert.deepEqual(upcoming(days, [], mon), { k: 0, date: mon }); assert.deepEqual(upcoming(days, [did(mon, 'A')], mon), { k: 1, date: '2026-12-30' }); assert.deepEqual(upcoming(days, [did(mon, 'Bieganie')], mon), { k: 0, date: mon })
  assert.deepEqual(upcoming(days, [], '2027-01-01'), { k: 0, date: '2027-01-04' }); assert.deepEqual(upcoming([B], [did('2026-12-30', 'B')], '2026-12-30'), { k: 0, date: '2027-01-06' }) // za tydzień ten sam dzień
  assert.equal(perWeek(days), 3); assert.equal(perWeek([{ items }, { items }]), 2); assert.equal(perWeek(), 0); assert.equal(dowText(A), 'pon., czw.')
  const free = [{ name: 'A', items }, { name: 'B', items }]; assert.equal(upcoming(free, [], mon), null); assert.equal(nextDay(free, [did(mon, 'A')]), 1); assert.equal(nextDay(days, [], '2026-12-29'), 1)
  assert.equal(usualKind([], mon, days), 'train'); assert.equal(usualKind([], '2026-12-29', days), 'rest'); assert.equal(usualKind([w(addDays(mon, -6)), w(addDays(mon, -13))], '2026-12-29', days), 'rest')
})
test('przełożony i opuszczony trening', () => {
  const mon = '2026-12-28', A = { name: 'A', items: [1], dow: [1], moved: [{ day: 'A', from: mon, to: '2026-12-30' }] }, B = { name: 'B', items: [1], dow: [1] }
  assert.equal(planned([A], mon), false); assert.equal(planned([A], '2026-12-30'), true); assert.equal(nextOn(A, [], mon), '2026-12-30'); assert.deepEqual(upcoming([A, B], [], '2026-12-29'), { k: 0, date: '2026-12-30' })
  assert.equal(nextOn(A, [{ date: '2026-12-30', day: 'A' }], '2026-12-30'), '2027-01-04'); assert.equal(perWeek([A, B]), 2)
  assert.equal(missedOn(B, [], null, null, '2026-12-30'), mon); assert.equal(missedOn(B, [{ date: '2026-12-29', day: 'B' }], null, null, '2026-12-30'), null); assert.equal(missedOn(A, [], null, null, '2026-12-29'), null)
  assert.equal(missedOn(B, [], null, mon, '2026-12-30'), null); assert.equal(missedOn(B, [], { from: mon, to: mon }, null, '2026-12-30'), null); assert.equal(missedOn(B, [], null, null, '2027-01-01'), null)
})
test('talerze na stronę i rozgrzewka', () => {
  assert.deepEqual(plates(100, 20), { list: [[1, 25], [1, 15]], left: 0 }); assert.deepEqual(plates(142.5, 20), { list: [[2, 25], [1, 10], [1, 1.25]], left: 0 }); assert.deepEqual(plates(20, 20), { list: [], left: 0 })
  assert.deepEqual(plates(61, 20), { list: [[1, 20]], left: 0.5 }); assert.equal(plates(15, 20), null); assert.equal(plates(NaN, 20), null)
  for (let kg = 20; kg <= 300; kg += 2.5) { const p = plates(kg, 20); assert.equal(20 + 2 * p.list.reduce((s, [n, x]) => s + n * x, 0), kg) }
  assert.deepEqual(warmup(100, 20), [[20, 10], [50, 8], [70, 4], [85, 2]]); assert.deepEqual(warmup(30, 20), [[20, 10], [25, 2]]); assert.deepEqual(warmup(20, 20), []); assert.deepEqual(warmup(0, 20), [])
})
test('zmiana siły: 4 tygodnie na tle poprzednich 4', () => {
  const s = (date, w, exerciseId = 1, u) => ({ date, items: [{ exerciseId, name: 'E' + exerciseId, u, sets: [{ w, r: 1 }, { w: w / 2, r: 1 }] }] }), t = '2026-12-28'
  assert.deepEqual(strides([s('2026-12-28', 110), s('2026-12-01', 105), s('2026-11-30', 100), s('2026-11-02', 200)], t).map((x) => [x.id, Math.round(x.now), x.diff]), [[1, Math.round(strides([s(t, 110), s('2026-11-30', 100)], t)[0].now), 10]])
  assert.deepEqual(strides([s(t, 50), s('2026-11-20', 50), s(t, 9, 2), s('2026-11-20', 10, 2), s(t, 30, 3, 's'), s('2026-11-20', 20, 3, 's'), s(t, 30, 4), s(t, 0, 5), s('2026-11-20', 0, 5)], t).map((x) => [x.id, x.diff]), [[1, 0], [2, -10]])
})

test('ostatnio jedzone: od najnowszego, bez powtórek i własnych wpisów', () => {
  const x = (name, grams = 100) => ({ name, grams }), food = [{ items: [x('Jajko'), x('Banan', 200)] }, { text: 'tylko opis' }, { items: [x('Banan', 90), { ...x('Pizza'), own: true }, x('Ryż')] }]
  assert.deepEqual(lately(food).map((y) => [y.name, y.grams]), [['Banan', 200], ['Jajko', 100], ['Ryż', 100]])
})

test('czas treningu nie liczy odłożonego telefonu', () => {
  const h = 36e5, min = (s, now) => Math.round(active(s, now) / 6e4), at = (s, now) => ({ ...s, ...seen(s, now) })
  let s = at({ start: 0 }, 0.5 * h); assert.equal(min(s, h), 60)            // zwykły trening
  assert.equal(min(s, 14 * h), 30)                                           // dokończony wieczorem
  s = at(s, 14 * h); assert.equal(min(s, 14.25 * h), 45)
  assert.equal(min({ start: 0 }, 2 * h), 120)                                // długi bieg bez odhaczania
  assert.equal(min(at({ start: 0 }, 9 * h), 9.5 * h), 30)                    // otwarty rano, zaczęty wieczorem
})

test('nawyk na wybrane dni liczy tylko te dni', () => {
  // poniedziałki i środy; 21 i 28 grudnia 2026 to poniedziałki
  const h = { target: 5, dow: [1, 3], logs: { '2026-12-21': 5, '2026-12-22': 9, '2026-12-23': 2 } }
  assert.deepEqual(habitScore(h, '2026-12-01', '2026-12-28'), { hit: 1, of: 3 }); assert.deepEqual(habitScore({ ...h, dow: [] }, '2026-12-21', '2026-12-24'), { hit: 2, of: 4 }); assert.deepEqual(habitScore({ target: 1, logs: {} }, addDays(iso(), -6)), { hit: 0, of: 0 })
})

test('przerwa nie zrywa serii tygodni', () => {
  const now = mondayOf(iso()), l = [7, 21, 28].map((n) => ({ date: addDays(now, -n) }))
  assert.equal(weekGoal(l, 1).row, 1); assert.equal(weekGoal(l, 1, { from: addDays(now, -10), to: addDays(now, -9) }).row, 3); assert.equal(weekGoal(l, 1, { from: addDays(now, -40), to: addDays(now, -36) }).row, 1)
})

test('dni przerwy nie psują wyniku nawyku, a wykonane się liczą', () => {
  const h = { target: 1, logs: { '2026-12-01': 1, '2026-12-05': 1 } }
  assert.deepEqual(habitScore(h, '2026-12-01', '2026-12-10'), { hit: 2, of: 10 }); assert.deepEqual(habitScore(h, '2026-12-01', '2026-12-10', { from: '2026-12-03', to: '2026-12-09' }), { hit: 2, of: 4 })
})
test('następny posiłek według godziny', () => {
  const at = (h, m = 0) => new Date(2026, 0, 5, h, m), l = [['07:00', 0], ['13:00', 1], ['19:00', 2]].map(([t, k]) => ({ at: t, k })), now = (eaten, d, list = l) => mealNow(list, eaten, d)
  assert.deepEqual([now([], at(6)), now([], at(8, 30)), now([], at(8, 31)), now([1], at(9)), now([], at(23)), now([2], at(23)), now([0, 1, 2], at(23)), now([], at(23), [])], [0, 0, 1, 2, 2, 1, 0, 0])
  assert.equal(now([0], at(23), [{ k: 0 }, { k: 1 }, { k: 2 }]), 1) // bez godzin po kolei
})

test('przerwa zatrzymuje tygodnie planu', () => {
  const p = { since: '2026-11-02' }, away = { from: '2026-11-25', to: '2026-12-04' }, at = (d, a = away, x = p) => planWeek(x, a, d) // 10 dni w 4. tygodniu
  assert.equal(at('2026-11-24'), 4); assert.equal(at('2026-11-30'), 4, 'w trakcie stoi'); assert.equal(at('2026-12-04'), 4); assert.equal(at('2026-12-05'), 4); assert.equal(at('2026-12-07'), 5)
  assert.equal(at('2026-12-07', null), 6); assert.equal(at('2026-12-01', { from: '2026-11-25', to: '2026-11-27' }), 5, 'krótki wyjazd nic nie zmienia'); assert.equal(at('2026-12-07', away, { ...p, held: 2 }), 3)
  assert.equal(at('2026-11-10', { from: '2026-10-20', to: '2026-11-08' }), 1, 'przerwa zaczęta przed planem'); assert.equal(at('2026-11-03', { from: '2026-10-01', to: '2026-10-20' }), 1); assert.equal(planWeek(null), 0); assert.equal(planWeek({ since: null }), 0)
})
