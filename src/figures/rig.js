// Szkielet postaci 3D: z kilku liczb opisujących pozę wylicza obrót i położenie każdej kości. Sama matematyka, bez przeglądarki.
// Jednostki pozy jak na kartce z widokiem z boku: x do przodu, y w dół, podłoga na FLOOR; w to odległość w bok od środka ciała.
// W przestrzeni: x w lewo od postaci, y w górę, z do przodu, w decymetrach (1 dm = U jednostek pozy).
import { AXIS, CENTER, SIDE, HEAD, SOLE, TIP } from './bones.js'

export const U = 6.9, FLOOR = 134 + (HEAD.ft[1] - SOLE) * U, RAD = Math.PI / 180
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
const ELBOW = unit(cross(limbs.up, limbs.fore)), KNEE = perp(AXIS.knee, unit(limbs.th)), KNEE2 = perp(AXIS.knee, unit(limbs.sh))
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
// Kierunki z kątów anatomicznych (lewa strona ciała; prawa jest lustrem). Obie funkcje zwracają kierunek kości i kierunek, w którym zgina się następny staw.
// Ręka: wznos od opuszczonej, płaszczyzna (0 w bok, 90 w przód, -90 w tył), rotacja na zewnątrz. Noga: zgięcie biodra, odwiedzenie, rotacja na zewnątrz.
const turned = (d, v, out) => { const u = unit(d); return apply(mul(rot(u, out), swing([0, -1, 0], u)), v) }
const aim = (el, pl) => { const e = el * RAD, a = pl * RAD; return [Math.sin(e) * Math.cos(a), -Math.cos(e), Math.sin(e) * Math.sin(a)] }
// Ustawienie ręki [kierunek ramienia, kierunek zginania łokcia, zgięcie łokcia] z kątów i z tego, dokąd ma iść przedramię: dir w układzie klatki [na zewnątrz, w górę, do przodu], a przy podanym t względem podłogi
export function arm(el, pl, dir, elbow, t = 0) { const d = aim(el, pl), f = unit(apply(rot(X, -t), dir)); return [...d, ...perp(f, d), elbow ?? Math.atan2(len(cross(d, f)), dot(d, f)) / RAD] }
// Przejście między dwoma ustawieniami: obrót całego ramienia najkrótszą drogą, jak w panewce
export function armMix(a, b, k) {
  const full = (s) => s.length === 7 ? s : [...armTurn(s).flat(), s[3]]; a = full(a); b = full(b)
  const F = (s) => frame(s.slice(0, 3), s.slice(3, 6)), A = F(a), Q = mul(part(mul(F(b), flipT(A)), k), A)
  return [...Q.slice(0, 6), a[6] + (b[6] - a[6]) * k]
}
const armDir = (s) => s.length === 7 ? [s.slice(0, 3), s.slice(3, 6), s[6]] : [...armTurn(s), s[3]]
const armTurn = ([el, pl, ro]) => { const e = el * RAD, a = pl * RAD, d = [Math.sin(e) * Math.cos(a), -Math.cos(e), Math.sin(e) * Math.sin(a)]; return [d, turned(d, [0, 0, 1], -ro)] }
const legDir = ([fl, ab, ro]) => { const f = fl * RAD, a = ab * RAD, d = [Math.sin(a), -Math.cos(a) * Math.cos(f), Math.cos(a) * Math.sin(f)]; return [d, turned(d, [0, 0, -1], -ro)] }
// Biodra nad stopą: pochylenie goleni do przodu i zgięcie kolana dają ten sam ruch, jaki robi człowiek, a nie przesuwanie miednicy po linijce
export function hipsOver([shin, knee], foot, fw) {
  const s = shin * RAD, k = knee * RAD, z = Math.sin(s) * L.sh - Math.sin(k - s) * L.th, y = Math.cos(s) * L.sh + Math.cos(k - s) * L.th, d = Math.hypot(z, y), side = fw / U - HEAD.th[0], m = Math.sqrt(Math.max(0.01, d * d - side * side)) / d
  return [foot[0] + z * m * U, foot[1] - y * m * U]
}
// Kostka, gdy podbicie stopy (przód) stoi w miejscu, a pięta się unosi
const BALL = sub(HEAD.toe, HEAD.ft)
export const BALL_AT = BALL[2] * U, BALLY = 134 - BALL[1] * U
export const overBall = (b_, fa) => { const [x, y] = Array.isArray(b_) ? b_ : [b_, BALLY];  const r = fa * RAD, b = BALL[1], c = BALL[2]; return [x - (c * Math.cos(r) + b * Math.sin(r)) * U, y + (b * Math.cos(r) - c * Math.sin(r)) * U] }
export const REST = { h: [95, 74], t: 0, c: 0, r: 0, l: 0, tw: 0, fa: 0, up: 0, w: 17, fw: 10, fy: 10, gr: 0 }

