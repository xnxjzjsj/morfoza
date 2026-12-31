// Jadłospis wklejony z Excela, Worda albo wiadomości → posiłki i produkty
import { MEALS } from '../server/validate.js'
import { fold } from './lib.js'

const MEAL = /^(i{1,3}\s+|drugie\s+|\d\.?\s+)?(sniadani|obiad|kolacj|lunch|przekask|podwieczor|deser|brunch|posilek|koktajl|shake|przed trening|po trening|okolotrening|w ciagu dnia|na noc|przed snem)/
const UNITS = [['g', /^(g|gr|gram\p{L}*|ml|mililitr\p{L}*)$/u, 1], ['g', /^(kg|kilo\p{L}*|l|litr\p{L}*)$/u, 1000], ['g', /^dag$/, 10], ['ly', /^lyzecz\p{L}*$/u], ['lz', /^lyz\p{L}*$/u], ['kr', /^krom\p{L}*$/u], ['pl', /^plast\p{L}*$/u], ['sz', /^szk\p{L}*$/u], ['ga', /^garsc\p{L}*$|^garst\p{L}*$/u], ['za', /^zab\p{L}*$/u], ['pu', /^pusz\p{L}*$/u], ['ko', /^kost\p{L}*$/u], ['mi', /^miar\p{L}*$|^scoop\p{L}*$/u], ['ku', /^kub\p{L}*$|^opakowa\p{L}*$|^op$/u], ['szt', /^szt\p{L}*$|^x$/u]]
const WORDS = { pol: 0.5, polowa: 0.5, polowka: 0.5, jeden: 1, jedna: 1, jedno: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, piec: 5 }
const HEADS = { name: /^(produkt|skladnik|nazwa|artykul|food)/, grams: /^(gram|ilosc|waga|masa|porcja|g$)/, kcal: /^(kcal|kalor|energia)/, p: /^(b$|b\b|bialk|protein)/, f: /^(t$|t\b|tluszcz|fat)/, c: /^(w$|w\b|wegl|carb)/, meal: /^(posilek|pora)/ }
// „lub”, „Opcja 2”, „Wersja B: owsianka 50 g” pod posiłkiem oraz „Śniadanie, opcja 2”
const OR = /^(?:(?:lub|albo)$|(?:(?:lub|albo)\s+)?(?:opcja|wersja|wariant)\s*(?:\d|[a-e])(?![\p{L}\d]))\s*[:.)–-]?\s*/iu, NTH = /[\s,(–-]+(?:opcja|wersja|wariant)\s*(\d|[a-e])\)?$/i
const num = (t) => { const s = String(t || '').replace(/\s/g, '').replace(',', '.').match(/^[\d.]+(\/\d)?/)?.[0]; if (!s) return NaN; const [a, b] = s.split('/'); return b ? a / b : parseFloat(a) }
const tidy = (t) => t.replace(/^\s*(?:[-–•*·▪]+|\d{1,2}[.)](?!\d))\s*/u, '').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:;,.(–-]+|[\s:;,.(–=-]+$/gu, '')
const unitOf = (w) => UNITS.find(([, re]) => re.test(fold(w)))

// Jeden produkt: „płatki owsiane 60 g”, „60g płatków”, „2 jajka”, „łyżka oliwy”, „pół banana”
function one(t) {
  const s = tidy(t), all = [...s.matchAll(/(?<![\d,.\p{L}])(\d+\/\d|\d+(?:[.,]\d+)?)\s*(\p{L}+)?(?![\d%])\.?/gu)]
  let best = null
  for (const m of all) {
    if (s[m.index + m[0].length] === '%' || /^\s*%/.test(s.slice(m.index + m[1].length))) continue
    const u = m[2] && unitOf(m[2]), rank = u ? (u[0] === 'g' ? 3 : 2) : m.index === 0 || m.index + m[0].length === s.length ? 1 : 0
    if (/^(kcal|b|t|w|min|minut\p{L}*|x)$/u.test(fold(m[2] || ''))) continue
    if (rank && (!best || rank > best.rank)) best = { rank, m, u, n: num(m[1]) }
  }
  if (best && best.n > 0) {
    const { m, u, n } = best, cut = u ? m[0].length : m[1].length, raw = tidy(s.slice(0, m.index) + ' ' + s.slice(m.index + cut).replace(/^\./, ''))
    if (raw && /\p{L}{2}/u.test(raw)) return { raw: raw.slice(0, 120), n: n * (u?.[2] || 1), unit: u?.[0] || 'szt' }
  }
  const [a, b, ...rest] = s.split(' '), w = WORDS[fold(a || '')], u = a && unitOf(w ? b || '' : a)
  if (w && b) return u && rest.length ? { raw: rest.join(' ').slice(0, 120), n: w * (u[2] || 1), unit: u[0] } : { raw: [b, ...rest].join(' ').slice(0, 120), n: w, unit: 'szt' }
  if (u && a.length > 3 && b && u[0] !== 'g') return { raw: [b, ...rest].join(' ').slice(0, 120), n: 1, unit: u[0] }
  return null
}
const parts = (t) => t.split(/\s*(?:,(?!\d)|;|\s\+\s|\s\/\s|•)\s*/).filter((x) => x.trim())

