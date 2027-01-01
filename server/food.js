// Produkt po kodzie z opakowania: darmowa, otwarta baza Open Food Facts. Wysyłamy sam kod, bez niczego o osobie.
const URL_ = 'https://world.openfoodfacts.org/api/v2/product/', FIELDS = 'code,product_name,product_name_pl,brands,serving_quantity,nutriments', KEEP = 500
const num = (x) => { const n = typeof x === 'string' && x.trim() ? Number(x.replace(',', '.')) : x; return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null }
const line = (x) => typeof x === 'string' ? x.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim() : ''

// Dane wpisują tam ludzie, więc sprawdzamy, czy trzymają się kupy; niepełne wracają z partial i człowiek poprawia je z etykiety
export function readProduct(p) {
  const n = p?.nutriments || {}, name = line(p?.product_name_pl) || line(p?.product_name), brand = line(p?.brands).split(',')[0].trim()
  if (!name && !brand) return null
  const kj = num(n['energy-kj_100g'] ?? n.energy_100g), x = { kcal: num(n['energy-kcal_100g']) ?? (kj === null ? null : Math.round(kj / 4.184)), p: num(n.proteins_100g), f: num(n.fat_100g), c: num(n.carbohydrates_100g) }, fib = num(n.fiber_100g)
  const all = Object.values(x).every((v) => v !== null), sum = x.p * 4 + x.f * 9 + x.c * 4
  // Alkohol, błonnik i słodziki dają różnice, dlatego margines jest szeroki
  const sane = all && x.kcal <= 900 && x.p + x.f + x.c <= 105 && sum <= x.kcal * 1.35 + 25 && (x.kcal <= sum * 1.35 + 60 || x.kcal <= 300 && x.p + x.f + x.c < 60)
  const portion = num(p.serving_quantity)
  return { name: (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name || 'Produkt'}, ${brand}`.replace(/^Produkt, /, '') : name).slice(0, 120), ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v !== null && v <= (k === 'kcal' ? 900 : 100) ? v : null])), ...(fib !== null && fib <= 100 && { fib }), ...(portion >= 1 && portion <= 2000 && { grams: portion }), ...(!sane && { partial: true }) }
}

export function createLookup({ go = fetch } = {}) {
  const seen = new Map()
  // null: nie ma takiego produktu. Błąd sieci rzuca wyjątek, żeby nie zapamiętać go jako „nie ma”.
  return async (code) => {
    if (seen.has(code)) return seen.get(code)
    const r = await go(`${URL_}${code}.json?fields=${FIELDS}`, { headers: { 'User-Agent': 'TrainerApp/1.0', Accept: 'application/json' }, signal: AbortSignal.timeout(7000) })
    if (r.status !== 404 && !r.ok) throw new Error('Open Food Facts: ' + r.status)
    const j = await r.json().catch(() => { if (r.status === 404) return {}; throw new Error('Open Food Facts: nieczytelna odpowiedź') })
    const x = j.status === 1 || j.product ? readProduct(j.product) : null
    if (seen.size >= KEEP) seen.delete(seen.keys().next().value)
    seen.set(code, x)
    return x
  }
}
