// Czy człowiek tak potrafi: kąty w stawach przez cały ruch, części ciała, które nie mogą przez siebie przechodzić, i proporcje sylwetki
import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, BONES, cross, dot, flipT, len, mul, RAD, sub, unit } from '../src/figures/rig.js'
import { readFileSync } from 'node:fs'
import { HEAD } from '../src/figures/bones.js'
import { flesh } from '../src/figures/flesh.js'
import { jointsAt } from '../src/figures/pose.js'
import { MOVES } from '../src/figures/moves.js'

const deg = (a) => a / RAD, ang = (a, b) => deg(Math.atan2(len(cross(a, b)), dot(a, b))), H = HEAD
const get = (M, b) => { const i = BONES.indexOf(b) * 12; return [M[i], M[i + 4], M[i + 8], M[i + 1], M[i + 5], M[i + 9], M[i + 2], M[i + 6], M[i + 10]] }
const pt = (M, b, v) => { const i = BONES.indexOf(b) * 12; return [0, 1, 2].map((r) => M[i + r * 4] * v[0] + M[i + r * 4 + 1] * v[1] + M[i + r * 4 + 2] * v[2] + M[i + r * 4 + 3]) }
const m = (v) => [-v[0], v[1], v[2]], mM = (R) => [R[0], -R[1], -R[2], -R[3], R[4], R[5], -R[6], R[7], R[8]]
const signed = (a, b, ax) => deg(Math.atan2(dot(cross(a, b), ax), dot(a, b))), off = (v, d) => unit([0, 1, 2].map((i) => v[i] - d[i] * dot(v, d)))
const FING = unit(sub(H.f31, H.hand)), G0 = sub(H.f51, H.f21), GRIP = off(G0, FING), n0 = cross(FING, GRIP), PALM = n0.map((x) => x * Math.sign(dot(sub(H.f12, H.hand), n0)))
const EL = unit(cross(sub(H.fa, H.ua), sub(H.hand, H.fa))), KN = off([1, 0, 0], unit(sub(H.sh, H.th)))
function angles(s, p) {
  const o = {}, M = s.M, hip = get(M, 'hip'), chest = get(M, 'chest'), rel = mul(flipT(hip), chest), head = mul(flipT(chest), get(M, 'head'))
  const fl = (R) => { const y = [R[3], R[4], R[5]]; return [deg(Math.atan2(y[2], y[1])), deg(Math.atan2(y[0], y[1])), deg(Math.atan2(R[6], R[8]))] }
  ;[o['tułów zgięcie'], o['tułów bok'], o['tułów skręt']] = fl(rel); [o['szyja zgięcie'], o['szyja bok'], o['szyja skręt']] = fl(head)
  for (const S of ['L', 'R']) {
    const f = S === 'R' ? m : (v) => v, fM = S === 'R' ? mM : (R) => R, P = (b, v) => f(pt(M, b + '.' + S, f(v))), B = (b) => fM(get(M, b + '.' + S)), C = fM(chest), Hp = fM(hip), inC = (v) => apply(flipT(C), v), inH = (v) => apply(flipT(Hp), v)
    const sho = P('ua', H.ua), el = P('fa', H.fa), wr = P('hand', H.hand), hp = P('th', H.th), kn = P('sh', H.sh), an = P('ft', H.ft)
    const ud = unit(sub(el, sho)), fd = unit(sub(wr, el)), td = unit(sub(kn, hp)), sd = unit(sub(an, kn))
    // bark: kierunek ramienia względem klatki; płaszczyzna 0 = bok, 90 = przód, -90 = tył
    const u = inC(ud), elev = ang(u, [0, -1, 0]); o['bark wznos.' + S] = elev; const plane = deg(Math.atan2(u[2], u[0])); o['bark płaszczyzna.' + S] = elev > 62 && elev < 165 ? plane : 45; o['bark wyprost.' + S] = elev < 100 ? deg(Math.atan2(-u[2], Math.hypot(u[1], u[0] * 0.5))) : 0
    o['łokieć.' + S] = ang(ud, fd)
    // rotacja barku: od ustawienia, w którym zgięty łokieć kieruje przedramię do przodu przy ręce opuszczonej, przeniesionego najkrótszą drogą
    if (ang(ud, fd) > 12 && elev < 140) { const c0 = [0, -1, 0], c = cross(c0, u), l = len(c); const fwd = [0, 0, 1]; const r = l < 1e-4 ? fwd : (() => { const k = unit(c), a = Math.atan2(l, dot(c0, u)), cr = cross(k, fwd), d = dot(k, fwd); return [0, 1, 2].map((i) => fwd[i] * Math.cos(a) + cr[i] * Math.sin(a) + k[i] * d * (1 - Math.cos(a))) })(); o['bark rotacja zewn.' + S] = -signed(off(r, u), off(inC(fd), u), u) } else o['bark rotacja zewn.' + S] = 0
    const hR = B('hand'), fg = apply(hR, FING), pl = apply(hR, PALM), gr = apply(hR, GRIP)
    // nadgarstek: dłoń względem przedramienia
    const w = [dot(fd, fg), dot(fd, pl), dot(fd, gr)]; o['nadgarstek zgięcie.' + S] = -deg(Math.atan2(w[1], w[0])); o['nadgarstek bok.' + S] = deg(Math.asin(Math.max(-1, Math.min(1, -w[2]))))
    // skręt przedramienia: wnętrze dłoni względem osi łokcia (0 = kciuk w stronę barku, + nachwyt)
    const ax = ang(ud, fd) > 12 ? unit(cross(ud, fd)) : apply(B('ua'), EL); const pal = off(apply(hR, PALM), fd); o['przedramię skręt.' + S] = Math.abs(w[1]) > 0.94 ? 0 : signed(ax, pal, fd)
    // biodro
    const h = inH(td); o['biodro zgięcie.' + S] = h[2] > 0 ? ang(h, [0, -1, 0]) * Math.max(0, Math.cos(Math.asin(Math.min(1, Math.abs(h[0]))) * (h[1] < -0.9 ? 1 : 0))) : deg(Math.atan2(h[2], -h[1])); o['biodro odwiedzenie.' + S] = deg(Math.asin(Math.max(-1, Math.min(1, h[0]))))
    o['kolano.' + S] = ang(td, sd)
    const kx = ang(td, sd) > 8 ? unit(cross(td, sd)) : apply(B('th'), KN), kh = inH(kx); // oś kolana w układzie miednicy
    const ref = off([1, 0, 0], h); o['biodro rotacja zewn.' + S] = signed(ref, kh, h.map((x) => -x))
    const fR = B('ft'), ff = apply(fR, [0, 0, 1]); o['kostka zgięcie grzbietowe.' + S] = 90 - ang(ff, sd.map((x) => -x))
    o['stopa skręt do kolana.' + S] = signed(off(cross(kx, sd.map((x) => -x)), sd), off(ff, sd), sd.map((x) => -x))
  }
  return o
}
// Zakresy zdrowego człowieka w stopniach (bark „płaszczyzna”: 0 w bok, 90 w przód; przedramię: 0 kciuk w górę, + nachwyt); miss: o ile dłoń lub stopa nie sięga celu
const LIM = { 'tułów zgięcie': [-35, 60], 'tułów bok': [-35, 35], 'tułów skręt': [-50, 50], 'szyja zgięcie': [-60, 50], 'szyja bok': [-40, 40], 'szyja skręt': [-75, 75], 'bark wznos': [0, 180], 'bark płaszczyzna': [-45, 130], 'bark wyprost': [-180, 58], 'łokieć': [0, 148], 'bark rotacja zewn': [-95, 110], 'nadgarstek zgięcie': [-92, 60], 'nadgarstek bok': [-30, 35], 'przedramię skręt': [-92, 100], 'biodro zgięcie': [-22, 125], 'biodro odwiedzenie': [-25, 50], 'biodro rotacja zewn': [-38, 48], 'kolano': [0, 145], miss: [0, 1.5], 'kostka zgięcie grzbietowe': [-62, 35], 'stopa skręt do kolana': [-25, 30] }

