// Dane demonstracyjne: npm run seed (osoby są fikcyjne)
import { openDb } from './db.js'
import { DIETS, PLANS } from './templates.js'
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
const day = (n = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: process.env.TZ_APP || 'Europe/Warsaw' }).format(Date.now() + n * 864e5)
const at = (n, h = 9) => `${day(n)}T${String(h).padStart(2, '0')}:15:00.000Z`
const pass = await hashPassword('demo1234')
const ex = Object.fromEntries(db.all('SELECT id, name FROM exercises').map((e) => [e.name, e.id]))
const ready = (list, name) => withIds(list.find((x) => x[0] === name)[2])
const withIds = (d) => d.days ? { ...d, days: d.days.map((x) => ({ ...x, items: x.items.map((i) => ({ exerciseId: ex[i.name], ...i })) })) } : d
const fbw = ready(PLANS, 'FBW 3× w tygodniu'), beginner = ready(PLANS, 'Start na siłowni'), reduction = { ...ready(DIETS, 'Redukcja 1800 kcal'), supps: [{ name: 'Witamina D3', dose: '2000 IU', when: 'do śniadania' }, { name: 'Kreatyna', dose: '5 g', when: 'o dowolnej porze' }] }

db.tx(() => {
  const t = db.insert('users', { role: 'trainer', name: 'Marta Zielińska', email: TRAINER, pass })
  const doc = (table, name, data, client_id = null) => db.insert(table, { trainer_id: t, client_id, name, data: JSON.stringify(data), active: client_id ? 1 : 0, since: client_id && at(-20).slice(0, 10), updated: at(-20) })
  doc('plans', 'FBW 3× w tygodniu', fbw); doc('plans', 'Start na siłowni', beginner); doc('diets', 'Redukcja 1800 kcal', reduction)

  const people = [
    // imię, e-mail, cel, start (dni temu), waga od → do, ciężar przysiadu, ostatni trening, ostatni raport, odpowiedziano
    ['Anna Kowalczyk', 'klient@demo.pl', 'Redukcja 6 kg i powrót do regularnych treningów', 70, 74.2, 69.1, 40, -1, 0, false],
    ['Tomasz Wrona', 'tomasz@demo.pl', 'Budowa siły, przysiad 140 kg', 98, 84.5, 87.2, 95, -2, -4, true],
    ['Karolina Maj', 'karolina@demo.pl', 'Pierwszy półmaraton bez kontuzji', 56, 61.8, 60.9, 35, -10, -12, true],
    ['Piotr Sadowski', 'piotr@demo.pl', 'Zdrowe plecy i lepsza kondycja', 42, 97.4, 94.6, 50, -3, -1, false],
  ]
  people.forEach(([name, email, goal, ago, from, to, squat, lastW, lastR, replied], k) => {
    const id = db.insert('users', { role: 'client', name, email, pass, goal, trainer_id: t, tag: ['Online', 'Siłownia', 'Online', 'Siłownia'][k], consent: pass && new Date(Date.now() - ago * 864e5).toISOString(), start_date: day(-ago), weekly: 3, goal_kg: [68, 90][k] ?? null, ...(k === 3 && { intake: JSON.stringify({ sex: 'm', born: 1984, cm: 182, level: 'mid', place: 'gym', active: 1.375, days: 3, goal: 'Przestać narzekać na plecy i schudnąć kilka kilo.', health: 'Przepuklina L5/S1, w tej chwili bez bólu.', food: 'Nie jem ryb.', gear: '', more: '', date: day(-ago) }) }), phone: `500 100 20${k}`, health: k === 3 ? 'Przepuklina L5/S1. Bez martwego ciągu z ziemi, zgoda lekarza na trening siłowy.' : '' })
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
      db.insert('workouts', { client_id: id, date: day(lastW - Math.round(i * 2.4)), records: JSON.stringify(i === 0 && k === 0 ? [{ name: 'Martwy ciąg rumuński', w: 60 }] : []), day: d.name, minutes: 52 + (i * 7) % 18, effort: 2 + i % 2,
        items: JSON.stringify(d.items.map((it) => { const w = /Plank|Dead bug|Pompki|Bieżnia/.test(it.name) ? 0 : Math.round(((base[it.name] || squat * .4) * (1 + p * .35)) / 2.5) * 2.5
          return { exerciseId: it.exerciseId, name: it.name, sets: Array.from({ length: it.sets }, (_, s) => ({ w, r: Math.max(1, parseInt(it.reps) + (s < 2 ? 1 : 0)) })) } })) })
    }
    for (const [hn, target, unit] of [['Kroki', 8000, 'kroków'], ['Woda', 2, 'l'], ['Sen', 7.5, 'h']]) {
      const h = db.insert('habits', { client_id: id, name: hn, target, unit })
      for (let i = 1; i < 21; i++) db.insert('habit_logs', { habit_id: h, date: day(-i), value: +(target * (.75 + ((i * 3 + k) % 5) * .1)).toFixed(target < 100 ? 1 : 0) })
    }
    if (k === 0) for (const [text, due, done] of [['Kup wagę kuchenną i zważ posiłki z jednego dnia', day(2), null], ['Zapisz się na badanie krwi: morfologia i ferrytyna', null, null], ['Nagraj przysiad z boku i wyślij na czacie', day(-3), at(-4)]]) db.insert('tasks', { client_id: id, text, due, done, created: at(-6) })
    for (let m = 2; m >= 0; m--) if (m * 30 < ago) db.insert('payments', { trainer_id: t, client_id: id, title: 'Prowadzenie online, miesiąc', amount: 34900 + k * 5000, due: day(-m * 30 - 3 + (m ? 0 : k * 3)), paid: m || k === 1 ? day(-m * 30 - 3) : null })
    db.insert('messages', { client_id: id, from_trainer: 1, text: 'Hej! Plan jest już w aplikacji. Daj znać, jeśli coś będzie niejasne.', sent: at(-6), read: 1 })
    db.insert('messages', { client_id: id, from_trainer: 0, text: ['Czy w piątek mogę zamienić wykroki na suwnicę?', 'Dzięki, wszystko jasne.', 'Przepraszam za ciszę, wracam w poniedziałek.', 'Super, dziękuję!'][k], sent: at(-1, 16 + k % 3), read: k === 0 || k === 2 ? 0 : 1 })
    db.insert('events', { trainer_id: t, client_id: id, title: ['Konsultacja wideo', 'Trening w klubie', 'Konsultacja wideo', 'Trening w klubie'][k], date: day(k), time: ['17:00', '18:30', '12:00', '08:00'][k], minutes: k % 2 ? 60 : 30 })
    if (k === 0) for (const [title, text, url] of [['Jak zacząć', 'Raport wysyłaj w dniu terminu, najlepiej rano.\nWagę zapisuj po przebudzeniu, przed śniadaniem.\nGdy coś boli, przerwij ćwiczenie i napisz na czacie.', ''], ['Zakupy na redukcji', 'Połowa wózka to warzywa i owoce. Do tego chude mięso, ryby, nabiał i produkty zbożowe z pełnego ziarna. Gotową listę zakupów masz w zakładce Dieta.', '']]) { const m = db.insert('materials', { trainer_id: t, title, text, url, updated: at(-20) }); if (title === 'Jak zacząć') db.insert('material_reads', { material_id: m, client_id: id, at: at(-19) }) }
    if (k === 0) db.insert('notes', { client_id: id, text: 'Pracuje zmianowo, treningi najlepiej planować na rano.', created: at(-30) })
  })
  // Tomasz ma pakiet, z którego coś już wykorzystał
  const tom = db.get("SELECT id FROM users WHERE trainer_id = ? AND name LIKE 'Tomasz%'", t)
  if (tom) { db.insert('packs', { trainer_id: t, client_id: tom.id, total: 10, start: day(-28), until: day(60) }); for (const n of [-21, -14, -7]) db.insert('events', { trainer_id: t, client_id: tom.id, title: 'Trening w klubie', date: day(n), time: '18:30', minutes: 60 }) }
  // Wyzwanie z trzema osobami; Anna jeszcze nie dołączyła, żeby było co pokazać
  const ch = db.insert('challenges', { trainer_id: t, name: 'Aktywny miesiąc', about: 'Liczy się każdy zapisany trening.', kind: 'workouts', unit: '', goal: 30, tag: '', start: day(-20), end: day(7) })
  for (const [i, u] of db.all("SELECT id, name FROM users WHERE trainer_id = ? AND name NOT LIKE 'Anna%' ORDER BY id", t).entries()) db.insert('challenge_members', { challenge_id: ch, client_id: u.id, nick: [u.name.split(' ')[0], 'Żelazna Ola', 'Piotrek'][i] || u.name.split(' ')[0], joined: at(-19) })
  db.insert('users', { role: 'client', name: 'Ewa Lis', goal: 'Powrót do formy po przerwie', trainer_id: t, start_date: day(), invite: inviteCode(), invite_until: Date.now() + INVITE_MS })
})
console.log('Gotowe. Hasło do obu kont: demo1234\n  trener:       trener@demo.pl\n  podopieczny:  klient@demo.pl')
