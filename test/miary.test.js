// Domowe miary przy gramach
import test from 'node:test'
import assert from 'node:assert/strict'
import { buy, MEASURED, pieces, quick } from '../src/measures.js'
import { PRODUCTS } from '../server/library.js'

test('każda miara ma produkt w bazie', () => { const names = new Set(PRODUCTS.map((p) => p[0])); assert.deepEqual(MEASURED.filter((n) => !names.has(n)), []) })
test('miara do jadłospisu', () => {
  for (const [n, g, t] of [['Jajko', 110, 'ok. 2 szt.'], ['Jajko', 165, 'ok. 3 szt.'], ['Banan', 60, 'ok. pół sztuki'], ['Banan', 180, 'ok. 1,5 szt.'], ['Oliwa z oliwek', 10, 'ok. 1 łyżka'], ['Oliwa z oliwek', 20, 'ok. 2 łyżki'], ['Oliwa z oliwek', 15, 'ok. 1,5 łyżki'], ['Płatki owsiane', 50, 'ok. 5 łyżek'], ['Płatki owsiane', 100, ''], ['Chleb pszenny', 70, 'ok. 2 kromki'], ['Mleko 2%', 125, 'ok. pół szklanki'], ['Migdały', 30, 'ok. 1 garść'], ['Czosnek', 25, 'ok. 5 ząbków'], ['Jabłko', 5, ''], ['Jajko', 0, ''], ['Jajko', '', ''], ['Coś własnego', 100, ''], ['constructor', 100, ''], ['Bajgiel', 55, '']]) assert.equal(pieces(n, g), t, `${n} ${g}`)
})
test('sztuki na liście zakupów zawsze wystarczą', () => {
  assert.equal(buy('Jajko', 330), '6 szt.'); assert.equal(buy('Banan', 130), '1 szt.'); assert.equal(buy('Banan', 150), '2 szt.'); assert.equal(buy('Fasola biała, puszka', 600), '3 puszki'); assert.equal(buy('Oliwa z oliwek', 60), ''); assert.equal(buy('Jajko', 0), ''); assert.equal(buy('Skyr naturalny', 900), '6 kubków')
})
test('szybki wybór', () => { assert.deepEqual(quick('Banan').map((x) => [x.text, x.grams]), [['pół sztuki', 60], ['1 szt.', 120], ['2 szt.', 240]]); assert.deepEqual(quick('Jajko').map((x) => x.grams), [55, 110, 165]); assert.deepEqual(quick('Nieznane'), []) })
