// Szkielet postaci 3D: z kilku liczb opisujących pozę wylicza obrót i położenie każdej kości. Sama matematyka, bez przeglądarki.
// Jednostki pozy jak na kartce z widokiem z boku: x do przodu, y w dół, podłoga na FLOOR; w to odległość w bok od środka ciała.
// W przestrzeni: x w lewo od postaci, y w górę, z do przodu, w decymetrach (1 dm = U jednostek pozy).
import { CENTER, SIDE, HEAD, TIP } from './bones.js'

export const U = 6.9, FLOOR = 138.9, RAD = Math.PI / 180
export const BONES = [...CENTER, ...SIDE.map((n) => n + '.L'), ...SIDE.map((n) => n + '.R')]
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const lerp = (a, b, k) => add(a, sub(b, a), k), perp = (v, d) => unit(add(v, d, -dot(v, d)))
// Macierze 3×3 kolumnami
export const mul = (A, B) => [0, 1, 2].flatMap((c) => apply(A, [B[c * 3], B[c * 3 + 1], B[c * 3 + 2]])), flipT = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]]
export const apply = (A, v) => [A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2], A[2] * v[0] + A[5] * v[1] + A[8] * v[2]]
export const rot = (axis, deg) => { const [x, y, z] = unit(axis), c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c] }
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1]
// Obrót przenoszący układ (kierunek d, pomocniczy p) na (e, q)
const frame = (d, p) => { const a = unit(d), b = perp(p, a); return [...a, ...b, ...cross(a, b)] }
const align = (d, p, e, q) => mul(frame(e, q), flipT(frame(d, p)))
// Najkrótszy obrót z a na b i ułamek obrotu
const swing = (a, b) => { const c = cross(a, b), l = len(c); return l < 1e-5 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : rot(c, Math.atan2(l, dot(a, b)) / RAD) }
const part = (R, k) => { const v = [R[5] - R[7], R[6] - R[2], R[1] - R[3]], l = len(v); return l < 1e-5 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : rot(v, Math.atan2(l, R[0] + R[4] + R[8] - 1) / RAD * k) }
const mirror = (v) => [-v[0], v[1], v[2]], mirrorM = (R) => [R[0], -R[1], -R[2], -R[3], R[4], R[5], -R[6], R[7], R[8]]
export const at = (x, y, w = 0) => [w / U, (FLOOR - y) / U, (x - 100) / U]
export const flat = (v) => [100 + v[2] * U, FLOOR - v[1] * U, v[0] * U]

const limbs = { up: sub(HEAD.fa, HEAD.ua), fore: sub(HEAD.hand, HEAD.fa), th: sub(HEAD.sh, HEAD.th), sh: sub(HEAD.ft, HEAD.sh) }
const L = Object.fromEntries(Object.entries(limbs).map(([k, v]) => [k, len(v)]))
const ELBOW = unit(cross(limbs.up, limbs.fore)), KNEE = perp(X, unit(limbs.th)), KNEE2 = perp(X, unit(limbs.sh))
// Dłoń: palce, oś chwytu (od wskazującego do małego) i strona wewnętrzna, po której leży kciuk
const FING = unit(sub(lerp(HEAD.f21, HEAD.f51, 0.45), HEAD.hand)), GRIP = perp(sub(HEAD.f51, HEAD.f21), FING), n0 = cross(FING, GRIP), SIGN = Math.sign(dot(sub(TIP.f13, HEAD.hand), n0)), PALM = n0.map((x) => x * SIGN)
const GR = 0.86
// Kciuk przy chwycie: trzy człony idą od spodu drążka i zamykają się na palcu wskazującym (udział kierunku palców, wnętrza dłoni i osi chwytu)
const THUMB = [[0.45, 0.8, -0.25], [0.72, 0.62, 0.1], [0.92, -0.12, 0.42]].map(([a, b, c]) => unit(add(add(FING.map((x) => x * a), PALM, b), GRIP, c))), TREST = [sub(HEAD.f12, HEAD.f11), sub(HEAD.f13, HEAD.f12), sub(TIP.f13, HEAD.f13)].map(unit)
// Przy zaciśniętej dłoni palce schodzą się do siebie, zamiast rozchodzić się na boki
const CLOSE = [2, 3, 4, 5].map((f) => { const d = unit(sub(HEAD[`f${f}2`], HEAD[`f${f}1`])); return [d, unit(add(d, GRIP, -dot(d, GRIP)))] })
const MID = [0, HEAD.th[1], HEAD.th[2]]

