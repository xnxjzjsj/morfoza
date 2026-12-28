// Ruchy do ćwiczeń ze wspólnej biblioteki; klucz to nazwa ćwiczenia. Skróty pól pozy: h biodra, t pochylenie tułowia w stopniach,
// n głowa względem tułowia, c wygięcie pleców, a/b dłonie (A/B względem barku), f/g stopy, fa/ga kąt stopy, e/k strona zgięcia łokcia i kolana.
// p: dwie skrajne pozy, loop: ruch w kółko, s: ile sekund trwa powtórzenie.
import { line, dot } from './draw.js'

const pad = (x1, y1, x2, y2, w = 7) => line([x1, y1], [x2, y2], w, 'fg-pad'), rig = (x1, y1, x2, y2, w = 3) => line([x1, y1], [x2, y2], w, 'fg-rig'), wire = (a, b) => line(a, b, 1.6, 'fg-wire')
const plate = (p, r = 14) => dot(p, r, 'fg-plate fg-dot') + dot(p, 3, 'fg-wire fg-dot')
const bell = (p) => dot(p, 6.8, 'fg-plate fg-dot') + dot(p, 2.4, 'fg-wire fg-dot')
const stick = (p, dx = 7, dy = 0) => line([p[0] - dx, p[1] - dy], [p[0] + dx, p[1] + dy], 3, 'fg-wire') + [-1, 1].map((s) => line([p[0] + s * dx - dy * 0.5, p[1] + s * dy - dx * 0.5], [p[0] + s * dx + dy * 0.5, p[1] + s * dy + dx * 0.5], 5, 'fg-plate')).join('')
const both = (f) => (J) => f(J.b) + f(J.a), one = (f) => (J) => f(J.a)
const wideBar = (J, p, u, r = 12) => { const y = (J.a[1] + J.b[1]) / 2; return line([32, y], [168, y], 3.4, 'fg-wire') + [40, 160].map((x) => line([x, y - r], [x, y + r], 7, 'fg-plate')).join('') }
const tower = (x, y) => rig(x, -16, x, 141, 5) + dot([x, y], 5, 'fg-rig fg-dot')
const cable = (x, y) => (J) => wire([x, y], J.a), bandTo = (x, y) => (J) => line([x, y], J.a, 2.6, 'fg-band')
const bench = (x1, x2, y) => pad(x1, y, x2, y, 8) + rig(x1 + 8, y + 4, x1 + 8, 140) + rig(x2 - 8, y + 4, x2 - 8, 140)
const seat = (x1, y1, x2, y2, lx = x2) => pad(x1, y1, x2, y2, 8) + rig(lx, y2 + 4, lx, 140)
const box = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="${141 - y}" rx="3" class="fg-pad fg-dot"/>`
const all = (...f) => (J, p, u) => f.map((x) => typeof x === 'string' ? x : x(J, p, u)).join('')
const S = (u) => Math.sin(u * 2 * Math.PI), C = (u) => Math.cos(u * 2 * Math.PI)
// Krok: przez pół cyklu stopa stoi i jedzie do tyłu, przez drugie pół wraca w powietrzu
const swing = (u, x, len, lift, y = 134) => { u = ((u % 1) + 1) % 1; return u < 0.5 ? [x + len * (1 - 4 * u), y] : [x - len * Math.cos((u - 0.5) * 2 * Math.PI), y - lift * Math.sin((u - 0.5) * 2 * Math.PI)] }

// Wspólne ustawienia
const lie = { h: [112, 90], t: -90, f: [136, 134] } // na ławce, głowa po lewej
const floor = { h: [112, 130], t: -90 } // na podłodze, twarzą do góry
const hang = { h: [97, 66], t: 3, f: [88, 124], fa: 35 }
const plank = { h: [96, 113], t: 80, f: [36, 132], fa: 70, a: [138, 137] }
const incline = (deg) => seat(112, 113, 98, 113, 106) + (() => { const r = deg * Math.PI / 180; return pad(97, 111, 97 - 46 * Math.cos(r), 111 - 46 * Math.sin(r), 8) + rig(80, 100, 74, 140) })()

export const MOVES = {
  // Nogi
  'Przysiad ze sztangą': { b: { f: [94, 134], A: [-6, 1], e: 1 }, p: [{ h: [92, 75], t: 5 }, { h: [70, 111], t: 38, n: -22 }], mid: (J) => plate(J.a) },
  'Przysiad goblet': { b: { f: [94, 134], A: [13, 10] }, p: [{ h: [92, 75], t: 2 }, { h: [73, 112], t: 26, n: -14 }], over: one((p) => stick(p, 0, 8)) },
  'Wykrok chodzony': { b: { A: [2, 38] }, p: [{ h: [92, 74], f: [93, 134], g: [90, 134], ga: 0 }, { h: [94, 103], f: [116, 134], g: [58, 130], ga: 50 }], over: both(stick) },
  'Przysiad bułgarski': { b: { f: [108, 134], g: [54, 103], ga: 120, A: [2, 38] }, p: [{ h: [96, 78], t: 6 }, { h: [88, 108], t: 14 }], back: () => bench(30, 62, 110), over: both(stick) },
  'Wypychanie na suwnicy': { floor: true, b: { h: [82, 118], t: -52, a: [84, 104] }, p: [{ f: [106, 84], fa: -55 }, { f: [124, 73], fa: -55 }], back: (J) => pad(78, 128, 44, 96, 8) + pad(80, 130, 92, 130, 8) + rig(60, 114, 60, 140) + rig(100, 140, 165, 45) , over: (J) => { const d = [J.f[0] + 3, J.f[1] - 3]; return line([d[0] - 13, d[1] - 17], [d[0] + 15, d[1] + 11], 6, 'fg-rig') + plate([d[0] + 14, d[1] - 12], 11) } },
  'Prostowanie nóg na maszynie': { b: { h: [82, 96], t: -14, a: [84, 104] }, p: [{ f: [110, 125], fa: 5 }, { f: [142, 92], fa: -75 }], back: () => pad(74, 106, 106, 106, 8) + pad(70, 100, 60, 58, 8) + rig(88, 110, 88, 140) + dot([112, 103], 4, 'fg-rig fg-dot'), over: (J) => line([112, 103], J.f, 3, 'fg-rig') + dot([J.f[0] + 5, J.f[1] - 6], 5.5, 'fg-pad fg-dot') },
  'Uginanie nóg leżąc': { b: { h: [92, 94], t: 90, a: [142, 118], n: -14 }, p: [{ f: [33, 97], fa: 100 }, { f: [58, 66], fa: 200 }], back: () => bench(64, 144, 106), over: (J) => line([62, 100], J.f, 3, 'fg-rig') + dot([J.f[0] + 2, J.f[1] - 6], 5.5, 'fg-pad fg-dot') },
  'Wspięcia na palce': { b: { A: [10, 6] }, p: [{ h: [96, 71], f: [96, 131], fa: 14 }, { h: [98, 60], f: [98, 120], fa: 52 }], back: () => box(98, 131, 26) + rig(150, -10, 150, 141, 5), mid: (J) => line([J.sho[0] - 8, J.sho[1] - 6], [150, J.sho[1] - 6], 7, 'fg-pad') },
  'Przysiad przedni': { b: { f: [94, 134], A: [11, -1] }, p: [{ h: [92, 75], t: 1 }, { h: [75, 112], t: 22, n: -10 }], over: (J) => plate(J.a) },
  'Hack przysiad': { b: { f: [118, 130], fa: -20, A: [6, 6] }, p: [{ h: [88, 80], t: -24 }, { h: [100, 107], t: -24 }], back: (J) => rig(52, 0, 114, 140, 5) + line([J.hip[0] - 9, J.hip[1] + 4], [J.sho[0] - 10, J.sho[1] + 2], 8, 'fg-pad') + line([110, 137], [134, 128], 6, 'fg-rig') },
  'Przysiad na maszynie Smitha': { b: { f: [104, 134], A: [-6, 1], e: 1 }, p: [{ h: [92, 76], t: 3 }, { h: [80, 111], t: 16, n: -8 }], back: () => rig(86, -16, 86, 141, 4), mid: (J) => plate(J.a) },
  'Wejście na skrzynię': { b: { A: [2, 38] }, p: [{ h: [86, 78], t: 14, f: [114, 104], g: [78, 134] }, { h: [112, 44], t: 2, f: [114, 104], g: [108, 100], ga: 20 }], back: () => box(98, 109, 44), over: both(stick), s: 3.4 },
  'Wykrok w tył': { b: { f: [106, 134], A: [2, 38] }, p: [{ h: [104, 74], g: [103, 134], ga: 0 }, { h: [88, 103], t: 8, g: [48, 130], ga: 50 }], over: both(stick) },
  'Przysiad z ciężarem ciała': { b: { f: [94, 134] }, p: [{ h: [92, 75], t: 2, A: [6, 38] }, { h: [70, 111], t: 36, n: -20, A: [38, 2] }] },
  'Krzesełko przy ścianie': { b: { h: [72, 104], t: 0, f: [103, 134], A: [14, 34] }, p: [{ c: 0 }, { c: 1.5 }], back: () => `<rect x="44" y="-10" width="18" height="151" class="fg-pad fg-dot"/>` },
  'Uginanie nóg siedząc': { b: { h: [76, 96], t: -16, a: [92, 92] }, p: [{ f: [136, 98], fa: -70 }, { f: [92, 124], fa: 30 }], back: () => pad(68, 106, 100, 106, 8) + pad(64, 100, 54, 58, 8) + rig(82, 110, 82, 140), over: (J) => pad(94, 83, 104, 83, 6) + line([107, 103], J.f, 3, 'fg-rig') + dot([J.f[0] - 3, J.f[1] + 6], 5.5, 'fg-pad fg-dot') },
  'Uginanie nóg na piłce': { b: { t: -72, a: [38, 137] }, p: [{ h: [82, 118], f: [140, 104], fa: -80 }, { h: [80, 112], f: [106, 104], fa: -50 }], back: (J) => dot([J.f[0] + 1, 123], 17, 'fg-pad fg-dot') },
  'Przywodzenie nóg na maszynie': { front: true, b: { h: [100, 98], E: [120, 84], a: [116, 100] }, p: [{ K: [139, 104], f: [146, 132] }, { K: [111, 108], f: [113, 134] }], back: () => pad(100, 52, 100, 96, 40) + rig(100, 112, 100, 140, 8), over: (J) => dot([J.k1[0] - 6, J.k1[1]], 5, 'fg-pad fg-dot') + dot([J.k2[0] + 6, J.k2[1]], 5, 'fg-pad fg-dot') },
  'Nordic curl': { b: { f: [62, 134], fa: 90, A: [12, 20] }, p: [{ h: [92, 104], t: 0 }, { h: [119, 118], t: 62, A: [20, 22] }], back: () => pad(56, 124, 70, 124, 7) + pad(84, 138, 100, 138, 6) },
  // Łydki
  'Wspięcia na palce siedząc': { b: { h: [76, 98], t: 4, a: [104, 92] }, p: [{ f: [108, 131], fa: 12 }, { f: [108, 120], fa: 50 }], back: () => seat(64, 109, 92, 109, 78) + box(108, 132, 24), over: (J) => dot([J.k1[0], J.k1[1] - 9], 5.5, 'fg-pad fg-dot') + plate([J.k1[0] + 26, J.k1[1] - 12], 11) + line([J.k1[0], J.k1[1] - 9], [J.k1[0] + 26, J.k1[1] - 12], 3, 'fg-rig') },
  'Wspięcia na palce jednonóż': { b: { a: [131, 46], g: [84, 112], ga: 60 }, p: [{ h: [96, 71], f: [96, 131], fa: 14 }, { h: [98, 60], f: [98, 120], fa: 52 }], back: () => box(98, 131, 26) + `<rect x="135" y="-10" width="14" height="151" class="fg-pad fg-dot"/>` },
  'Wspięcia na palce na suwnicy': { b: { h: [82, 118], t: -52, a: [84, 104] }, p: [{ f: [125, 76], fa: -62 }, { f: [125, 76], fa: -18 }], back: () => pad(78, 128, 44, 96, 8) + pad(80, 130, 92, 130, 8) + rig(60, 114, 60, 140), over: (J, p) => { const r = p.fa * Math.PI / 180, x = J.f[0] + 10 * Math.cos(r) + 4, y = J.f[1] + 10 * Math.sin(r) - 1; return line([x - 10, y - 14], [x + 12, y + 16], 6, 'fg-rig') + plate([x + 14, y - 8], 11) } },
  // Pośladki
  'Martwy ciąg rumuński': { b: { f: [96, 134] }, p: [{ h: [94, 75], t: 2, A: [4, 38] }, { h: [76, 80], t: 76, n: -14, A: [2, 38] }], over: one(plate) },
  'Hip thrust': { b: { f: [128, 134] }, p: [{ h: [93, 122], t: -42, n: 26, a: [102, 112] }, { h: [98, 97], t: -86, n: 40, a: [101, 87] }], back: () => bench(34, 66, 110), over: (J) => plate([J.hip[0] + 4, J.hip[1] - 12]) },
  'Odwodzenie nogi na wyciągu': { b: { f: [104, 134], h: [102, 74], t: 12, a: [138, 62] }, p: [{ g: [100, 133], ga: 0 }, { g: [58, 112], ga: 40 }], back: (J) => tower(150, 132) + rig(150, 62, 138, 62) + wire([150, 132], J.g) },
  'Martwy ciąg sumo': { front: true, b: { f: [140, 134] }, p: [{ h: [100, 108], len: 26, a: [108, 121], K: [143, 106] }, { h: [100, 80], a: [108, 81], K: [124, 106] }], over: (J) => wideBar(J, null, 0, 17) },
  'Martwy ciąg na jednej nodze': { b: { f: [98, 134] }, p: [{ h: [96, 74], t: 2, g: [92, 132], A: [3, 38], ga: 0 }, { h: [92, 76], t: 82, n: -12, g: [34, 70], A: [2, 38], ga: 95 }], over: one(stick) },
  'Rumuński martwy ciąg z hantlami': { b: { f: [96, 134] }, p: [{ h: [94, 75], t: 2, A: [4, 38] }, { h: [76, 80], t: 76, n: -14, A: [2, 38] }], over: both(bell) },
  'Hip thrust na maszynie': { b: { f: [128, 134] }, p: [{ h: [93, 120], t: -42, n: 26, a: [100, 108] }, { h: [98, 97], t: -84, n: 40, a: [100, 88] }], back: () => bench(34, 66, 110) + rig(160, 60, 160, 141, 5), over: (J) => line([160, 92], [J.hip[0] + 4, J.hip[1] - 11], 4, 'fg-rig') + dot([J.hip[0] + 4, J.hip[1] - 12], 7, 'fg-pad fg-dot') },
  'Mostek biodrowy': { b: { f: [116, 134], a: [92, 137] }, p: [{ h: [86, 129], t: -90, a: [84, 137] }, { h: [84, 108], t: -120, n: 30, a: [84, 137] }] },
  'Odwodzenie nóg na maszynie': { front: true, b: { h: [100, 98], E: [120, 84], a: [116, 100] }, p: [{ K: [111, 108], f: [113, 134] }, { K: [139, 104], f: [146, 132] }], back: () => pad(100, 52, 100, 96, 40) + rig(100, 112, 100, 140, 8), over: (J) => dot([J.k1[0] + 7, J.k1[1]], 5, 'fg-pad fg-dot') + dot([J.k2[0] - 7, J.k2[1]], 5, 'fg-pad fg-dot') },
  'Chód z gumą w bok': { front: true, b: { h: [100, 86], a: [108, 62], E: [126, 66] }, p: [{ h: [92, 86], f: [106, 134], g: [82, 134], K: [110, 110], K2: [77, 110] }, { h: [104, 86], f: [134, 134], g: [82, 134], K: [128, 109], K2: [80, 110] }], over: (J) => line(J.k1, J.k2, 5, 'fg-band') },
  'Wymachy kettlebell': { b: { f: [96, 134] }, p: [{ h: [74, 88], t: 62, n: -14, A: [-26, 28] }, { h: [94, 75], t: -2, A: [38, -1] }], over: (J) => { const d = [J.a[0] - J.e1[0], J.a[1] - J.e1[1]], l = Math.hypot(...d), p = [J.a[0] + d[0] / l * 11, J.a[1] + d[1] / l * 11]; return dot([J.a[0] + d[0] / l * 4, J.a[1] + d[1] / l * 4], 5, 'fg-ring') + dot(p, 8, 'fg-plate fg-dot') } },
  'Przeciąganie linki między nogami': { b: { f: [104, 134] }, p: [{ h: [80, 86], t: 68, n: -12, a: [86, 104] }, { h: [102, 75], t: -2, a: [110, 80] }], back: all(tower(20, 128), cable(20, 128)) },
  'Wznosy tułowia na ławce rzymskiej': { b: { h: [92, 86], f: [52, 128], fa: 50, A: [9, 14] }, p: [{ t: 138, n: -10 }, { t: 46, n: 0 }], back: () => pad(86, 96, 100, 100, 10) + rig(94, 104, 94, 140) + rig(46, 136, 94, 120) + pad(44, 122, 50, 130, 6) },
  // Plecy
  'Martwy ciąg klasyczny': { b: { f: [94, 134] }, p: [{ h: [72, 98], t: 58, n: -20, a: [101, 124] }, { h: [93, 74], t: 0, a: [100, 77] }], over: one((p) => plate(p, 16)) },
  'Podciąganie nachwytem': { b: { a: [100, -10] }, p: [{ ...hang, h: [97, 68], f: [86, 126] }, { h: [93, 40], t: -8, f: [80, 97], fa: 35, n: -8 }], back: () => rig(40, -10, 160, -10, 5) },
  'Ściąganie drążka do klatki': { b: { h: [92, 98], f: [116, 134] }, p: [{ t: 2, a: [100, 20] }, { t: -14, a: [96, 55], n: -4 }], back: () => seat(78, 109, 104, 109, 90) + rig(118, -16, 118, 141, 4) + rig(98, -16, 118, -16, 5), over: (J) => dot([112, 92], 5.5, 'fg-pad fg-dot') + wire([100, -14], J.a) + line([J.a[0] - 9, J.a[1] + 1], [J.a[0] + 9, J.a[1] - 1], 4, 'fg-wire') },
  'Wiosłowanie sztangą': { b: { f: [98, 134], h: [78, 84], t: 62, n: -18 }, p: [{ a: [116, 104] }, { a: [97, 84] }], over: one(plate) },
  'Wiosłowanie hantlem': { b: { h: [78, 82], t: 78, n: -8, f: [86, 134], g: [54, 102], ga: 80, b: [122, 101] }, p: [{ a: [116, 112] }, { a: [96, 82] }], back: () => bench(46, 134, 108), over: one(stick) },
  'Wiosłowanie na wyciągu siedząc': { b: { h: [72, 108], f: [122, 118], fa: -60 }, p: [{ t: 14, a: [118, 82] }, { t: -6, a: [84, 88] }], back: all(pad(56, 119, 90, 119, 8), rig(72, 123, 72, 140), rig(130, 104, 130, 140, 5), tower(172, 86), cable(172, 86)) },
  'Podciąganie podchwytem': { b: { a: [104, -10] }, p: [{ ...hang, h: [99, 68], f: [88, 126] }, { h: [90, 39], t: -10, f: [77, 96], fa: 35, n: -8 }], back: () => rig(40, -10, 160, -10, 5) },
  'Podciąganie z gumą': { b: { a: [100, -10] }, p: [{ ...hang, h: [97, 68], f: [98, 126], fa: 10 }, { h: [93, 40], t: -8, f: [96, 98], fa: 10, n: -8 }], back: (J) => rig(40, -10, 160, -10, 5) + line([112, -8], [J.f[0] + 4, J.f[1] + 5], 3, 'fg-band') },
  'Podciąganie australijskie': { b: { f: [150, 132], fa: -70, a: [62, 66] }, p: [{ h: [98, 120], t: -76, n: 8 }, { h: [94, 98], t: -60, n: 6 }], back: () => rig(62, 40, 62, 141, 4), over: one((p) => dot(p, 5, 'fg-wire fg-dot')) },
  'Ściąganie drążka chwytem neutralnym': { b: { h: [92, 98], f: [116, 134] }, p: [{ t: 2, a: [102, 20] }, { t: -8, a: [102, 58] }], back: () => seat(78, 109, 104, 109, 90) + rig(118, -16, 118, 141, 4) + rig(98, -16, 118, -16, 5), over: (J) => dot([112, 92], 5.5, 'fg-pad fg-dot') + wire([102, -14], [J.a[0], J.a[1] - 8]) + line([J.a[0], J.a[1] - 8], [J.a[0], J.a[1] + 5], 4, 'fg-wire') },
  'Ściąganie prostymi ramionami': { b: { h: [74, 78], f: [84, 134], t: 24, n: -10 }, p: [{ A: [35, -14] }, { A: [6, 37] }], back: all(tower(168, 0), cable(168, 0)), over: one((p) => dot(p, 4.6, 'fg-wire fg-dot')) },
  'Wiosłowanie na maszynie': { b: { h: [76, 100], t: 8, f: [104, 134] }, p: [{ a: [120, 74] }, { a: [88, 80] }], back: () => seat(62, 111, 90, 111, 76) + rig(96, 88, 118, 141, 4), over: (J) => line([97, 60], [98, 88], 8, 'fg-pad') + line([J.a[0], J.a[1]], [140, 130], 3.4, 'fg-rig') + plate([143, 124], 12) },
  'Wiosłowanie półsztangą': { b: { f: [92, 134], h: [72, 88], t: 54, n: -18 }, p: [{ a: [108, 104] }, { a: [94, 88] }], over: (J) => line([26, 138], [J.a[0] + 14, J.a[1] - 2], 3.4, 'fg-wire') + plate([J.a[0] + 14, J.a[1] - 2], 14) },
  'Wiosłowanie hantlami na ławce skośnej': { b: { h: [78, 98], t: 54, n: -14, f: [58, 134], fa: 40, k: 1 }, p: [{ a: [110, 114] }, { a: [92, 88] }], back: () => pad(82, 112, 122, 82, 8) + rig(104, 98, 96, 140) + rig(104, 98, 126, 140), over: both(stick) },
  'Szrugsy z hantlami': { front: true, b: { A: [5, 38.5] }, p: [{ up: -1 }, { up: 8 }], over: both((p) => stick(p, 0, 7)) },
  'Superman': { b: { h: [92, 132], n: -14 }, p: [{ t: 90, c: 0, f: [32, 134], fa: 170, A: [38, 3] }, { t: 74, c: -4, f: [34, 121], fa: 170, A: [37, -9] }] },
  // Klatka
  'Wyciskanie sztangi leżąc': { b: lie, p: [{ a: [78, 51] }, { a: [84, 79] }], back: () => bench(44, 124, 102), over: one(plate) },
  'Wyciskanie hantli na skosie': { b: { h: [104, 102], t: -52, f: [132, 134] }, p: [{ a: [82, 42] }, { a: [90, 68] }], back: () => incline(38), over: both(bell) },
  'Rozpiętki na wyciągu': { front: true, b: { h: [100, 76] }, p: [{ a: [148, 34], E: [131, 42] }, { a: [104, 66], E: [122, 58] }], back: (J) => tower(182, 8) + tower(18, 8) + wire([182, 8], J.a) + wire([18, 8], J.b) },
  'Pompki': { p: [{ ...plank, h: [92, 108], t: 72, n: -10 }, { ...plank, h: [96, 124], t: 86, n: -12 }] },
  'Wyciskanie hantli leżąc': { b: lie, p: [{ a: [78, 51] }, { a: [84, 79] }], back: () => bench(44, 124, 102), over: both(bell) },
  'Wyciskanie sztangi na skosie': { b: { h: [104, 102], t: -52, f: [132, 134] }, p: [{ a: [82, 42] }, { a: [90, 68] }], back: () => incline(38), over: one(plate) },
  'Wyciskanie na maszynie': { b: { h: [78, 100], t: -4, f: [108, 134] }, p: [{ a: [90, 70] }, { a: [113, 68] }], back: () => seat(66, 111, 94, 111, 80) + pad(66, 104, 63, 52, 8) + rig(52, -6, 52, 141, 5) + rig(52, -6, 104, -6, 4), over: (J) => line([104, -6], [J.a[0], J.a[1] - 6], 3.4, 'fg-rig') + line([J.a[0], J.a[1] - 7], [J.a[0], J.a[1] + 7], 4.6, 'fg-wire') },
  'Rozpiętki na maszynie': { front: true, b: { h: [100, 98], K: [116, 108], f: [118, 134] }, p: [{ a: [150, 62], E: [132, 64] }, { a: [106, 62], E: [122, 70] }], back: () => pad(100, 40, 100, 96, 34) + rig(100, 108, 100, 140, 8) + rig(60, 14, 140, 14, 5) + rig(100, 14, 100, 50, 5), over: (J) => line([J.a[0], 14], [J.a[0], J.a[1] + 8], 3.4, 'fg-rig') + line([J.b[0], 14], [J.b[0], J.b[1] + 8], 3.4, 'fg-rig') },
  'Rozpiętki z hantlami': { front: true, floor: false, b: { h: [100, 92], K: [119, 104], f: [121, 124] }, p: [{ a: [150, 56], E: [132, 60] }, { a: [106, 46], E: [122, 56] }], back: () => pad(100, 32, 100, 98, 34), over: both((p) => stick(p, 0, 7)) },
  'Pompki na podwyższeniu': { b: { f: [40, 132], fa: 60, a: [138, 101] }, p: [{ h: [86, 96], t: 52, n: -8 }, { h: [94, 106], t: 64, n: -10 }], back: () => box(126, 105, 40) },
  'Pompki z gumą': { p: [{ ...plank, h: [92, 108], t: 72, n: -10 }, { ...plank, h: [96, 124], t: 86, n: -12 }], over: (J) => `<path d="M${J.a[0]} ${J.a[1]}Q${J.sho[0] - 14} ${J.sho[1] - 20} ${J.sho[0] - 4} ${J.sho[1] - 9}" stroke-width="3" class="fg-band"/>` },
  // Barki
  'Wyciskanie żołnierskie': { b: { h: [95, 74], f: [95, 134] }, p: [{ A: [12, -3], t: -3 }, { A: [3, -38.5], t: 1 }], over: one(plate) },
  'Wyciskanie hantli siedząc': { front: true, b: { h: [100, 98], K: [116, 108], f: [118, 134], e: -1 }, p: [{ A: [12, -13], E: [134, 78] }, { A: [2, -38], E: [122, 41] }], back: () => pad(100, 58, 100, 96, 32) + rig(100, 108, 100, 140, 8), over: both(stick) },
  'Wznosy bokiem': { front: true, p: [{ A: [6, 38], E: [118, 55] }, { A: [38, -1], E: [133, 34] }], over: both((p) => stick(p, 0, 6)) },
  'Face pull': { b: { h: [78, 74], f: [84, 134], g: [68, 134] }, p: [{ t: 2, A: [38, -4] }, { t: -6, A: [9, -12] }], back: all(tower(172, 30), cable(172, 30)) },
  'Wyciskanie Arnolda': { front: true, b: { h: [100, 98], K: [116, 108], f: [118, 134] }, p: [{ a: [107, 54], E: [112, 76] }, { a: [116, 22], E: [122, 41] }], back: () => pad(100, 58, 100, 96, 32) + rig(100, 108, 100, 140, 8), over: both(stick) },
  'Wyciskanie nad głowę na maszynie': { b: { h: [84, 100], t: -3, f: [112, 134] }, p: [{ A: [14, -4] }, { A: [8, -36] }], back: () => seat(72, 111, 100, 111, 86) + pad(72, 104, 69, 52, 8) + rig(56, 20, 56, 141, 5), over: (J) => line([56, 30], [J.a[0] + 6, J.a[1]], 3.4, 'fg-rig') + dot(J.a, 4.6, 'fg-wire fg-dot') },
  'Wznosy bokiem na wyciągu': { front: true, b: { b: [82, 72], E2: [70, 58] }, p: [{ a: [94, 78], E: [110, 56] }, { a: [151, 36], E: [132, 36] }], back: (J) => tower(20, 134), over: (J) => wire([20, 134], J.a) },
  'Wznosy przodem': { p: [{ A: [5, 38] }, { A: [38, -2] }], over: both(bell) },
  'Odwrotne rozpiętki': { front: true, b: { h: [100, 84], len: 17, hd: 7, f: [111, 134], K: [113, 109] }, p: [{ a: [107, 100], E: [114, 84] }, { a: [152, 62], E: [134, 64] }], over: both((p) => stick(p, 0, 6)) },
  'Odwrotne rozpiętki na maszynie': { front: true, b: { h: [100, 98], K: [116, 108], f: [118, 134] }, p: [{ a: [106, 62], E: [120, 66] }, { a: [152, 60], E: [133, 62] }], back: () => rig(100, 108, 100, 140, 8) + rig(60, 14, 140, 14, 5) + rig(100, 14, 100, 50, 5), over: (J) => line([J.a[0], 14], [J.a[0], J.a[1] + 8], 3.4, 'fg-rig') + line([J.b[0], 14], [J.b[0], J.b[1] + 8], 3.4, 'fg-rig') },
  'Podciąganie sztangi do brody': { front: true, p: [{ a: [115, 75], E: [119, 56] }, { a: [115, 42], E: [137, 34] }], over: wideBar },
  'Rotacja zewnętrzna z gumą': { front: true, b: { b: [82, 72], E2: [70, 58] }, p: [{ a: [98, 60], E: [116, 56] }, { a: [135, 58], E: [116, 56] }], back: () => tower(20, 60), over: (J) => line([20, 60], J.a, 2.6, 'fg-band') },
  // Biceps
  'Uginanie ramion z hantlami': { p: [{ A: [5, 38] }, { A: [15, 6] }], over: both(bell) },
  'Uginanie młotkowe': { p: [{ A: [5, 38] }, { A: [15, 6] }], over: both((p) => stick(p, 0, 7)) },
  'Uginanie ramion ze sztangą': { p: [{ A: [6, 38] }, { A: [16, 6] }], over: one((p) => plate(p, 12)) },
  'Uginanie na modlitewniku': { b: { h: [70, 98], t: 12, f: [96, 134] }, p: [{ a: [112, 86] }, { a: [100, 54] }], back: () => seat(56, 109, 84, 109, 70) + rig(100, 92, 100, 140), mid: () => pad(88, 72, 106, 94, 9), over: one((p) => plate(p, 11)) },
  'Uginanie na wyciągu': { b: { h: [84, 74], f: [84, 134] }, p: [{ A: [12, 36] }, { A: [16, 5] }], back: all(tower(168, 132), cable(168, 132)), over: one((p) => dot(p, 4.6, 'fg-wire fg-dot')) },
  'Uginanie na ławce skośnej': { b: { h: [104, 102], t: -44, f: [132, 134] }, p: [{ A: [-3, 38] }, { A: [11, 9] }], back: () => incline(46), over: both(bell) },
  'Uginanie ramienia w podporze': { b: { h: [72, 100], t: 48, n: -4, f: [102, 134], b: [98, 96], e2: -1 }, p: [{ a: [110, 113] }, { a: [116, 80] }], back: () => bench(48, 84, 112), over: one(bell) },
  // Triceps
  'Prostowanie ramion na wyciągu': { b: { h: [86, 74], f: [86, 134], t: 6 }, p: [{ A: [18, 8] }, { A: [7, 38] }], back: all(tower(140, -8), rig(108, -14, 140, -14, 4), (J) => wire([108, -12], J.a)), over: one((p) => line([p[0] - 6, p[1]], [p[0] + 6, p[1]], 4.4, 'fg-wire')) },
  'Wyciskanie francuskie': { b: lie, p: [{ a: [72, 51] }, { a: [50, 70] }], back: () => bench(44, 124, 102), over: one((p) => plate(p, 11)) },
  'Pompki na poręczach': { b: { a: [100, 74], f: [80, 122], fa: 40 }, p: [{ h: [96, 74], t: 3, f: [80, 120] }, { h: [88, 96], t: 20, f: [66, 130], n: -10 }], back: () => rig(62, 76, 138, 76, 5) + rig(68, 76, 68, 141, 4) + rig(132, 76, 132, 141, 4) },
  'Prostowanie ramion nad głową': { b: { h: [90, 98], f: [116, 134], t: -2 }, p: [{ A: [4, -38] }, { A: [-14, -9] }], back: () => bench(70, 112, 110), over: one((p) => stick(p, 0, 7)) },
  'Prostowanie ramion z linką nad głową': { b: { h: [96, 76], f: [112, 134], g: [78, 134], t: 24, n: 4 }, p: [{ A: [32, -22] }, { A: [-4, -15] }], back: all(tower(20, 20), cable(20, 20)) },
  'Wyciskanie wąskim chwytem': { b: lie, p: [{ a: [76, 51] }, { a: [92, 79] }], back: () => bench(44, 124, 102), over: one(plate) },
  'Pompki wąskie': { p: [{ ...plank, h: [92, 108], t: 72, n: -10, a: [130, 137] }, { ...plank, h: [96, 124], t: 86, n: -12, a: [130, 137] }] },
  'Pompki w podporze tyłem': { b: { a: [68, 101], f: [134, 132], fa: -30 }, p: [{ h: [82, 96], t: -3 }, { h: [86, 116], t: -8 }], back: () => bench(34, 74, 106) },
  // Brzuch
  'Plank': { b: { h: [94, 116], t: 81, f: [34, 132], fa: 70, a: [152, 136], n: -6 }, p: [{ c: 0 }, { c: 1.6 }] },
  'Unoszenie nóg w zwisie': { b: { a: [100, -10], h: [97, 68] }, p: [{ f: [96, 128], fa: 40 }, { f: [152, 50], fa: -60, t: -8 }], back: () => rig(40, -10, 160, -10, 5) },
  'Dead bug': { b: { h: [104, 131], t: -90 }, p: [{ f: [138, 108], fa: -20, g: [160, 126], ga: -40, a: [36, 116], b: [68, 94] }, { f: [160, 126], fa: -40, g: [138, 108], ga: -20, a: [66, 94], b: [36, 116] }], s: 3.6 },
  'Plank bokiem': { front: true, b: { K: [133, 121], K2: [133, 124], f: [162, 129], g: [162, 134], a: [100, 100], b: [84, 137], E: [82, 80], E2: [64, 136], hd: 12.5 }, p: [{ h: [104, 112], t: -72 }, { h: [104, 114], t: -70 }], s: 4 },
  'Brzuszki na wyciągu': { b: { f: [58, 132], fa: 90, A: [14, -7] }, p: [{ h: [84, 106], t: 14, c: 2 }, { h: [80, 107], t: 72, c: 11, n: 16 }], back: all(tower(150, -10), (J) => wire([150, -10], J.a)) },
  'Brzuszki': { b: { h: [106, 131], f: [136, 134] }, p: [{ t: -90, A: [-6, -8], n: 0 }, { t: -66, c: 7, n: 14, A: [-9, -6] }] },
  'Rolowanie na kółku': { b: { f: [38, 134], fa: 90 }, p: [{ h: [68, 102], t: 58, c: 5, a: [106, 130] }, { h: [80, 114], t: 84, a: [152, 130], n: -4 }], over: one((p) => dot([p[0], 131], 9, 'fg-plate fg-dot') + dot([p[0], 131], 3, 'fg-wire fg-dot')) },
  'Pallof press': { front: true, b: { K: [112, 105], f: [115, 134], h: [100, 76] }, p: [{ a: [104, 57], E: [124, 62] }, { a: [104, 54], E: [115, 55] }], back: () => tower(20, 56), over: (J, p) => wire([20, 56], J.b) + dot([100, J.a[1]], 5 + (124 - p.E[0]) * 0.5, 'fg-wire fg-dot') },
  'Unoszenie nóg leżąc': { b: { h: [98, 131], t: -90, a: [96, 137] }, p: [{ f: [158, 129], fa: -40 }, { f: [104, 71], fa: -120 }] },
  'Rowerek': { b: { h: [104, 130], t: -68, c: 6, n: 12, A: [-9, -7] }, loop: (u) => { const g = (x) => ({ p: [146 + 14 * C(x), 112 - 9 * S(x) - 5 * C(x)], a: -30 }), n = g(u), w = g(u + 0.5); return { f: n.p, fa: n.a, g: w.p, ga: w.a, t: -68 + 3 * S(u * 2) } }, s: 2 },
  'Wspinaczka górska': { b: { ...plank, h: [92, 104], t: 70, n: -10 }, loop: (u) => { const g = (x) => { const k = (1 - C(x)) / 2; return [36 + 66 * k, 132 - 14 * Math.sin(k * Math.PI)] }; return { f: g(u), g: g(u + 0.5), fa: 60, ga: 60 } }, s: 1.1 },
  'Bird dog': { b: { h: [78, 106], t: 82, n: -10 }, p: [{ f: [48, 134], fa: 170, g: [48, 134], ga: 170, a: [116, 137], b: [116, 137] }, { f: [18, 104], fa: 100, g: [48, 134], ga: 170, a: [116, 137], b: [152, 92] }] },
  // Cardio i pozostałe
  'Bieżnia, marsz pod górę': { loop: (u) => ({ h: [96, 66 + Math.abs(S(u))], t: 10, f: up(swing(u, 98, 22, 10)), g: up(swing(u + 0.5, 98, 22, 10)), fa: -8, ga: -8, A: [16 * C(u + 0.5) + 6, 30], B: [16 * C(u) + 6, 30] }), back: () => line([44, 141], [156, 125], 8, 'fg-pad') + rig(150, 124, 158, 62, 4) + rig(158, 62, 144, 60, 5), s: 1.4 },
  'Ergometr wioślarski': { b: { f: [136, 122], fa: -55 }, p: [{ h: [98, 116], t: 24, a: [146, 96] }, { h: [78, 116], t: -22, a: [78, 92] }], back: (J) => rig(30, 132, 160, 128, 4) + rig(36, 132, 36, 141) + rig(156, 128, 156, 141) + pad(J.hip[0] - 9, 127, J.hip[0] + 9, 127, 6) + dot([168, 112], 17, 'fg-plate fg-dot') + wire([166, 100], J.a) + rig(142, 132, 150, 112, 5), over: one((p) => line([p[0], p[1] - 5], [p[0], p[1] + 5], 4, 'fg-wire')), s: 2.6 },
  'Spacer farmera': { loop: (u) => ({ h: [96, 75 + Math.abs(S(u))], t: 3, f: swing(u, 97, 17, 9), g: swing(u + 0.5, 97, 17, 9), fa: 0, ga: 0, A: [2, 38.5] }), over: both((p) => stick(p, 9)), s: 1.5 },
  'Rower stacjonarny': { b: { h: [78, 72], t: 34, n: -18, a: [128, 64] }, loop: (u) => ({ f: [98 + 13 * C(u), 118 + 13 * S(u)], g: [98 - 13 * C(u), 118 - 13 * S(u)], fa: 10, ga: 10 }), back: (J) => dot([146, 118], 19, 'fg-ring') + rig(78, 84, 98, 118, 4) + rig(98, 118, 146, 118, 4) + rig(126, 64, 138, 118, 4) + pad(68, 82, 88, 82, 6) + dot([98, 118], 6, 'fg-rig fg-dot') + rig(98, 118, 98, 140) + rig(76, 140, 160, 140, 4) + line([98, 118], J.g, 3, 'fg-rig'), over: (J) => line([98, 118], J.f, 3, 'fg-rig'), s: 1.2 },
  'Orbitrek': { loop: (u) => ({ h: [92, 70], t: 6, f: [96 + 20 * C(u), 126 + 7 * S(u)], g: [96 - 20 * C(u), 126 - 7 * S(u)], fa: 6, ga: 6, a: [122 - 12 * C(u), 56], b: [122 + 12 * C(u), 56] }), back: (J) => dot([48, 122], 15, 'fg-ring') + rig(30, 141, 160, 141, 4) + rig(142, 141, 136, 30, 4) + line([J.g[0] - 8, J.g[1] + 6], [J.g[0] + 12, J.g[1] + 6], 4, 'fg-rig') + line(J.b, [138, 110], 3, 'fg-rig'), over: (J) => line([J.f[0] - 8, J.f[1] + 6], [J.f[0] + 12, J.f[1] + 6], 5, 'fg-pad') + line([J.a[0], J.a[1] - 8], J.a, 3.4, 'fg-rig') + line(J.a, [138, 110], 3.4, 'fg-rig'), s: 1.7 },
  'Schody': { loop: (u) => { const g = (x) => { x = ((x % 1) + 1) % 1; return x < 0.5 ? [112 - 52 * x, 100 + 52 * x] : [86 + 26 * (1 - Math.cos((x - 0.5) * 2 * Math.PI)) / 2, 126 - 26 * (x - 0.5) * 2 - 15 * Math.sin((x - 0.5) * 2 * Math.PI)] }; return { h: [94, 62 + 2 * C(u * 2)], t: 10, f: g(u), g: g(u + 0.5), fa: 0, ga: 0, a: [126, 62] } }, back: (J, p, u) => { const o = ((u * 2) % 1) * 26; return [0, 1, 2, 3].map((i) => { const x = 60 + 26 * i - o + 13, y = 131 - 26 * (i - 1) + o + 0; return y < 145 && y > 40 ? `<rect x="${(x - 4).toFixed(1)}" y="${Math.min(y, 140).toFixed(1)}" width="27" height="6" rx="2" class="fg-pad fg-dot"/>` : '' }).join('') + rig(128, 64, 150, 141, 4) + rig(110, 64, 140, 64, 4) }, s: 2 },
  'Bieg': { loop: (u) => { const g = (x) => { x = ((x % 1) + 1) % 1; return x < 0.4 ? [[118 - 105 * x, 133], 0] : [[76 + 42 * (1 - Math.cos((x - 0.4) / 0.6 * Math.PI)) / 2, 133 - 34 * Math.sin((x - 0.4) / 0.6 * Math.PI) ** 0.8], 70 * (1 - (x - 0.4) / 0.6)] }, n = g(u), w = g(u + 0.5); return { h: [93, 75 - 3 * Math.abs(S(u + 0.1))], t: 12, f: n[0], fa: n[1], g: w[0], ga: w[1], A: [20 * C(u + 0.5) + 2, 20 - 6 * C(u + 0.5)], B: [20 * C(u) + 2, 20 - 6 * C(u)] } }, s: 0.9 },
  'Skakanka': { front: true, loop: (u) => { const y = 7 * Math.max(0, S(u)); return { h: [100, 75 - y], f: [107, 134 - y], a: [130, 68 - y], E: [120, 54 - y], K: [109, 105 - y] } }, back: (J, p, u) => rope(J, u), s: 0.8 },
  'Burpees': { loop: (u) => { const K = [[0, { h: [95, 74], t: 2, A: [4, 38], f: [95, 134], fa: 0 }], [0.18, { h: [76, 112], t: 62, A: [18, 34], f: [96, 134], fa: 0 }], [0.36, { h: [84, 110], t: 72, A: [18, 36], f: [30, 132], fa: 65 }], [0.47, { h: [88, 123], t: 84, A: [12, 17], f: [30, 132], fa: 65 }], [0.58, { h: [84, 110], t: 72, A: [18, 36], f: [30, 132], fa: 65 }], [0.69, { h: [76, 112], t: 62, A: [18, 34], f: [96, 134], fa: 0 }], [0.8, { h: [91, 82], t: 14, A: [32, 8], f: [95, 134], fa: 0 }], [0.88, { h: [95, 60], t: 0, A: [12, -35], f: [95, 121], fa: 40 }], [0.94, { h: [95, 70], t: 1, A: [33, 6], f: [95, 131], fa: 10 }], [1, { h: [95, 74], t: 2, A: [4, 38], f: [95, 134], fa: 0 }]], i = Math.max(1, K.findIndex(([t]) => t > u)), [t0, x] = K[i - 1], [t1, y] = K[i], k = (1 - Math.cos(Math.min(1, (u - t0) / (t1 - t0)) * Math.PI)) / 2, m = (p, q) => Array.isArray(p) ? p.map((n, j) => n + (q[j] - n) * k) : p + (q - p) * k; return Object.fromEntries(Object.keys(x).map((n) => [n, m(x[n], y[n])])) }, s: 4.6 },
  'Pajacyki': { front: true, loop: (u) => { const k = (1 - C(u)) / 2, r = (12 + 153 * k) * Math.PI / 180, y = 74 + 4 * k - 6 * Math.abs(S(u)); return { h: [100, y], f: [106 + 22 * k, y + 60 - 4 * k], A: [38.5 * Math.sin(r), 38.5 * Math.cos(r)] } }, s: 1.2 },
  'Koci grzbiet': { b: { h: [72, 106], f: [44, 134], fa: 170, a: [108, 137] }, p: [{ t: 88, c: 12, n: 40 }, { t: 82, c: -9, n: -34 }], s: 4 },
  'Rozciąganie zginaczy biodra': { b: { g: [58, 134], ga: 170, f: [128, 134], A: [22, 26] }, p: [{ h: [84, 104], t: 0 }, { h: [98, 108], t: -5 }], s: 4 },
  'Mobilizacja odcinka piersiowego': { b: { h: [114, 126], f: [144, 134], A: [-9, -7] }, p: [{ t: -62, n: -4 }, { t: -86, c: -7, n: -22 }], back: () => dot([84, 130], 9, 'fg-plate fg-dot') + dot([84, 130], 3, 'fg-wire fg-dot'), s: 4 },
  'Krążenia bioder': { front: true, b: { a: [111, 72], E: [130, 58], f: [116, 134] }, loop: (u) => ({ h: [100 + 12 * C(u), 76 + 3 * S(u)], t: -14 * C(u), a: [111 + 12 * C(u), 74 + 3 * S(u)], b: [89 + 12 * C(u), 74 + 3 * S(u)], E: [128 + 5 * C(u), 58], E2: [72 + 5 * C(u), 58] }), s: 3 },
}
function up([x, y]) { return [x, y - (x - 44) / 112 * 16 + 1] }
function rope(J, u) { const y = J.a[1] - 92 * Math.cos((u - 0.25) * 2 * Math.PI) * -1; return `<path d="M${J.b[0]} ${J.b[1]}C${J.b[0] - 24} ${y} ${J.a[0] + 24} ${y} ${J.a[0]} ${J.a[1]}" stroke-width="2.2" class="fg-band"/>` }
