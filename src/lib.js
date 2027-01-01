import { useCallback, useEffect, useRef, useState } from 'react'
import { heldWeeks, mealOn, versions } from '../server/validate.js'

export async function api(method, path, body, { timeout = 90e3 } = {}) {
  let r
  try {
    r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}), signal: AbortSignal.timeout?.(timeout) })
  } catch { throw new Error('Brak połączenia. Sprawdź internet i spróbuj ponownie.') }
  const data = await r.json().catch(() => ({}))
  if (r.status === 401 && !['/login', '/me'].includes(path)) window.dispatchEvent(new Event('logged-out'))
  if (!r.ok) throw Object.assign(new Error(data.error || 'Coś poszło nie tak. Spróbuj ponownie.'), { status: r.status })
  return data
}
export const get = (p) => api('GET', p), post = (p, b, o) => api('POST', p, b, o), put = (p, b) => api('PUT', p, b), patch = (p, b) => api('PATCH', p, b), del = (p) => api('DELETE', p)

// keep: { get, set } pokazuje od razu ostatnią kopię z telefonu i odświeża ją w tle
export function useApi(path, everyMs, keep) {
  const [state, set] = useState(() => { const data = keep?.get(); return data ? { path, data } : {} })
  const current = useRef(path), asked = useRef(0), shown = useRef(0)
  current.current = path
  // reload() mówi, czy dane przyszły.
  // Odpowiedzi mogą dotrzeć nie po kolei: starsza nie może zastąpić nowszej
  const late = (n) => n < shown.current || !(shown.current = n)
  const reload = useCallback((n = 0) => path ? (n = ++asked.current, get(path)).then(
    (data) => { if (late(n)) return true; keep?.set(data); if (current.current === path) set({ path, data }); return true },
    (error) => { if (!late(n) && current.current === path) set((s) => s.path === path && s.data ? { ...s, offline: !error.status || error.status >= 500 } : { path, error }); return false }) : Promise.resolve(false), [path])
  useEffect(() => {
    reload()
    if (!everyMs) return
    const t = setInterval(() => document.hidden || reload(), everyMs)
    return () => clearInterval(t)
  }, [reload, everyMs])
  const fresh = state.path === path
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, offline: fresh && !!state.offline, reload }
}