const STEPS = 24, each = (see) => { const bad = []; for (const [name, move] of Object.entries(MOVES)) { const worst = {}; for (let i = 0; i < STEPS; i++) see(jointsAt(move, i / STEPS), name, (key, over, text) => { if (!(over <= 0) && !(worst[key]?.[0] >= over)) worst[key] = [over, text] }); for (const k in worst) bad.push(`${name}: ${k} ${worst[k][1]}`) } return bad }

test('stawy nie wychodzą poza zakres, jaki ma człowiek, a dłonie i stopy sięgają tam, gdzie trzeba', () => assert.deepEqual(each((s, _, say) => {
  const a = { ...angles(s), miss: s.J.miss || 0 }
  for (const k in a) { const [lo, hi] = LIM[k.replace(/\.[LR]$/, '')]; say(k, Math.max(lo - a[k], a[k] - hi) - 1, a[k].toFixed(0)) }
}), []))

// Najkrótsza odległość dwóch odcinków
function apart(p, q, r, s) {
  const c01 = (x) => Math.max(0, Math.min(1, x)), d1 = sub(q, p), d2 = sub(s, r), w = sub(p, r), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, w), c = dot(d1, w), b = dot(d1, d2), den = a * e - b * b
  let x = den > 1e-6 ? c01((b * f - c * e) / den) : 0, y = (b * x + f) / e
  if (y < 0) { y = 0; x = c01(-c / a) } else if (y > 1) { y = 1; x = c01((b - c) / a) }
  return len(p.map((v, i) => v + d1[i] * x - r[i] - d2[i] * y))
}
test('ręce i nogi nie przechodzą przez tułów, głowę ani przez siebie', () => {
  const part = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), touch = new Set(['Krzesełko przy ścianie', 'Wymachy kettlebell', 'Przeciąganie linki między nogami', 'Uginanie ramienia w podporze']) // tu ręka opiera się o udo
  assert.deepEqual(each(({ J }, name, say) => {
    const mid = part(J.s1, J.s2, 0.5), trunk = [part(mid, J.hip, 0.25), part(mid, J.hip, 0.9)], near = (what, room, ...seg) => { const d = apart(...seg); say(what, room - d - 1.5, `za blisko o ${(room - d).toFixed(1)}`) }
    for (const [x, e, a] of [['P', J.e1, J.a], ['L', J.e2, J.b]]) {
      near(`przedramię ${x} i tułów`, 12.1, e, part(e, a, 0.9), ...trunk); near(`przedramię ${x} i głowa`, 8.5, e, a, J.head, part(J.head, mid, 0.2))
      for (const [y, h, k, f] of [['P', J.h1, J.k1, J.f], ['L', J.h2, J.k2, J.g]]) { near(`przedramię ${x} i udo ${y}`, touch.has(name) ? 4.4 : 7.6, e, a, part(h, k, 0.25), k); near(`przedramię ${x} i łydka ${y}`, 6.2, e, a, k, f) }
    }
    for (const [y, h, k] of [['P', J.h1, J.k1], ['L', J.h2, J.k2]]) near(`udo ${y} i tułów`, 13.5, part(h, k, 0.55), k, ...trunk)
    near('przedramiona', 4.6, J.e1, part(J.e1, J.a, 0.8), J.e2, part(J.e2, J.b, 0.8)); near('łydki', 6.5, J.k1, J.f, J.k2, J.g); near('uda', 9, part(J.h1, J.k1, 0.5), J.k1, part(J.h2, J.k2, 0.5), J.k2)
  }), [])
})

