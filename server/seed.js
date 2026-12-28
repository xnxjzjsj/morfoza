// Dane demonstracyjne: npm run seed (osoby są fikcyjne)
import { openDb } from './db.js'
import { hashPassword, inviteCode, INVITE_MS } from './auth.js'

if ((process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1') && process.env.ALLOW_DEMO !== '1') {
  console.error('Konta demo mają publicznie znane hasło, więc na serwerze produkcyjnym ich nie tworzę. Na serwerze testowym ustaw ALLOW_DEMO=1.')
  process.exit(1)
}
const db = openDb(process.env.DB_PATH || 'data/morfoza.db')
const TRAINER = 'trener@demo.pl'
if (db.get('SELECT 1 FROM users WHERE email = ?', TRAINER)) {
  console.log('Dane demo już istnieją.')
  process.exit(0)
}
const day = (n = 0) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const at = (n, h = 9) => `${day(n)}T${String(h).padStart(2, '0')}:15:00.000Z`
const pass = await hashPassword('demo1234')
const ex = Object.fromEntries(db.all('SELECT id, name FROM exercises').map((e) => [e.name, e.id]))
const pr = Object.fromEntries(db.all('SELECT * FROM products').map((p) => [p.name, p]))
const item = (name, sets, reps, rest = 90, rir = '2', note = '') => ({ exerciseId: ex[name], name, sets, reps, rir, rest, note })
const food = (name, grams) => { const { kcal, p, f, c } = pr[name]; return { name, grams, kcal, p, f, c } }

const fbw = { note: 'Zanim dołożysz ciężar, zrób górny zakres powtórzeń we wszystkich seriach.', days: [
  { name: 'Trening A', items: [item('Przysiad ze sztangą', 4, '6-8', 150, '2', 'Pierwsze dwie serie traktuj technicznie.'), item('Wyciskanie sztangi leżąc', 4, '6-8', 150), item('Wiosłowanie hantlem', 3, '10-12'), item('Wznosy bokiem', 3, '12-15', 60, '1'), item('Plank', 3, '45', 60, '')] },
  { name: 'Trening B', items: [item('Martwy ciąg rumuński', 4, '8-10', 120), item('Ściąganie drążka do klatki', 4, '8-10'), item('Wyciskanie hantli siedząc', 3, '8-10'), item('Uginanie nóg leżąc', 3, '10-12', 75), item('Face pull', 3, '15', 60)] },
  { name: 'Trening C', items: [item('Hip thrust', 4, '8-10', 120), item('Przysiad bułgarski', 3, '10', 90), item('Wyciskanie hantli na skosie', 3, '8-10'), item('Wiosłowanie na wyciągu siedząc', 3, '10-12'), item('Dead bug', 3, '10', 45, '')] },
] }
const beginner = { note: '', days: [
  { name: 'Całe ciało 1', items: [item('Przysiad goblet', 3, '10-12'), item('Pompki', 3, '8-12'), item('Wiosłowanie na wyciągu siedząc', 3, '12'), item('Dead bug', 3, '10', 45)] },
  { name: 'Całe ciało 2', items: [item('Hip thrust', 3, '12'), item('Ściąganie drążka do klatki', 3, '12'), item('Wykrok chodzony', 3, '10'), item('Bieżnia, marsz pod górę', 1, '15', 0, '')] },
] }
const reduction = { note: 'Warzywa możesz zamieniać dowolnie. Woda: minimum 2 litry dziennie.', target: { kcal: 1800, p: 130, f: 60, c: 185 }, meals: [
  { name: 'Śniadanie', recipe: 'Płatki ugotuj na wodzie, wymieszaj ze skyrem, dodaj borówki i masło orzechowe.', items: [food('Płatki owsiane', 60), food('Skyr naturalny', 200), food('Borówki', 100), food('Masło orzechowe', 15)] },
  { name: 'Obiad', recipe: 'Kurczaka usmaż na oliwie, podaj z ryżem i warzywami.', items: [food('Pierś z kurczaka, surowa', 180), food('Ryż basmati, suchy', 70), food('Mieszanka warzyw mrożonych', 250), food('Oliwa z oliwek', 10)] },
  { name: 'Podwieczorek', recipe: '', items: [food('Banan', 120), food('Migdały', 20)] },
  { name: 'Kolacja', recipe: 'Kanapki z twarogiem i warzywami.', items: [food('Chleb żytni razowy', 100), food('Twaróg półtłusty', 125), food('Pomidor', 150), food('Awokado', 50)] },
] }

db.tx(() => {
  const t = db.insert('users', { role: 'trainer', name: 'Marta Zielińska', email: TRAINER, pass })
  const doc = (table, name, data, client_id = null) => db.insert(table, { trainer_id: t, client_id, name, data: JSON.stringify(data), active: client_id ? 1 : 0, updated: at(-20) })
  doc('plans', 'FBW 3× w tygodniu', fbw); doc('plans', 'Start na siłowni', beginner); doc('diets', 'Redukcja 1800 kcal', reduction)

  const people = [
    // imię, e-mail, cel, start (dni temu), waga od → do, ciężar przysiadu, ostatni trening, ostatni raport, odpowiedziano
    ['Anna Kowalczyk', 'klient@demo.pl', 'Redukcja 6 kg i powrót do regularnych treningów', 70, 74.2, 69.1, 40, -1, 0, false],
    ['Tomasz Wrona', 'tomasz@demo.pl', 'Budowa siły, przysiad 140 kg', 98, 84.5, 87.2, 95, -2, -4, true],
    ['Karolina Maj', 'karolina@demo.pl', 'Pierwszy półmaraton bez kontuzji', 56, 61.8, 60.9, 35, -10, -12, true],
    ['Piotr Sadowski', 'piotr@demo.pl', 'Zdrowe plecy i lepsza kondycja', 42, 97.4, 94.6, 50, -3, -1, false],
  ]
  people.forEach(([name, email, goal, ago, from, to, squat, lastW, lastR, replied], k) => {
    const id = db.insert('users', { role: 'client', name, email, pass, goal, trainer_id: t, consent: pass && new Date(Date.now() - ago * 864e5).toISOString(), start_date: day(-ago), phone: `500 100 20${k}`, health: k === 3 ? 'Przepuklina L5/S1. Bez martwego ciągu z ziemi, zgoda lekarza na trening siłowy.' : '' })
    const data = k === 2 ? beginner : fbw
    doc('plans', k === 2 ? 'Start na siłowni' : 'FBW 3× w tygodniu', data, id)
    if (k !== 1) doc('diets', 'Redukcja 1800 kcal', reduction, id)
    const n = Math.floor((ago + lastR) / 7)
    for (let i = n; i >= 0; i--) {
      const p = 1 - i / n, wob = ((i * 7) % 5 - 2) / 10
      const done = i > 0 || replied
      db.insert('reports', { client_id: id, date: day(lastR - i * 7),
        data: JSON.stringify({ weight: +(from + (to - from) * p + (i && i < n ? wob : 0)).toFixed(1), waist: +(78 + k * 5 - 5 * p).toFixed(1), hips: +(99 + k * 2 - 3 * p).toFixed(1), chest: 92 + k * 4, arm: +(29 + k * 2 + p).toFixed(1), thigh: +(58 - p).toFixed(1), sleep: 3 + (i % 2), energy: 3 + ((i + 1) % 3 > 0), stress: 2 + (i % 3), diet: 4, training: 5 - (i % 2) }),
        note: i === 0 ? ['Dobry tydzień! W piątek ciągnęło mnie w lewym biodrze przy wykrokach, poza tym wszystko zrobione. Wieczorami bywam głodna.', 'Siła rośnie, apetyt też.', 'Dużo pracy, wypadły dwa treningi.', 'Plecy spokojne, pierwszy raz od miesięcy.'][k] : 'Bez uwag, plan zrealizowany.',
        reply: done ? 'Świetna robota. Trzymamy plan, w tym tygodniu pilnuj snu.' : null, replied: done ? at(lastR - i * 7, 18) : null })
    }
    const total = Math.floor((ago + lastW) / 2.4)
    for (let i = total; i >= 0; i--) {
      const d = data.days[(total - i) % data.days.length], p = 1 - i / total
      const base = { 'Przysiad ze sztangą': squat, 'Wyciskanie sztangi leżąc': squat * .7, 'Martwy ciąg rumuński': squat * 1.1, 'Hip thrust': squat * 1.3 }
      db.insert('workouts', { client_id: id, date: day(lastW - Math.round(i * 2.4)), day: d.name, minutes: 52 + (i * 7) % 18,
        items: JSON.stringify(d.items.map((it) => { const w = /Plank|Dead bug|Pompki|Bieżnia/.test(it.name) ? 0 : Math.round(((base[it.name] || squat * .4) * (1 + p * .35)) / 2.5) * 2.5
          return { exerciseId: it.exerciseId, name: it.name, sets: Array.from({ length: it.sets }, (_, s) => ({ w, r: Math.max(1, parseInt(it.reps) + (s < 2 ? 1 : 0)) })) } })) })
    }
    for (const [hn, target, unit] of [['Kroki', 8000, 'kroków'], ['Woda', 2, 'l'], ['Sen', 7.5, 'h']]) {
      const h = db.insert('habits', { client_id: id, name: hn, target, unit })
      for (let i = 1; i < 21; i++) db.insert('habit_logs', { habit_id: h, date: day(-i), value: +(target * (.75 + ((i * 3 + k) % 5) * .1)).toFixed(target < 100 ? 1 : 0) })
    }
    for (let m = 2; m >= 0; m--) if (m * 30 < ago) db.insert('payments', { trainer_id: t, client_id: id, title: 'Prowadzenie online, miesiąc', amount: 34900 + k * 5000, due: day(-m * 30 - 3 + (m ? 0 : k * 3)), paid: m || k === 1 ? day(-m * 30 - 3) : null })
    db.insert('messages', { client_id: id, from_trainer: 1, text: 'Hej! Plan jest już w aplikacji. Daj znać, jeśli coś będzie niejasne.', sent: at(-6), read: 1 })
    db.insert('messages', { client_id: id, from_trainer: 0, text: ['Czy w piątek mogę zamienić wykroki na suwnicę?', 'Dzięki, wszystko jasne.', 'Przepraszam za ciszę, wracam w poniedziałek.', 'Super, dziękuję!'][k], sent: at(-1, 16 + k % 3), read: k === 0 || k === 2 ? 0 : 1 })
    db.insert('events', { trainer_id: t, client_id: id, title: ['Konsultacja wideo', 'Trening w klubie', 'Konsultacja wideo', 'Trening w klubie'][k], date: day(k), time: ['17:00', '18:30', '12:00', '08:00'][k], minutes: k % 2 ? 60 : 30 })
    if (k === 0) db.insert('notes', { client_id: id, text: 'Pracuje zmianowo, treningi najlepiej planować na rano.', created: at(-30) })
  })
  db.insert('users', { role: 'client', name: 'Ewa Lis', goal: 'Powrót do formy po przerwie', trainer_id: t, start_date: day(), invite: inviteCode(), invite_until: Date.now() + INVITE_MS })
})
console.log('Gotowe. Hasło do obu kont: demo1234\n  trener:       trener@demo.pl\n  podopieczny:  klient@demo.pl')
