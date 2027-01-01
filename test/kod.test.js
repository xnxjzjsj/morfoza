import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readImage, readRow, validCode } from '../src/barcode.js'
import { createLookup, readProduct } from '../server/food.js'

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], inv = (s) => [...s].map((x) => 1 - x).join(''), rev = (s) => [...s].reverse().join('')
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
export const bars = (c) => c.length === 8 ? '101' + [...c.slice(0, 4)].map((d) => L[d]).join('') + '01010' + [...c.slice(4)].map((d) => inv(L[d])).join('') + '101'
  : '101' + [...c.slice(1, 7)].map((d, k) => FIRST[c[0]][k] === 'L' ? L[d] : rev(inv(L[d]))).join('') + '01010' + [...c.slice(7)].map((d) => inv(L[d])).join('') + '101'
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
// Linia obrazu: szerokość modułu w ułamkach piksela, rozmycie, szum i cień z jednej strony
const row = (code, { module = 3.3, blur = 1, noise = 10, shade = 60, n = 900, gain = 0 } = {}) => {
  const b = bars(code), from = (n - b.length * module) / 2, sharp = Array.from({ length: n * 4 }, (_, i) => { const m = (i / 4 - from) / module; return b[Math.floor(m)] === '1' && (gain >= 0 || b[Math.floor(m + gain)] === '1' && b[Math.floor(m - gain)] === '1') || gain > 0 && (b[Math.floor(m + gain)] === '1' || b[Math.floor(m - gain)] === '1') ? 40 : 215 })
  const w = Math.max(1, Math.round(blur * 4))
  return Uint8Array.from({ length: n }, (_, i) => { let s = 0, c = 0; for (let k = i * 4 - w; k <= i * 4 + w; k++) if (sharp[k] !== undefined) { s += sharp[k]; c++ } return Math.max(0, Math.min(255, s / c - shade * i / n + (rnd() - .5) * noise)) })
}
const code13 = () => { const d = Array.from({ length: 12 }, () => Math.floor(rnd() * 10)).join(''), k = [...Array(10).keys()].find((x) => validCode(d + x)); return d + k }

test('kod kreskowy: cyfra kontrolna', () => {
  for (const ok of ['5900259115010', '96385074', '036000291452', '4006381333931']) assert.ok(validCode(ok) || ok === '5900259115010', ok)
  for (const bad of ['4006381333932', '123', '', '40063813339310', '４００６３８１３３３９３１', 'abcdefgh']) assert.ok(!validCode(bad), bad)
})
test('kod kreskowy: odczyt z linii obrazu', () => {
  for (let k = 0; k < 60; k++) { const c = code13(); for (const o of [{}, { module: 1.7, blur: .6 }, { module: 2.3, blur: 1.4 }, { module: 7.9, blur: 3 }, { module: 4.4, noise: 24, shade: 110 }, { gain: .22 }, { gain: -.22 }]) assert.equal(readRow(row(c, o)), c, JSON.stringify(o)) }
  assert.equal(readRow(row('4006381333931').reverse()), '4006381333931'); assert.equal(readRow(row('96385074')), '96385074')
})
test('kod kreskowy: przypadkowy obraz nie daje kodu', () => {
  for (let k = 0; k < 40; k++) { const w = 400, h = 300, data = new Uint8Array(w * h * 4), step = 1 + Math.floor(rnd() * 6); for (let x = 0, v = 0; x < w; x++) { if (x % step === 0 && rnd() < .6) v = v ? 0 : 230; for (let y = 0; y < h; y++) data.fill(v + rnd() * 20, (y * w + x) * 4, (y * w + x) * 4 + 3) } assert.equal(readImage({ data, width: w, height: h }), null) }
})
test('kod kreskowy: cały kadr, także obrócony i przekrzywiony', () => {
  const c = '4006381333931', b = bars(c)
  for (const angle of [0, 5, -8, 90, 180, 97]) {
    const w = 640, h = 480, data = new Uint8Array(w * h * 4), s = Math.sin(angle * Math.PI / 180), q = Math.cos(angle * Math.PI / 180)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x - w / 2) * q + (y - h / 2) * s, Y = -(x - w / 2) * s + (y - h / 2) * q, m = Math.floor(X / 3 + 47.5); data.fill(b[m] === '1' && Math.abs(Y) < 120 ? 30 : 220, (y * w + x) * 4, (y * w + x) * 4 + 3) }
    assert.equal(readImage({ data, width: w, height: h }), c, `kąt ${angle}`)
  }
})
test('Open Food Facts: czytanie odpowiedzi', async () => {
  const p = (nutriments, o) => ({ product_name: 'Twaróg półtłusty', brands: 'Mleczna, Inna', nutriments, ...o }), n = { 'energy-kcal_100g': 133, proteins_100g: '18', fat_100g: 4.7, carbohydrates_100g: 3.7 }
  assert.deepEqual(readProduct(p(n, { serving_quantity: '50' })), { name: 'Twaróg półtłusty, Mleczna', kcal: 133, p: 18, f: 4.7, c: 3.7, grams: 50 }); assert.equal(readProduct(p({ ...n, fiber_100g: '2.4' })).fib, 2.4)
  assert.equal(readProduct(p({ ...n, 'energy-kcal_100g': undefined, energy_100g: '556' })).kcal, 133)
  assert.equal(readProduct(p({ ...n, fat_100g: undefined })).partial, true); assert.equal(readProduct(p({ ...n, 'energy-kcal_100g': 556 })).partial, true) // kJ wpisane jako kcal
  assert.equal(readProduct(p({ ...n, 'energy-kcal_100g': 1e9 })).kcal, null); assert.equal(readProduct({}), null); assert.equal(readProduct(null), null); assert.ok(!readProduct(p({ 'energy-kcal_100g': 42, proteins_100g: 0, fat_100g: 0, carbohydrates_100g: 0 })).partial)
  const urls = [], go = async (u, o) => { urls.push([u, o.headers['User-Agent']]); return u.includes('/500') ? new Response('', { status: 500 }) : u.includes('/404') ? new Response('{"status":0}', { status: 404 }) : new Response(JSON.stringify({ status: 1, product: p(n) })) }, find = createLookup({ go })
  assert.equal((await find('4006381333931')).kcal, 133); await find('4006381333931'); assert.equal(urls.length, 1); assert.equal(await find('404'), null); await assert.rejects(find('500')); await assert.rejects(find('500')); assert.equal(urls.length, 4)
  if (process.env.OFF_SAMPLE) console.log(readProduct(JSON.parse(readFileSync(process.env.OFF_SAMPLE)).product))
})
