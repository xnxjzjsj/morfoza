// Rysuje postać 3D i sprzęt. Jeden ukryty obraz WebGL obsługuje wszystkie animacje na stronie, a każda dostaje gotową klatkę.
import { CENTER, SIDE } from './bones.js'
import { BONES, add, cross, dot, len, rot, sub, unit } from './rig.js'
import { flesh } from './flesh.js'
import bodyUrl from './body.bin?url'
import fleshUrl from './flesh.bin?url'
import skinUrl from './body.webp?url'
import zonesUrl from './zones.png?url'

export const ZONE_ORDER = ['quad', 'ham', 'add', 'glute', 'calf', 'lat', 'low', 'trap', 'chest', 'delt', 'biceps', 'triceps', 'forearm', 'abs', 'obl']
const LIGHT = `
vec3 lit(vec3 n, vec3 v, vec3 base, float gloss, float shine, float cav) {
  vec3 key = normalize(vec3(-.55, .75, .62)), fill = normalize(vec3(.85, .1, .5)), rimL = normalize(vec3(-.8, .35, -.62)), rimR = normalize(vec3(.75, .55, -.7));
  float k = max(dot(n, key), 0.), f = max(dot(n, fill), 0.), r = pow(max(dot(n, rimL), 0.), 1.5) + pow(max(dot(n, rimR), 0.), 1.5), up = n.y * .5 + .5;
  vec3 h = normalize(key + v); float s = pow(max(dot(n, h), 0.), gloss) * shine * step(0., dot(n, key));
  return base * (k * 1.0 + f * .13 + up * .07 + .02) * cav + (base * .75 + .05) * r * .62 * cav + s * cav;
}
vec3 tone(vec3 c) { c = max(c - .004, 0.); return pow(c / (c + .42) * 1.42, vec3(1. / 1.6)); }`
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 t; layout(location=3) in vec2 uv; layout(location=4) in uvec4 j; layout(location=5) in vec4 w; layout(location=6) in uvec2 j2; layout(location=7) in vec2 w2;
layout(std140) uniform Bones { vec4 B[${BONES.length * 3}]; }; uniform mat4 V, P; uniform float side;
out vec3 vn, vt, vp; out vec2 vu;
void main() {
  vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  for (int i = 0; i < 6; i++) { int k = int(i < 4 ? j[i] : j2[i - 4]); float v = i < 4 ? w[i] : w2[i - 4]; if (side < 0. && k >= ${CENTER.length}) k += k < ${CENTER.length + SIDE.length} ? ${SIDE.length} : -${SIDE.length}; k *= 3; a += B[k] * v; b += B[k + 1] * v; c += B[k + 2] * v; }
  vec3 f = vec3(side, 1., 1.); vec4 q = vec4(p * f, 1.); q = V * vec4(dot(a, q), dot(b, q), dot(c, q), 1.);
  vec3 m = n * f, s = t * f; mat3 R = mat3(V);
  vn = R * vec3(dot(a.xyz, m), dot(b.xyz, m), dot(c.xyz, m)); vt = R * vec3(dot(a.xyz, s), dot(b.xyz, s), dot(c.xyz, s)); vp = q.xyz; vu = uv; gl_Position = P * q;
}`
const FS = `#version 300 es
precision highp float;
in vec3 vn, vt, vp; in vec2 vu; out vec4 o;
uniform sampler2D skin, zones; uniform float Z[16], side, pulse;
${LIGHT}
vec3 zone(ivec2 q) { int i = int(texelFetch(zones, clamp(q, ivec2(0), ivec2(1023)), 0).r * 255. + .5); return vec3(Z[(i & 31) & 15] * float((i & 31) < 16), i >= 32 && i < 64 ? 1. : 0., i == 64 ? 1. : i == 96 ? 2. : 0.); }
void main() {
  float nx = texture(skin, vec2(vu.x, vu.y / 3.)).r, ny = texture(skin, vec2(vu.x, (vu.y + 1.) / 3.)).r, cav = texture(skin, vec2(vu.x, (vu.y + 2.) / 3.)).r;
  vec2 d = (vec2(nx, ny) * 255. - 128.) / 127.; vec3 n = normalize(vn), t = normalize(vt - n * dot(vt, n)), b = cross(n, t) * side;
  n = normalize(t * d.x + b * d.y + n * sqrt(max(.04, 1. - dot(d, d))));
  vec2 g = vu * 1024. - .5, f = fract(g); ivec2 q = ivec2(floor(g));
  vec3 z = mix(mix(zone(q), zone(q + ivec2(1, 0)), f.x), mix(zone(q + ivec2(0, 1)), zone(q + 1), f.x), f.y);
  float c = clamp(cav * 1.06, 0., 1.), glow = z.x * (.86 + .14 * pulse);
  vec3 base = vec3(.50, .51, .525) * mix(.2, 1., c * c); float shine = .16, gloss = 22.;
  base = mix(base, vec3(.03, .2, .68) * mix(.3, 1.3, c), min(1., glow)); shine = mix(shine, .2, glow);
  float cloth = clamp(z.y, 0., 1.), hair = clamp(min(z.z, 1.), 0., 1.);
  base = mix(base, mix(vec3(.026, .028, .032) * (.5 + c), vec3(.022, .12, .42) * (.4 + .8 * c), min(1., glow)), cloth); shine = mix(shine, .025, cloth); gloss = mix(gloss, 8., cloth);
  base = mix(base, vec3(.035) * (.3 + 1.2 * c * c), hair); shine = mix(shine, .09 * c, hair);
  o = vec4(tone(lit(n, normalize(-vp), base, gloss, shine, mix(.55, 1., c))), 1.);
}`
const GV = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
uniform mat4 V, P; uniform mat3 R; uniform vec3 at, size; uniform float round_;
out vec3 vn, vp;
void main() {
  vec3 q = round_ > 0. ? sign(p) * (size - round_) * step(.0001, abs(p)) + n * round_ : p * size, m = round_ > 0. ? n : normalize(n / size);
  vec4 w = V * vec4(R * q + at, 1.); vn = mat3(V) * (R * m); vp = w.xyz; gl_Position = P * w;
}`
const GF = `#version 300 es
precision highp float;
in vec3 vn, vp; out vec4 o; uniform vec4 col; uniform float shine;
${LIGHT}
void main() { o = vec4(tone(lit(normalize(vn), normalize(-vp), col.rgb, 30., shine, 1.)), 1.); }`
// Kolory sprzętu: [jasność r, g, b, połysk]
const PAINT = { pad: [0.035, 0.037, 0.042, 0.1], rig: [0.5, 0.51, 0.53, 0.35], dark: [0.06, 0.062, 0.068, 0.2], plate: [0.028, 0.029, 0.033, 0.22], groove: [0.012, 0.012, 0.014, 0.1], steel: [0.42, 0.43, 0.45, 0.6], wire: [0.3, 0.31, 0.33, 0.4], band: [0.02, 0.1, 0.24, 0.2], floor: [0.016, 0.017, 0.02, 0.02] }

