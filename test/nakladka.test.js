// Przybliżanie zdjęcia dwoma palcami trzyma w miejscu punkt między nimi
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../src/Overlay.jsx', import.meta.url), 'utf8'), pick = (re) => src.match(re)[0].replace('export ', '')
const pinch = new Function(`const MAX = 4\n${pick(/const fit = .*/)}\n${pick(/export const pinch = .*/)}\nreturn pinch`)()
test('punkt między palcami zostaje na miejscu', () => {
  const p = pinch({ z: 1, x: 0, y: 0 }, 2, { x: 10, y: -20 }); assert.deepEqual(p, { z: 2, x: -10, y: 20 })
  assert.deepEqual(pinch(p, .5, { x: 10, y: -20 }), { z: 1, x: 0, y: 0 }); assert.deepEqual(pinch(p, 1, { x: 0, y: 0 }, { x: 5, y: 1 }), { z: 2, x: -5, y: 21 })
  assert.equal(pinch({ z: 3, x: 0, y: 0 }, 9, { x: 0, y: 0 }).z, 4); assert.deepEqual(pinch({ z: 4, x: 7, y: 0 }, 2, { x: 50, y: 0 }), { z: 4, x: 7, y: 0 }, 'przy granicy nic nie ucieka')
})
