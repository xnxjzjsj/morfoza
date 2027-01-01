// Kolor trenera: z jednej barwy liczymy cały zestaw, a jasność dobieramy tak, żeby tekst był czytelny w obu wyglądach
export const COLORS = [['', 'Domyślny'], ['#7a5af8', 'Fiolet'], ['#d6409f', 'Róż'], ['#e5484d', 'Czerwień'], ['#f2711c', 'Pomarańcz'], ['#d9a300', 'Złoto'], ['#12a594', 'Morski'], ['#2f9e44', 'Zieleń'], ['#5b6478', 'Grafit']]

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const hex = (c) => '#' + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * t))
const light = (h) => { const [r, g, b] = rgb(h).map((x) => x / 255).map((x) => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
// Przesuwa barwę w stronę czerni albo bieli, aż będzie czytelna na wszystkich podanych tłach
const until = (c, to, backs, min) => { let x = c; for (let t = 0; t <= 1 && backs.some((b) => contrast(x, b) < min); t += 0.04) x = mix(c, to, t); return x }

export function shades(c) {
  const soft = mix(c, '#ffffff', 0.9), softDark = mix(c, '#14161b', 0.84), glow = until(c, '#ffffff', ['#10151f'], 6), to = until(mix(c, '#000000', 0.08), '#ffffff', ['#10151f'], 5)
  const common = { glow, grad: `linear-gradient(135deg, ${mix(glow, '#ffffff', 0.22)}, ${to})`, 'on-brand': mix(c, '#05070b', 0.93), i1: mix(c, '#ffffff', 0.5), i2: c, i3: mix(c, '#000000', 0.5) }
  return { light: { ...common, brand: until(c, '#000000', ['#ffffff', soft, '#eef0f5'], 4.6), 'brand-soft': soft, 'brand-line': mix(c, '#ffffff', 0.65) }, dark: { ...common, brand: until(c, '#ffffff', ['#17191e', softDark, '#23262d'], 5.2), 'brand-soft': softDark, 'brand-line': mix(c, '#14161b', 0.55) } }
}
let sheet
export function paint(c) {
  if (!('adoptedStyleSheets' in document) || (!c && !sheet)) return
  if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet] }
  const s = c && shades(c), rule = (sel, x) => `${sel} { ${Object.entries(x).map(([k, v]) => `--${k}: ${v}`).join('; ')} }`
  sheet.replaceSync(c ? rule(':root:root[data-role]', s.light) + rule(':root:root[data-role][data-theme=dark]', s.dark) + rule(':root:root[data-role] .dark', s.dark) : '')
}