// Bryły podstawowe; zaokrąglone pudełko to kula, której ćwiartki rozsuwa program cieniujący
function shapes() {
  const sphere = (a, b) => { const v = [], t = []; for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const f = (i, j) => { const u = i / a * 2 * Math.PI, w = j / b * Math.PI; return [Math.sin(w) * Math.cos(u), Math.cos(w), Math.sin(w) * Math.sin(u)] }; t.push([f(x, y), f(x + 1, y), f(x + 1, y + 1), f(x, y + 1)]) } for (const q of t) for (const i of [0, 1, 2, 0, 2, 3]) v.push(...q[i], ...q[i]); return v }
  // Kula z podwojonymi krawędziami ćwiartek, żeby ścianki pudełka były płaskie
  const box = () => { const v = [], N = 4, e = 1e-3; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const f = (a, b) => { const u = a / N * Math.PI / 2, w = b / N * Math.PI / 2; return unit([sx * Math.max(e, Math.sin(w) * Math.cos(u)), sy * Math.max(e, Math.cos(w)), sz * Math.max(e, Math.sin(w) * Math.sin(u))]) }, q = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k], ...q[k]) }
    for (const ax of [0, 1, 2]) { const o = [0, 1, 2].filter((k) => k !== ax), nrm = (s) => [0, 1, 2].map((k) => k === ax ? s : 0)
      for (const s of [-1, 1]) { const c = (a, b) => { const p = [0, 0, 0]; p[ax] = s; p[o[0]] = a * e; p[o[1]] = b * e; return p }, q = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k], ...nrm(s)) }
      for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) for (let i = 0; i < N; i++) { const f = (k, s) => { const w = k / N * Math.PI / 2, p = [0, 0, 0]; p[ax] = s * e; p[o[0]] = s1 * Math.max(e, Math.cos(w)); p[o[1]] = s2 * Math.max(e, Math.sin(w)); return p }, q = [f(i, -1), f(i + 1, -1), f(i + 1, 1), f(i, 1)], m = q.map((p) => { const r = [...p]; r[ax] = 0; return unit(r) }); for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k], ...m[k]) } }
    return v }
  // Bryła obrotowa wokół osi y z profilu [promień, wysokość]
  const lathe = (pts, n) => { const v = []; for (let i = 0; i < pts.length - 1; i++) { const [r1, y1] = pts[i], [r2, y2] = pts[i + 1], m = unit([y1 - y2, r2 - r1, 0]); for (let k = 0; k < n; k++) { const f = (r, y, a) => [r * Math.cos(a / n * 2 * Math.PI), y, r * Math.sin(a / n * 2 * Math.PI)], g = (a) => [m[0] * Math.cos(a / n * 2 * Math.PI), m[1], m[0] * Math.sin(a / n * 2 * Math.PI)], flat = n < 10, q = [[f(r1, y1, k), g(flat ? k + 0.5 : k)], [f(r1, y1, k + 1), g(flat ? k + 0.5 : k + 1)], [f(r2, y2, k + 1), g(flat ? k + 0.5 : k + 1)], [f(r2, y2, k), g(flat ? k + 0.5 : k)]]; for (const j of [0, 1, 2, 0, 2, 3]) v.push(...q[j][0], ...q[j][1]) } } return v }
  const torus = (k) => { const v = [], A = 36, B = 10; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const f = (a, b) => { const u = a / A * 2 * Math.PI, w = b / B * 2 * Math.PI, n = [Math.cos(w) * Math.cos(u), Math.sin(w), Math.cos(w) * Math.sin(u)]; return [[Math.cos(u) + n[0] * k, n[1] * k, Math.sin(u) + n[2] * k], n] }, q = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]; for (const m of [0, 1, 2, 0, 2, 3]) v.push(...q[m][0], ...q[m][1]) } return v }
  return { box: box(), ball: sphere(20, 12), cyl: lathe([[0, 1], [1, 1], [1, -1], [0, -1]], 20), plate: lathe([[0, 0.72], [0.3, 0.72], [0.33, 0.45], [0.72, 0.45], [0.8, 0.95], [0.97, 0.95], [1, 0.75], [1, -0.75], [0.97, -0.95], [0.8, -0.95], [0.72, -0.45], [0.33, -0.45], [0.3, -0.72], [0, -0.72]], 40), hex: lathe([[0, 1], [0.82, 1], [1, 0.72], [1, -0.72], [0.82, -1], [0, -1]], 6), ring: torus(0.12) }
}
const DIM = new Float32Array(16)
const load = (url) => url.startsWith('data:') ? Promise.resolve(Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer) : fetch(url).then((r) => { if (!r.ok) throw new Error('Brak pliku postaci'); return r.arrayBuffer() })
const picture = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url })