const pad = (n) => String(n).padStart(2, '0')
export const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toDate = (s) => new Date(s.length === 10 ? s + 'T12:00:00' : s)
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d) }
const fmt = (o) => { const f = new Intl.DateTimeFormat('pl-PL', o); return (s) => f.format(toDate(s)) }
export const dShort = fmt({ day: 'numeric', month: 'short' }), dLong = fmt({ day: 'numeric', month: 'long', year: 'numeric' }), dWeek = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), dTime = fmt({ hour: '2-digit', minute: '2-digit' }), dMonth = fmt({ month: 'long', year: 'numeric' })
export const dDay = (s) => { const x = toDate(s).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }); return x[0].toUpperCase() + x.slice(1) }
export const daysFrom = (s) => Math.round((toDate(iso()) - toDate(s)) / 864e5)
export function ago(s) {
  if (!s) return 'jeszcze nie'
  const n = daysFrom(s)
  return n === 0 ? 'dzisiaj' : n === 1 ? 'wczoraj' : n === -1 ? 'jutro' : n > 0 ? `${n} dni temu` : `za ${-n} dni`
}
// Podwójna progresja: gdy ostatnio wszystkie serie doszły do górnej granicy powtórzeń, podpowiadamy większy ciężar
export function nextLoad({ sets, reps }, last) {
  const m = String(reps).trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/), top = m && Number(m[2] || m[1]), w = Math.min(...last.map((s) => s.w))
  if (!top || setCount(last) < sets || !(w > 0) || last.some((s) => s.r < top || s.w !== w)) return null
  return { from: w, top, to: w + (w < 10 ? 1 : w < 100 ? 2.5 : 5) }
}
// Tydzień od poniedziałku. row: ile tygodni z rzędu cel był wykonany; bieżący liczy się dopiero, gdy jest gotowy
export const mondayOf = (s) => addDays(s, -((toDate(s).getDay() + 6) % 7))
// Miniony tydzień od poniedziałku do niedzieli obok wcześniejszego; null, gdy nic się nie działo
export function lastWeek(d, today = iso()) {
  const to = addDays(mondayOf(today), -1), kgs = weighings(d), goal = d.weekly || perWeek(d.plan?.data.days)
  const sum = (end) => {
    const inside = (x) => x > addDays(end, -7) && x <= end, w = d.workouts.filter((x) => inside(x.date)), m = d.meals.filter((x) => inside(x.date)), total = m.reduce((s, x) => s + x.total, 0)
    const habits = d.habits.reduce((s, h) => s + Object.entries(h.logs).filter(([k, v]) => inside(k) && v >= h.target).length, 0)
    return { n: w.length, kg: w.reduce((s, x) => s + volume(x), 0), minutes: w.reduce((s, x) => s + (x.minutes || 0), 0), meals: total ? m.reduce((s, x) => s + x.done.length, 0) / total : null, habits, weight: weekMean(kgs, end)?.value }
  }
  const now = sum(to), was = sum(addDays(to, -7))
  return now.n || now.meals || now.habits ? { from: addDays(to, -6), to, goal, now, was } : null
}
// Tydzień zahaczający o przerwę (away) nie zrywa serii, a gdy cel mimo to wyszedł, liczy się normalnie
export function weekGoal(workouts, goal, away) {
  const now = mondayOf(iso()), n = {}, off = (k) => away && away.from <= addDays(k, 6) && away.to >= k
  for (const w of workouts) { const k = mondayOf(w.date); n[k] = (n[k] || 0) + 1 }
  let row = 0
  if (goal) { if (n[now] >= goal) row++; for (let k = addDays(now, -7); n[k] >= goal || off(k); k = addDays(k, -7)) if (n[k] >= goal) row++ }
  return { done: n[now] || 0, goal, row }
}
export const inBreak = (a, d) => !!a && a.from <= d && a.to >= d
export const isAway = (a) => inBreak(a, iso())
export const LEVELS = [['new', 'Dopiero zaczynam'], ['mid', 'Trenuję od czasu do czasu'], ['pro', 'Trenuję regularnie od ponad roku']]
export const PLACES = [['gym', 'Siłownia'], ['home', 'Dom, mam trochę sprzętu'], ['none', 'Dom lub dwór, bez sprzętu']]
export const ACTIVE = [[1.2, 'Praca siedząca, bez treningów'], [1.375, 'Lekka: 1–3 treningi w tygodniu'], [1.55, 'Średnia: 3–5 treningów w tygodniu'], [1.725, 'Duża: 6–7 treningów lub praca fizyczna']]
export const nf = (n, max = 1) => Number(n).toLocaleString('pl-PL', { maximumFractionDigits: max }).replace('-', '−')
export const zl = (gr) => (gr / 100).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: gr % 100 ? 2 : 0 })
export function plural(n, one, few, many) {
  const t = n % 10, h = n % 100
  return `${n} ${n === 1 ? one : t > 1 && t < 5 && (h < 12 || h > 14) ? few : many}`
}
// fib: błonnik z produktów, w których go znamy; some: w niektórych nie wiadomo, więc suma to „co najmniej”
export const macros = (items) => items.reduce((s, i) => { const part = (x) => (Number(x) || 0) * (Number(i.grams) || 0) / 100; for (const k of ['kcal', 'p', 'f', 'c']) s[k] += part(i[k]); if (known(i.fib)) s.fib = (s.fib || 0) + part(i.fib); else if (part(i.kcal) > 0) s.some = true; return s }, { kcal: 0, p: 0, f: 0, c: 0 })
const known = (x) => x !== undefined && x !== null && x !== ''
// Produkt z bazy albo z etykiety jako pozycja diety lub dziennika
export const asItem = (x, grams) => ({ name: x.name, grams, kcal: x.kcal, p: x.p, f: x.f, c: x.c, fib: known(x.fib) ? Number(x.fib) : undefined })
export const fibText = (s) => s.fib === undefined ? '' : `${s.some ? 'co najmniej ' : ''}${nf(s.fib, 0)} g`
// Jedna porcja przepisu jako zwykły produkt: waga porcji i wartości w 100 g całości
export function portionOf({ name, portions, items }, n = 1) {
  const all = items.reduce((s, i) => s + (Number(i.grams) || 0), 0), sum = macros(items), to = (x) => all ? Math.round(x / all * 1e4) / 100 : 0
  return { name, grams: Math.max(1, Math.round(all / (Number(portions) || 1) * n)), kcal: to(sum.kcal), p: to(sum.p), f: to(sum.f), c: to(sum.c), ...(sum.fib !== undefined && !sum.some && { fib: to(sum.fib) }) }
}
// Ćwiczenie (albo cała superseria czy obwód) zamienia się miejscem z następnym; serie, notatki, ból i wyniki idą za nim
export const groupsOfItems = (items) => items.reduce((l, it, i) => { if (i && items[i - 1].ss) l.at(-1).push(i); else l.push([i]); return l }, [])
export function postpone(s, at) {
  const g = groupsOfItems(s.items); if (!g[at + 1]) return s
  const order = [...g.slice(0, at), g[at + 1], g[at], ...g.slice(at + 2)], ends = new Set(order.map((x) => x.at(-1))), list = order.flat()
  const keys = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, x]) => [list.indexOf(Number(k)), x]))
  return { ...s, moved: true, items: list.map((i) => ends.has(i) && s.items[i].ss ? { ...s.items[i], ss: undefined } : s.items[i]), rows: list.map((i) => s.rows[i]), ...Object.fromEntries(['notes', 'pains', 'rings'].filter((k) => s[k]).map((k) => [k, keys(s[k])])) }
}
// Terminy, na które podopieczni zapisują się sami
export const CUTOFF = [[0, 'do rozpoczęcia'], [2, 'do 2 godzin przed'], [12, 'do 12 godzin przed'], [24, 'do 24 godzin przed'], [48, 'do 48 godzin przed']]
// Rodzaje serii; rozgrzewkowe nie liczą się do objętości, rekordów i podpowiedzi
export const SET_KINDS = { w: ['R', 'Rozgrzewkowa', 'Nie liczy się do rekordów, objętości i podpowiedzi ciężaru.', 'rozgrzewka'], d: ['D', 'Drop set', 'Od razu po poprzedniej serii, z mniejszym ciężarem.', 'drop set'], f: ['U', 'Do upadku', 'Aż kolejne powtórzenie nie wyjdzie.', 'do upadku'] }
export const real = (sets) => sets.filter((s) => s.t !== 'w')
export const setInfo = (s) => [SET_KINDS[s.t]?.[3], s.rir != null && s.rir !== '' && `RIR ${s.rir}`].filter(Boolean).join(', ')
// Serie na start: ciężar z ostatniego razu; last to rodzaj ostatniej serii z planu
export const blankSets = (n, prev, last) => {
  const row = (l, k) => ({ w: String((l[k] || l.at(-1))?.w || ''), r: '', ...(last && k === n - 1 && { t: last }) }), of = (side) => prev.filter((s) => !s.side || s.side === side)
  return Array.from({ length: n }, (_, k) => prev.some((s) => s.side) ? ['l', 'r'].map((side) => ({ ...row(of(side), k), side })) : [row(prev, k)]).flat()
}
// Lewa i prawa strona osobno (side: l albo r). Lewa z prawą zaraz po niej to jedna seria: 1L i 1P.
export const SIDE = { l: ['L', 'lewa'], r: ['P', 'prawa'] }
const paired = (sets, n) => sets[n]?.side === 'r' && sets[n - 1]?.side === 'l'
const setIndex = (sets) => { let k = -1; return sets.map((_, n) => paired(sets, n) ? k : ++k) }
export const setCount = (sets) => new Set(setIndex(sets)).size
export const setNumber = (sets, n) => setIndex(real(sets.slice(0, n + 1))).at(-1) + 1
export const setLabel = (sets, n) => sets[n].side ? `seria ${setNumber(sets, n)}, ${SIDE[sets[n].side][1]}` : `seria ${sets.some((s) => s.side) ? setNumber(sets, n) : n + 1}`
export const oneSided = (name) => /jednor|jednon|bułgarsk|wykrok|zakrok/i.test(name)
// Rozdzielenie i połączenie dotyczy serii, których jeszcze nie zrobiono
export const splitSides = (sets, done) => sets.flatMap((x) => done(x) || x.side || x.t === 'w' ? [x] : ['l', 'r'].map((side) => ({ ...x, side })))
export const joinSides = (sets, done) => sets.flatMap((x, n) => { const free = (k) => !done(sets[k]); return paired(sets, n) && free(n) && free(n - 1) ? [] : paired(sets, n + 1) && free(n) && free(n + 1) ? [{ ...x, side: undefined }] : [x] })
export const addSet = (sets, make) => { const k = sets.length - 1; return [...sets, ...(paired(sets, k) ? [{ ...make(sets[k - 1]), side: 'l' }, { ...make(sets[k]), side: 'r' }] : [make(sets[k])])] }
export const dropLast = (sets, done) => sets.slice(0, paired(sets, sets.length - 1) && !done(sets.at(-2)) ? -2 : -1)
// Wynik tej samej serii (i strony) z poprzedniego razu
export const prevOf = (prev, sets, n) => { const x = sets[n], at = setIndex(prev), k = setNumber(sets, n) - 1; return x.t === 'w' ? null : prev.find((s, i) => at[i] === k && (!s.side || !x.side || s.side === x.side)) }
// Obwód na czas: rodzaj stoi przy pierwszym ćwiczeniu grupy (grupa to superseria). n: minuty albo liczba rund; interwały mają też on i off, czyli sekundy pracy i odpoczynku.
export const TIMED = { amrap: ['AMRAP', 'Jak najwięcej rund w wyznaczonym czasie.', 'Minuty', 12], emom: ['EMOM', 'Co minutę kolejne ćwiczenie, do końca minuty odpoczynek.', 'Minuty', 10], time: ['Na czas', 'Wszystkie rundy jak najszybciej.', 'Rundy', 5], work: ['Interwały', 'Praca i odpoczynek na zmianę, ćwiczenia po kolei. Zegar sam mówi, kiedy start, a kiedy przerwa.', 'Rundy', 8] }
export const newTimed = (t) => ({ t, n: TIMED[t][3], ...(t === 'work' && { on: 20, off: 10 }) })
export const groupAt = (items, i) => { let a = i, b = i; while (a && items[a - 1].ss) a--; while (items[b]?.ss && items[b + 1]) b++; return [a, b] }
export const timedOf = (items, i) => items[groupAt(items, i)[0]]?.timed
export const timedText = ({ t, n, on, off }) => t === 'work' ? `${+on === 20 && +off === 10 ? 'Tabata' : TIMED[t][0]} ${on}/${off} s, ${plural(n, 'runda', 'rundy', 'rund')}` : t === 'time' ? `Na czas, ${plural(n, 'runda', 'rundy', 'rund')}` : `${TIMED[t][0]} ${n} min`
export const planText = (items, i) => { const it = items[i], r = repText(it.reps, it.u); return timedOf(items, i) ? r : `${it.sets} × ${r}` }
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
// Wynik obwodu: rundy i powtórzenia z ostatniej, niepełnej; sec to czas całości albo moment przerwania
export const scoreText = ({ t, n, rounds, extra, sec, on, off, of }) => t === 'work' ? `${timedText({ t, n, on, off })}: ${rounds < of ? `zrobione ${rounds} z ${of}` : 'całość zrobiona'}` : t === 'time' ? `${timedText({ t, n })}: ${rounds < n ? `zrobione ${rounds}, ` : ''}${mmss(sec)}`
  : t === 'emom' ? `${timedText({ t, n })}: udane minuty ${rounds} z ${n}` : `${timedText({ t, n })}: ${plural(rounds, 'runda', 'rundy', 'rund')}${extra ? ` i ${extra} powt.` : ''}${sec ? `, przerwane po ${mmss(sec)}` : ''}`
