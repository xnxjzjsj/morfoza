// Wersje posiłku: posiłek z alt jest do wyboru zamiast tego, który stoi nad nim. Pierwsza wersja trzyma godzinę i dni całej grupy.
import { versions } from '../server/validate.js'

const lead = ({ alt, ...x }, was) => ({ ...x, on: was.on, at: was.at }), follow = ({ on, at, ...x }) => ({ ...x, alt: true })
const last = (at, g) => at.lastIndexOf(at[g])
// Czy tę pozycję da się przesunąć: wersję w obrębie posiłku, a posiłek razem ze wszystkimi wersjami
export const canShift = (l, g, by) => { const at = versions(l); return l[g].alt && g ? at[g + by] === at[g] : by < 0 ? g > 0 : last(at, g) < l.length - 1 }
export function shift(l, g, by) {
  if (!canShift(l, g, by)) return l
  const at = versions(l), c = [...l]
  if (l[g].alt && g) { const to = g + by; [c[g], c[to]] = to === at[g] ? [follow(l[to]), lead(l[g], l[to])] : [l[to], l[g]]; return c }
  const [a, b, end] = by < 0 ? [at[g - 1], g, last(at, g) + 1] : [g, last(at, g) + 1, last(at, last(at, g) + 1) + 1]
  return [...l.slice(0, a), ...l.slice(b, end), ...l.slice(a, b), ...l.slice(end)]
}
// Usuwanie: gdy znika pierwsza wersja, jej miejsce, godzinę i dni przejmuje następna
export function keep(l, ok) {
  const at = versions(l), seen = new Set()
  return l.flatMap((x, i) => { if (!ok(x)) return []; const first = !seen.has(at[i]); seen.add(at[i]); return [x.alt && first ? lead(x, l[at[i]]) : x] })
}
// Nowa wersja staje za ostatnią wersją tego posiłku
export const addVersion = (l, g, x) => { const i = last(versions(l), g) + 1; return [...l.slice(0, i), follow(x), ...l.slice(i)] }
