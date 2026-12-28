// Rysunkowa postać do animacji ćwiczeń. Poza to kilka liczb (biodra, pochylenie, dłonie, stopy), łokcie i kolana wylicza geometria.
// Układ: 200 × 166, podłoga na wysokości 138, postać z boku patrzy w prawo. Zwraca gotowy tekst SVG, bez danych od użytkownika.
const UP = 20, FORE = 19, TH = 31, SH = 30, BACK = 38, RAD = Math.PI / 180
const r1 = (n) => Math.round(n * 10) / 10
export const line = (a, b, w, c) => `<path d="M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}" stroke-width="${w}" class="${c}"/>`
export const dot = (p, r, c) => `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r}" class="${c}"/>`
const curve = (a, m, b, w, c) => `<path d="M${r1(a[0])} ${r1(a[1])}Q${r1(m[0])} ${r1(m[1])} ${r1(b[0])} ${r1(b[1])}" stroke-width="${w}" class="${c}"/>`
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
// Poza pomiędzy: brakujące pola biorą się z podstawy ruchu
export function poseAt(move, u) {
  const base = { ...REST, ...(move.front && { h: [100, 74], f: [109, 134] }), ...move.b }
  if (move.loop) return { ...base, ...move.loop(u) }
  const [p, q] = move.p.map((x) => ({ ...base, ...x })), k = (1 - Math.cos(u * 2 * Math.PI)) / 2, out = {}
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
// Podświetlenie pracującej partii
const GLOW = ['Nogi', 'Pośladki', 'Łydki', 'Plecy', 'Klatka', 'Barki', 'Biceps', 'Triceps', 'Brzuch']
// Obwódka w kolorze tła oddziela rękę i nogę od tułowia
const arm = (s, e, a, c, on) => line(mix(s, e, 0.35), e, 11.5, 'fg-halo') + line(e, a, 9.5, 'fg-halo') + dot(a, 5.3, 'fg-halo fg-dot') + line(s, e, 8.5, on ? 'fg-on' : c) + line(e, a, 6.5, c) + dot(a, 3.8, c + ' fg-dot')
const leg = (h, k, f, ang, c, thigh, calf, front) => line(mix(h, k, 0.45), k, 14.5, 'fg-halo') + line(k, f, 11.5, 'fg-halo') + line(h, k, 11.5, thigh ? 'fg-on' : c) + line(k, f, 8.5, calf ? 'fg-on' : c) + (front ? line(f, [f[0], f[1] + 1.5], 8, c) : (() => { const d = [Math.cos(ang * RAD), Math.sin(ang * RAD)], n = [-d[1], d[0]], at = add(f, n, 1.4); return line(add(at, d, -2), add(at, d, 9), 5.4, c) })())
export function draw(move, u, muscle) {
  const p = poseAt(move, u), front = !!move.front, J = joints(p, front), on = GLOW.includes(muscle) ? muscle : '', armOn = on === 'Biceps' || on === 'Triceps', out = []
  if (move.floor !== false) out.push(line([14, 141.5], [186, 141.5], 1.5, 'fg-floor'))
  if (move.back) out.push(move.back(J, p, u))
  if (front) {
    const { s1, s2, h1, h2 } = J, body = `M${[s1, s2, h2, h1].map((x) => x.map(r1).join(' ')).join('L')}Z`
    if (move.armsBack) out.push(arm(J.s1, J.e1, J.a, 'fg-far', armOn), arm(J.s2, J.e2, J.b, 'fg-far', armOn))
    out.push(leg(h2, J.k2, J.g, 0, 'fg-near', on === 'Nogi', on === 'Łydki', true), leg(h1, J.k1, J.f, 0, 'fg-near', on === 'Nogi', on === 'Łydki', true), line(J.sho, J.head, 7, 'fg-near'), `<path d="${body}" stroke-width="7" class="fg-near fg-body"/>`)
    if (on === 'Plecy' || on === 'Klatka') out.push(line(add(mix(J.sho, J.hip, 0.24), J.side, 7), add(mix(J.sho, J.hip, 0.24), J.side, -7), 11, 'fg-on'))
    if (on === 'Brzuch') out.push(line(mix(J.sho, J.hip, 0.5), mix(J.sho, J.hip, 0.95), 10, 'fg-on'))
    if (on === 'Pośladki') out.push(dot(h1, 6.5, 'fg-on fg-dot'), dot(h2, 6.5, 'fg-on fg-dot'))
    out.push(dot(J.head, 8.8, 'fg-near fg-dot'))
    if (move.mid) out.push(move.mid(J, p, u))
    if (!move.armsBack) out.push(arm(J.s2, J.e2, J.b, 'fg-near', armOn), arm(J.s1, J.e1, J.a, 'fg-near', armOn))
    if (on === 'Barki') out.push(dot(s1, 6.5, 'fg-on fg-dot'), dot(s2, 6.5, 'fg-on fg-dot'))
  } else {
    // c wygina plecy: dodatnie to koci grzbiet, ujemne wygięcie w drugą stronę
    const m = add(mix(J.hip, J.sho, 0.5), J.side, -p.c), glow = (from, to, off, w) => { const q = (k) => add(add(mix(mix(J.hip, m, k), mix(m, J.sho, k), k), J.side, off), [0, 0]); return line(q(from), q(to), w, 'fg-on') }
    out.push(arm(J.s2, J.e2, J.b, 'fg-far', false), leg(J.h2, J.k2, J.g, p.ga ?? p.fa, 'fg-far', false, false), line(J.sho, J.head, 7, 'fg-near'), curve(J.hip, m, J.sho, 16, 'fg-near'))
    if (on === 'Plecy') out.push(glow(0.35, 1, -4.5, 7))
    if (on === 'Klatka') out.push(glow(0.68, 0.95, 4.5, 7))
    if (on === 'Brzuch') out.push(glow(0.1, 0.6, 4.5, 7))
    out.push(dot(J.head, 8.8, 'fg-near fg-dot'), leg(J.h1, J.k1, J.f, p.fa, 'fg-near', on === 'Nogi', on === 'Łydki'))
    if (on === 'Pośladki') out.push(dot(add(J.hip, J.side, -2), 8, 'fg-on fg-dot'))
    if (move.mid) out.push(move.mid(J, p, u))
    out.push(arm(J.s1, J.e1, J.a, 'fg-near', armOn))
    if (on === 'Barki') out.push(dot(J.sho, 7, 'fg-on fg-dot'))
  }
  if (move.over) out.push(move.over(J, p, u))
  return out.join('')
}
