export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export const bad = (m) => { throw new HttpError(400, m) }

export function text(v, label, { max = 200, optional = false } = {}) {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s && !optional) bad(`Uzupełnij pole: ${label}.`)
  if (s.length > max) bad(`Pole „${label}” może mieć najwyżej ${max} znaków.`)
  return s
}
export function num(v, label, { min = 0, max = 1e6, optional = false, int = false } = {}) {
  if (typeof v === 'string') v = v.trim().replace(',', '.')
  if (v === '' || v === null || v === undefined) return optional ? null : bad(`Uzupełnij pole: ${label}.`)
  const n = ['string', 'number'].includes(typeof v) ? Number(v) : NaN
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) bad(`Pole „${label}” musi być liczbą od ${min} do ${max}.`)
  return n
}
export function date(v, label = 'data') {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) bad(`Podaj poprawną wartość: ${label}.`)
  const d = new Date(v + 'T00:00:00Z')
  if (isNaN(d) || d.toISOString().slice(0, 10) !== v) bad(`Podaj poprawną wartość: ${label}.`)
  return v
}
// Data zdarzenia zgłaszana przez podopiecznego; +1 dzień zapasu na strefy czasowe
export function recent(v, today, back) {
  const n = (Date.parse(date(v)) - Date.parse(today)) / 864e5
  return n > 1 || n < -back ? bad('Ta data jest zbyt odległa.') : v
}
export function pushKeys(k) {
  const len = (x, n) => typeof x === 'string' && /^[\w-]{1,100}$/.test(x) && Buffer.from(x, 'base64url').length === n
  return len(k?.p256dh, 65) && len(k?.auth, 16) ? { p256dh: k.p256dh, auth: k.auth } : bad('Nieprawidłowe dane powiadomień.')
}
export const uid = (v) => v == null ? null : typeof v === 'string' && /^[\w-]{8,64}$/.test(v) ? v : bad('Nieprawidłowy identyfikator.')
export function email(v) {
  const s = text(v, 'e-mail').toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : bad('Podaj poprawny adres e-mail.')
}
export const password = (v) => (typeof v === 'string' && v.length >= 8 && v.length <= 200) ? v : bad('Hasło musi mieć co najmniej 8 znaków.')
export function url(v) {
  const s = text(v, 'link', { max: 500, optional: true })
  return !s || /^https?:\/\/\S+$/i.test(s) ? s : bad('Link musi zaczynać się od https://')
}
const list = (v, label, max) => Array.isArray(v) && v.length <= max ? v.map((x) => x ?? {}) : bad(`Nieprawidłowa lista: ${label}.`)
const opt = (max) => ({ max, optional: true })