function unpack(buf) {
  const d = new DataView(buf), n = d.getUint16(4, true), m = d.getUint32(8, true), lo = [0, 1, 2].map((k) => d.getFloat32(12 + k * 4, true)), hi = [0, 1, 2].map((k) => d.getFloat32(24 + k * 4, true))
  let o = 36; const u16 = (c) => { const a = new Uint16Array(buf.slice(o, o + c * 2)); o += c * 2; return a }, bytes = (c, T) => { const a = new T(buf.slice(o, o + c)); o += c; return a }
  const q = u16(n * 3), nn = bytes(n * 3, Int8Array), uv = u16(n * 2), sk = bytes(n * 6, Uint8Array), sw = bytes(n * 6, Uint8Array); if (n % 2) o++
  const idx = new Uint16Array(buf.slice(o, o + m * 2)), F = new Float32Array(n * 11), J = new Uint8Array(n * 12)
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { F[i * 11 + k] = lo[k] + q[k * n + i] / 65535 * (hi[k] - lo[k]); F[i * 11 + 3 + k] = nn[k * n + i] / 127 } F[i * 11 + 9] = uv[i] / 65535; F[i * 11 + 10] = uv[n + i] / 65535; for (let k = 0; k < 6; k++) { J[i * 12 + k] = sk[k * n + i]; J[i * 12 + 6 + k] = sw[k * n + i] } }
  // Kierunek „w prawo na teksturze” dla każdego punktu, potrzebny do rzeźby mięśni
  for (let i = 0; i < m; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], g = (v, k) => F[v * 11 + k], u1 = g(b, 9) - g(a, 9), v1 = g(b, 10) - g(a, 10), u2 = g(c, 9) - g(a, 9), v2 = g(c, 10) - g(a, 10), s = Math.sign(u1 * v2 - u2 * v1) || 1, t = unit([0, 1, 2].map((k) => ((g(b, k) - g(a, k)) * v2 - (g(c, k) - g(a, k)) * v1) * s))
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) F[v * 11 + 6 + k] += t[k]
  }
  return { F, J, idx, n }
}
// Kształt ciała w danej pozie: punkty przesunięte przez pracę stawów i normalne policzone od nowa. Obie połowy spotykają się na linii środka.
function shaper({ F, idx, n }, move) {
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), seen = new Map(), weld = new Uint16Array(n), mid = []
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = F[i * 11 + k]; N[i * 3 + k] = F[i * 11 + 3 + k] } const key = [0, 1, 2].map((k) => P[i * 3 + k].toFixed(3)).join(); if (!seen.has(key)) seen.set(key, i); weld[i] = seen.get(key); if (Math.abs(P[i * 3]) < 2e-3) mid.push(i) }
  const normals = (p, out) => {
    out.fill(0)
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2
      for (let k = 0; k < 3; k++) { const v = weld[idx[i + k]] * 3; out[v] += x; out[v + 1] += y; out[v + 2] += z }
    }
    for (let v = 0; v < out.length; v += 3) { const l = Math.hypot(out[v], out[v + 1], out[v + 2]) || 1; out[v] /= l; out[v + 1] /= l; out[v + 2] /= l }
  }
  const g0 = new Float32Array(n * 3), g1 = new Float32Array(n * 3), D = [new Float32Array(n * 3), new Float32Array(n * 3)], out = [new Float32Array(n * 6), new Float32Array(n * 6)], q = new Float32Array(n * 3); normals(P, g0)
  return (M) => {
    for (const s of [0, 1]) { D[s].fill(0); move(M, s, D[s]) }
    for (const i of mid) { const a = i * 3; for (let k = 0; k < 3; k++) { const l = D[0][a + k], r = D[1][a + k] * (k ? 1 : -1), m = (l + r) / 2; D[0][a + k] = m; D[1][a + k] = m * (k ? 1 : -1) } }
    for (const s of [0, 1]) {
      const d = D[s], o = out[s]; for (let i = 0; i < q.length; i++) q[i] = P[i] + d[i]
      normals(q, g1)
      for (let i = 0; i < n; i++) { const a = i * 3, b = i * 6, v = weld[i] * 3; let x = N[a] + g1[v] - g0[v], y = N[a + 1] + g1[v + 1] - g0[v + 1], z = N[a + 2] + g1[v + 2] - g0[v + 2]; if (P[a] < 2e-3) x = 0; const l = Math.hypot(x, y, z) || 1; o[b] = q[a]; o[b + 1] = q[a + 1]; o[b + 2] = q[a + 2]; o[b + 3] = x / l; o[b + 4] = y / l; o[b + 5] = z / l }
    }
    return out
  }
}
let engine
// Silnik powstaje raz; gdy telefon nie ma WebGL, obietnica się nie powiedzie i zostają obrazki
export const start = () => engine ||= Promise.all([load(bodyUrl), load(fleshUrl), picture(skinUrl), picture(zonesUrl)]).then(([buf, more, skin, zones]) => create(unpack(buf), flesh(more), skin, zones)).catch((e) => { engine = null; throw e })

