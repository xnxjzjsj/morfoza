// Poza w danej chwili powtórzenia, oddech i kadr
import { armMix, BALLY, at, REST, solve } from './rig.js'

const mix = (a, b, k) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : typeof a === 'number' ? a + (b - a) * k : a
// Tempo powtórzenia: powrót trwa dłużej niż wysiłek, a na obu końcach ruch na chwilę się zatrzymuje
export const PACE = 3 // sekundy na powtórzenie, gdy ruch nie ma własnego tempa
const ease = (x) => (1 - Math.cos(Math.min(1, Math.max(0, x)) * Math.PI)) / 2
export const beat = (move, u) => { const [go, back] = move.up ? [0.38, 0.44] : [0.44, 0.38]; return u < 0.5 ? ease((u - 0.02) / go) : 1 - ease((u - 0.54) / back) }
// Dłoń krąży wokół barku, a stopa wokół kolana lub biodra, zamiast iść na skróty po prostej
function arc(p, q, k) {
  const a = Math.hypot(...p), b = Math.hypot(...q), c = Math.min(1, Math.max(-1, p.reduce((s, x, i) => s + x * q[i], 0) / (a * b || 1))), w = Math.acos(c)
  if (w < 0.02 || w > 3.1) return mix(p, q, k)
  const s = Math.sin(w), m = Math.sin((1 - k) * w) / s / a, n = Math.sin(k * w) / s / b, r = a + (b - a) * k
  return p.map((x, i) => (x * m + q[i] * n) * r)
}
const SHO = 15.4
export function poseAt(move, u) {
  const base = { ...REST, ...move.b }
  if (move.loop) return { ...base, ...move.loop(u) }
  const [p, q] = move.p.map((x) => ({ ...base, ...x })), k = move.hold ? (1 - Math.cos(u * 2 * Math.PI)) / 2 : beat(move, u % 1), out = {}
  for (const key of Object.keys(p)) out[key] = q[key] === undefined ? p[key] : mix(p[key], q[key], k)
  for (const [h, w] of [['A', 'w'], ['B', 'w2']]) if (p[h] && q[h]) {
    const a = p[w] ?? p.w, b = q[w] ?? q.w
    if (a === b) out[h] = arc(p[h], q[h], k)
    else { const r = arc([...p[h], a - SHO], [...q[h], b - SHO], k); out[h] = r.slice(0, 2); out[w] = r[2] + SHO }
  }
  for (const S of ['S', 'S2']) if (p[S] && q[S]) out[S] = armMix(p[S], q[S], k)
  if (move.bow) for (const h in move.bow) out[h] = [out[h][0] + move.bow[h] * Math.sin(k * Math.PI), out[h][1]] // dłonie idą łukiem z dala od tułowia
  if (move.hop) for (const f in move.hop) out[f] = Array.isArray(out[f]) ? [out[f][0], out[f][1] - move.hop[f] * Math.sin(k * Math.PI)] : [out[f], BALLY - move.hop[f] * Math.sin(k * Math.PI)]
  return out
}
export const jointsAt = (move, u) => { const p = poseAt(move, u), s = solve(p); Object.assign(s.J, { t: p.line === undefined ? p.t : (90 - p.line) * (p.supine ? -1 : 1), fa: p.fa }); return s }
export const gearAt = (move, s, start, u) => move.gear ? move.gear(s.J, start.J, s.G, u).flat() : []

// Faza powtórzenia: wysiłek z wydechem albo powrót z wdechem; przy ruchu w kółko i trzymaniu pozycji jej nie ma
export function phaseOf(move, u) { return move.loop || move.hold ? '' : (u % 1 < 0.5) === !!move.up ? 'effort' : 'back' }

// Skąd patrzeć: od strony mięśni, które pracują
const BACK = new Set(['glute', 'ham', 'lat', 'low', 'trap', 'calf', 'triceps'])
export const viewOf = (move) => [move.v ?? (move.m?.[0]?.every((z) => BACK.has(z)) ? 128 : 48), move.vp ?? 8]
// Punkty, które muszą zmieścić się w kadrze przez cały ruch
export const stillOf = (move) => move.loop ? 0.25 : 0.5
export function bounds(move, room = [9, 1.5, 3.2], only) {
  const start = jointsAt(move, 0), pts = []; let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]
  const shots = (only !== undefined ? [only] : [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].filter((u) => move.loop || u <= 0.5)).map((u) => [jointsAt(move, u), u])
  const grow = (p, r) => { for (const d of [[r, 0, 0], [0, r, 0], [0, 0, r]]) for (const s of [1, -1]) { const q = p.map((x, i) => x + d[i] * s); pts.push(q); lo = lo.map((x, i) => Math.min(x, q[i])); hi = hi.map((x, i) => Math.max(x, q[i])) } }
  for (const [{ J }] of shots) { for (const k of ['s1', 's2', 'e1', 'e2', 'h1', 'h2', 'k1', 'k2']) grow(at(...J[k]), 0.9); for (const k of ['a', 'b']) grow(at(...J[k]), 0.7); for (const k of ['f', 'g', 't1', 't2']) grow(at(...J[k]), 0.65); grow(at(...J.head), 1.15) }
  const a = lo.map((x, i) => x - room[i]), b = hi.map((x, i) => x + room[i])
  for (const [s, u] of shots) for (const g of gearAt(move, s, start, u)) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const v = [x * g.size[0], y * g.size[1], z * g.size[2]], q = [0, 1, 2].map((i) => g.at[i] + g.R[i] * v[0] + g.R[3 + i] * v[1] + g.R[6 + i] * v[2]); pts.push(q.map((c, i) => Math.min(b[i], Math.max(a[i], c)))) }
  return pts
}