// Dni tygodnia: 1 to poniedziałek, pusta lista oznacza każdy dzień
export const few = (v, label, max) => list(v ?? [], label, max)
export const dow = (x) => [...new Set(list(x, 'dni tygodnia', 7).map((n) => num(n, 'dzień tygodnia', { min: 1, max: 7, int: true })))].sort()
const CIRCUITS = ['amrap', 'emom', 'time', 'work'], oneOf = (v, l, label) => l.includes(v) ? v : bad(`Wybierz: ${label}.`)
// Interwały: sekundy pracy i odpoczynku obok liczby rund
const spans = (x) => x.t === 'work' && { on: num(x.on, 'praca', { min: 5, max: 600, int: true }), off: num(x.off, 'odpoczynek', { max: 600, int: true }) }
export const weekDays = (v) => list(v, 'dni', 14).map(dow)
export const planData = (d) => ({
  note: text(d?.note, 'uwagi', opt(4000)),
  ...(d?.hint === false && { hint: false }), // bez podpowiedzi większego ciężaru
  ...(d?.open === true && { open: true }), // szablon do wyboru: każdy podopieczny zacznie z niego trening, kiedy chce
  ...(d?.mine && { mine: date(d.mine) }), // tego dnia podopieczny sam wybrał dni tygodnia: może je zmienić, a wcześniejsze dni nie są opuszczone
  days: list(d?.days, 'dni', 14).map((day) => ({
    name: text(day.name, 'nazwa dnia'),
    // Dni tygodnia, 1 = poniedziałek; bez nich podopieczny robi treningi po kolei
    ...(day.dow?.length && { dow: dow(day.dow) }),
    items: list(day.items, 'ćwiczenia', 40).map((i) => ({
      exerciseId: num(i.exerciseId, 'ćwiczenie', { min: 1, max: 1e12, int: true }),
      name: text(i.name, 'ćwiczenie'),
      sets: num(i.sets, 'serie', { min: 1, max: 20, int: true }),
      reps: text(i.reps, 'powtórzenia', { max: 30 }),
      rir: text(i.rir, 'RIR', opt(10)),
      rest: num(i.rest, 'przerwa', { max: 900, int: true }),
      note: text(i.note, 'uwaga', opt(500)),
      // Drugi, trzeci… tydzień; po ostatnim zostają jego wartości
      ...(i.weeks?.length && { weeks: list(i.weeks, 'tygodnie', 11).map((w) => ({ sets: num(w.sets, 'serie', { min: 1, max: 20, int: true }), reps: text(w.reps, 'powtórzenia', { max: 30 }), rir: text(w.rir, 'RIR', opt(10)) })) }),
      ...(['warm', 'cool'].includes(i.part) && { part: i.part }), // rozgrzewka albo zakończenie; bez pola część główna
      ...(i.tempo && { tempo: text(i.tempo, 'tempo', opt(12)) }), // na przykład 3-1-1-0
      ...(['d', 'f'].includes(i.last) && { last: i.last }), // ostatnia seria: drop set albo do upadku
      // Zamienniki wskazane przez trenera: numery ćwiczeń z bazy
      ...(i.subs?.length && { subs: [...new Set(list(i.subs, 'zamienniki', 5).map((x) => num(x, 'zamiennik', { min: 1, max: 1e12, int: true })))] }),
      ...(i.ss && { ss: true }), // superseria: bez przerwy przechodzi do następnego ćwiczenia
      ...(i.timed && { timed: { t: oneOf(i.timed.t, CIRCUITS, 'rodzaj obwodu'), n: num(i.timed.n, ['time', 'work'].includes(i.timed.t) ? 'rundy' : 'minuty', { min: 1, max: 60, int: true }), ...spans(i.timed) } }), // obwód na czas, przy pierwszym ćwiczeniu grupy
    })).map((i, k, l) => { if (!l[k - 1]?.ss) return i; const { timed: _, ...x } = i; return x }),
  })),
})
// Błonnik bywa nieznany, wtedy pola po prostu nie ma
const fibre = (i) => i.fib === undefined || i.fib === null || i.fib === '' ? {} : { fib: num(i.fib, 'błonnik', { max: 1000 }) }
const target = (t) => Object.fromEntries(['kcal', 'p', 'f', 'c'].map((k) => [k, num(t?.[k], 'cel dzienny', { max: 20000 })]))
// rest: osobny cel na dni bez treningu; wtedy posiłek może mieć on: 'train' albo 'rest' (bez on obowiązuje codziennie)
// alt: kolejna wersja posiłku stojącego wyżej, do wyboru zamiast niego. Wynik: dla każdego posiłku numer jego pierwszej wersji
export const MEALS = 24
export const MEAL_KINDS = ['Śniadanie', 'Przekąska', 'Obiad', 'Kolacja']
// Porcja większa albo mniejsza: do 50 g co gram, wyżej co 5 g, jajka w całych sztukach
export const scaleItems = (items, by) => items.map((i) => { const g = i.grams * by; return { ...i, grams: i.name === 'Jajko' && i.grams % 55 === 0 ? Math.max(1, Math.round(g / 55)) * 55 : Math.min(5000, Math.max(1, g < 50 ? Math.round(g) : Math.round(g / 5) * 5)) } })
export const versions = (meals) => meals.reduce((l, m, i) => (l.push(m.alt && i ? l[i - 1] : i), l), [])
const sameDay = (meals) => { const at = versions(meals); return meals.map((m, i) => { if (at[i] === i) return m; const { on, at: _, ...x } = m, h = meals[at[i]]; return { ...x, ...(h.on && { on: h.on }), ...(h.at && { at: h.at }) } }) }
export const mealOn = (data, kind) => (m) => !data.rest || !m.on || m.on === kind
export const suppKey = (x) => x.when ? `${x.name}, ${x.when}` : x.name
export const hour = (x) => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : bad('Podaj godzinę.')
export const dietData = (d) => ({
  note: text(d?.note, 'uwagi', opt(4000)),
  target: target(d?.target),
  ...(d?.rest && { rest: target(d.rest) }),
  ...(d?.supps?.length && { supps: list(d.supps, 'suplementy', 20).map((x) => ({ name: text(x.name, 'nazwa suplementu', { max: 100 }), dose: text(x.dose, 'dawka', opt(60)), when: text(x.when, 'pora', opt(60)) })) }),
  meals: sameDay(list(d?.meals, 'posiłki', MEALS).map((m, k) => ({
    name: text(m.name, 'nazwa posiłku'),
    ...(k > 0 && m.alt === true && { alt: true }),
    ...(d.rest && ['train', 'rest'].includes(m.on) && { on: m.on }),
    ...(m.at && { at: hour(m.at) }),
    recipe: text(m.recipe, 'przygotowanie', opt(3000)),
    items: list(m.items, 'produkty', 40).map((i) => ({
      name: text(i.name, 'produkt'),
      grams: num(i.grams, 'gramatura', { max: 5000 }),
      ...Object.fromEntries(['kcal', 'p', 'f', 'c'].map((k) => [k, num(i[k], 'makroskładniki', { max: 1000 })])), ...fibre(i),
    })),
  }))),
})
// own: wpis bez wagi, na przykład „obiad w restauracji, 900 kcal”; wartości są wtedy za całość, a grams wynosi 100
export const foodItems = (v) => list(v, 'produkty', 30).map((i) => ({
  name: text(i.name, 'produkt', { max: 120 }), grams: i.own ? 100 : num(i.grams, 'gramatura', { min: 1, max: 5000 }),
  ...Object.fromEntries(['kcal', 'p', 'f', 'c'].map((k) => [k, num(i[k] ?? 0, 'makroskładniki', { max: i.own ? 10000 : 1000 })])), ...fibre(i), ...(i.own && { own: true }),
}))
// Ile pełnych tygodni planu zabrała przerwa przed dniem at. Zaokrąglamy, żeby tydzień planu zaczynał się wciąż tego samego dnia:
// do 3 dni nic się nie zmienia, 10 dni to jeden tydzień
export const heldWeeks = (since, away, at) => {
  if (!since || !away) return 0
  const from = away.from > since ? away.from : since, days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
  return Math.round(Math.max(0, Math.min(days(from, away.to) + 1, days(from, at))) / 7)
}
// Serie robocze: rozgrzewkowe nie liczą się do rekordów
export const real = (sets) => sets.filter((s) => s.t !== 'w')
export const pain = (v) => [...new Set(list(v ?? [], 'ćwiczenia z bólem', 40).map((x) => text(x, 'ćwiczenie')))]
export const workoutItems = (v) => list(v, 'ćwiczenia', 40).map((i) => ({
  exerciseId: num(i.exerciseId, 'ćwiczenie', { min: 1, max: 1e12, int: true }),
  name: text(i.name, 'ćwiczenie'),
  ...(i.was && { was: text(i.was, 'ćwiczenie') }), // zamienione w trakcie treningu
  ...(i.note && { note: text(i.note, 'notatka do ćwiczenia', opt(500)) }),
  // Wynik obwodu na czas, przy pierwszym ćwiczeniu grupy
  ...(i.score && { score: { t: oneOf(i.score.t, CIRCUITS, 'rodzaj obwodu'), n: num(i.score.n, 'obwód', { min: 1, max: 60, int: true }), ...spans(i.score), ...(i.score.t === 'work' && { of: num(i.score.of, 'odcinki', { min: 1, max: 2400, int: true }) }), rounds: num(i.score.rounds, 'rundy', { max: i.score.t === 'work' ? 2400 : 60, int: true }), extra: num(i.score.extra || 0, 'powtórzenia', { max: 1000, int: true }), sec: num(i.score.sec || 0, 'czas', { max: 86400, int: true }) } }),
  sets: list(i.sets, 'serie', 61).map((s) => ({
    w: num(s.w, 'ciężar', { max: 1000, optional: true }) ?? 0,
    r: num(s.r, 'powtórzenia', { max: 1000 }),
    ...(['w', 'd', 'f'].includes(s.t) && { t: s.t }), // rozgrzewkowa, drop set, do upadku
    ...(['l', 'r'].includes(s.side) && { side: s.side }), // lewa albo prawa strona osobno
    ...(s.rir != null && s.rir !== '' && { rir: num(s.rir, 'zapas', { max: 10, int: true }) }),
  })),
})).filter((i) => i.sets.length)