// Serie z obwodu. group: [{ w, r }] na jedną rundę; mins: ile minut EMOM albo odcinków interwału minęło, missed: numery nieudanych
export function circuitSets(group, t, { rounds = 0, extra = 0, mins = 0, missed = [] }) {
  if (t === 'emom' || t === 'work') return group.map((x, k) => Array.from({ length: mins }, (_, m) => m).filter((m) => m % group.length === k && !missed.includes(m)).map(() => ({ ...x })))
  let left = extra
  return group.map((x) => { const part = Math.min(left, x.r); left -= part; return [...Array.from({ length: rounds }, () => ({ ...x })), ...(part ? [{ ...x, r: part }] : [])] })
}
export const PARTS = { warm: 'Rozgrzewka', cool: 'Na koniec' }
// Nagłówek części, gdy to ćwiczenie zaczyna inną niż poprzednie; plan bez podziału nie ma nagłówków
// Tempo 3-1-1-0 słowami: opuszczanie, pauza na dole, podnoszenie, pauza u góry; X to ruch dynamiczny. Inny zapis zostaje bez opisu.
export function tempoText(t) {
  const m = String(t || '').trim().match(/^(\d{1,2}|x)[-–/.: ]?(\d{1,2}|x)[-–/.: ]?(\d{1,2}|x)(?:[-–/.: ]?(\d{1,2}|x))?$/i), p = m && (/^[\dx]{3,4}$/i.test(m[0]) ? [...m[0]] : m.slice(1))
  if (!p) return ''
  const say = (x, move) => /x/i.test(x) ? `${move} dynamicznie` : Number(x) ? `${move} ${x} s` : ''
  return [say(p[0], 'opuszczanie'), say(p[1], 'pauza na dole'), say(p[2], 'podnoszenie'), p[3] && say(p[3], 'pauza u góry')].filter(Boolean).join(', ')
}
export const partAt = (items, i) => items.some((x) => x.part) && (!i || (items[i].part || '') !== (items[i - 1].part || '')) ? PARTS[items[i].part] || 'Część główna' : ''
// Serie na partię: ostatnie 7 dni i średnia tygodniowa z najwyżej czterech wcześniejszych tygodni (null, gdy ich nie ma)
export function muscleSets(workouts, lib, today = iso()) {
  const by = new Map(), part = new Map(lib.map((x) => [x.id, x.muscle])), from = addDays(today, -7), since = addDays(today, -35), old = workouts.filter((w) => w.date <= from && w.date > since).map((w) => w.date).sort()[0]
  const weeks = old ? Math.min(4, Math.max(1, Math.ceil((toDate(from) - toDate(old)) / 864e5 / 7))) : 0
  for (const w of workouts) if (w.date > since && w.date <= today) for (const i of w.items) {
    const m = part.get(i.exerciseId) || 'Inne', x = by.get(m) || { m, now: 0, was: 0 }, n = setCount(real(i.sets))
    if (w.date > from) x.now += n; else x.was += n / weeks
    by.set(m, x)
  }
  return [...by.values()].filter((x) => x.now || x.was >= 0.5).map((x) => ({ ...x, was: weeks ? Math.round(x.was) : null })).sort((a, b) => b.now - a.now || b.was - a.was)
}
export const volume = (w) => w.items.reduce((s, i) => s + real(i.sets).reduce((a, x) => a + x.w * x.r, 0), 0)
export const MEASURES = { weight: ['Waga', 'kg'], waist: ['Talia', 'cm'], hips: ['Biodra', 'cm'], chest: ['Klatka', 'cm'], arm: ['Ramię', 'cm'], thigh: ['Udo', 'cm'] }
// Siła w ostatnich 4 tygodniach na tle 4 poprzednich, po szacowanym ciężarze na raz: { id, name, now, diff w procentach }
export function strides(workouts, today = iso()) {
  const best = new Map(), from = addDays(today, -28), before = addDays(today, -56)
  for (const w of workouts) if (w.date > before && w.date <= today) for (const i of w.items) {
    const top = Math.max(0, ...real(i.sets).map((s) => i.u ? 0 : oneRep(s) || 0)), x = best.get(i.exerciseId) || { id: i.exerciseId, name: i.name, now: 0, was: 0 }, k = w.date > from ? 'now' : 'was'
    x[k] = Math.max(x[k], top); best.set(i.exerciseId, x)
  }
  return [...best.values()].filter((x) => x.now > 0 && x.was > 0).map(({ was, ...x }) => ({ ...x, diff: Math.round((x.now / was - 1) * 100) })).sort((a, b) => b.diff - a.diff || a.name.localeCompare(b.name, 'pl'))
}
// Talerze na jedną stronę gryfu, od największego; left: ile kg na stronę nie da się dobrać
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25], BARS = [20, 15, 10, 8]
export function plates(kg, bar) {
  let left = (kg - bar) / 2
  if (!(left >= 0)) return null
  const list = PLATES.flatMap((p) => { const n = Math.floor(left / p + 1e-9); left -= n * p; return n ? [[n, p]] : [] })
  return { list, left: Math.round(left * 100) / 100 }
}
// Serie wstępne przed ciężarem roboczym: sam gryf, potem coraz ciężej, w krokach co 2,5 kg
export function warmup(kg, bar) {
  const out = kg > bar ? [[bar, 10]] : []
  for (const [part, reps] of [[0.5, 8], [0.7, 4], [0.85, 2]]) { const w = Math.round(kg * part / 2.5) * 2.5; if (w > out.at(-1)?.[0] && w < kg) out.push([w, reps]) }
  return out
}
export const EFFORT = ['', 'lekko', 'dość lekko', 'w sam raz', 'ciężko', 'na maksa']
export const SCORES = { training: 'Trening', diet: 'Dieta', sleep: 'Sen', energy: 'Energia', stress: 'Stres' }
// Waga z raportów i ważeń w jednej serii, rosnąco po dacie; w dniu raportu liczy się raport
export function weighings({ reports, weights = [] }) {
  const m = new Map(weights.map((w) => [w.date, w.value]))
  for (const r of [...reports].reverse()) if (r.data.weight != null) m.set(r.date, r.data.weight)
  return [...m].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date))
}
// Punkty jednego pomiaru z raportów i z wpisów między nimi; w tym samym dniu ważniejszy jest raport
export const measured = (k, d) => k === 'weight' ? weighings(d) : [...new Map([...(d.sizes || []), ...[...d.reports].reverse().map((r) => ({ date: r.date, ...r.data }))].filter((x) => x[k] != null).map((x) => [x.date, x[k]]))].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date))
// Średnia z 7 dni do podanej daty: pojedyncze ważenie skacze od wody i posiłków
export function weekMean(pts, to = iso()) {
  const l = pts.filter((p) => p.date > addDays(to, -7) && p.date <= to)
  return l.length ? { n: l.length, value: l.reduce((s, p) => s + p.value, 0) / l.length } : null
}
// Szacowany ciężar na jedno powtórzenie (wzór Epleya); powyżej 12 powtórzeń przestaje być wiarygodny
export const UNITS = { '': 'Powtórzenia', s: 'Sekundy', min: 'Minuty', m: 'Metry' }, UNIT_HEAD = { s: 'Sek.', min: 'Min', m: 'Metry' }
export const repText = (r, u) => u && !/[a-z]/i.test(r) ? `${r} ${u}` : `${r}`
export const setText = (s, u) => { const about = [SIDE[s.side]?.[1], setInfo(s)].filter(Boolean).join(', '); return (s.w ? `${nf(s.w, 2)} kg × ${repText(nf(s.r), u)}` : repText(nf(s.r), u)) + (about && ` (${about})`) }
// Wiele takich samych serii pod rząd, jak w obwodzie, zapisujemy raz
export const setsText = (sets, u) => sets.map((s) => setText(s, u)).reduce((l, x) => { if (l.at(-1)?.x === x) l.at(-1).n++; else l.push({ x, n: 1 }); return l }, []).map(({ x, n }) => n > 4 ? `${x} (${plural(n, 'seria', 'serie', 'serii')})` : Array(n).fill(x).join(', ')).join(', ')
// Ten sam ciężar we wszystkich seriach wystarczy napisać raz: 52,5 kg × 7, 7, 6
export const shortSets = (sets, u) => !u && sets.length > 1 && sets.every((s) => s.w > 0 && s.w === sets[0].w && !s.t && !s.side) ? `${nf(sets[0].w, 2)} kg × ${sets.map((s) => s.r).join(', ')}` : setsText(sets, u)
export const oneRep = (s) => s.w > 0 && s.r >= 1 && s.r <= 12 ? s.r === 1 ? s.w : s.w * (1 + s.r / 30) : 0
// Numery ćwiczeń: superserie dostają wspólny numer i litery (1, 2a, 2b, 3)
export function marks(items) {
  let n = 0, k = 0
  return items.map((it, i) => { const joined = items[i - 1]?.ss; if (joined) k++; else { n++; k = 0 } return joined || (it.ss && i < items.length - 1) ? n + String.fromCharCode(97 + k) : String(n) })
}
export const SIDES = { front: 'Przód', side: 'Bok', back: 'Tył' }
// Zmniejsza zdjęcie z telefonu przed wysłaniem; przy okazji znikają z niego dane o miejscu i aparacie
// Kwadrat ze środka zdjęcia, mały: na zdjęcie profilowe
export const toFace = (file) => toJpeg(file, 360)
export async function toJpeg(file, square, max = 1400) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image(); img.src = url; await img.decode()
    const c = document.createElement('canvas')
    if (square) { const n = Math.min(img.width, img.height); c.width = c.height = square; c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, square, square); return c.toDataURL('image/jpeg', 0.82) }
    const k = Math.min(1, max / Math.max(img.width, img.height))
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.82)
  } catch { throw new Error('Nie udało się odczytać zdjęcia. Wybierz plik JPG lub PNG.') } finally { URL.revokeObjectURL(url) }
}
// Wyszukiwanie bez polskich znaków i wielkości liter: „losos” znajduje „Łosoś”
export const fold = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// Szukanie na listach: wszystkie słowa w dowolnej kolejności; najpierw nazwy, które się od nich zaczynają. more: dodatkowy tekst do przeszukania
export function search(list, text, more = () => '') {
  const q = fold(text).split(/\s+/).filter(Boolean); if (!q.length) return list
  const rank = (n) => { const w = n.split(/[^\p{L}\p{N}]+/u); return w[0] === q[0] ? 0 : w[0].startsWith(q[0]) ? 1 : w.includes(q[0]) ? 2 : w.some((x) => x.startsWith(q[0])) ? 3 : 4 }
  return list.map((x) => [x, fold(x.name)]).filter(([x, n]) => { const all = `${n} ${fold(more(x))}`; return q.every((w) => all.includes(w)) }).map(([x, n]) => [x, rank(n)]).sort((a, b) => a[1] - b[1]).map(([x]) => x)
}
// Liczba nieprzeczytanych wiadomości na ikonie aplikacji (tam, gdzie telefon to potrafi)
export const appBadge = (n) => { try { (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {}) } catch { /* brak obsługi */ } }
// Dieta z osobnym wariantem na dni bez treningu (data.rest); k to numer posiłku w całej diecie
export const DAY_KINDS = { train: 'Dzień treningowy', rest: 'Dzień wolny' }
// Który posiłek pokazać: pierwszy niezjedzony, a przy ustalonych godzinach ten, którego pora jeszcze nie minęła (półtorej godziny zapasu)
export const mealNow = (meals, eaten, time = new Date()) => {
  const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), now = time.getHours() * 60 + time.getMinutes() - 90, free = meals.filter((m) => !eaten.includes(m.k))
  return Math.max(0, meals.indexOf(free.find((m) => !m.at || min(m.at) >= now) || free.at(-1)))
}
// Posiłek z kilkoma wersjami liczy się raz: jako pierwsza wybrana (chosen: numery posiłków), a bez wyboru jako pierwsza z góry
export const mealsOn = (data, kind, chosen = []) => { const at = versions(data.meals), all = data.meals.map((m, k) => ({ ...m, k })), today = mealOn(data, kind)
  return all.filter((m) => at[m.k] === m.k && today(m)).map((m) => { const vers = all.filter((x) => at[x.k] === m.k).map((x) => x.k); return vers.length < 2 ? m : { ...all[chosen.find((k) => vers.includes(k)) ?? m.k], on: m.on, at: m.at, vers } }) }