// Dwie kości od s do celu; zgięcie w stronę pole
function bend(s, t, a, b, pole) {
  const v = sub(t, s), d = len(v) || 0.01, dir = unit(v), r = Math.min(Math.max(d, Math.abs(a - b) + 0.1), (a + b) * 0.998)
  const x = (r * r + a * a - b * b) / (2 * r), h = Math.sqrt(Math.max(0, a * a - x * x)), out = perp(pole, dir)
  return [add(add(s, dir, x), out, h), add(s, dir, r)]
}
export const REST = { h: [95, 74], t: 0, n: 0, c: 0, r: 0, l: 0, tw: 0, fa: 0, up: 0, w: 17, fw: 10, fy: 10, kw: 0.22, gr: 0 }

// Zwraca { M: 12 liczb na kość (obrót i przesunięcie), J: punkty ciała w jednostkach pozy, G: osie chwytu }
export function solve(p) {
  const M = {}, pos = {}, J = {}, G = {}, turn = (yaw, roll, pitch) => mul(mul(rot(Y, yaw), rot(Z, roll)), rot(X, pitch)), bow = p.c * 4.5
  const root = at(p.h[0], p.h[1], p.hw || 0), set = (b, R, q) => { M[b] = R; pos[b] = q }, next = (b, parent) => add(pos[parent], apply(M[parent], sub(HEAD[b], HEAD[parent])))
  const spin = (k, yaw = p.r + p.tw * k) => turn(yaw, p.l + (p.ls || 0) * k, p.t + bow * (k * 1.1 - 0.6))
  set('hip', spin(0), [0, 0, 0]); pos.hip = add(root, apply(M.hip, sub(HEAD.hip, MID)))
  set('low', spin(0.25), next('low', 'hip')); set('mid', spin(0.6), next('mid', 'low')); set('chest', spin(1), next('chest', 'mid'))
  const look = (k) => turn(p.r + p.tw + (p.ny || 0) * k, p.l + (p.ls || 0) + (p.nl || 0) * k, p.t + bow * 0.5 + p.n * k)
  set('neck', look(0.5), next('neck', 'chest')); set('head', look(1), next('head', 'neck'))
  for (const s of ['R', 'L']) {
    const near = s === 'R', m = near ? mirror : (v) => v, mm = near ? mirrorM : (R) => R, pick = (k, k2) => near ? p[k] : p[k2] ?? p[k], b = (n) => n + '.' + s
    const put = (n, R, q) => { M[b(n)] = mm(R); pos[b(n)] = m(q) }, chest = mm(M.chest), hips = mm(M.hip), from = (n, parent, R) => add(m(pos[parent]), apply(R, sub(HEAD[n], HEAD[parent])))
    // Ręka
    const clav = from('clav', 'chest', chest), rel = near ? p.A : p.B ?? (p.b ? null : p.A), abs = near ? (p.A ? null : p.a) : p.B ? null : p.b ?? p.a, w = pick('w', 'w2') / U
    const sh0 = add(clav, apply(chest, sub(HEAD.ua, HEAD.clav))), cf = near ? p.C : p.C2 ?? (p.B || p.b ? null : p.C), goal = cf ? add(add(apply(chest, [w, cf[1] / U, cf[0] / U]), m(pos.chest)), apply(chest, sub([0, HEAD.ua[1], HEAD.ua[2]], HEAD.chest))) : abs && !rel ? [w, ...at(...abs).slice(1)] : [w + (p.follow === false ? 0 : m(pos.chest)[0]), sh0[1] - (rel || [2, 38])[1] / U, sh0[2] + (rel || [2, 38])[0] / U]
    const lift = Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(goal, sh0)), apply(chest, [0, -1, 0]))))) / RAD
    const raise = Math.max(0, lift - 50) * 0.24 + pick('up', 'up2') * 3.2, reach = Math.max(-14, Math.min(14, dot(unit(sub(goal, sh0)), apply(chest, Z)) * 13 + (p.sc || 0)))
    const Rc = mul(chest, mul(rot(Y, -reach), rot(Z, raise))), sho = add(clav, apply(Rc, sub(HEAD.ua, HEAD.clav)))
    const pole = pick('E', 'E2') || [0.45, -0.25, -1], out = pick('ew', 'ew2') ? pick('E', 'E2') : apply(chest, pole), gr = pick('gr', 'gr2'), fist = pick('curl', 'curl2') ?? (gr === 'flat' ? 0.1 : 1)
    let wrist = goal, el, Rh, fd
    for (let i = 0; i < 3; i++) {
      el = bend(sho, wrist, L.up, L.fore, out)[0]; fd = unit(sub(wrist, el))
      if (gr === 'flat') { const fwd = perp(pick('fd', 'fd2') || [-0.12, 0, 1], Y); Rh = align(FING, PALM, fwd, [0, -1, 0]) }
      else if (typeof gr === 'number') { const side = Math.abs(fd[0]) > 0.97 ? [0, -1, 0] : X.map((x) => -x); Rh = align(FING, PALM, fd, apply(rot(fd, -gr), perp(side, fd))) }
      else { const g = unit(gr); Rh = align(GRIP, FING, g, Math.abs(dot(g, fd)) > 0.96 ? apply(chest, Z) : add(fd, pick('fd', 'fd2') || [0, 0, 0])) }
      wrist = add(goal, apply(Rh, add(FING.map((x) => x * GR), PALM, gr === 'flat' ? 0.2 : 0.38)), -1)
    }
    const [elbow, hand] = bend(sho, wrist, L.up, L.fore, out), ud = unit(sub(elbow, sho)); fd = unit(sub(hand, elbow))
    const bent = cross(ud, fd), hinge = len(bent) > 0.03 ? unit(bent) : perp(cross(ud, add(wrist, out, -1)), ud)
    const Ru = align(limbs.up, ELBOW, ud, hinge), Rf = align(limbs.fore, ELBOW, fd, hinge), Rs = mul(swing(apply(Rc, unit(limbs.up)), ud), Rc), half = (A, B, k) => mul(part(mul(B, flipT(A)), k), A)
    const Rw = mul(swing(apply(Rh, FING), fd), Rh) // skręt dłoni rozłożony na przedramię
    const Rt = align(limbs.fore, GRIP, fd, apply(Rw, GRIP)), Rf0 = align(limbs.fore, GRIP, fd, apply(Rf, GRIP))
    put('clav', Rc, clav); put('ua', half(Rs, Ru, 0.45), sho); put('ua2', Ru, add(sho, apply(M[b('ua')] && mm(M[b('ua')]), sub(HEAD.ua2, HEAD.ua)))); put('fa', half(Rf0, Rt, 0.12), elbow)
    put('fa2', half(Rf0, Rt, 0.6), add(elbow, fd, len(sub(HEAD.fa2, HEAD.fa)))); put('hand', Rh, hand)
    for (let f = 1; f <= 5; f++) {
      let R = Rh, q = hand, was = 'hand'
      for (let k = 1; k <= 3; k++) {
        const n = `f${f}${k}`; q = add(q, apply(R, sub(HEAD[n], HEAD[was]))); was = n
        const deg = [50, 78, 44][k - 1]
        R = f === 1 ? mul(Rh, swing(TREST[k - 1], unit(lerp(TREST[k - 1], THUMB[k - 1], fist)))) : mul(mul(R, rot(GRIP, -SIGN * (deg * fist - (1 - fist) * [14, 16, 8][k - 1]))), k > 1 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : swing(CLOSE[f - 2][0], unit(lerp(...CLOSE[f - 2], fist))))
        put(n, R, q)
      }
    }
    // Noga
    const foot = near ? p.f : p.g ?? p.f, fw = pick('fw', 'gw') / U, hip = add(m(root), apply(hips, sub(HEAD.th, MID))), ank = [fw, ...at(...(foot || [p.h[0], 134])).slice(1)]
    const kp = near ? p.K : p.K2 ?? p.K, kPole = kp || [pick('kw', 'kw2'), 0.12, 1], [knee, an] = bend(hip, ank, L.th, L.sh, p.kn ? kPole : apply(hips, kPole)), td = unit(sub(knee, hip)), sd = unit(sub(an, knee))
    const kb = cross(sd, td), side = len(kb) > 0.05 ? unit(kb) : perp(cross(sub(add(hip, kPole, 3), hip), td).map((x) => -x), td), out2 = dot(side, apply(hips, X)) < 0 ? side.map((x) => -x) : side
    const Rt2 = align(limbs.th, KNEE, td, out2), Rk = align(limbs.sh, KNEE2, sd, out2), Rts = mul(swing(apply(hips, unit(limbs.th)), td), hips), fa = near ? p.fa : p.ga ?? p.fa, fy = pick('fy', 'gy'), roll = rot(Z, (p.fl || 0) * (near ? -1 : 1)), Ra = mul(roll, mul(rot(Y, fy), rot(X, fa)))
    put('th', half(Rts, Rt2, 0.5), hip); put('th2', Rt2, add(hip, apply(half(Rts, Rt2, 0.5), sub(HEAD.th2, HEAD.th)))); put('sh', Rk, knee); put('ft', Ra, an)
    const toe = add(an, apply(Ra, sub(HEAD.toe, HEAD.ft))), flatK = p.toe !== undefined ? 1 : fa > 8 && fa < 100 ? Math.max(0, Math.min(1, (0.62 - toe[1]) / 0.35)) : 0, tp = p.toe ?? 0
    put('toe', flatK ? mul(roll, mul(rot(Y, fy), rot(X, fa + (Math.max(tp, fa - 62) - fa) * flatK))) : Ra, toe)
    const N = near ? { s1: sho, e1: elbow, a: goal, h1: hip, k1: knee, f: an, t1: toe } : { s2: sho, e2: elbow, b: goal, h2: hip, k2: knee, g: an, t2: toe }
    const grab = add(hand, apply(Rh, add(FING.map((x) => x * GR), PALM, gr === 'flat' ? 0.2 : 0.38)))
    for (const k in N) J[k] = flat(m(k === 'a' || k === 'b' ? grab : N[k]))
    G[near ? 'a' : 'b'] = m(apply(Rh, GRIP)); G[near ? 'pa' : 'pb'] = m(apply(Rh, PALM)); G[near ? 'fa' : 'fb'] = m(apply(Rh, FING))
  }
  J.hip = flat(root); J.sho = flat(lerp(at(...J.s1), at(...J.s2), 0.5)); J.head = flat(add(pos.head, apply(M.head, [0, 0.8, 0.25])))
  const out = new Float32Array(BONES.length * 12)
  BONES.forEach((b, i) => { const R = M[b], rest = b.endsWith('.R') ? mirror(HEAD[b.slice(0, -2)]) : HEAD[b.replace('.L', '')], t = sub(pos[b], apply(R, rest)); for (let r = 0; r < 3; r++) { out[i * 12 + r * 4] = R[r]; out[i * 12 + r * 4 + 1] = R[3 + r]; out[i * 12 + r * 4 + 2] = R[6 + r]; out[i * 12 + r * 4 + 3] = t[r] } })
  return { M: out, J, G, R: { chest: M.chest, hip: M.hip, head: M.head } }
}