// Zwraca { M: 12 liczb na kość (obrót i przesunięcie), J: punkty ciała w jednostkach pozy, G: osie chwytu }
export function solve(q) {
  const p = { ...q }
  if (p.sp !== undefined) p.c = p.sp / 4.95
  if (p.ball !== undefined) p.f = overBall(p.ball, p.fa)
  if (p.ball2 !== undefined) p.g = overBall(p.ball2, p.ga)
  if (p.line !== undefined) { const a = p.line * RAD, d = (L.th + L.sh - 0.05) * U, s = p.supine ? -1 : 1; p.h = [p.f[0] + d * Math.cos(a) * s, p.f[1] - d * Math.sin(a)]; p.t = (90 - p.line) * s } // ciało proste jak deska, nachylone do podłogi
  if (p.Q) p.h = hipsOver(p.Q, p.f, p.fw)
  p.n ??= p.t > 0 && p.t < 100 ? -0.6 * Math.min(p.t, 45) : 0 // wzrok przed siebie, a nie w podłogę
  if (p.hold) { const s = solve({ ...p, hold: null, h: p.h || [100, 70] }), [x, y] = p.hold; p.h = [(p.h || [100, 70])[0] + x - s.J.a[0], (p.h || [100, 70])[1] + y - s.J.a[1]] }
  const M = {}, pos = {}, J = {}, G = {}, turn = (yaw, roll, pitch) => mul(mul(rot(Y, yaw), rot(Z, roll)), rot(X, pitch)), bow = p.c * 4.5
  const root = at(p.h[0], p.h[1], p.hw || 0), set = (b, R, q) => { M[b] = R; pos[b] = q }, next = (b, parent) => add(pos[parent], apply(M[parent], sub(HEAD[b], HEAD[parent])))
  const spin = (k, yaw = p.r + p.tw * k) => turn(yaw, p.l + (p.ls || 0) * k, p.t + bow * (k * 1.1 - 0.6))
  set('hip', spin(0), [0, 0, 0]); pos.hip = add(root, apply(M.hip, sub(HEAD.hip, MID)))
  set('low', spin(0.25), next('low', 'hip')); set('mid', spin(0.6), next('mid', 'low')); set('up', spin(0.8), next('up', 'mid')); set('chest', spin(1), next('chest', 'up'))
  const look = (k) => turn(p.r + p.tw + (p.ny || 0) * k, p.l + (p.ls || 0) + (p.nl || 0) * k, p.t + bow * 0.5 + p.n * k)
  set('neck', look(0.5), next('neck', 'chest')); set('head', look(1), next('head', 'neck'))
  for (const s of ['R', 'L']) {
    const near = s === 'R', m = near ? mirror : (v) => v, mm = near ? mirrorM : (R) => R, pick = (k, k2) => near ? p[k] : p[k2] ?? p[k], b = (n) => n + '.' + s
    const put = (n, R, q) => { M[b(n)] = mm(R); pos[b(n)] = m(q) }, chest = mm(M.chest), hips = mm(M.hip), from = (n, parent, R) => add(m(pos[parent]), apply(R, sub(HEAD[n], HEAD[parent])))
    // Ręka
    const clav = from('clav', 'chest', chest), rel = near ? p.A : p.B ?? (p.b ? null : p.A), abs = near ? (p.A ? null : p.a) : p.B ? null : p.b ?? p.a, w = pick('w', 'w2') / U
    const sh0 = add(clav, apply(chest, sub(HEAD.ua, HEAD.clav))), cf = near ? p.C : p.C2 ?? (p.B || p.b ? null : p.C), goal = cf ? add(add(apply(chest, [w, cf[1] / U, cf[0] / U]), m(pos.chest)), apply(chest, sub([0, HEAD.ua[1], HEAD.ua[2]], HEAD.chest))) : abs && !rel ? [w, ...at(...abs).slice(1)] : [w + (p.follow === false ? 0 : m(pos.chest)[0]), sh0[1] - (rel || [2, 38])[1] / U, sh0[2] + (rel || [2, 38])[0] / U]
    const fk = near ? p.S : p.S2 ?? p.S, set_ = near ? p.A || p.a || p.C : p.B || p.b || p.C2 || (!p.S2 && (p.A || p.a || p.C)), dirs = fk && armDir(fk), free = fk && !set_, along = free ? apply(chest, dirs[0]) : unit(sub(goal, sh0))
    const lift = Math.acos(Math.max(-1, Math.min(1, dot(along, apply(chest, [0, -1, 0]))))) / RAD
    const raise = Math.max(0, lift - 25) ** 2 / (Math.max(0, lift - 25) + 12) * 0.215 + pick('up', 'up2') * 3.2, reach = Math.max(-16, Math.min(18, dot(along, apply(chest, Z)) * 13 + (pick('sc', 'sc2') || 0)))
    const Rc = mul(chest, mul(rot(Y, -reach), rot(Z, raise))), sho = add(clav, apply(Rc, sub(HEAD.ua, HEAD.clav)))
    const pole = pick('E', 'E2') || [0.45, -0.25, -1], out = pick('ew', 'ew2') ? pick('E', 'E2') : apply(chest, pole), gr = pick('gr', 'gr2'), fist = pick('curl', 'curl2') ?? (gr === 'flat' || gr === 'up' ? 0.1 : 1)
    let wrist = goal, el, Rh, fd, pole2 = out, aim_ = goal
    if (fk) { // z kątów: łokieć i nadgarstek wprost, a gdy dłoń ma trafić w konkretny punkt, kąty mówią, gdzie jest łokieć
      const [d, b] = dirs.map((v) => apply(chest, v)), k = Math.max(3, dirs[2]) * RAD; fd = unit(add(d.map((x) => x * Math.cos(k)), b, Math.sin(k))); pole2 = unit(sub(d, fd)); el = add(sho, d, L.up); wrist = add(el, fd, L.fore)
      const wide = pick('W', 'W2'); if (free && wide !== undefined) { aim_ = add(wrist, fd, gr === 'up' ? 0.2 : GR); aim_ = [wide / U, aim_[1], aim_[2]] }
    }
    const held = fk && free && pick('W', 'W2') === undefined
    for (let i = 0; i < (held ? 1 : 4); i++) {
      if (!held) { el = bend(sho, wrist, L.up, L.fore, pole2)[0]; fd = unit(sub(wrist, el)) }
      const pr = !near && p.gr2 !== undefined ? p.pr2 : pick('pr', 'pr2')
      if (pr !== undefined) { const ax = unit(cross(unit(sub(el, sho)), add(fd, pole2, -0.02))), pl = apply(rot(fd, pr), ax), wf = pick('wf', 'wf2') || 0, x = cross(pl, fd); Rh = mul(rot(x, -wf), align(FING, PALM, fd, pl)) }
      else if (gr === 'flat') { const fwd = unit(add(perp(pick('fd', 'fd2') || [-0.12, 0, 1], Y), Y, -0.16)); Rh = align(FING, PALM, fwd, [0, -1, 0]) }
      else if (gr === 'up') Rh = align(FING, PALM, perp(pick('fd', 'fd2'), Y), Y)
      else if (typeof gr === 'number') { const side = Math.abs(fd[0]) > 0.97 ? [0, -1, 0] : X.map((x) => -x); Rh = align(FING, PALM, fd, apply(rot(fd, -gr), perp(side, fd))) }
      else { const g0 = unit(gr), lean = dot(g0, fd), g = Math.abs(lean) < 0.85 ? unit(add(g0, fd, -0.42 * lean)) : g0; Rh = align(GRIP, FING, g, Math.abs(dot(g, fd)) > 0.96 ? apply(chest, Z) : add(fd, pick('fd', 'fd2') || [0, 0, 0])) }
      if (!held) wrist = add(aim_, apply(Rh, add(FING.map((x) => x * GR), PALM, gr === 'flat' || gr === 'up' ? 0.2 : 0.38)), -1)
    }
    const [elbow, hand] = held ? [el, wrist] : bend(sho, wrist, L.up, L.fore, pole2), ud = unit(sub(elbow, sho)); fd = unit(sub(hand, elbow))
    const bent = cross(ud, fd), hinge = len(bent) > 0.06 ? unit(bent) : perp(cross(ud, pole2.map((x) => -x)), ud)
    const Ru = align(limbs.up, ELBOW, ud, hinge), Rf = align(limbs.fore, ELBOW, fd, hinge), Rs = mul(swing(apply(Rc, unit(limbs.up)), ud), Rc), half = (A, B, k) => mul(part(mul(B, flipT(A)), k), A)
    const Rw = mul(swing(apply(Rh, FING), fd), Rh) // skręt dłoni rozłożony na przedramię
    const Rt = align(limbs.fore, GRIP, fd, apply(Rw, GRIP)), Rf0 = align(limbs.fore, GRIP, fd, apply(Rf, GRIP))
    put('clav', Rc, clav); for (let k = 0; k < 4; k++) put('ua' + k, half(Rs, Ru, k / 4), add(sho, ud, L.up * k / 4)); put('ua', Ru, sho) // skręt rośnie od barku do łokcia
    put('fa', Rf0, elbow); for (let k = 1; k < 5; k++) put('fa' + k, half(Rf0, Rt, k / 5), add(elbow, fd, L.fore * k / 5)); put('wr', Rt, hand); put('hand', Rh, hand)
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
    const foot = near ? p.f : p.g ?? p.f, fw = pick('fw', 'gw') / U, hip = add(m(root), apply(hips, sub(HEAD.th, MID))), lk = near ? p.D : p.D2 ?? (p.g ? null : p.D), ld = lk && legDir(lk).map((v) => apply(hips, v)), ank = lk ? add(add(hip, ld[0], L.th), add(ld[0].map((x) => x * Math.cos(lk[3] * RAD)), ld[1], Math.sin(lk[3] * RAD)), L.sh) : [fw, ...at(...(foot || [p.h[0], 134])).slice(1)]
    const kp = lk ? ld[1].map((x) => -x) : near ? p.K : p.K2 ?? p.K, kw = pick('kw', 'kw2'), fy = pick('fy', 'gy'), fa = near ? p.fa : p.ga ?? p.fa, roll = rot(Z, (p.fl || 0) * (near ? -1 : 1)), sole = mul(roll, mul(rot(Y, fy), rot(X, fa))), kPole = kp || (kw === undefined ? cross(unit(sub(ank, hip)), apply(sole, X)) : [kw, 0.12, 1]), [knee, an] = bend(hip, ank, L.th, L.sh, p.kn || lk || (!kp && kw === undefined) ? kPole : apply(hips, kPole)), td = unit(sub(knee, hip)), sd = unit(sub(an, knee))
    const kb = cross(sd, td), side = len(kb) > 0.05 ? unit(kb) : perp(cross(sub(add(hip, kPole, 3), hip), td).map((x) => -x), td), out2 = dot(side, apply(hips, X)) < 0 ? side.map((x) => -x) : side
    const Rt2 = align(limbs.th, KNEE, td, out2), Rk = align(limbs.sh, KNEE2, sd, out2), Rts = mul(swing(apply(hips, unit(limbs.th)), td), hips), an_ = pick('an', 'an2'), Ra = an_ === undefined ? sole : (() => { const front = perp(cross(out2, sd).map((x) => -x), sd), r = an_ * RAD; return align(Z, Y, add(front.map((x) => x * Math.cos(r)), sd, -Math.sin(r)), add(sd.map((x) => -x * Math.cos(r)), front, -Math.sin(r))) })()
    for (let k = 0; k < 4; k++) put('th' + k, half(Rts, Rt2, k / 4), add(hip, td, L.th * k / 4)); put('th', Rt2, hip)
    const Rks = mul(swing(apply(Ra, unit(limbs.sh)), sd), Ra); put('sh', Rk, knee); for (let k = 1; k < 5; k++) put('sh' + k, half(Rk, Rks, k / 5), add(knee, sd, L.sh * k / 5)); put('ft', Ra, an)
    const toe = add(an, apply(Ra, sub(HEAD.toe, HEAD.ft))), flatK = an_ !== undefined ? 0 : p.toe !== undefined ? 1 : fa > 8 && fa < 100 ? Math.max(0, Math.min(1, (0.62 - toe[1]) / 0.35)) : 0, tp = p.toe ?? 0
    put('toe', flatK ? mul(roll, mul(rot(Y, fy), rot(X, fa + (Math.max(tp, fa - 62) - fa) * flatK))) : Ra, toe)
    const N = near ? { s1: sho, e1: elbow, a: goal, h1: hip, k1: knee, f: an, t1: toe } : { s2: sho, e2: elbow, b: goal, h2: hip, k2: knee, g: an, t2: toe }
    const grab = add(hand, apply(Rh, add(FING.map((x) => x * GR), PALM, gr === 'flat' || gr === 'up' ? 0.2 : 0.38)))
    J.miss = Math.max(J.miss || 0, held ? 0 : len(sub(add(hand, apply(Rh, add(FING.map((x) => x * GR), PALM, gr === 'flat' || gr === 'up' ? 0.2 : 0.38))), aim_)) * U, lk ? 0 : len(sub(an, ank)) * U)
    for (const k in N) J[k] = flat(m(k === 'a' || k === 'b' ? grab : N[k]))
    G[near ? 'a' : 'b'] = m(apply(Rh, GRIP)); G[near ? 'pa' : 'pb'] = m(apply(Rh, PALM)); G[near ? 'fa' : 'fb'] = m(apply(Rh, FING))
  }
  J.hip = flat(root); J.sho = flat(lerp(at(...J.s1), at(...J.s2), 0.5)); J.head = flat(add(pos.head, apply(M.head, [0, 0.8, 0.25])))
  const out = new Float32Array(BONES.length * 12)
  BONES.forEach((b, i) => { const R = M[b], rest = b.endsWith('.R') ? mirror(HEAD[b.slice(0, -2)]) : HEAD[b.replace('.L', '')], t = sub(pos[b], apply(R, rest)); for (let r = 0; r < 3; r++) { out[i * 12 + r * 4] = R[r]; out[i * 12 + r * 4 + 1] = R[3 + r]; out[i * 12 + r * 4 + 2] = R[6 + r]; out[i * 12 + r * 4 + 3] = t[r] } })
  return { M: out, J, G, R: { chest: M.chest, hip: M.hip, head: M.head } }
}
