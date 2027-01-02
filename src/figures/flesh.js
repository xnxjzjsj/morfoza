// Mięśnie i skóra w ruchu: gdy staw się zgina, ciało nie tylko obraca się razem z kością, ale też zmienia kształt (pośladek, pacha, naramienny, zgięty łokieć).
// Poprawki pochodzą z modelu Momentum Human Rig, wyuczonego na skanach ludzi; figura/pakuj.py zostawia z niego po kilka kształtów na okolicę ciała.
import { CENTER, JOINTS, SIDE } from './bones.js'

const idx = (bone, other) => { const c = CENTER.indexOf(bone); return c >= 0 ? c : CENTER.length + SIDE.indexOf(bone) + (other ? SIDE.length : 0) }
const TABLE = JOINTS.map(([at, a, b, far, ...Q]) => ({ at: at * 6, a: [idx(a, far), idx(a, !far)], b: [idx(b, far), idx(b, !far)], far, Q }))

export function flesh(buf) {
  const d = new DataView(buf), [units, shapes, feats, n] = [4, 6, 8, 10].map((o) => d.getUint16(o, true)), top = d.getFloat32(12, true); let o = 20
  const take = (T, c) => { const a = new T(buf.slice(o, o + c * T.BYTES_PER_ELEMENT)); o += c * T.BYTES_PER_ELEMENT; return a }
  const feat = take(Uint16Array, feats), count = take(Uint16Array, units), total = count.reduce((s, x) => s + x, 0), from = take(Uint16Array, total), w = take(Int16Array, total); o += -o & 3
  const size = take(Float32Array, units), mix = take(Int8Array, units * shapes), row = (n + 7) >> 3, mask = take(Uint8Array, row * shapes), K = []; let all = 0
  for (let s = 0; s < shapes; s++) { const v = []; for (let i = 0; i < n; i++) if (mask[s * row + (i >> 3)] & 128 >> (i & 7)) v.push(i); K.push({ v: Uint16Array.from(v), at: all }); all += v.length }
  const D = take(Int8Array, all * 3), src = Array.from(from, (i) => feat[i]), x = new Float32Array(750), c = new Float32Array(shapes), g = (M, i, r, k) => M[i * 12 + r * 4 + k]
  // side: 0 lewa połowa ciała, 1 prawa (liczona jak lewa w lustrze). Dodaje przesunięcia punktów do out.
  return (M, side, out) => {
    x.fill(0)
    for (const t of TABLE) { // zgięcie stawu w osiach tego stawu: Qᵀ · Aᵀ · B · Q
      const a = t.a[side], b = t.b[side], Q = t.Q, R = [0, 0, 0, 0, 0, 0, 0, 0, 0], flip = (side === 1) !== (t.far === 1)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < 3; k++) s += g(M, a, k, i) * g(M, b, k, j); R[i * 3 + j] = flip && (i === 0) !== (j === 0) ? -s : s }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) s += Q[p * 3 + i] * R[p * 3 + q] * Q[q * 3 + j]; x[t.at + i * 3 + j] = s - (i === j ? 1 : 0) }
    }
    c.fill(0)
    for (let u = 0, k = 0; u < units; u++) { let s = 0; for (const e = k + count[u]; k < e; k++) s += w[k] * x[src[k]]; if (s > 0) { s *= top / 32767 * size[u] / 127; for (let r = 0; r < shapes; r++) c[r] += s * mix[u * shapes + r] } }
    for (let r = 0; r < shapes; r++) { const s = c[r] / 127; if (Math.abs(s) < 2e-5) continue; const { v, at } = K[r]; for (let i = 0; i < v.length; i++) { const p = v[i] * 3; out[p] += s * D[at + i]; out[p + 1] += s * D[all + at + i]; out[p + 2] += s * D[all * 2 + at + i] } }
  }
}
