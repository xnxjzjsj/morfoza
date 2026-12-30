// Domowe miary: ile mniej więcej waży jedna sztuka, łyżka czy kromka (część jadalna). Klucz to nazwa ze wspólnej bazy produktów.
import { nf } from './lib.js'

// skrót na ekranie, największa liczba, przy której miara jeszcze pomaga, i czy tak się to kupuje
const UNIT = { szt: ['szt.', 12, true], kr: ['kromki', 8], pl: ['plastry', 10], lz: ['łyżki', 6], ly: ['łyżeczki', 4], sz: ['szkl.', 4], ga: ['garście', 3], za: ['ząbki', 6], pu: ['puszki', 3, true], ko: ['kostki', 10], mi: ['miarki', 3], ku: ['kubki', 3, true] }
const FORMS = { kromki: ['kromka', 'kromek'], plastry: ['plaster', 'plastrów'], łyżki: ['łyżka', 'łyżek'], łyżeczki: ['łyżeczka', 'łyżeczek'], garście: ['garść', 'garści'], ząbki: ['ząbek', 'ząbków'], puszki: ['puszka', 'puszek'], kostki: ['kostka', 'kostek'], miarki: ['miarka', 'miarek'], kubki: ['kubek', 'kubków'] }
const HALF = { kromki: 'kromki', plastry: 'plastra', łyżki: 'łyżki', łyżeczki: 'łyżeczki', garście: 'garści', ząbki: 'ząbka', puszki: 'puszki', kostki: 'kostki', miarki: 'miarki', kubki: 'kubka' }
const W = {
  szt: { Jajko: 55, 'Białko jaja': 35, 'Tortilla pszenna': 60, Ziemniaki: 90, Bataty: 200, Brokuł: 400, Pomidor: 150, Ogórek: 180, 'Papryka czerwona': 170, Marchew: 70, Banan: 120, Jabłko: 170, Awokado: 140, Mozzarella: 125, 'Kiełbasa z kurczaka': 100, 'Bułka pszenna': 60, 'Bułka grahamka': 70, Bajgiel: 85, 'Wafle ryżowe': 9, 'Pieczywo chrupkie żytnie': 10, Cebula: 100, Cukinia: 300, Bakłażan: 280, Kalafior: 600, Burak: 120, Rzodkiewka: 15, Por: 150, 'Ogórek kiszony': 60, Kiwi: 75, Pomarańcza: 200, Mandarynka: 65, Gruszka: 160, Mango: 220, Brzoskwinia: 120, Śliwki: 45, Grejpfrut: 250, Pieczarki: 20, 'Daktyle suszone': 8, 'Morele suszone': 8, 'Baton proteinowy': 50, Falafel: 20, 'Pierogi ruskie': 30, 'Hamburger w bułce': 200, Cheeseburger: 200, 'Kebab w bułce': 350, 'Hot dog': 150, Zapiekanka: 250, 'Kotlet schabowy': 130, 'Naleśniki z serem': 120, Pączek: 70, 'Drożdżówka z serem': 100, Croissant: 60, 'Muffin czekoladowy': 90, Herbatniki: 6, 'Baton czekoladowy': 45, 'Pierś z kurczaka, surowa': 180 },
  kr: { 'Chleb żytni razowy': 40, 'Chleb pszenny': 35, 'Chleb pełnoziarnisty': 40 },
  pl: { 'Szynka z indyka': 15, 'Szynka wieprzowa': 15, 'Ser żółty gouda': 20, 'Łosoś wędzony': 25 },
  lz: { 'Oliwa z oliwek': 10, 'Olej rzepakowy': 10, 'Olej kokosowy': 12, 'Masło klarowane': 12, 'Masło orzechowe': 20, Majonez: 20, 'Majonez lekki': 20, Ketchup: 18, 'Sos sojowy': 15, 'Pesto bazyliowe': 20, Hummus: 25, 'Śmietana 12%': 20, 'Śmietana 18%': 20, 'Płatki owsiane': 10, 'Otręby pszenne': 5, 'Mąka pszenna': 12, 'Mąka owsiana': 12, 'Skrobia ziemniaczana': 12, 'Siemię lniane': 10, 'Nasiona chia': 12, Sezam: 10, 'Pestki dyni': 12, Słonecznik: 12, 'Wiórki kokosowe': 6, Rodzynki: 15, 'Żurawina suszona': 12, 'Dżem niskosłodzony': 20, Kakao: 8, 'Krem czekoladowo-orzechowy': 20, 'Parmezan': 8, 'Serek kanapkowy naturalny': 25 },
  ly: { Miód: 10, 'Syrop klonowy': 7, Masło: 5, Musztarda: 8, Cukier: 5, Kreatyna: 5 },
  sz: { 'Mleko 2%': 250, 'Mleko 0,5%': 250, 'Mleko 3,2%': 250, Kefir: 250, Maślanka: 250, 'Napój sojowy': 250, 'Napój owsiany': 250, 'Napój migdałowy bez cukru': 250, 'Sok pomarańczowy': 250, 'Sok jabłkowy': 250, Cola: 250 },
  ga: { 'Orzechy włoskie': 30, Migdały: 30, 'Orzechy nerkowca': 30, 'Orzechy laskowe': 30, 'Orzeszki ziemne': 30, Pistacje: 30, Borówki: 70, Maliny: 70, Czereśnie: 80, Szpinak: 25, Rukola: 20 },
  za: { Czosnek: 5 },
  pu: { 'Ciecierzyca, puszka': 240, 'Fasola czerwona, puszka': 240, 'Fasola biała, puszka': 240, 'Kukurydza, puszka': 220, 'Pomidory krojone, puszka': 400, 'Tuńczyk w sosie własnym': 120 },
  ko: { 'Gorzka czekolada 70%': 10, 'Czekolada mleczna': 5 },
  mi: { 'Odżywka białkowa WPC': 30, 'Izolat białka WPI': 30, Kazeina: 30, 'Odżywka białkowa roślinna': 30 },
  ku: { 'Serek wiejski': 200, 'Serek wiejski lekki': 200, 'Skyr naturalny': 150, 'Jogurt typu islandzkiego owocowy': 150 },
}
const BY = Object.fromEntries(Object.entries(W).flatMap(([u, l]) => Object.entries(l).map(([name, g]) => [name, { u: UNIT[u], g }])))
export const MEASURED = Object.keys(BY)

