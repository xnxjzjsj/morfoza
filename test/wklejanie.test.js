// Plan wklejony z arkusza, wiadomości i notatek
import test from 'node:test'
import assert from 'node:assert/strict'
import { closest, readPlan, SURE } from '../src/paste.js'
import { tempoText } from '../src/lib.js'
import { EXERCISES } from '../server/library.js'

const lib = EXERCISES.map(([name], i) => ({ id: i + 1, name })), best = (t) => { const m = closest(t, lib)[0]; return m && m.score >= SURE ? m.x.name : null }
const known = (t) => !!best(t), short = (d) => d.map((x) => [x.name, ...x.items.map((i) => [i.raw, i.sets, i.reps, i.rest, i.rir, i.note].join('|'))])

test('tabela z nagłówkiem', () => assert.deepEqual(short(readPlan('Dzień A\t\t\t\t\nĆwiczenie\tSerie\tPowtórzenia\tPrzerwa\tRIR\tCiężar\tUwagi\nPrzysiad ze sztangą\t4\t6-8\t3 min\t2\t80\tgłęboko\nWyciskanie\t3\t10\t90\t1\t\t\n\t\t\t\t\nDzień B\nMartwy ciąg\t3\t5\t180 s\t\t100 kg\t', known)),
  [['Dzień A', 'Przysiad ze sztangą|4|6-8|180|2|80 kg, głęboko', 'Wyciskanie|3|10|90|1|'], ['Dzień B', 'Martwy ciąg|3|5|180||100 kg']]))
test('tabela bez nagłówka i z numerami', () => assert.deepEqual(short(readPlan('1\tPrzysiad\t4x8\t90 s\n2\tPodciąganie\t3\tmax\n3;Plank;3;60 s;40 s', known)), [['Trening A', 'Przysiad|4|8|90||', 'Podciąganie|3|max|90||', 'Plank|3|8-12|60||40 s']]))
test('wiadomość', () => assert.deepEqual(short(readPlan('Poniedziałek - góra:\n1. Wyciskanie sztangi leżąc 4x6-8, przerwa 2 min, RIR 2\n2) Wiosłowanie sztangą - 4 serie po 10 powtórzeń (60kg)\n- Wznosy bokiem 3 × 15 rpe 8\n\nŚroda\nPrzysiad 5x5 przerwa: 180\nPlank 3x45 s\nWykroki', known)),
  [['Poniedziałek - góra', 'Wyciskanie sztangi leżąc|4|6-8|120|2|', 'Wiosłowanie sztangą|4|10|90||60kg', 'Wznosy bokiem|3|15|90|2|'], ['Środa', 'Przysiad|5|5|180||', 'Plank|3|45 s|90||', 'Wykroki|3|8-12|90||']]))