export function readDiet(text) {
  const meals = []; let meal = null, cols = null, lastMeal = ''
  const open = (name) => { meals.push(meal = { name: name.slice(0, 200) || `Posiłek ${meals.length + 1}`, items: [], recipe: '' }) }
  const put = (x) => { if (!meal) open(''); if (meal.items.length < 40) meal.items.push(x) }
  for (const long of text.slice(0, 5e4).split(/\r?\n/).slice(0, 800)) {
    const line = long.slice(0, 600); if (!line.trim()) continue
    const cells = (line.includes('\t') ? line.split('\t') : line.split('|')).map((c) => c.trim().replace(/^"|"$/g, ''))
    if (cells.filter(Boolean).length > 1) {
      const found = {}; cells.forEach((c, i) => { const k = Object.keys(HEADS).find((k) => HEADS[k].test(fold(c))); if (k && found[k] === undefined) found[k] = i })
      if (found.name !== undefined && found.grams !== undefined) { cols = found; continue }
      const g = (k) => cols?.[k] === undefined ? '' : cells[cols[k]] || '', name = cols ? tidy(g('name')) : ''
      if (cols?.meal !== undefined && g('meal') && g('meal') !== lastMeal) open(lastMeal = g('meal'))
      if (/^(suma|razem|lacznie|total)/.test(fold(name || cells.find(Boolean)))) continue
      const q = g('grams'), n = num(q), unit = unitOf(q.replace(/^[\d\s.,/]+/, '').split(' ')[0] || 'g')
      if (name && n > 0) {
        const per = Object.fromEntries(['kcal', 'p', 'f', 'c'].map((k) => [k, num(g(k))])), x = { raw: name.slice(0, 120), n: n * (unit?.[2] || 1), unit: unit?.[0] || 'szt' }
        // Wartości w arkuszu dotyczą całej porcji; przeliczamy je na 100 g
        if (x.unit === 'g' && per.kcal >= 0) x.own = Object.fromEntries(Object.entries(per).map(([k, v]) => [k, Math.min(1000, Math.round((v || 0) / x.n * 1000) / 10)]))
        put(x); continue
      }
      const plain = one(cells.filter(Boolean).slice(0, 2).join(' ')); if (plain && !MEAL.test(fold(tidy(line)))) { put(plain); continue }
    }
    const flat = tidy(cells.filter(Boolean).join(' ').replace(/^#+/, '')), key = fold(flat); if (!flat || /^(suma|razem|lacznie|total)/.test(key)) continue
    const or = flat.match(OR)
    if (or && meal) {
      if (meal.items.length) { open(meals.findLast((m) => !m.alt).name); meal.alt = true }
      const rest = flat.slice(or[0].length), items = parts(rest).map(one).filter(Boolean); if (items.length) items.forEach(put); else if (rest) meal.name = rest.slice(0, 200)
      continue
    }
    if (MEAL.test(key) || /^[^,\d]{2,40}:/.test(flat) && !/^(przygotowanie|przepis|sposob|uwaga|uwagi)/.test(key)) {
      const i = flat.indexOf(':'), after = i > 0 && !/\d$/.test(flat.slice(0, i)) ? flat.slice(i + 1).trim() : '', time = /\(?\b\d{1,2}:\d{2}\b\)?/
      const items = parts(after).map(one).filter(Boolean)
      if (MEAL.test(key) || items.length || /:\s*$/.test(line)) { const at = flat.match(time)?.[0].replace(/[()]/g, '').padStart(5, '0'); open(tidy((after ? flat.slice(0, i) : flat).replace(time, '').replace(/[-–(]?\s*\d+\s*kcal\)?/i, ''))); const nth = meal.name.match(NTH); if (nth) { meal.name = meal.name.slice(0, nth.index); if (!/[1a]/i.test(nth[1]) && fold(meals.slice(0, -1).findLast((m) => !m.alt)?.name || '') === fold(meal.name)) meal.alt = true } if (!meal.alt && /^([01]\d|2[0-3]):[0-5]\d$/.test(at)) meal.at = at; items.forEach(put); if (after && !items.length) meal.recipe = after; continue }
    }
    const l = parts(flat).map(one), hits = l.filter(Boolean), steps = flat.split(' ').length > 5 * Math.max(1, hits.length) + 2
    if (hits.length && !steps) hits.forEach(put)
    else if (meal?.items.length) meal.recipe = `${meal.recipe}${meal.recipe && '\n'}${flat.replace(/^(przygotowanie|przepis|spos[oó]b przygotowania)\s*:?\s*/i, '')}`.slice(0, 3000)
  }
  return meals.filter((m) => m.items.length).slice(0, MEALS)
}

const ALIAS = { 'Pierś z kurczaka, surowa': ['kurczak', 'filet z kurczaka', 'piers kurczaka', 'kurczak piers'], 'Indyk, filet': ['indyk', 'piers z indyka', 'filet z indyka'], 'Oliwa z oliwek': ['oliwa'], 'Olej rzepakowy': ['olej'], 'Odżywka białkowa WPC': ['wpc', 'bialko', 'odzywka bialkowa', 'whey', 'odzywka'], 'Tuńczyk w sosie własnym': ['tunczyk'], 'Ryż biały, suchy': ['ryz', 'ryz bialy'], 'Makaron pszenny, suchy': ['makaron'], 'Kasza gryczana, sucha': ['kasza', 'kasza gryczana', 'gryka'], 'Komosa ryżowa, sucha': ['quinoa', 'komosa'], 'Skyr naturalny': ['skyr'], 'Jogurt naturalny 2%': ['jogurt'], 'Mleko 2%': ['mleko'], 'Twaróg półtłusty': ['twarog', 'ser bialy'], 'Ser żółty gouda': ['ser zolty', 'gouda'], 'Płatki owsiane': ['platki', 'owsianka', 'platki gorskie'], 'Chleb żytni razowy': ['chleb', 'chleb razowy', 'chleb zytni'], 'Pomidory krojone, puszka': ['pomidory z puszki', 'pomidory krojone'], 'Passata pomidorowa': ['passata'], 'Orzechy włoskie': ['orzechy'], 'Gorzka czekolada 70%': ['gorzka czekolada', 'czekolada gorzka'], Bataty: ['batat'], 'Wołowina mielona 5%': ['wolowina', 'mielona wolowina', 'wolowina mielona'], 'Mieszanka warzyw mrożonych': ['warzywa', 'warzywa na patelnie', 'mrozone warzywa'], 'Papryka czerwona': ['papryka'], Hummus: ['humus'], 'Szynka z indyka': ['szynka', 'wedlina'], 'Bułka pszenna': ['bulka', 'kajzerka'], 'Bułka grahamka': ['grahamka'], 'Ser feta': ['feta'], Śliwki: ['sliwka'], 'Tortilla pszenna': ['tortilla', 'wrap'], 'Białko jaja': ['bialka jaj', 'bialko jajka'] }
const words = (t) => fold(t).replace(/%/g, ' ').split(/[^a-z0-9]+/).filter((w) => (w.length > 1 || /\d/.test(w)) && !['ze', 'na', 'do', 'lub', 'bez', 'swiezy', 'swieza', 'swieze', 'male', 'maly', 'mala', 'duze', 'duzy', 'duza', 'sredni', 'srednie', 'srednia', 'surowy', 'surowa', 'surowe'].includes(w))
// Odmiana: banan i banana, jajko i jajka; krótkie słowa muszą się zgadzać prawie w całości
const same = (a, b) => { if (a === b) return true; let n = 0; while (n < a.length && a[n] === b[n]) n++; const min = Math.min(a.length, b.length); return n >= Math.max(3, min - 1) && Math.abs(a.length - b.length) <= (min < 4 ? 1 : 2) }
const alike = (a, b) => a.length === b.length && a.every((w) => b.some((y) => same(w, y)))
export const SURE = 0.72
export function nearFood(raw, lib) {
  const w = words(raw); if (!w.length) return []
  const alias = Object.keys(ALIAS).find((n) => ALIAS[n].some((a) => alike(words(a), w)))
  return lib.map((x) => {
    const y = words(x.name); if (alike(y, w)) return { x, score: x.own ? 1.2 : 1.1 }
    if (x.name === alias && !x.own) return { x, score: 1 }
    const hit = w.filter((a) => y.some((b) => same(a, b))).length
    return { x, score: hit ? hit / w.length * 0.75 + hit / y.length * 0.24 : 0 }
  }).filter((m) => m.score > 0.3).sort((a, b) => b.score - a.score).slice(0, 6)
}
