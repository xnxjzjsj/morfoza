// Jadłospis wklejony z arkusza i z wiadomości
import test from 'node:test'
import assert from 'node:assert/strict'
import { nearFood, readDiet, SURE } from '../src/pasteDiet.js'
import { toGrams } from '../src/measures.js'
import { PRODUCTS } from '../server/library.js'

const lib = PRODUCTS.map(([name, kcal, p, f, c], i) => ({ id: i + 1, name, kcal, p, f, c })), best = (t) => { const m = nearFood(t, lib)[0]; return m?.score >= SURE ? m.x.name : null }
const short = (l) => l.map((m) => [m.name, ...m.items.map((i) => `${i.raw}|${i.n}|${i.unit}`)])

test('wiadomość', () => assert.deepEqual(short(readDiet('Śniadanie (7:00):\n- płatki owsiane 60 g\n- 2 jajka\n- łyżka oliwy\n- pół banana\nWymieszaj wszystko i gotuj 5 minut na małym ogniu.\n\nII śniadanie - 350 kcal\nSkyr 150g, borówki 100 g, 10 g miodu\n\nObiad: kurczak 150 g, ryż 80 g + 1,5 łyżki oleju\nMleko 2% 200 ml\nRazem: 1800 kcal')),
  [['Śniadanie', 'płatki owsiane|60|g', 'jajka|2|szt', 'oliwy|1|lz', 'banana|0.5|szt'], ['II śniadanie', 'Skyr|150|g', 'borówki|100|g', 'miodu|10|g'], ['Obiad', 'kurczak|150|g', 'ryż|80|g', 'oleju|1.5|lz', 'Mleko 2%|200|g']]))
test('przepis zostaje przy posiłku', () => assert.equal(readDiet('Śniadanie\njajka 3 szt\nPrzygotowanie: usmaż na małym ogniu.')[0].recipe, 'usmaż na małym ogniu'))
test('tabela z wartościami porcji', () => { const l = readDiet('Śniadanie\t\t\t\t\t\nProdukt\tIlość [g]\tKcal\tB\tT\tW\nPłatki żytnie\t50\t170\t5\t1\t35\nJajko\t2 szt.\t156\t14\t10\t1\nSuma\t150\t326\t19\t11\t36\nKolacja\nTwaróg chudy\t200\t198\t40\t1\t7'); assert.deepEqual(short(l), [['Śniadanie', 'Płatki żytnie|50|g', 'Jajko|2|szt'], ['Kolacja', 'Twaróg chudy|200|g']]); assert.deepEqual(l[0].items[0].own, { kcal: 340, p: 10, f: 2, c: 70 }) })
test('tabela z posiłkiem w kolumnie', () => assert.deepEqual(short(readDiet('Posiłek\tProdukt\tGramy\nObiad\tRyż\t100\n\tKurczak\t150\nKolacja\tChleb\t70')), [['Obiad', 'Ryż|100|g', 'Kurczak|150|g'], ['Kolacja', 'Chleb|70|g']]))
test('śmieci i granice', () => { assert.deepEqual(readDiet(''), []); assert.deepEqual(readDiet('Hej, co tam?\nWszystko ok'), []); assert.equal(readDiet(Array(60).fill('banan 100 g').join('\n'))[0].items.length, 40); assert.equal(readDiet(Array(30).fill('Obiad\nryż 100 g').join('\n')).length, 24)
  const t = Date.now(); readDiet('1 '.repeat(25000)); readDiet(('1,'.repeat(299) + '\n').repeat(80)); readDiet((' '.repeat(590) + 'a\n').repeat(80)); assert.ok(Date.now() - t < 1500, 'za wolno') })
test('produkty z odmianą trafiają w bazę, niepewne nie', () => {
  for (const [t, n] of [['jajka', 'Jajko'], ['banana', 'Banan'], ['oliwy', 'Oliwa z oliwek'], ['kurczak', 'Pierś z kurczaka, surowa'], ['pierś z kurczaka', 'Pierś z kurczaka, surowa'], ['ryżu', 'Ryż biały, suchy'], ['Ryż basmati', 'Ryż basmati, suchy'], ['mleko 3,2%', 'Mleko 3,2%'], ['twaróg chudy', 'Twaróg chudy'], ['masło', 'Masło'], ['masła orzechowego', 'Masło orzechowe'], ['ziemniaków', 'Ziemniaki'], ['Serek wiejski', 'Serek wiejski'], ['pomidor', 'Pomidor'], ['białko', 'Odżywka białkowa WPC'], ['miodu', 'Miód'], ['ser feta', 'Ser feta'], ['makaron pełnoziarnisty', 'Makaron pełnoziarnisty, suchy']]) assert.equal(best(t), n, t)
  for (const t of ['ser', 'płatki żytnie', 'zupa krem', 'maślanki', 'ciasto marchewkowe']) assert.notEqual(best(t), 'Masło', t)
  assert.equal(best('płatki żytnie'), null); assert.equal(best('zupa krem z dyni'), null)
})
test('miary na gramy', () => { assert.deepEqual(toGrams('Jajko', 2, 'szt'), { grams: 110, sure: true }); assert.deepEqual(toGrams('Oliwa z oliwek', 1, 'lz'), { grams: 10, sure: true }); assert.deepEqual(toGrams('Oliwa z oliwek', 1, 'ly'), { grams: 5, sure: true }); assert.deepEqual(toGrams('Miód', 1, 'lz'), { grams: 25, sure: true }); assert.equal(toGrams('Coś', 2, 'szt').sure, false) })
test('godzina przy nazwie posiłku', () => assert.deepEqual(readDiet('Śniadanie (7:30)\n2 jajka\n\nObiad 13:00:\nryż 80 g\n\nKolacja\nskyr 150 g').map((m) => [m.name, m.at]), [['Śniadanie', '07:30'], ['Obiad', '13:00'], ['Kolacja', undefined]]))