function create(mesh, move, skin, zones) {
  const { F, J, idx, n: count } = mesh, shape = shaper(mesh, move)
  // Bez karty graficznej liczy procesor: wtedy bez wygładzania krawędzi i od razu w mniejszej rozdzielczości
  const open = (antialias) => { const c = document.createElement('canvas'); return [c, c.getContext('webgl2', { antialias, alpha: false, powerPreference: 'low-power' })] }
  let [canvas, gl] = open(true)
  const info = gl?.getExtension('WEBGL_debug_renderer_info'), soft = !!info && /swiftshader|llvmpipe|softpipe|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  if (soft) { gl.getExtension('WEBGL_lose_context')?.loseContext(); [canvas, gl] = open(false) }
  if (!gl) throw new Error('Brak WebGL')
  const program = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x) } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'WebGL'); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n) } return { p, u } }
  const body = program(VS, FS), gear = program(GV, GF), buffer = (data, t = gl.ARRAY_BUFFER) => { gl.bindBuffer(t, gl.createBuffer()); gl.bufferData(t, data, gl.STATIC_DRAW) }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(F)
  for (const [i, c, o] of [[2, 3, 6], [3, 2, 9]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.FLOAT, false, 44, o * 4) }
  buffer(J); for (const [i, c, o] of [[4, 4, 0], [6, 2, 4]]) { gl.enableVertexAttribArray(i); gl.vertexAttribIPointer(i, c, gl.UNSIGNED_BYTE, 12, o) } for (const [i, c, o] of [[5, 4, 6], [7, 2, 10]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.UNSIGNED_BYTE, true, 12, o) } buffer(idx, gl.ELEMENT_ARRAY_BUFFER)
  const bones = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, bones); gl.bufferData(gl.UNIFORM_BUFFER, BONES.length * 48, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, bones); gl.uniformBlockBinding(body.p, gl.getUniformBlockIndex(body.p, 'Bones'), 0)
  const live = [0, 1].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, count * 24, gl.DYNAMIC_DRAW); return b })
  const solids = {}; for (const [k, v] of Object.entries(shapes())) { const a = gl.createVertexArray(); gl.bindVertexArray(a); buffer(new Float32Array(v)); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12) } solids[k] = [a, v.length / 6] }
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  const texture = (unit_, img, near) => { gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); if (!near) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE) }
  texture(0, skin); texture(1, zones, true); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1)
  let lost = false; canvas.addEventListener('webglcontextlost', () => { lost = true; engine = null })
  // cam: { V, P } z camera(); glow: waga każdej partii mięśni
  function render(w, h, { M, prims, cam, glow, one, pulse = 0 }) {
    if (lost) return null
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(body.p); gl.bindVertexArray(vao); gl.uniform1i(body.u.skin, 0); gl.uniform1i(body.u.zones, 1); gl.uniformMatrix4fv(body.u.V, false, cam.V); gl.uniformMatrix4fv(body.u.P, false, cam.P); gl.bindBuffer(gl.UNIFORM_BUFFER, bones); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, M); gl.uniform1f(body.u.pulse, pulse)
    const now = shape(M)
    for (const s of [1, -1]) { const k = s > 0 ? 0 : 1; gl.bindBuffer(gl.ARRAY_BUFFER, live[k]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, now[k]); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12) } gl.uniform1f(body.u.side, s); gl.uniform1fv(body.u.Z, one && (one === 'L') !== (s > 0) ? DIM : glow); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0) }
    gl.useProgram(gear.p); gl.uniformMatrix4fv(gear.u.V, false, cam.V); gl.uniformMatrix4fv(gear.u.P, false, cam.P)
    for (const q of prims) { const [a, n] = solids[q.k], c = PAINT[q.m] || PAINT.rig; gl.bindVertexArray(a); gl.uniformMatrix3fv(gear.u.R, false, q.R); gl.uniform3fv(gear.u.at, q.at); gl.uniform3fv(gear.u.size, q.size); gl.uniform1f(gear.u.round_, q.round || 0); gl.uniform4f(gear.u.col, c[0], c[1], c[2], 1); gl.uniform1f(gear.u.shine, c[3]); gl.drawArrays(gl.TRIANGLES, 0, n) }
    return canvas
  }
  return { render, soft }
}

