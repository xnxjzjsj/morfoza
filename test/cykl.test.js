// Cykl: dzień cyklu, zwykła długość i przewidywana data, bez zgadywania przy brakach we wpisach
import test from 'node:test'
import assert from 'node:assert/strict'
import { cycleNow } from '../src/lib.js'

const l = (...d) => d.map((date) => ({ date, days: 5 }))
test('dzień cyklu i następna miesiączka', () => {
  assert.equal(cycleNow([]), null)
  assert.deepEqual(cycleNow(l('2026-12-20'), '2026-12-31'), { day: 12, mean: 0, next: '' })
  assert.deepEqual(cycleNow(l('2026-10-25', '2026-11-22', '2026-12-22'), '2026-12-31'), { day: 10, mean: 29, next: '2027-01-20' })
  assert.deepEqual(cycleNow(l('2026-06-01', '2026-11-22', '2026-12-20'), '2026-12-31'), { day: 12, mean: 28, next: '2027-01-17' }, 'długa przerwa we wpisach nie psuje średniej')
  assert.deepEqual(cycleNow(l('2026-11-01', '2026-11-29'), '2026-12-31'), { day: 33, mean: 28, next: '' }, 'spóźniona: bez daty z przeszłości'); assert.equal(cycleNow(l('2026-06-01'), '2026-12-31').day, 0)
})