const MEASURES = { weight: ['waga', 20, 400], waist: ['talia', 20, 300], hips: ['biodra', 20, 300], chest: ['klatka', 20, 300], arm: ['ramię', 5, 100], thigh: ['udo', 10, 150] }
export const SCORES = { sleep: 'sen', energy: 'energia', stress: 'stres', diet: 'dieta', training: 'trening' }
const PLACES = ['gym', 'home', 'none'], LEVELS = ['new', 'mid', 'pro'], ACTIVE = [1.2, 1.375, 1.55, 1.725]
export const intake = (d, year) => ({
  sex: oneOf(d?.sex, ['k', 'm'], 'płeć'), born: num(d.born, 'rok urodzenia', { min: year - 100, max: year - 13, int: true }), cm: num(d.cm, 'wzrost', { min: 120, max: 230 }),
  level: oneOf(d.level, LEVELS, 'doświadczenie'), place: oneOf(d.place, PLACES, 'miejsce treningów'), active: oneOf(Number(d.active), ACTIVE, 'aktywność'), days: num(d.days, 'dni treningowe', { min: 1, max: 7, int: true }),
  ...Object.fromEntries(Object.entries({ goal: 'cel', gear: 'sprzęt', health: 'zdrowie i kontuzje', food: 'jedzenie', more: 'coś jeszcze' }).map(([k, l]) => [k, text(d[k], l, opt(2000))])),
})
export const measures = (d) => Object.fromEntries(Object.entries(MEASURES).map(([k, [l, min, max]]) => [k, num(d?.[k], l, { min, max, optional: true })]).filter(([, x]) => x !== null))
export const KINDS = ['', 'scale', 'number', 'yes']
// To samo pytanie drugi raz pomijamy: odpowiedzi rozpoznajemy po treści
export const questions = (v) => list(v, 'pytania', 10).map((x) => typeof x === 'string' ? { q: text(x, 'pytanie', { max: 200 }) } : { q: text(x?.q, 'pytanie', { max: 200 }), kind: KINDS.includes(x?.kind) ? x.kind : '' }).filter((x, i, l) => l.findIndex((y) => y.q === x.q) === i)
// Odpowiedź na pytanie ze skalą, liczbą albo tak/nie; pusta znaczy, że ktoś pominął pytanie
const answer = ({ q, a, kind }) => {
  const x = { q: text(q, 'pytanie', { max: 200 }), a: text(typeof a === 'number' ? String(a) : a, 'odpowiedź', { max: 2000, optional: true }) }
  if (!x.a || !KINDS.includes(kind) || !kind) return x
  if (kind === 'yes') return ['tak', 'nie'].includes(x.a) ? { ...x, kind } : bad('Odpowiedz tak albo nie.')
  return { ...x, a: String(kind === 'scale' ? num(x.a, 'ocena', { min: 1, max: 5, int: true }) : num(x.a, 'odpowiedź', { min: -1e6, max: 1e6 })), kind }
}
export const muted = (v, kinds) => kinds.filter((k) => list(v, 'powiadomienia', 20).includes(k))
export const phrases = (v) => list(v, 'gotowe odpowiedzi', 30).map((q) => text(q, 'gotowa odpowiedź', { max: 1000 }))
export const reportData = (d) => ({
  answers: list(d?.answers ?? [], 'odpowiedzi', 10).map((x) => answer(x || {})).filter((x) => x.a),
  ...Object.fromEntries(Object.entries(MEASURES).map(([k, [l, min, max]]) => [k, num(d?.[k], l, { min, max, optional: k !== 'weight' })])),
  ...Object.fromEntries(Object.entries(SCORES).map(([k, l]) => [k, num(d?.[k], l, { min: 1, max: 5, int: true })])),
})
// Uwagi trenera do raportu: tylko przy odpowiedziach, które w nim są; puste znikają
export function marks(raw, { data, note }) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad('Nieprawidłowe uwagi.')
  const at = [...Object.keys(SCORES), ...(data.answers || []).map((_, i) => `a${i}`), ...(note ? ['note'] : [])]
  return Object.fromEntries(at.filter((k) => Object.hasOwn(raw, k)).map((k) => [k, text(raw[k], 'uwaga', opt(500))]).filter(([, x]) => x))
}
export function photos(v) {
  return Object.entries(v || {}).filter(([, s]) => s).map(([side, s]) => {
    if (!['front', 'side', 'back'].includes(side)) bad('Nieprawidłowe zdjęcie.')
    return [side, photo(s)]
  })
}
// Nagranie z czatu: rodzaj sprawdzamy po treści, nie po deklaracji
export function voice(s) {
  const m = typeof s === 'string' && s.match(/^data:audio\/(mp4|webm|ogg)(?:;[\w=.,"+ -]{0,60})*;base64,([A-Za-z0-9+/=]+)$/), data = m && Buffer.from(m[2], 'base64')
  const kind = data && (data.toString('latin1', 4, 8) === 'ftyp' ? 'mp4' : data.toString('hex', 0, 4) === '1a45dfa3' ? 'webm' : data.toString('latin1', 0, 4) === 'OggS' ? 'ogg' : '')
  if (!kind) bad('Nagranie ma nieznany format.')
  if (data.length > 1.5e6) bad('Nagranie jest za długie.')
  return { audio: `audio/${kind}`, data }
}
export function clip(s) {
  const m = typeof s === 'string' && s.match(/^data:video\/(?:mp4|webm|x-matroska)(?:;[\w=.,"+ -]{0,60})*;base64,([A-Za-z0-9+/=]+)$/), data = m && Buffer.from(m[1], 'base64')
  const kind = data && (data.toString('latin1', 4, 8) === 'ftyp' ? 'mp4' : data.toString('hex', 0, 4) === '1a45dfa3' ? 'webm' : '')
  if (!kind) bad('Film ma nieznany format.')
  if (data.length > 9e6) bad('Film jest za duży.')
  return { audio: `video/${kind}`, data }
}
export function photo(s, max = 2e6) {
  const m = typeof s === 'string' && s.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/)
  const buf = m && Buffer.from(m[1], 'base64')
  if (!buf || buf[0] !== 0xff || buf[1] !== 0xd8) bad('Zdjęcie musi być w formacie JPEG.')
  if (buf.length > max) bad('Zdjęcie jest za duże.')
  return buf
}
// Kod kreskowy z opakowania (EAN-8, UPC-A, EAN-13) z poprawną cyfrą kontrolną
export const validCode = (s) => /^(\d{8}|\d{12,13})$/.test(s) && [...s].reverse().reduce((n, d, k) => n + d * (k % 2 ? 3 : 1), 0) % 10 === 0

export const FLAGS = { abuse: 'Obraźliwa treść lub nękanie', sex: 'Treść seksualna', harm: 'Niebezpieczna porada lub zagrożenie zdrowia', spam: 'Spam lub oszustwo', other: 'Coś innego' }
export const flagReason = (x) => Object.hasOwn(FLAGS, x) ? x : bad('Wybierz powód zgłoszenia.')