test('dni tygodnia, śmieci i granice', () => {
  const [a, b] = readPlan('Pt: nogi\nPrzysiad 3x5\nTrening domowy\nPompki 3xmax'); assert.deepEqual([a.dow, b.dow], [[5], undefined])
  assert.deepEqual(readPlan(''), []); assert.deepEqual(readPlan('Cześć!\nTu mój plan'), []); assert.equal(readPlan('X 99x5')[0].items[0].sets, 20); assert.equal(readPlan(Array(60).fill('Przysiad 3x5').join('\n'))[0].items.length, 40)
  assert.equal(readPlan(Array.from({ length: 20 }, (_, i) => `Dzień ${i}\nPrzysiad 3x5`).join('\n')).length, 14)
  const t = Date.now(); readPlan(('1 x '.repeat(5000) + '\n').repeat(3)); readPlan(' '.repeat(5e4) + '3x' + '-'.repeat(5e4)); assert.ok(Date.now() - t < 1500, 'za wolno')
})
test('potoczne nazwy trafiają w bazę, obce nie', () => {
  for (const [t, n] of [['przysiady', 'Przysiad ze sztangą'], ['Ławka płaska', 'Wyciskanie sztangi leżąc'], ['MC', 'Martwy ciąg klasyczny'], ['RDL', 'Martwy ciąg rumuński'], ['Dipy', 'Pompki na poręczach'], ['Ściąganie drążka wyciągu do klatki', 'Ściąganie drążka do klatki'], ['Wyciskanie hantli na ławce skośnej', 'Wyciskanie hantli na skosie'], ['wznosy hantli bokiem', 'Wznosy bokiem'], ['Uginanie nóg w leżeniu', 'Uginanie nóg leżąc'], ['Allahy', 'Brzuszki na wyciągu'], ['hip thrust', 'Hip thrust']]) assert.equal(best(t), n, t)
  for (const t of ['Joga z Magdą', 'Pamiętaj o wodzie', 'Turecki wstań', 'Dół', 'Push', 'Góra A']) assert.equal(best(t), null, t)
})
test('tempo ma własne pole', () => {
  assert.equal(readPlan('Przysiad 4x8, tempo 3-1-1-0, RIR 2')[0].items[0].tempo, '3-1-1-0'); assert.equal(readPlan('Ćwiczenie\tSerie\tPowt\tTempo\nPrzysiad\t4\t8\t31X0')[0].items[0].tempo, '31X0'); assert.equal(readPlan('Przysiad 4x8, tempo wolne')[0].items[0].note, 'tempo wolne')
  assert.equal(tempoText('3-1-1-0'), 'opuszczanie 3 s, pauza na dole 1 s, podnoszenie 1 s'); assert.equal(tempoText('31X0'), 'opuszczanie 3 s, pauza na dole 1 s, podnoszenie dynamicznie'); assert.equal(tempoText('4-0-10-2'), 'opuszczanie 4 s, podnoszenie 10 s, pauza u góry 2 s'); assert.equal(tempoText('wolno'), ''); assert.equal(tempoText(undefined), '')
})
test('superserie i obwody', () => {
  const form = (t) => readPlan(t, known).map((d) => d.items.map((i) => [i.raw, i.sets, i.reps, i.ss ? '+' : '', i.timed ? i.timed.t + i.timed.n : ''].join('|')))
  assert.deepEqual(form('Góra\nA1. Wyciskanie sztangi leżąc 4x8\nA2. Podciąganie 4x6\nB1 Wznosy bokiem 3x15\nB2 Plank 3x40 s\nC Przysiad 3x5\n\nDół\n1a) Przysiad 3x8\n1b) Wykroki 3x10\n2) Plank 3x30 s'),
    [['Wyciskanie sztangi leżąc|4|8|+|', 'Podciąganie|4|6||', 'Wznosy bokiem|3|15|+|', 'Plank|3|40 s||', 'C Przysiad|3|5||'], ['Przysiad|3|8|+|', 'Wykroki|3|10||', 'Plank|3|30 s||']])
  assert.deepEqual(form('Dzień A\nPrzysiad 5x5\nAMRAP 12 min:\n10 Burpees\nPompki 15\n- 200 m bieg\n\nEMOM 10\n\nWznosy bokiem x 12\nPlank 30 s\n\nPodciąganie 3x5'),
    [['Przysiad|5|5||', 'Burpees|1|10|+|amrap12', 'Pompki|1|15|+|', 'bieg|1|200 m||', 'Wznosy bokiem|1|12|+|emom10', 'Plank|1|30 s||', 'Podciąganie|3|5||']])
  assert.deepEqual(form('5 rund na czas\nPrzysiad 10\nPompki 10\n\nObwód, 4 rundy, przerwa 90 s\nWykroki 12\nPlank 40 s\n\nSuperseria\nPrzysiad 3x8\nPompki 3x10'),
    [['Przysiad|1|10|+|time5', 'Pompki|1|10||', 'Wykroki|4|12|+|', 'Plank|4|40 s||', 'Przysiad|3|8|+|', 'Pompki|3|10||']])
  const span = (h) => { const { t, n, on, off } = readPlan(`Dzień A\n${h}\n10 Burpees\nPompki 15`)[0].items[0].timed; return [t, n, on, off].join() }
  for (const [h, want] of [['Tabata', 'work,8,20,10'], ['Interwały 40/20 x 5', 'work,5,40,20'], ['Interwały 40 s / 20 s, 6 rund', 'work,6,40,20'], ['Tabata 3 rundy', 'work,3,20,10']]) assert.equal(span(h), want)
  assert.deepEqual(form('A1\tPrzysiad\t4x8\t90 s\nA2\tPompki\t4x10\t90 s\n12-minutowy trening\nPompki 3xAMRAP')[0], ['Przysiad|4|8|+|', 'Pompki|4|10||']); assert.deepEqual(form('Pompki 3xAMRAP'), [['Pompki|3|AMRAP||']])
  assert.equal(readPlan('A1. Przysiad 4x8\nDzień B\nA2. Pompki 3x5')[0].items[0].ss, undefined); assert.equal(readPlan('Obwód, 4 rundy, przerwa 90 s\nWykroki 12')[0].items[0].rest, 90)
})
