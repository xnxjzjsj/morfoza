// Rysunkowa postać do animacji ćwiczeń. Poza to kilka liczb (biodra, pochylenie, dłonie, stopy), łokcie i kolana wylicza geometria.
// Układ: 200 × 166, podłoga na wysokości 138, postać z boku patrzy w prawo. Zwraca gotowy tekst SVG, bez danych od użytkownika.
const UP = 20, FORE = 19, TH = 31, SH = 30, BACK = 38, RAD = Math.PI / 180
const r1 = (n) => Math.round(n * 10) / 10
export const line = (a, b, w, c) => `<path d="M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}" stroke-width="${w}" class="${c}"/>`
export const dot = (p, r, c) => `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r}" class="${c}"/>`
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
// Dwie kości od s do celu; bend 1 zgina w stronę kolana (do przodu), -1 w stronę łokcia
function limb(s, t, a, b, bend) {
  let dx = t[0] - s[0], dy = t[1] - s[1], d = Math.hypot(dx, dy) || 0.01
  const reach = Math.min(Math.max(d, Math.abs(a - b) + 0.5), a + b - 0.05); dx /= d; dy /= d
  const x = (reach * reach + a * a - b * b) / (2 * reach), h = Math.sqrt(Math.max(0, a * a - x * x)) * bend
  return [[s[0] + dx * x + dy * h, s[1] + dy * x - dx * h], [s[0] + dx * reach, s[1] + dy * reach]]
}
// len: widoczna długość tułowia (krótsza, gdy pochyla się do widza), hd: odległość głowy od barków, up: uniesienie barków
const REST = { h: [95, 74], t: 0, n: 0, c: 0, e: -1, k: 1, fa: 0, len: BACK, hd: 11.5, up: 0 }
const val = (a, b, u) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * u) : a + (b - a) * u
// Tempo powtórzenia: powrót trwa dłużej niż wysiłek, a na obu końcach ruch na chwilę się zatrzymuje
export const PACE = 3.4 // sekundy na powtórzenie, gdy ruch nie ma własnego tempa
const ease = (x) => (1 - Math.cos(Math.min(1, Math.max(0, x)) * Math.PI)) / 2
export const beat = (move, u) => { const [go, back] = move.up ? [0.38, 0.44] : [0.44, 0.38]; return u < 0.5 ? ease((u - 0.02) / go) : 1 - ease((u - 0.54) / back) }
// Poza pomiędzy: brakujące pola biorą się z podstawy ruchu
export function poseAt(move, u) {
  const base = { ...REST, ...(move.front && { h: [100, 74], f: [109, 134] }), ...move.b }
  if (move.loop) return { ...base, ...move.loop(u) }
  const [p, q] = move.p.map((x) => ({ ...base, ...x })), k = move.hold ? (1 - Math.cos(u * 2 * Math.PI)) / 2 : beat(move, u % 1), out = {}
  for (const key of Object.keys(p)) out[key] = q[key] === undefined ? p[key] : val(p[key], q[key], k)
  return out
}
const spine = (t) => [Math.sin(t * RAD), -Math.cos(t * RAD)]
export function joints(p, front) {
  const hip = p.h, up = spine(p.t), side = [-up[1], up[0]], sho = add(hip, up, p.len), neck = spine(p.t + p.n), J = { hip, sho, up, side, head: add(add(sho, up, 3), neck, p.hd) }
  if (front) {
    const flip = (x) => [200 - x[0], x[1]]
    J.s1 = add(add(sho, side, 13), up, p.up); J.s2 = add(add(sho, side, -13), up, p.up); J.h1 = add(hip, side, 7); J.h2 = add(hip, side, -7)
    const a = p.a || add(J.s1, p.A || [3, 38]), b = p.b || (p.B ? add(J.s2, p.B) : flip(a)), f = p.f, g = p.g || flip(f);
    [J.e1, J.a] = limb(J.s1, a, UP, FORE, -p.e); [J.e2, J.b] = limb(J.s2, b, UP, FORE, p.e)
    // Ręka lub noga skierowana do widza: łokieć i kolano podane wprost, bo na rysunku są skrócone
    if (p.E) { J.e1 = p.E; J.a = a; J.e2 = p.E2 || flip(p.E); J.b = b }
    // Kolano zgina się głównie do widza, więc na boki widać tylko trzecią część ugięcia
    const knee = (h, f, k) => { const [n, end] = limb(h, f, TH, SH, k); return [mix(mix(h, end, TH / (TH + SH)), n, 0.33), end] };
    [J.k1, J.f] = knee(J.h1, f, p.k); [J.k2, J.g] = knee(J.h2, g, -p.k)
    if (p.K) { J.k1 = p.K; J.f = f; J.k2 = p.K2 || flip(p.K); J.g = g }
  } else {
    J.s1 = sho; J.h1 = hip; J.s2 = add(sho, [3, -1]); J.h2 = add(hip, [3, -1])
    const a = p.a || add(sho, p.A || [2, 38.5]), b = p.b || (p.B ? add(J.s2, p.B) : add(a, [3, -1])), f = p.f || add(hip, [0, 60]), g = p.g || add(f, [3, -1]);
    [J.e1, J.a] = limb(J.s1, a, UP, FORE, p.e); [J.e2, J.b] = limb(J.s2, b, UP, FORE, p.e2 ?? p.e);
    [J.k1, J.f] = limb(J.h1, f, TH, SH, p.k); [J.k2, J.g] = limb(J.h2, g, TH, SH, p.k)
  }
  return J
}
// Kształt opisany w układzie kości od a do b: [miejsce wzdłuż kości 0–1, odległość w bok]; side 1 to strona, w którą kość się zgina do przodu
const r2 = (q) => `${r1(q[0])} ${r1(q[1])}`
const blob = (pts, c, extra = '') => { const n = pts.length, m = (i) => mix(pts[i % n], pts[(i + 1) % n], 0.5); let d = `M${r2(m(n - 1))}`; for (let i = 0; i < n; i++) d += `Q${r2(pts[i])} ${r2(m(i))}`; return `<path d="${d}Z" class="${c}"${extra}/>` }
const along = (a, b, side = 1) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1, n = [y / l * side, -x / l * side]; return ([t, o]) => [a[0] + x * t + n[0] * o, a[1] + y * t + n[1] * o] }
const flip = (l) => l.map(([t, o]) => [t, -o]), sym = (l) => [...l, ...flip(l).reverse()]
// Sylwetka z boku: pierwsza połowa punktów to przód, druga tył
const THIGH = [[-0.14, 5], [0.1, 9], [0.45, 8.8], [0.85, 5.8], [1.1, 5], [1.12, -4], [0.85, -5.4], [0.5, -8], [0.1, -9.6], [-0.16, -5]]
const LEGS = [[-0.16, 6], [0.06, 10], [0.4, 10.2], [0.64, 8.6], [0.64, 8.6], [0.67, -8], [0.67, -8], [0.4, -9.8], [0.08, -10.8], [-0.18, -6]]
const CALF = [[-0.1, 4.8], [0.15, 5.4], [0.5, 4.4], [0.9, 3.4], [1.08, 3.2], [1.08, -3.2], [0.85, -3.5], [0.52, -6.2], [0.22, -7.4], [-0.1, -5.2]]
const SOCK = [[0.76, 4.1], [0.76, 4.1], [1.08, 3.6], [1.08, -3.6], [0.76, -4.5], [0.76, -4.5]]
const UPPER = [[-0.2, 4], [0.04, 6.4], [0.45, 6.2], [0.85, 4.2], [1.1, 3.8], [1.1, -4], [0.8, -4.6], [0.4, -6], [0.04, -6.6], [-0.2, -4]]
const LOWER = [[-0.14, 3.8], [0.2, 5.3], [0.6, 4], [1, 2.9], [1.04, 0], [1, -2.9], [0.6, -3.9], [0.2, -4.9], [-0.14, -4]]
const SHOE = [[-5, -4.5], [-5, 5], [-5, 6.3], [11, 6.3], [12.4, 5], [10.5, 1.6], [5, -1], [3.6, -4.5]], SOLE = [[-5.4, 4.8], [-5.4, 7], [12.6, 7], [12.6, 4.8]]
const SHIRT = [[0.08, 7.4], [0.08, 7.4], [0.35, 7.4], [0.62, 10.4], [0.84, 11.2], [1.02, 6.5], [1.12, 1], [1.08, -5.5], [0.92, -9.6], [0.7, -10.4], [0.36, -7.4], [0.1, -8.6], [0.1, -8.6]]
const HIPS = [[-0.2, 2], [-0.16, 7], [0.02, 8.6], [0.17, 7.6], [0.17, 7.6], [0.19, -8.6], [0.19, -8.6], [0.03, -11.4], [-0.16, -9.6], [-0.22, -4]]
// Głowa: [do przodu, w górę] od jej środka
const HEAD = [[0, 10.4], [6, 9.4], [8.2, 4.6], [7.8, 1.4], [10.2, -1.8], [7.8, -3.4], [7.9, -7.8], [3.4, -10], [-1.5, -6.4], [-6.4, -4], [-9.4, 2], [-7, 8.6]], HAIR = [[8.6, 5.4], [6.8, 10.8], [0, 12.4], [-7.6, 10], [-11, 3], [-8, -4.4], [-4.4, -3.6], [-3, 1.6], [0.8, 2.4], [4.4, 5.6]]
const FACE = sym([[10.8, 2], [9.2, 7], [2.6, 8.2], [-4.4, 7.2], [-9.4, 4], [-10.6, 1]]), CAP = [[2, 8.6], [8, 9], [12.6, 4], [12.6, -4], [8, -9], [2, -8.6], [3.4, -6.4], [6.4, -4.6], [6.2, 2], [4, 6.4]]
// Sylwetka z przodu
const CHEST = [[0.1, 8.4], [0.1, 8.4], [0.36, 8.2], [0.7, 12.4], [0.94, 15.4], [1.04, 10], [1.12, 4.5]], PELVIS = [[0.19, 8.6], [0.19, 8.6], [0.04, 11.2], [-0.14, 11], [-0.2, 3]]
const F_THIGH = sym([[-0.14, 5.5], [0.14, 8.6], [0.55, 7.6], [1.08, 5]]), F_LEGS = sym([[-0.16, 6], [0.12, 9.6], [0.4, 9.4], [0.62, 8.4], [0.62, 8.4]]), F_CALF = sym([[-0.1, 4.8], [0.25, 6.6], [0.6, 4.8], [1.06, 3.2]]), F_SHOE = [[-4.4, -4], [4.4, -4], [6.2, 4], [5.8, 7.4], [-5.8, 7.4], [-6.2, 4]]
// Mięśnie: w układzie uda, łydki, ramienia albo tułowia
const QUAD = [[0.04, 6.4], [0.24, 8], [0.6, 7.2], [0.92, 4], [0.86, 1.2], [0.5, 0.8], [0.1, 1.6]], HAM = [[0.08, -6.6], [0.3, -8], [0.6, -6.6], [0.92, -4], [0.86, -1.4], [0.5, -1], [0.12, -1.6]]
const CALVES = [[0.04, -4], [0.22, -6.8], [0.5, -5.6], [0.72, -2.8], [0.5, -0.4], [0.14, -0.4]], BICEPS = [[0.16, 1.2], [0.26, 5.4], [0.5, 6], [0.84, 3.6], [0.88, 1.2], [0.5, 0.2]], TRICEPS = [[0.14, -1.2], [0.24, -5.4], [0.46, -6], [0.84, -4], [0.9, -1.4], [0.5, -0.2]]
const DELT = [[-0.2, 3.6], [0, 6.2], [0.26, 5.4], [0.46, 0.4], [0.26, -5.4], [0, -6.4], [-0.2, -3.6]], FOREARM = [[0, 2.4], [0.2, 4.8], [0.55, 3.4], [0.7, 0], [0.55, -3], [0.2, -4.2], [0, -2.4]]
const TRUNK = { glute: [[-0.2, -3.4], [-0.14, -9.4], [0.03, -11], [0.22, -8.6], [0.24, -3], [0, -1]], lat: [[0.34, -2.6], [0.4, -7], [0.7, -10], [0.94, -8.4], [0.94, -3], [0.64, -1]], low: [[0.14, -3.4], [0.15, -8], [0.42, -7.2], [0.44, -3.4]], trap: [[0.82, -4], [0.86, -9.4], [1.04, -6.4], [1.16, -1], [1, 0.6]], chest: [[0.56, 3.4], [0.6, 10], [0.8, 11], [0.97, 7], [0.92, 1.6], [0.74, 0.8]], abs: [[0.07, 2.6], [0.09, 7.2], [0.35, 7.2], [0.56, 9], [0.56, 3.6], [0.3, 2]], obl: [[0.14, -1.6], [0.14, 3.6], [0.52, 5], [0.52, -1]] }
const F_TRUNK = { chest: [[0.6, 1], [0.58, 9.6], [0.78, 12], [0.94, 9.6], [0.9, 1]], lat: [[0.36, 6.2], [0.42, 9], [0.72, 12.2], [0.74, 9], [0.5, 5.4]], trap: [[0.96, 2], [0.98, 11.4], [1.06, 8.6], [1.2, 3.4]], glute: [[-0.16, 6.4], [-0.1, 11], [0.06, 11], [0.17, 8], [0.06, 6]], obl: [[0.12, 5], [0.14, 8.4], [0.46, 9], [0.5, 5.6]] }, F_ABS = sym([[0.08, 4.4], [0.3, 4.8], [0.54, 5]]), F_ADD = [[0, 1.6], [0.1, 6.4], [0.5, 6], [0.84, 3.4], [0.5, 1.2]], F_QUAD = sym([[0.08, 5.4], [0.4, 6], [0.9, 3]])
export const ZONES = { quad: 'przód uda', ham: 'tył uda', add: 'przywodziciele', glute: 'pośladki', calf: 'łydki', lat: 'najszersze grzbietu', low: 'prostowniki grzbietu', trap: 'kaptury', chest: 'klatka', delt: 'barki', biceps: 'biceps', triceps: 'triceps', forearm: 'przedramiona', abs: 'brzuch', obl: 'skośne brzucha' }
const GROUPS = { Nogi: ['quad', 'ham', 'add'], Pośladki: ['glute'], Łydki: ['calf'], Plecy: ['lat', 'low', 'trap'], Klatka: ['chest'], Barki: ['delt'], Biceps: ['biceps'], Triceps: ['triceps'], Brzuch: ['abs', 'obl'] }
// [główne, pomocnicze]. Gdy trener przypisał animację do innej partii niż zwykle, liczy się jego wybór.
export function worksOf(move, muscle) {
  const [main = [], more = []] = move.m || [], own = GROUPS[muscle]
  return !own || main.some((z) => own.includes(z)) ? [main, more] : [own.slice(0, 1), []]
}
// Jedna noga, ręka i tułów; far: dalsza strona ciała, ciemniejsza
const px = (o, d) => { const n = [-d[1], d[0]]; return ([x, y]) => [o[0] + d[0] * x + n[0] * y, o[1] + d[1] * x + n[1] * y] }
const turn = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)]
function leg(h, k, f, ang, bend, far, mark) {
  const c = far ? ' fg-2' : '', t = along(h, k, bend), l = along(k, f, bend), foot = px(f, turn(ang))
  return blob(CALF.map(l), 'fg-skin' + c) + mark('calf', CALVES, l, far) + blob(SOCK.map(l), 'fg-sock' + c) + blob(SHOE.map(foot), 'fg-shoe' + c) + blob(SOLE.map(foot), 'fg-sole' + c) + blob(THIGH.map(t), 'fg-skin' + c) + blob(LEGS.map(t), 'fg-short' + c) + mark('quad', QUAD, t, far) + mark('ham', HAM, t, far) + mark('add', QUAD, t, far)
}
function arm(s, e, a, bend, far, mark) {
  const c = far ? ' fg-2' : '', u = along(s, e, -bend), l = along(e, a, -bend)
  return blob(UPPER.map(u), 'fg-skin' + c) + mark('biceps', BICEPS, u, far) + mark('triceps', TRICEPS, u, far) + mark('delt', DELT, u, far) + blob(LOWER.map(l), 'fg-skin' + c) + mark('forearm', FOREARM, l, far) + `<circle cx="${r1(a[0])}" cy="${r1(a[1])}" r="4.2" class="fg-skin${c}"/>`
}
const fleg = (h, k, f, inner, mark) => { const t = along(h, k, inner), l = along(k, f); return blob(F_CALF.map(l), 'fg-skin') + mark('calf', F_CALF.map(([x, o]) => [0.1 + x * 0.55, o * 0.8]), l) + blob(F_SHOE.map(([x, y]) => [f[0] + x, f[1] + y]), 'fg-shoe') + blob(F_THIGH.map(t), 'fg-skin') + blob(F_LEGS.map(t), 'fg-short') + mark('quad', F_QUAD, t) + mark('ham', F_QUAD, t) + mark('add', F_ADD, t) }
// Faza powtórzenia: wysiłek z wydechem albo powrót z wdechem; przy ruchu w kółko i trzymaniu pozycji jej nie ma
export function phaseOf(move, u) { return move.loop || move.hold ? '' : (u % 1 < 0.5) === !!move.up ? 'effort' : 'back' }
export function draw(move, u, muscle) {
  const p = poseAt(move, u), front = !!move.front, J = joints(p, front), out = [], [main, more] = worksOf(move, muscle)
  const glow = phaseOf(move, u) === 'effort' ? Math.sin((u % 0.5) * 2 * Math.PI) : 0, power = ` fill-opacity="${(0.8 + 0.2 * glow).toFixed(2)}"`
  const mark = (z, pts, at, far) => main.includes(z) ? blob(pts.map(at), 'fg-on' + (far ? ' fg-2' : ''), power) : more.includes(z) ? blob(pts.map(at), 'fg-help' + (far ? ' fg-2' : '')) : ''
  if (move.floor !== false) { const xs = [J.hip[0], J.f[0], J.g[0], J.sho[0]], a = Math.min(...xs), b = Math.max(...xs); out.push(line([14, 141.5], [186, 141.5], 1.5, 'fg-floor'), `<ellipse cx="${r1((a + b) / 2)}" cy="142.5" rx="${r1((b - a) / 2 + 16)}" ry="3" class="fg-shade"/>`) }
  if (move.back) out.push(move.back(J, p, u))
  if (front) {
    const at = ([t, o]) => add(add(J.hip, J.up, t * p.len), J.side, o), lift = ([t, o]) => at([t > 0.8 && Math.abs(o) > 5 ? t + p.up / p.len : t, o]), two = (z, pts, f = lift) => mark(z, pts, f) + mark(z, flip(pts), f), face = ([y, x]) => add(add(J.head, spine(p.t + p.n), y), [-spine(p.t + p.n)[1], spine(p.t + p.n)[0]], x)
    const arms = (c) => arm(J.s2, J.e2, J.b, -p.e, c, mark) + arm(J.s1, J.e1, J.a, p.e, c, mark)
    if (move.armsBack) out.push(arms(true))
    out.push(blob(sym(PELVIS).map(at), 'fg-short'), fleg(J.h2, J.k2, J.g, 1, mark), fleg(J.h1, J.k1, J.f, -1, mark), two('glute', F_TRUNK.glute, at))
    out.push(line(add(J.sho, J.up, -3), J.head, 8.5, 'fg-neck'), blob(sym(CHEST).map(lift), 'fg-shirt'), two('trap', F_TRUNK.trap), two('lat', F_TRUNK.lat), two('chest', F_TRUNK.chest), mark('abs', F_ABS, at), two('obl', F_TRUNK.obl, at))
    out.push(...[8.4, -8.4].map((x) => dot(face([-1, x]), 1.9, 'fg-skin')), blob(FACE.map(face), 'fg-skin'), blob(CAP.map(face), 'fg-hair'), dot(face([0.4, 3]), 0.9, 'fg-eye'), dot(face([0.4, -3]), 0.9, 'fg-eye'))
    if (move.mid) out.push(move.mid(J, p, u))
    if (!move.armsBack) out.push(arms(false))
  } else {
    // c wygina plecy: dodatnie to koci grzbiet, ujemne wygięcie w drugą stronę
    const m = add(mix(J.hip, J.sho, 0.5), J.side, -2 * p.c), at = ([t, o]) => { const q = mix(mix(J.hip, m, t), mix(m, J.sho, t), t), d = mix([m[0] - J.hip[0], m[1] - J.hip[1]], [J.sho[0] - m[0], J.sho[1] - m[1]], t), l = Math.hypot(...d) || 1; return [q[0] - d[1] / l * o, q[1] + d[0] / l * o] }
    const nk = spine(p.t + p.n), fw = [-nk[1], nk[0]], face = ([x, y]) => add(add(J.head, fw, x), nk, y)
    out.push(arm(J.s2, J.e2, J.b, p.e2 ?? p.e, true, mark), leg(J.h2, J.k2, J.g, p.ga ?? p.fa, p.k, true, mark), line(add(J.sho, J.up, -3), add(J.head, nk, -3), 8.5, 'fg-neck'), blob(HIPS.map(at), 'fg-short'), blob(SHIRT.map(at), 'fg-shirt'))
    for (const z of ['lat', 'low', 'trap', 'chest', 'abs', 'obl']) out.push(mark(z, TRUNK[z], at))
    out.push(blob(HEAD.map(face), 'fg-skin'), blob(HAIR.map(face), 'fg-hair'), dot(face([-1.4, -0.6]), 1.7, 'fg-ear'), dot(face([5.4, 1.2]), 0.9, 'fg-eye'))
    out.push(leg(J.h1, J.k1, J.f, p.fa, p.k, false, mark), mark('glute', TRUNK.glute, at))
    if (move.mid) out.push(move.mid(J, p, u))
    out.push(arm(J.s1, J.e1, J.a, p.e, false, mark))
  }
  if (move.over) out.push(move.over(J, p, u))
  return out.join('')
}