function count(n, word) {
  const f = FORMS[word]
  if (n === 0.5) return `pół ${HALF[word] || (word === 'szkl.' ? 'szklanki' : 'sztuki')}`
  if (!f) return `${nf(n)} ${word}`
  if (n % 1) return `${nf(n)} ${HALF[word]}`
  return `${n} ${n === 1 ? f[0] : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? word : f[1]}`
}
// „ok. 2 szt.” do gramów z jadłospisu; pusty tekst, gdy przybliżenie do połówki byłoby naciągane
export function pieces(name, grams) {
  const x = BY[name], n = x && Math.round(grams / x.g * 2) / 2
  return !n || n > x.u[1] || Math.abs(n * x.g - grams) > grams * 0.2 ? '' : `ok. ${count(n, x.u[0])}`
}
// Ile sztuk kupić: w górę, z małym zapasem na zaokrąglenia; tylko to, co faktycznie kupuje się na sztuki
export function buy(name, grams) {
  const x = BY[name]; if (!x?.u[2] || !(grams > 0)) return ''
  return count(Math.max(1, Math.ceil(grams / x.g - 0.15)), x.u[0])
}
// „2 jajka”, „łyżka oliwy” → gramy. sure: false, gdy trzeba było przyjąć zwykłą wielkość.
const USUAL = { szt: 100, kr: 35, pl: 15, lz: 10, ly: 5, sz: 250, ga: 30, za: 5, pu: 240, ko: 10, mi: 30, ku: 150 }
export function toGrams(name, n, unit) {
  const x = BY[name], own = W[unit]?.[name], small = unit === 'ly' && W.lz[name] ? W.lz[name] / 2 : unit === 'lz' && W.ly[name] ? W.ly[name] * 2.5 : 0
  const g = own || small || (unit === 'szt' && x?.g), max = (v) => Math.min(5000, Math.max(1, Math.round(v)))
  return g ? { grams: max(n * g), sure: true } : { grams: max(n * USUAL[unit]), sure: unit !== 'szt' && unit !== 'pu' && unit !== 'ku' }
}
// Szybki wybór ilości przy dopisywaniu jedzenia: pół, jedna, dwie…
export const quick = (name) => { const x = BY[name]; return x?.u ? [x.g >= 60 && 0.5, 1, 2, x.g < 60 && 3].filter(Boolean).map((n) => ({ text: count(n, x.u[0]), grams: Math.round(n * x.g * 10) / 10 })) : [] }