test('sylwetka ma ludzkie proporcje (części wzrostu)', () => {
  const H = HEAD, long = (a, b) => len(sub(H[a], H[b]))
  const arm = long('fa', 'ua'), fore = long('hand', 'fa'), thigh = long('sh', 'th'), shin = long('ft', 'sh')
  for (const [what, v, lo, hi] of [['przedramię do ramienia', fore / arm, 0.78, 0.92], ['podudzie do uda', shin / thigh, 0.94, 1.08], ['ręka do nogi', (arm + fore) / (thigh + shin), 0.6, 0.72], ['barki do uda', 2 * H.ua[0] / thigh, 0.8, 1.02], ['barki do bioder', H.ua[0] / H.th[0], 1.6, 2.5]]) assert.ok(v > lo && v < hi, `${what}: ${v.toFixed(2)}`)
})

// Normy odczytane ze zdjęć i pomiarów ćwiczących ludzi: [ćwiczenie, chwila, co mierzymy, od, do]
const look = (name, u) => { const { J } = jointsAt(MOVES[name], u), a = (p, q, r) => ang([p[0] - q[0], p[1] - q[1], p[2] - q[2]], [r[0] - q[0], r[1] - q[1], r[2] - q[2]]); return { kolano: 180 - a(J.h1, J.k1, J.f), łokieć: 180 - a(J.s1, J.e1, J.a), tułów: J.t, głębokość: J.hip[1] - J.k1[1], sztanga: J.a[0] - J.f[0], podpora: Math.abs(J.e1[0] - J.s1[0]) } }
const NORM = [
  ['Przysiad ze sztangą', 0.5, 'kolano', 105, 135], ['Przysiad ze sztangą', 0.5, 'tułów', 25, 45], ['Przysiad ze sztangą', 0.5, 'głębokość', -1, 12], ['Przysiad ze sztangą', 0.5, 'sztanga', -6, 12],
  ['Przysiad przedni', 0.5, 'tułów', 5, 25], ['Przysiad przedni', 0.5, 'głębokość', -1, 12], ['Przysiad goblet', 0.5, 'głębokość', -1, 12], ['Przysiad goblet', 0.5, 'tułów', 10, 32], ['Przysiad z ciężarem ciała', 0.5, 'głębokość', -1, 12],
  ['Przysiad na maszynie Smitha', 0.5, 'głębokość', -1, 14], ['Hack przysiad', 0.5, 'kolano', 90, 125], ['Wykrok w tył', 0.5, 'kolano', 80, 110], ['Martwy ciąg rumuński', 0.5, 'kolano', 10, 35], ['Martwy ciąg rumuński', 0.5, 'tułów', 55, 90],
  ['Martwy ciąg klasyczny', 0, 'kolano', 65, 100], ['Martwy ciąg klasyczny', 0, 'sztanga', -2, 14], ['Martwy ciąg sumo', 0, 'tułów', 35, 55], ['Wyciskanie sztangi leżąc', 0.5, 'łokieć', 75, 130], ['Plank', 0, 'łokieć', 70, 110], ['Plank', 0, 'podpora', 0, 5],
]
test('pozy zgadzają się z tym, co widać u ćwiczących ludzi', () => assert.deepEqual(NORM.flatMap(([n, u, k, a, b]) => { const v = look(n, u)[k]; return v >= a && v <= b ? [] : [`${n}: ${k} ${v.toFixed(0)}, a powinno być ${a}–${b}`] }), []))

