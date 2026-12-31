// Czytnik kodów kreskowych z opakowań (EAN-13, UPC-A, EAN-8) z obrazu aparatu. Własny, bo iPhone nie ma wbudowanego w przeglądarkę.
import { validCode } from '../server/validate.js'

// Szerokości czterech pasków każdej cyfry, w modułach
const L = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]]
const G = L.map((p) => [...p].reverse())
// Pierwsza cyfra EAN-13 jest ukryta w tym, które z sześciu lewych cyfr są zapisane odwrotnie
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

export { validCode }

// Granice pasków z dokładnością do ułamka piksela; próg liczony z okolicy, więc cień na opakowaniu nie przeszkadza
export function edges(row, reach) {
  const n = row.length, out = []; let dark = null
  for (let i = 1, lo, hi; i < n; i++) {
    lo = 255; hi = 0
    for (let k = Math.max(0, i - reach), e = Math.min(n - 1, i + reach); k <= e; k++) { const v = row[k]; if (v < lo) lo = v; if (v > hi) hi = v }
    if (hi - lo < 30) continue
    const mid = (lo + hi) / 2, now = row[i] < mid
    if (dark !== null && now !== dark) { const a = row[i - 1], b = row[i]; out.push({ x: a === b ? i : i - 1 + Math.max(0, Math.min(1, (mid - a) / (b - a))), dark: now }) }
    dark = now
  }
  return out
}

// Wzory cyfr jako siedem modułów (1 = ciemny), każdy w kilku stopniach rozmycia. Sąsiedzi cyfry są zawsze tacy sami: po lewej stronie kodu ciemny przed i jasny za, po prawej odwrotnie.
const bits = (widths, first) => widths.flatMap((n, k) => Array(n).fill(k % 2 ? 1 - first : first))
const unit = (v) => { const m = v.reduce((a, b) => a + b, 0) / v.length, d = v.map((x) => x - m), s = Math.sqrt(d.reduce((a, b) => a + b * b, 0)) || 1; return d.map((x) => x / s) }
const shapes = (sets, first) => sets.flatMap(([sign, set]) => set.map((w, d) => { const b = [1 - first, ...bits(w, first), first]; return { d, sign, looks: [.08, .2, .3].map((k) => unit(b.slice(1, 8).map((x, i) => x * (1 - 2 * k) + (b[i] + b[i + 2]) * k))) } }))
const LEFT = shapes([['L', L], ['G', G]], 0), ONLY = shapes([['L', L]], 0), RIGHT = shapes([['R', L]], 1)

const near = (w, from, n, module) => { for (let k = from; k < from + n; k++) if (w[k] < module * .05 || w[k] > module * 2.4) return false; return true }

// Granice pasków służą tylko do znalezienia trzech znaczników. Cyfry czytamy z jasności, bo na nieostrym zdjęciu szerokość pojedynczego paska kłamie.
function decode(row, list, w, from, half) {
  const mid = from + 3 + half * 4, end = mid + 5 + half * 4, size = half * 14 + 11, x = (k) => Math.abs(list[k].x), module = Math.abs(x(end + 3) - x(from)) / size
  if (module < .9 || !near(w, from, 3, module) || !near(w, mid, 5, module) || !near(w, end, 3, module)) return null
  const marks = [[1.5, (x(from) + x(from + 3)) / 2], [size / 2, (x(mid) + x(mid + 5)) / 2], [size - 1.5, (x(end) + x(end + 3)) / 2]]
  const light = (m) => { const [a, b] = m < size / 2 ? marks : marks.slice(1), p = a[1] + (m - a[0]) * (b[1] - a[1]) / (b[0] - a[0]), i = Math.max(0, Math.min(row.length - 2, Math.floor(p))); return row[i] + (row[i + 1] - row[i]) * (p - i) }
  let text = '', signs = ''
  for (let k = 0; k < half * 2; k++) {
    const start = (k < half ? 3 : 8) + k * 7, seen = unit([0, 1, 2, 3, 4, 5, 6].map((m) => -light(start + m + .5))); let best = null, top = 0, next = 0
    for (const s of k >= half ? RIGHT : half === 6 ? LEFT : ONLY) { let fit = 0; for (const v of s.looks) { let c = 0; for (let m = 0; m < 7; m++) c += v[m] * seen[m]; if (c > fit) fit = c } if (fit > top) { next = top; top = fit; best = s } else if (fit > next) next = fit }
    if (top < .88 || top - next < .015) return null
    text += best.d; if (k < half) signs += best.sign
  }
  if (half === 6) { const f = FIRST.indexOf(signs); if (f < 0) return null; text = f + text }
  return validCode(text) ? text : null
}

export function readRow(row) {
  for (const reach of [Math.max(6, Math.round(row.length / 100)), Math.max(14, Math.round(row.length / 28))]) {
    const all = edges(row, reach)
    for (const back of [false, true]) {
      // Czytane od prawej: kod trzymany do góry nogami
      const list = back ? all.map((e) => ({ x: -e.x, dark: !e.dark })).reverse() : all, w = list.slice(1).map((e, i) => e.x - list[i].x)
      for (let i = 0; i < w.length; i++) if (list[i].dark) for (const half of [6, 4]) if (i + half * 8 + 11 <= w.length) {
        // Przed kodem musi być jasny margines, inaczej to środek czegoś innego
        const code = (i === 0 || w[i - 1] > (w[i] + w[i + 1] + w[i + 2]) * 1.2) && decode(row, list, w, i, half)
        if (code) return code
      }
    }
  }
  return null
}

// Kilkanaście linii w poziomie i w pionie; wynik liczy się, gdy powtórzą go co najmniej dwie
export function readImage({ data, width, height }) {
  const seen = {}, line = (n, at) => { const row = new Uint8Array(n); for (let k = 0; k < n; k++) { const p = at(k) * 4; row[k] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8 } return readRow(row) }
  for (const k of [8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14]) for (const across of [true, false]) {
    const at = Math.floor((across ? height : width) * k / 16), code = across ? line(width, (x) => at * width + x) : line(height, (y) => y * width + at)
    if (code && (seen[code] = (seen[code] || 0) + 1) >= 2) return code
  }
  return null
}
