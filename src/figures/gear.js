// Sprzęt jako proste bryły. Punkty [x, y, w] w jednostkach pozy, jak w rig.js; zwracane bryły są już w decymetrach.
import { U, at, add, cross, dot, len, rot, sub, unit } from './rig.js'

const P = (p, w = 0) => at(p[0], p[1], p[2] ?? w), mid = (a, b) => a.map((x, i) => (x + b[i]) / 2)
// Obrót, który stawia oś y bryły wzdłuż d, a oś x możliwie blisko p
const along = (d, p = [1, 0, 0]) => { const y = unit(d), q = Math.abs(dot(y, p)) > 0.98 ? [0, 0, 1] : p, x = unit(add(q, y, -dot(q, y))); return [...x, ...y, ...cross(x, y)] }
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1]
export const tube = (a, b, r, m = 'rig') => ({ k: 'cyl', at: mid(a, b), size: [r, len(sub(b, a)) / 2, r], R: along(sub(b, a)), m })
export const ball = (p, r, m = 'rig', w) => ({ k: 'ball', at: P(p, w), size: [r / U, r / U, r / U], R: I, m })
// Poduszka lub rama: odcinek w płaszczyźnie ruchu, grubość th i połowa szerokości hw w poprzek
export const pad = (x1, y1, x2, y2, th = 7, hw = 11, w = 0, m = 'pad') => { const a = P([x1, y1, w]), b = P([x2, y2, w]), t = th / 2 / U; return [{ k: 'box', at: mid(a, b), size: [hw / U, len(sub(b, a)) / 2 + t, t], R: along(sub(b, a)), round: Math.min(t, hw / U) * 0.55, m }] }
export const rig = (x1, y1, x2, y2, th = 3.4, ws = [0], m = 'rig') => ws.map((w) => { const a = P([x1, y1, w]), b = P([x2, y2, w]), t = th / 2 / U; return { k: 'box', at: mid(a, b), size: [t, len(sub(b, a)) / 2 + t, t], R: along(sub(b, a)), round: t * 0.35, m } })
export const cross_ = (x, y, hw, th = 3.4, m = 'rig') => [{ k: 'box', at: P([x, y, 0]), size: [hw / U, th / 2 / U, th / 2 / U], R: I, round: th / 2 / U * 0.35, m }]
export const bar = (x, y, hw, r = 1.1, m = 'steel') => [tube(P([x, y, -hw]), P([x, y, hw]), r / U, m)]
export const wire = (a, b) => [tube(P(a), P(b), 0.05, 'wire')]
export const band = (a, b, r = 0.9) => [tube(P(a), P(b), r / U, 'band')]
export const rope = (pts, r = 0.8, m = 'band') => pts.slice(1).flatMap((p, i) => [tube(P(pts[i]), P(p), r / U, m), ball(p, r, m)])
export const box = (x, y, w, hw = 24, y2 = 138.9) => { const a = P([x, y, hw]), b = P([x + w, y2, -hw]); return [{ k: 'box', at: mid(a, b), size: sub(a, b).map((v) => Math.abs(v) / 2), R: I, round: 0.16, m: 'dark' }] }
export const plate = (p, axis, r = 15.5, th = 3.4, m = 'plate') => ({ k: 'plate', at: P(p), size: [r / U, th / 2 / U, r / U], R: along(axis), m })
// Sztanga przez obie dłonie (albo punkt, gdy gryf leży na plecach); hw to połowa gryfu
export const barbell = (a, b, { r = 15.5, hw = 50, over = 9 } = {}) => {
  const p = P(a), q = P(b), d = unit(sub(q, p)), c = mid(p, q), e = (k) => add(c, d, k / U), s = [-1, 1], R = along(d)
  return [tube(e(-hw - over), e(hw + over), 0.14, 'steel'), ...s.map((k) => tube(e(k * (hw - 4)), e(k * (hw + over)), 0.24, 'steel')), ...s.flatMap((k) => [{ k: 'plate', at: e(k * hw), size: [r / U, 0.25, r / U], R, m: 'plate' }, { k: 'plate', at: e(k * (hw + 4)), size: [r * 0.72 / U, 0.2, r * 0.72 / U], R, m: 'plate' }])]
}
// Hantel w dłoni, wzdłuż osi chwytu
export const dumbbell = (p, axis, r = 5.2) => { const c = P(p), d = unit(axis), R = along(d); return [tube(add(c, d, -0.9), add(c, d, 0.9), 0.15, 'steel'), ...[-1, 1].map((k) => ({ k: 'hex', at: add(c, d, k * 1.12), size: [r / U, 0.5, r / U], R, m: 'plate' }))] }
export const ring = (p, axis, r, m = 'steel') => ({ k: 'ring', at: P(p), size: [r / U, r / U, r / U], R: along(axis), m })
export const disc = (p, r, th = 4, m = 'dark', axis = [1, 0, 0]) => ({ k: 'cyl', at: P(p), size: [r / U, th / 2 / U, r / U], R: along(axis), m })
export const handle = (p, axis, hw = 7) => { const c = P(p), d = unit(axis); return [tube(add(c, d, -hw / U), add(c, d, hw / U), 0.17, 'dark')] }
export { rot }
