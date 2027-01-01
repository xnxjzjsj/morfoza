// Plan wklejony z Excela, Worda albo wiadomości → dni i ćwiczenia. Czysty tekst na wejściu, bez zgadywania po cichu: trener widzi podgląd.
import { fold, newTimed } from './lib.js'

const NUM = '\\d{1,3}(?:\\s*[-–/]\\s*\\d{1,3})?', TIME = '(?:sekund\\w*|sek\\.?|s|minut\\w*|min\\.?|metr\\w*|m)(?![\\p{L}])'
const SETS = new RegExp(`(\\d{1,2})\\s*(?:seri[ei]?i?|s)?\\s*(?:[x×*]|\\bpo\\b)\\s*(${NUM}(?:\\s*${TIME})?|max|amrap|maks\\.?)(?:\\s*powt\\S*)?`, 'iu')
const REST = /(?:przerw\w*|odpoczyn\w*|rest)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(min\w*|m|'|s\w*|")?/iu, RIR = /\brir\s*[:=]?\s*(\d(?:\s*[-–]\s*\d)?)/iu, TEMPO = /\btempo\s*[:=]?\s*([\dx](?:[-–/.: ]?[\dx]){2,3})(?![\d\p{L}])/iu, RPE = /\brpe\s*[:=]?\s*(\d{1,2}(?:[.,]5)?)/iu
const DAYS = [/^(pon|poniedzialek)\b/, /^(wt|wtorek)\b/, /^(sr|sroda)\b/, /^(czw|czwartek)\b/, /^(pt|piatek)\b/, /^(sob|sobota)\b/, /^(nd|niedz|niedziela)\b/]
const HEADS = { name: /^(cwicz|nazwa|exercise)/, sets: /^(seri|sets?$)/, reps: /^(powt|reps|zakres|ilosc powt|liczba powt)/, rest: /^(przerw|odpocz|rest)/, rir: /^(rir|zapas)/, rpe: /^rpe/, note: /^(uwag|notat|opis|komentarz|wskaz)/, kg: /^(ciezar|obciaz|kg)/, tempo: /^tempo/ }
const tidy = (t) => t.replace(/^\s*(?:[-–•*·▪]+|\d{1,2}[a-z]?[.)]|[a-z]\d?[.)])\s*/iu, '').replace(/[\s:;,.|–-]+$/u, '').replace(/^[\s:;,|–-]+/u, '').replace(/\s+/g, ' ').trim()
const span = (t) => t.replace(/\s*[-–/]\s*/g, '-').trim()
const seconds = (n, unit) => { const x = parseFloat(String(n).replace(',', '.')); return Math.min(900, Math.round(/^(m|')/i.test(unit || '') || (!unit && x <= 10) ? x * 60 : x)) }
const effort = (t) => t.match(RIR)?.[1].replace(/\s/g, '') ?? (t.match(RPE) ? String(Math.max(0, Math.floor(10 - parseFloat(t.match(RPE)[1].replace(',', '.'))))) : '')
const row = (x) => { const sets = Math.min(20, Math.max(1, parseInt(x.sets, 10) || 3)); return { raw: x.raw.slice(0, 120), sets, reps: span(x.reps || '8-12').slice(0, 30), rir: (x.rir || '').slice(0, 10), ...(x.tempo && { tempo: x.tempo.replace(/\s+/g, '-').slice(0, 12) }), rest: x.rest ?? 90, note: (x.note || '').slice(0, 500) } }

function fromCells(cells, cols) {
  if (cols) {
    const g = (k) => cols[k] === undefined ? '' : cells[cols[k]] || '', both = SETS.exec(g('sets')), rest = g('rest').match(/(\d+(?:[.,]\d+)?)\s*(\S*)/), raw = tidy(g('name').replace(TAG, ''))
    if (!raw) return null
    return row({ raw, sets: both ? both[1] : g('sets'), reps: g('reps') || both?.[2], rir: g('rir') || (g('rpe') ? effort('rpe ' + g('rpe')) : ''), rest: rest ? seconds(rest[1], rest[2]) : undefined, note: [g('kg') && (/[a-z]/i.test(g('kg')) ? g('kg') : g('kg') + ' kg'), g('note')].filter(Boolean).join(', '), tempo: g('tempo') })
  }
  const l = cells.filter(Boolean); while (l.length > 1 && (/^\d{1,2}[a-z]?[.)]?$/i.test(l[0]) || /^[a-h]\s?\d[.)]?$/i.test(l[0]))) l.shift()
  const raw = tidy((l[0] || '').replace(TAG, '')), rest = l.slice(1); if (!raw || !rest.length) return null
  const x = { raw }, note = []
  for (const c of rest) {
    const m = SETS.exec(c)
    if (m && !x.sets) { x.sets = m[1]; x.reps = m[2] } else if (/^\d{1,2}$/.test(c) && !x.sets) x.sets = c
    else if (new RegExp(`^(${NUM}|max|amrap)$`, 'i').test(c) && !x.reps) x.reps = c
    else if (/^\d+([.,]\d+)?\s*(s|sek\.?|min\.?|'|")$/i.test(c) && x.rest === undefined) { const [, n, u] = c.match(/^([\d.,]+)\s*(\S+)$/); x.rest = seconds(n, u) } else if (REST.test(c)) { const m = c.match(REST); x.rest = seconds(m[1], m[2]) } else if (TEMPO.test(c)) x.tempo = c.match(TEMPO)[1]
    else if (effort(c)) x.rir = effort(c)
    else note.push(c)
  }
  return x.sets || x.reps ? row({ ...x, note: note.join(', ') }) : null
}
function fromLine(t) {
  const m = SETS.exec(t); if (!m) return null
  const raw = tidy(t.slice(0, m.index)), tail = t.slice(m.index + m[0].length), rest = tail.match(REST); if (!raw) return null
  return row({ raw, sets: m[1], reps: m[2], rir: effort(tail), rest: rest ? seconds(rest[1], rest[2]) : undefined, tempo: tail.match(TEMPO)?.[1], note: tidy(tail.replace(REST, '').replace(TEMPO, '').replace(RIR, '').replace(RPE, '').replace(/\(\s*\)/g, '').replace(/\s*,\s*(?=,|$)/g, '')).replace(/^\((.*)\)$/, '$1') })
}
// A1, A2 albo 1a, 1b na początku linii: ta sama litera lub numer po kolei to superseria
const TAG = /^\s*(?:([a-h])\s?\d|(\d{1,2})[a-h])(?:\s*[.):–-]\s*|\s+|$)/i
// Nagłówek grupy: „AMRAP 12 min”, „EMOM 10”, „5 rund na czas”, „Obwód, 4 rundy”, „Superseria”. Gdy w linii zostaje coś jeszcze, to nie nagłówek.
const LEFT = /\b(amrap|emom|rft|tabata|interwal\w*|intervals?|prac\w*|przerw\w*|odpoczyn\w*|sek\w*|s|na czas|for time|obwody?|circuit|superseri\w*|superset\w*|triset\w*|gigaseri\w*|serie? laczon\w*|rund\w*|rounds?|powtorz|razy|przez|min\w*|w|x)\b|\d+|[^a-z0-9]+/g
function groupHead(line) {
  const rest = line.match(REST), t = fold(line.replace(REST, ' ')), n = Number(t.match(/\d{1,2}/)?.[0]) || 0, has = (re) => re.test(t)
  const span = t.match(/(\d{1,3})\s*(?:s|sek\w*)?\s*(?:prac\w*)?\s*\/\s*(\d{1,3})/), bare = span ? t.replace(span[0], ' ') : t, many = Number(bare.match(/(\d{1,2})\s*(?:x\b|rund|rounds?)/)?.[1] || bare.match(/x\s*(\d{1,2})/)?.[1])
  const kind = has(/\btabata\b/) || (span && has(/\binterwal|\bintervals?\b/)) ? 'work' : has(/\bamrap\b/) ? 'amrap' : has(/\bemom\b/) ? 'emom' : has(/\brft\b/) || (has(/\brund|\brounds?\b/) && has(/na czas|for time/)) ? 'time' : ''
  if (!kind && !has(/\bobwod|\bcircuit|superse|triset|gigaser|serie? laczon/) && !(n && has(/\brund|\brounds?\b/))) return null
  if (t.replace(LEFT, ' ').replace(/\b[a-h]\b/g, ' ').trim()) return null
  return { ...(kind ? { timed: { ...newTimed(kind), ...(kind !== 'work' ? n && { n: Math.min(60, n) } : { ...(many && { n: Math.min(60, many) }), ...(span && { on: Math.min(600, Math.max(5, +span[1])), off: Math.min(600, +span[2]) }) }) } } : { rounds: has(/\brund|\brounds?\b/) ? n : 0 }), rest: rest ? seconds(rest[1], rest[2]) : undefined }
}
// W obwodzie przy ćwiczeniu stoi zwykle jedna liczba: „10 burpees”, „Pompki 15”, „200 m bieg”
const FIRST = new RegExp(`^(?:x\\s*)?(${NUM}(?:\\s*${TIME})?)\\s*(?:[x×]|powt\\S*)?\\s+(\\p{L}.*)$`, 'iu'), LAST = new RegExp(`^(.*?\\p{L}.*?)[\\s:,–-]+(?:x\\s*)?(${NUM}(?:\\s*${TIME})?|max)\\s*(?:x|powt\\S*)?\\s*(?:\\((.*)\\))?$`, 'iu')
function inCircuit(line, g) {
  const t = tidy(line.replace(TAG, '')), a = FIRST.exec(t), b = !a && LAST.exec(t)
  return a || b ? row({ raw: tidy(a ? a[2] : b[1]), sets: g.rounds || (g.timed ? 1 : 3), reps: a ? a[1] : b[2], note: b?.[3], rest: g.rest }) : null
}
// Sąsiednie ćwiczenia z tej samej grupy łączy superseria; rodzaj obwodu stoi przy pierwszym
const tie = (items) => items.map(({ g, ...x }, i) => ({ ...x, ...(g?.timed && { sets: 1 }), ...(g && items[i + 1]?.g === g && { ss: true }), ...(g?.timed && items[i - 1]?.g !== g && { timed: g.timed }) }))
// known(tekst) mówi, czy linia bez serii jest nazwą ćwiczenia, a nie dnia
export function readPlan(text, known = () => false) {
  const days = [], tags = new Map(); let day = null, title = '', cols = null, group = null
  const tagged = (line) => { const m = TAG.exec(line), k = m && `${days.length}${m[1] || m[2]}`.toLowerCase(); if (!k) return undefined; if (!tags.has(k)) tags.set(k, {}); return tags.get(k) }
  const put = (x, line) => { if (group) group.used = true; if (!day) { const name = title || `Trening ${String.fromCharCode(65 + days.length)}`, k = DAYS.findIndex((re) => re.test(fold(name))); days.push(day = { name: name.slice(0, 200), ...(k >= 0 && { dow: [k + 1] }), items: [] }); title = '' } const g = group || tagged(line); if (day.items.length < 40) day.items.push({ ...x, g }) }
  for (const long of text.slice(0, 5e4).split(/\r?\n/).slice(0, 800)) {
    const line = long.slice(0, 400); if (!line.trim()) { if (group?.used) group = null; continue }
    const head = groupHead(line); if (head) { group = head; continue }
    const cells = (line.includes('\t') ? line.split('\t') : line.split(/\s*[;|]\s*/)).map((c) => c.trim().replace(/^"|"$/g, '')), table = cells.filter(Boolean).length > 1
    if (group && !(cols && table) && !SETS.test(line)) { const x = inCircuit(cells.filter(Boolean).join(' '), group); if (x) { put(x); continue } }
    if (table) {
      const found = {}; cells.forEach((c, i) => { const k = Object.keys(HEADS).find((k) => HEADS[k].test(fold(c))); if (k && found[k] === undefined) found[k] = i })
      if (found.name !== undefined && (found.sets !== undefined || found.reps !== undefined)) { cols = found; continue }
      const x = fromCells(cells, cols) || fromCells(cells) || fromLine(cells.join(' ')); if (x && !(cols && !cells[cols.sets] && !cells[cols.reps])) { put(x, line); continue }
    }
    const plain = cells.filter(Boolean).join(' '), x = fromLine(plain.replace(TAG, '')); if (x) { put(x, line); continue }
    const name = tidy(plain.replace(/^#+/, '').replace(TAG, (t) => known(tidy(plain.replace(TAG, ''))) ? '' : t)); if (!name) continue
    if (known(name) && !/:\s*$/.test(plain)) { put(row({ raw: name, ...(group && { sets: group.rounds || undefined, rest: group.rest }) }), line); continue }
    title = name; day = null; group = null
  }
  return days.slice(0, 14).map((d) => ({ ...d, items: tie(d.items) }))
}

// Potoczne nazwy z siłowni i angielskie skróty
const ALIAS = { 'Przysiad ze sztangą': ['przysiad', 'przysiady', 'siady', 'squat', 'back squat'], 'Przysiad przedni': ['front squat'], 'Martwy ciąg klasyczny': ['martwy ciag', 'martwy', 'mc', 'deadlift'], 'Martwy ciąg rumuński': ['rdl', 'mc rumunski', 'martwy ciag na prostych nogach', 'rumunski martwy ciag'], 'Wyciskanie sztangi leżąc': ['lawka', 'lawka plaska', 'bench', 'bench press', 'wyciskanie', 'wyciskanie lezac', 'wyciskanie na lawce plaskiej', 'wyciskanie sztangi', 'wyciskanie sztangi na lawce plaskiej'], 'Wyciskanie hantli na skosie': ['skos hantle', 'wyciskanie hantli skos'], 'Wyciskanie żołnierskie': ['ohp', 'military press', 'zolnierskie', 'wyciskanie nad glowe'], 'Podciąganie nachwytem': ['podciaganie', 'podciaganie na drazku', 'pull up', 'pull ups'], 'Podciąganie podchwytem': ['chin up', 'chin ups'], 'Pompki na poręczach': ['dipy', 'dips', 'porecze'], 'Ściąganie drążka do klatki': ['sciaganie drazka', 'sciaganie wyciagu gornego', 'lat pulldown', 'wyciag gorny'], 'Wiosłowanie na wyciągu siedząc': ['wioslowanie na wyciagu', 'przyciaganie drazka do brzucha', 'wyciag dolny'], 'Wiosłowanie sztangą': ['wioslowanie', 'wioslo', 'barbell row'], 'Wypychanie na suwnicy': ['suwnica', 'leg press'], 'Prostowanie nóg na maszynie': ['prostowanie nog', 'wyprosty nog', 'leg extension'], 'Uginanie nóg leżąc': ['uginanie nog', 'leg curl'], 'Wznosy bokiem': ['wznosy', 'wznosy hantli bokiem', 'boki', 'lateral raise', 'unoszenie hantli bokiem'], 'Face pull': ['facepull', 'face pulls', 'facepulle'], 'Uginanie ramion z hantlami': ['biceps hantle', 'uginanie hantli', 'uginanie ramion'], 'Uginanie ramion ze sztangą': ['uginanie sztangi', 'biceps sztanga'], 'Uginanie młotkowe': ['mlotki', 'hammer curl'], 'Prostowanie ramion na wyciągu': ['triceps wyciag', 'prostowanie ramion', 'pushdown'], 'Wyciskanie francuskie': ['francuz', 'francuskie'], 'Brzuszki na wyciągu': ['allahy', 'allachy'], 'Plank': ['deska'], 'Plank bokiem': ['deska bokiem'], 'Hip thrust': ['hip thrusty', 'hip thrust ze sztanga'], 'Przysiad bułgarski': ['bulgary', 'bulgarski', 'bulgarian split squat'], 'Wykrok chodzony': ['wykroki', 'wykroki chodzone', 'lunges'], 'Wspięcia na palce': ['lydki', 'lydki stojac', 'wspiecia'], 'Wspięcia na palce siedząc': ['lydki siedzac'], 'Szrugsy z hantlami': ['szrugsy', 'shrugs'], 'Unoszenie nóg w zwisie': ['unoszenie nog', 'podciaganie nog w zwisie'], 'Rolowanie na kółku': ['kolko', 'ab wheel'], 'Bieżnia, marsz pod górę': ['bieznia', 'marsz na biezni'], 'Rower stacjonarny': ['rowerek stacjonarny', 'rower'], 'Rozpiętki z hantlami': ['rozpietki'], 'Rozpiętki na wyciągu': ['brama'], 'Rozpiętki na maszynie': ['butterfly', 'pec deck'] }
const words = (t) => fold(t).replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !['na', 'ze', 'do', 'od', 'po', 'za', 'nad', 'przy', 'oraz'].includes(w))
// Odmiana: skosie i skośnej, ławka i ławce, leżąc i leżeniu to to samo
const SAME = [[/^skos/, 'skos'], [/^law/, 'lawka'], [/^lez/, 'lez'], [/^siedz/, 'siedz'], [/^wznos|^unosz/, 'wznos']]
const root = (w) => SAME.find(([re]) => re.test(w))?.[1] || (w.length > 5 ? w.slice(0, 5) : w.length > 4 ? w.slice(0, 4) : w)
const flat = (t) => words(t).join(' ')
// Do pięciu najbliższych ćwiczeń z bazy; score 1 to pewność
export function closest(raw, lib) {
  const w = [...new Set(words(raw).map(root))], key = flat(raw), hit = Object.keys(ALIAS).find((n) => ALIAS[n].some((a) => flat(a) === key))
  if (!w.length) return []
  return lib.map((x) => {
    if (flat(x.name) === key) return { x, score: x.own ? 1.2 : 1.1 }
    if (x.name === hit && !x.own) return { x, score: 1 }
    const y = [...new Set(words(x.name).map(root))], same = w.filter((a) => y.includes(a)).length
    // Pierwsze słowo to zwykle ruch (wyciskanie, uginanie), więc waży więcej
    return { x, score: same ? 2 * same / (w.length + y.length) * (w[0] === y[0] ? 1 : 0.7) : 0 }
  }).filter((m) => m.score > 0.3).sort((a, b) => b.score - a.score).slice(0, 5)
}
export const SURE = 0.62