export const targetOn = (data, kind) => kind === 'rest' && data.rest || data.target
// Domyślnie: był dziś trening albo w ten dzień tygodnia zwykle jest
export const usualKind = (workouts, today, days = []) => workouts.some((w) => w.date === today) || (days.some(fixed) ? days.some((x) => on(x, today)) : [7, 14, 21, 28].filter((n) => workouts.some((w) => w.date === addDays(today, -n))).length > 1) ? 'train' : 'rest'
export const weekOf = (since, at = iso()) => since ? Math.floor(Math.round((toDate(at) - toDate(since)) / 864e5) / 7) + 1 : 0
// Tydzień planu (albo diety): przerwy go zatrzymują, w ich trakcie zostaje ten, w którym się zaczęły
export const planWeek = (p, away, at = iso()) => { if (!p?.since) return 0; const d = inBreak(away, at) && away.from > p.since ? away.from : at; return Math.max(1, weekOf(p.since, d) - (p.held || 0) - heldWeeks(p.since, away, d)) }
// Dni planu z wartościami na dany tydzień (1 = pierwszy); po ostatnim rozpisanym tygodniu obowiązuje on dalej
// Kolejne tygodnie ćwiczenia liczone z pierwszego. how: 'rir' co tydzień o powtórzenie bliżej upadku, 'set' seria więcej co drugi tydzień, '' bez zmian.
// Lżejszy ostatni tydzień to około 40% mniej serii i dwa powtórzenia zapasu więcej. Zapas bez liczby zostaje, jak był.
export function spreadWeeks({ sets, reps, rir }, { n, how, light }) {
  const s = Math.max(1, Number(sets) || 1), shift = (by) => String(rir ?? '').replace(/\d+/g, (x) => Math.min(10, Math.max(0, Number(x) + by)))
  return Array.from({ length: n - 1 }, (_, i) => light && i === n - 2 ? { sets: Math.max(1, Math.round(s * 0.6)), reps, rir: shift(2) }
    : { sets: how === 'set' ? Math.min(20, s + Math.floor((i + 1) / 2)) : s, reps, rir: how === 'rir' ? shift(-i - 1) : rir ?? '' })
}
export const daysIn = (days, week) => days.map((x) => ({ ...x, items: x.items.map(({ weeks, ...i }) => ({ ...i, ...(week > 1 && weeks?.[Math.min(week - 2, weeks.length - 1)]) })) }))
export const DONE = (meals, dietId, date) => { const r = meals?.find((x) => x.date === date); return r && r.diet_id === dietId ? r.done : [] }
// Który dzień cyklu i kiedy mniej więcej następny; średnia z sześciu ostatnich, bez przerw we wpisach
export function cycleNow(list, today = iso()) {
  const last = list.at(-1); if (!last) return null
  const gap = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5), lens = list.slice(1).map((x, i) => gap(list[i].date, x.date)).filter((n) => n < 61).slice(-6), mean = lens.length ? Math.round(lens.reduce((a, b) => a + b) / lens.length) : 0
  const day = gap(last.date, today) + 1, next = mean && addDays(last.date, mean)
  return { day: day <= 60 ? day : 0, mean, next: next > today ? next : '' }
}
export const suppKey = (x) => x.when ? `${x.name}, ${x.when}` : x.name
// Zjedzone w danym dniu: odhaczone posiłki z diety i to, co dopisane poza nią
export const eatenOn = (d, date) => macros([...(d.diet ? DONE(d.meals, d.diet.id, date).flatMap((k) => d.diet.data.meals[k]?.items || []) : []), ...(d.food?.find((x) => x.date === date)?.items || [])])
// Sześć ostatnio jedzonych produktów, od najnowszego, każdy raz; food idzie od najnowszego dnia
export const lately = (food) => food.flatMap((x) => [...(x.items || [])].reverse()).filter((x, k, l) => !x.own && l.findIndex((y) => !y.own && y.name === x.name) === k).slice(0, 6)
// Ile trwał trening. Półtorej godziny bez odhaczenia serii to odłożony telefon, a nie ćwiczenia; przed pierwszą serią aż 4 godziny, bo to może być długi bieg.
const idle = (s, now) => { const gap = now - (s.seen || s.start); return gap > (s.seen ? 1.5 : 4) * 36e5 ? gap : 0 }
export const active = (s, now = Date.now()) => Math.max(0, now - s.start - (s.pause || 0) - idle(s, now))
export const seen = (s, now = Date.now()) => ({ seen: now, pause: (s.pause || 0) + idle(s, now) })
// Zamienniki produktu: tyle samo kalorii i podobny skład, z tej samej grupy. Mięso, nabiał i strączki wymieniają się między sobą.
const PROTEIN = ['Mięso i ryby', 'Nabiał i jajka', 'Strączki i zamienniki mięsa'], SKIP = ['', 'Inne', 'Na mieście i słodycze']
export function swapsFor(item, products) {
  const me = products.find((x) => x.name === item.name), kcal = item.kcal * item.grams / 100
  if (!me || SKIP.includes(me.kind) || kcal <= 0) return []
  const cals = (x, g) => [x.p * 4, x.f * 9, x.c * 4].map((k) => k * g / 100), mine = cals(item, item.grams)
  return products.filter((x) => x.id !== me.id && x.kcal > 0 && (x.kind === me.kind || (PROTEIN.includes(x.kind) && (PROTEIN.includes(me.kind) || me.kind === 'Odżywki białkowe')))).map((x) => {
    const exact = kcal / x.kcal * 100, step = exact < 30 ? 1 : 5, grams = Math.max(1, Math.round(exact / step) * step)
    return { ...x, grams, off: cals(x, grams).reduce((s, k, i) => s + Math.abs(k - mine[i]), 0) / kcal }
  }).filter((x) => x.grams >= item.grams * 0.4 && x.grams <= item.grams * 2.2 && x.off < (kcal < 40 ? 0.8 : 0.45)).sort((a, b) => a.off - b.off).slice(0, 8)
}
export const newId = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (x) => x.toString(36)).join('')
// Kolejny dzień planu po ostatnio wykonanym
// Dni tygodnia przypisane do treningów planu; fixed: ten trening ma stały dzień
export const DOW = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'], DOW2 = ['pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.', 'niedz.']
const fixed = (x) => x.items.length > 0 && x.dow?.length > 0, byDow = (x, date) => x.dow.includes((toDate(date).getDay() + 6) % 7 + 1)
// moved: przełożone przez podopiecznego na inny dzień
export const on = (x, date) => fixed(x) && (!!x.moved?.some((m) => m.to === date) || (byDow(x, date) && !x.moved?.some((m) => m.from === date)))
const did = (workouts, x, date) => workouts.some((w) => w.date === date && w.day === x.name)
// Najbliższy raz jednego treningu oraz niedawno opuszczony (z trzech ostatnich dni, jeśli od tamtej pory go nie było)
export function nextOn(x, workouts, today = iso()) { for (let n = 0; n <= 21; n++) { const d = addDays(today, n); if (on(x, d) && !(n === 0 && did(workouts, x, d))) return d } return null }
export function missedOn(x, workouts, away, since, today = iso()) { for (let n = 1; n <= 3; n++) { const d = addDays(today, -n); if (on(x, d)) return d > (since || '') && !inBreak(away, d) && !workouts.some((w) => w.day === x.name && w.date >= d) ? d : null } return null }
// Nawyk bez wybranych dni obowiązuje codziennie
export const habitOn = (h, date) => !h.dow?.length || h.dow.includes((toDate(date).getDay() + 6) % 7 + 1)
// W ilu z zaplanowanych dni cel był wykonany. Liczy najwcześniej od pierwszego wpisu, a dzisiaj i dni przerwy tylko po wykonaniu.
export function habitScore(h, from, to = iso(), away) {
  const start = [Object.keys(h.logs).sort()[0] || to, from].sort()[1], today = iso(), days = []
  for (let d = start; d <= to; d = addDays(d, 1)) if (habitOn(h, d) && ((d !== today && !inBreak(away, d)) || h.logs[d] >= h.target)) days.push(d)
  return { hit: days.filter((d) => h.logs[d] >= h.target).length, of: days.length }
}
export const dowText = (x) => x.dow?.length ? x.dow.map((n) => DOW2[n - 1]).join(', ') : ''
// Czy na ten dzień wypada stały trening z planu
export const planned = (days, date) => days.some((x) => on(x, date))
export const perWeek = (days = []) => days.filter(fixed).reduce((s, x) => s + x.dow.length, 0) || days.length
// Najbliższy trening ze stałym dniem: { k, date }; dzisiejszy, dopóki nie jest zrobiony. Bez stałych dni null.
export function upcoming(days, workouts, today = iso()) {
  for (let n = 0; n <= 21; n++) { const date = addDays(today, n), k = days.findIndex((x) => on(x, date) && !(n === 0 && did(workouts, x, date))); if (k >= 0) return { k, date } }
  return null
}
export const nextDay = (days, workouts, today) => {
  const plan = upcoming(days, workouts, today)
  if (plan) return plan.k
  const last = workouts.find((w) => days.some((x) => x.name === w.day)), i = days.findIndex((x) => x.name === last?.day)
  for (let n = 1; n <= days.length; n++) if (days[(i + n) % days.length].items.length) return (i + n) % days.length
  return 0
}
// Materiały w działach; bez działu na końcu
export const byTopic = (list) => [...new Set(list.map((x) => x.topic || ''))].sort((a, b) => !a - !b || a.localeCompare(b, 'pl')).map((topic) => ({ topic, list: list.filter((x) => (x.topic || '') === topic) }))
// Grupy podopiecznych, alfabetycznie
export const groupsOf = (list) => [...new Set(list.map((c) => c.tag).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pl'))

// Zmiana ciężaru w serii przechodzi na następne, jeszcze niewykonane, które miały ten sam ciężar.
// Ile ich jest, liczymy raz, przy wejściu w pole, żeby w trakcie wpisywania nie złapać przypadkiem innej serii.
const sameSide = (a, b) => !a.side || !b.side || a.side === b.side
export const alike = (sets, n, done) => { let m = n; for (let k = n + 1; k < sets.length; k++) { if (!sameSide(sets[k], sets[n])) continue; if (sets[k].w !== sets[n].w || done(sets[k])) break; m = k } return m - n }
export const setLoad = (sets, n, w, more, done) => sets.map((x, k) => k === n || (k > n && k <= n + more && !done(x) && sameSide(x, sets[n])) ? { ...x, w } : x)
// Dotknięcie zakładki, na której już jesteśmy, przewija na górę (jak w aplikacjach)
export const tabTop = (e) => { if (e.target.closest('a')?.pathname === location.pathname) window.scrollTo({ top: 0, behavior: 'smooth' }) }