// Kamera: yaw 0 patrzy postaci w twarz, 90 z jej prawego boku, 180 w plecy. Kadr sam dopasowuje się do punktów.
export function camera(points, yaw, pitch, aspect, margin = 1.05) {
  const R = rotView(yaw, pitch), D = 52
  let b = [1e9, 1e9, -1e9, -1e9]; const mid = points.reduce((s, p) => add(s, p), [0, 0, 0]).map((x) => x / points.length)
  for (const p of points) { const q = mulV(R, sub(p, mid)), k = D / (D - q[2]); b = [Math.min(b[0], q[0] * k), Math.min(b[1], q[1] * k), Math.max(b[2], q[0] * k), Math.max(b[3], q[1] * k)] }
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, half = Math.max((b[3] - b[1]) / 2, (b[2] - b[0]) / 2 / aspect) * margin, t = mulV(R, mid), f = D / half, near = 10, far = 120
  return { V: new Float32Array([R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, -t[0], -t[1], -t[2] - D, 1]), P: new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, cx * f / aspect / D, cy * f / D, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]), half }
}
const mulV = (A, v) => [A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2], A[2] * v[0] + A[5] * v[1] + A[8] * v[2]]
function rotView(yaw, pitch) { const a = rot([0, 1, 0], yaw), b = rot([1, 0, 0], pitch), c = (v) => mulV(b, mulV(a, v)); return [...c([1, 0, 0]), ...c([0, 1, 0]), ...c([0, 0, 1])] }
export { cross, dot, len }