test('kształt ciała w ruchu: w spoczynku bez zmian, w ćwiczeniach bez nagłych skoków, obie połowy jednakowo przy symetrycznej pozie', () => {
  const b = readFileSync(new URL('../src/figures/flesh.bin', import.meta.url)), move = flesh(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = b.readUInt16LE(10), run = (M, s) => { const o = new Float32Array(n * 3); move(M, s, o); return o }
  const still = new Float32Array(BONES.length * 12).map((_, i) => i % 12 === 0 || i % 12 === 5 || i % 12 === 10 ? 1 : 0), top = (o) => o.reduce((m_, x) => Math.max(m_, Math.abs(x)), 0)
  assert.ok(top(run(still, 0)) < 1e-4)
  for (const name of ['Przysiad ze sztangą', 'Wyciskanie żołnierskie', 'Burpees', 'Bieg']) {
    let was; const N = Math.round((MOVES[name].s || 3) * 30)
    for (let i = 0; i < N; i++) { const o = run(jointsAt(MOVES[name], i / N).M, 0), t = top(o); assert.ok(Number.isFinite(t) && t < 1.6, `${name}: ${t}`); if (was) assert.ok(top(o.map((x, j) => x - was[j])) < 0.25, `${name}: skok kształtu w ${i}/${N}`); was = o }
  }
  const M = jointsAt(MOVES['Przysiad ze sztangą'], 0.5).M, l = run(M, 0), r = run(M, 1); assert.ok(top(l) > 0.3); assert.ok(top(l.map((x, i) => x - r[i])) < 1e-3)
})
