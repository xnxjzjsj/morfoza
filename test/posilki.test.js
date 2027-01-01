// Książka gotowych posiłków i jadłospisy z niej zbudowane
import assert from 'node:assert/strict'
import test from 'node:test'
import { PRODUCTS } from '../server/library.js'
import { MEALS } from '../server/mealbook.js'
import { DIETS } from '../server/templates.js'
import { MEAL_KINDS, scaleItems, versions } from '../server/validate.js'
import { macros } from '../src/lib.js'

test('posiłki mają sensowne porcje, przepis i niepowtarzalne nazwy', () => {
  assert.ok(MEALS.length >= 120); assert.equal(new Set(MEALS.map((x) => x.name)).size, MEALS.length)
  const range = { Śniadanie: [380, 600], Przekąska: [150, 400], Obiad: [500, 750], Kolacja: [400, 600] }
  for (const x of MEALS) { const s = macros(x.items), [a, b] = range[x.kind]; assert.ok(s.kcal >= a && s.kcal <= b, `${x.name}: ${s.kcal}`); assert.ok(x.recipe.length > 15 && x.min > 0 && !s.some, x.name); assert.equal(new Set(x.items.map((i) => i.name)).size, x.items.length, x.name) }
  for (const k of MEAL_KINDS) assert.ok(MEALS.filter((x) => x.kind === k).length >= 20, k)
})
test('oznaczenia nie obiecują za dużo', () => {
  const has = (x, re) => x.items.find((i) => re.test(i.name))?.name, of = (t) => MEALS.filter((x) => x.tags.includes(t))
  for (const x of of('wege')) assert.equal(has(x, /kurcza|indyk|wołow|wieprz|schab|łoso|dorsz|mintaj|tuńcz|pstrąg|dorada|krewet|makrel|szynka|rostbef/i), undefined, x.name)
  for (const x of [...of('weganskie'), ...of('bezmleka')]) assert.equal(has(x, /mleko |masło$|ser |serek|skyr|jogurt (nat|grec|typu)|twaróg|kefir|maślanka|śmietana|parmezan|mozzar|ricotta|halloumi|WPC|WPI|kazeina|pesto|czekolada|granola/i), undefined, x.name)
  for (const x of of('weganskie')) { assert.equal(has(x, /jajk|miód|majonez/i), undefined, x.name); assert.ok(x.tags.includes('wege') && x.tags.includes('bezmleka'), x.name) }
  for (const t of ['szybkie', 'bialko', 'wege', 'weganskie', 'bezmleka']) assert.ok(of(t).length >= 15, t)
  for (const [n, t] of [['Wegańska 2000 kcal', 'weganskie'], ['Bez nabiału 2000 kcal', 'bezmleka']]) for (const m of DIETS.find((x) => x[0] === n)[2].meals) assert.ok(MEALS.find((x) => m.name.endsWith(x.name)).tags.includes(t), m.name)
})
test('jadłospisy trzymają cel przy każdej wersji, a każdy produkt jest w bazie', () => {
  const names = new Set(PRODUCTS.map((x) => x[0])); assert.ok(DIETS.length >= 12)
  for (const [name, , d] of DIETS) {
    const day = d.meals.filter((m) => !m.alt).reduce((s, m) => s + macros(m.items).kcal, 0); assert.ok(Math.abs(day / d.target.kcal - 1) < 0.05, `${name}: ${day}`)
    for (const m of d.meals) for (const i of m.items) assert.ok(names.has(i.name), i.name)
    versions(d.meals).forEach((h, i) => { const a = macros(d.meals[h].items).kcal, b = macros(d.meals[i].items).kcal; assert.ok(Math.abs(a - b) <= 50, `${name}: ${d.meals[i].name}`) })
  }
})
test('przeliczanie porcji: jajka w sztukach, drobne co gram', () => {
  const x = [{ name: 'Jajko', grams: 165 }, { name: 'Oliwa z oliwek', grams: 8 }, { name: 'Ziemniaki', grams: 280 }]
  assert.deepEqual(scaleItems(x, 1.3).map((i) => i.grams), [220, 10, 365]); assert.deepEqual(scaleItems(x, 0.1).map((i) => i.grams), [55, 1, 28])
})
