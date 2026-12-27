import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import * as v from './validate.js'
import { HttpError } from './validate.js'
import { hashPassword, checkPassword, inviteCode, startSession, endSession, currentUser, limiter } from './auth.js'

const day = (offset = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: process.env.TZ_APP || 'Europe/Warsaw' }).format(Date.now() + offset * 864e5)
const now = () => new Date().toISOString()
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const missing = () => { throw new HttpError(404, 'Nie znaleziono.') }
const parse = (row, key = 'data') => row && ({ ...row, [key]: JSON.parse(row[key]) })
const idOf = (x) => /^\d{1,15}$/.test(String(x)) ? Number(x) : missing()

export function createApp(db, { authLimit = 30 } = {}) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    })
    next()
  })

  const api = express.Router()
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    // Wymóg JSON razem z SameSite=Lax blokuje żądania z obcych stron (CSRF).
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) throw new HttpError(415, 'Wymagany format JSON.')
    next()
  })
  api.use(express.json({ limit: '9mb' }))
  api.use((req, res, next) => { req.body ??= {}; next() })

  // --- konto ---
  const slow = limiter(authLimit, 10 * 60e3)
  const me = (u) => ({
    id: u.id, role: u.role, name: u.name, email: u.email,
    trainer: u.trainer_id ? db.get('SELECT name FROM users WHERE id = ?', u.trainer_id).name : undefined,
  })
  const freeEmail = (mail, exceptId = 0) => {
    if (db.get('SELECT 1 FROM users WHERE email = ? AND id <> ?', mail, exceptId)) throw new HttpError(409, 'Konto z tym adresem e-mail już istnieje.')
    return mail
  }
  const byInvite = (code) => db.get(
    "SELECT u.*, t.name AS trainer FROM users u JOIN users t ON t.id = u.trainer_id WHERE u.invite = ? AND u.archived = 0",
    String(code || '').trim().toUpperCase()) || (() => { throw new HttpError(404, 'To zaproszenie jest nieważne. Poproś trenera o nowy link.') })()

  api.post('/register', slow, async (req, res) => {
    const name = v.text(req.body.name, 'imię i nazwisko', { max: 80 })
    const mail = freeEmail(v.email(req.body.email))
    const pass = await hashPassword(v.password(req.body.password))
    const id = db.insert('users', { role: 'trainer', name, email: freeEmail(mail), pass })
    startSession(db, res, id)
    res.status(201).json(me(db.get('SELECT * FROM users WHERE id = ?', id)))
  })
  api.get('/invite/:code', slow, (req, res) => {
    const u = byInvite(req.params.code)
    res.json({ name: u.name, email: u.email, trainer: u.trainer })
  })
  api.post('/join', slow, async (req, res) => {
    byInvite(req.body.code)
    const mail = v.email(req.body.email)
    const pass = await hashPassword(v.password(req.body.password))
    const u = byInvite(req.body.code) // ponownie: kod mógł zostać użyty w trakcie liczenia skrótu
    db.tx(() => {
      db.run('UPDATE users SET email = ?, pass = ?, invite = NULL WHERE id = ?', freeEmail(mail, u.id), pass, u.id)
      db.run('DELETE FROM sessions WHERE user_id = ?', u.id)
    })
    startSession(db, res, u.id)
    res.json(me({ ...u, email: mail }))
  })
  api.post('/login', slow, async (req, res) => {
    const u = db.get('SELECT * FROM users WHERE email = ?', String(req.body.email || '').trim().toLowerCase())
    const ok = await checkPassword(String(req.body.password || '').slice(0, 200), u?.pass)
    if (!ok || u.archived) throw new HttpError(401, 'Nieprawidłowy e-mail lub hasło.')
    startSession(db, res, u.id)
    res.json(me(u))
  })
  api.post('/logout', (req, res) => { endSession(db, req, res); res.json({}) })

  api.use((req, res, next) => {
    req.user = currentUser(db, req)
    if (!req.user) throw new HttpError(401, 'Zaloguj się.')
    next()
  })
  api.get('/me', (req, res) => res.json(me(req.user)))
  api.patch('/me', slow, async (req, res) => {
    const u = req.user
    const name = v.text(req.body.name, 'imię i nazwisko', { max: 80 })
    let pass = u.pass
    if (req.body.newPassword) {
      if (!await checkPassword(String(req.body.password || '').slice(0, 200), u.pass)) v.bad('Obecne hasło jest nieprawidłowe.')
      pass = await hashPassword(v.password(req.body.newPassword))
    }
    db.run('UPDATE users SET name = ?, pass = ? WHERE id = ?', name, pass, u.id)
    if (pass !== u.pass) { db.run('DELETE FROM sessions WHERE user_id = ?', u.id); startSession(db, res, u.id) }
    res.json(me({ ...u, name }))
  })

  // --- wspólne dla obu ról ---
  const clientOf = (req, id) => (req.user.role === 'trainer'
    ? db.get("SELECT * FROM users WHERE id = ? AND trainer_id = ?", idOf(id), req.user.id)
    : Number(id) === req.user.id && req.user) || missing()
  const trainerId = (req) => req.user.role === 'trainer' ? req.user.id : req.user.trainer_id

  api.get('/exercises', (req, res) => res.json(db.all(
    'SELECT id, name, muscle, equipment, tip, video, trainer_id IS NOT NULL AS own FROM exercises WHERE trainer_id IS NULL OR trainer_id = ? ORDER BY name COLLATE NOCASE', trainerId(req))))
  api.get('/photos/:id', (req, res) => {
    const p = db.get('SELECT p.jpeg, r.client_id FROM photos p JOIN reports r ON r.id = p.report_id WHERE p.id = ?', idOf(req.params.id)) || missing()
    clientOf(req, p.client_id)
    res.type('jpeg').send(Buffer.from(p.jpeg))
  })
  api.get('/messages/:client', (req, res) => {
    const c = clientOf(req, req.params.client)
    const mine = req.user.role === 'trainer' ? 1 : 0
    db.run('UPDATE messages SET read = 1 WHERE client_id = ? AND from_trainer = ? AND read = 0', c.id, 1 - mine)
    res.json(db.all('SELECT * FROM (SELECT id, text, sent, read, from_trainer = ? AS mine FROM messages WHERE client_id = ? ORDER BY id DESC LIMIT 200) ORDER BY id', mine, c.id))
  })
  api.post('/messages/:client', (req, res) => {
    const c = clientOf(req, req.params.client)
    const id = db.insert('messages', { client_id: c.id, from_trainer: req.user.role === 'trainer' ? 1 : 0, text: v.text(req.body.text, 'wiadomość', { max: 4000 }), sent: now() })
    res.status(201).json({ id })
  })
  api.get('/unread', (req, res) => res.json(req.user.role === 'trainer'
    ? db.get('SELECT COUNT(*) AS n FROM messages m JOIN users u ON u.id = m.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND m.from_trainer = 0 AND m.read = 0', req.user.id)
    : db.get('SELECT COUNT(*) AS n FROM messages WHERE client_id = ? AND from_trainer = 1 AND read = 0', req.user.id)))

  const reportsOf = (id) => {
    const ph = db.all('SELECT p.id, p.side, p.report_id FROM photos p JOIN reports r ON r.id = p.report_id WHERE r.client_id = ?', id)
    return db.all('SELECT * FROM reports WHERE client_id = ? ORDER BY date DESC, id DESC', id)
      .map((r) => ({ ...parse(r), photos: ph.filter((p) => p.report_id === r.id) }))
  }
  const workoutsOf = (id) => db.all('SELECT * FROM workouts WHERE client_id = ? ORDER BY date DESC, id DESC LIMIT 200', id).map((w) => parse(w, 'items'))
  const habitsOf = (id) => {
    const logs = db.all('SELECT l.* FROM habit_logs l JOIN habits h ON h.id = l.habit_id WHERE h.client_id = ? AND l.date >= ?', id, day(-30))
    return db.all('SELECT id, name, target, unit FROM habits WHERE client_id = ? ORDER BY id', id)
      .map((h) => ({ ...h, logs: Object.fromEntries(logs.filter((l) => l.habit_id === h.id).map((l) => [l.date, l.value])) }))
  }
  const lastReport = '(SELECT MAX(date) FROM reports r WHERE r.client_id = u.id)'
  const nextReport = (u, last) => addDays(last || u.start_date, last ? u.report_every : 0)

  // --- podopieczny ---
  const my = express.Router()
  api.use('/my', (req, res, next) => { if (req.user.role !== 'client') throw new HttpError(403, 'Brak dostępu.'); next() }, my)

  my.get('/home', (req, res) => {
    const u = req.user
    const active = (t) => parse(db.get(`SELECT id, name, data, updated FROM ${t} WHERE client_id = ? AND active = 1`, u.id)) || null
    const reports = reportsOf(u.id)
    res.json({
      plan: active('plans'), diet: active('diets'), habits: habitsOf(u.id), workouts: workoutsOf(u.id), reports,
      nextReport: nextReport(u, reports[0]?.date),
      events: db.all('SELECT id, title, date, time, minutes FROM events WHERE client_id = ? AND date >= ? ORDER BY date, time LIMIT 5', u.id, day()),
      payments: db.all('SELECT id, title, amount, due, paid FROM payments WHERE client_id = ? ORDER BY due DESC LIMIT 24', u.id),
    })
  })
  my.post('/workouts', (req, res) => {
    const items = v.workoutItems(req.body.items)
    if (!items.length) v.bad('Zaznacz co najmniej jedną wykonaną serię.')
    res.status(201).json({ id: db.insert('workouts', {
      client_id: req.user.id, date: v.date(req.body.date), day: v.text(req.body.day, 'dzień'), items: JSON.stringify(items),
      minutes: v.num(req.body.minutes, 'czas', { max: 1440, optional: true, int: true }), note: v.text(req.body.note, 'notatka', { max: 2000, optional: true }) }) })
  })
  my.post('/reports', (req, res) => {
    const data = v.reportData(req.body.data)
    const pics = v.photos(req.body.photos)
    const row = { client_id: req.user.id, date: v.date(req.body.date), data: JSON.stringify(data), note: v.text(req.body.note, 'notatka', { max: 4000, optional: true }) }
    const id = db.tx(() => {
      const rid = db.insert('reports', row)
      for (const [side, jpeg] of pics) db.insert('photos', { report_id: rid, side, jpeg })
      return rid
    })
    res.status(201).json({ id })
  })
  my.put('/habits/:id', (req, res) => {
    const h = db.get('SELECT id FROM habits WHERE id = ? AND client_id = ?', idOf(req.params.id), req.user.id) || missing()
    db.run('INSERT INTO habit_logs VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value', h.id, v.date(req.body.date), v.num(req.body.value, 'wartość'))
    res.json({})
  })

  // --- trener ---
  api.use((req, res, next) => { if (req.user.role !== 'trainer') throw new HttpError(403, 'Brak dostępu.'); next() })

  api.get('/dashboard', (req, res) => {
    const t = req.user.id, today = day()
    const alerts = []
    const add = (kind, c, detail, tab) => alerts.push({ kind, clientId: c.id, name: c.name, detail, tab })
    const clients = db.all(`SELECT u.id, u.name, u.start_date, u.report_every, u.pass IS NOT NULL AS joined, ${lastReport} AS last,
      (SELECT MAX(date) FROM workouts w WHERE w.client_id = u.id) AS workout,
      (SELECT COUNT(*) FROM reports r WHERE r.client_id = u.id AND r.replied IS NULL) AS waiting,
      EXISTS(SELECT 1 FROM plans p WHERE p.client_id = u.id AND p.active = 1) AS plan
      FROM users u WHERE u.trainer_id = ? AND u.archived = 0 ORDER BY u.name COLLATE NOCASE`, t)
    for (const c of clients) if (c.waiting) add('report', c, c.last, 'raporty')
    for (const p of db.all('SELECT p.*, u.name FROM payments p JOIN users u ON u.id = p.client_id WHERE p.trainer_id = ? AND p.paid IS NULL AND p.due < ? ORDER BY p.due', t, today))
      add('payment', { id: p.client_id, name: p.name }, p.due, 'platnosci')
    for (const c of clients) {
      if (!c.joined) { add('invite', c, null, ''); continue }
      if (!c.plan) add('plan', c, null, 'trening')
      const due = nextReport(c, c.last)
      if (due < today && !c.waiting) add('late', c, due, 'raporty')
      if (c.plan && (c.workout || c.start_date) < day(-7)) add('idle', c, c.workout, 'trening')
    }
    // 12 kolejnych okien 7-dniowych (ostatnie kończy się dziś) i 12 miesięcy
    const weekly = (table) => {
      const n = Array(12).fill(0)
      for (const r of db.all(`SELECT x.date FROM ${table} x JOIN users u ON u.id = x.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND x.date > ? AND x.date <= ?`, t, addDays(today, -84), today))
        n[11 - Math.floor((Date.parse(today) - Date.parse(r.date)) / (7 * 864e5))]++
      return n.map((value, i) => ({ date: addDays(today, (i - 11) * 7), value }))
    }
    const paid = Object.fromEntries(db.all('SELECT substr(paid, 1, 7) AS m, SUM(amount) AS n FROM payments WHERE trainer_id = ? AND paid IS NOT NULL GROUP BY m', t).map((r) => [r.m, r.n]))
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(today.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + i - 11); return d.toISOString().slice(0, 10) })
    const weights = db.all("SELECT r.client_id, r.date, json_extract(r.data, '$.weight') AS value FROM reports r JOIN users u ON u.id = r.client_id WHERE u.trainer_id = ? AND r.date > ? ORDER BY r.date, r.id", t, addDays(today, -180))
    res.json({
      today, alerts, clients: clients.length,
      series: { workouts: weekly('workouts'), reports: weekly('reports'), income: months.map((date) => ({ date, value: (paid[date.slice(0, 7)] || 0) / 100 })) },
      people: clients.map((c) => ({ id: c.id, name: c.name, workout: c.workout, weight: weights.filter((w) => w.client_id === c.id).slice(-12).map(({ date, value }) => ({ date, value })) })),
      events: db.all('SELECT e.*, u.name AS client FROM events e LEFT JOIN users u ON u.id = e.client_id WHERE e.trainer_id = ? AND e.date BETWEEN ? AND ? ORDER BY e.date, e.time', t, today, day(6)),
    })
  })

  const clientFields = (b) => ({
    name: v.text(b.name, 'imię i nazwisko', { max: 80 }), phone: v.text(b.phone, 'telefon', { max: 40, optional: true }),
    goal: v.text(b.goal, 'cel', { max: 500, optional: true }), health: v.text(b.health, 'zdrowie i ograniczenia', { max: 2000, optional: true }),
    report_every: v.num(b.report_every ?? 7, 'co ile dni raport', { min: 1, max: 90, int: true }), start_date: v.date(b.start_date || day(), 'data startu'),
  })
  api.get('/clients', (req, res) => res.json(db.all(`SELECT u.id, u.name, u.email, u.goal, u.archived, u.pass IS NOT NULL AS joined, ${lastReport} AS last_report,
    (SELECT MAX(date) FROM workouts w WHERE w.client_id = u.id) AS last_workout,
    (SELECT name FROM plans p WHERE p.client_id = u.id AND p.active = 1) AS plan,
    (SELECT COUNT(*) FROM messages m WHERE m.client_id = u.id AND m.from_trainer = 0 AND m.read = 0) AS unread,
    (SELECT text FROM messages m WHERE m.client_id = u.id ORDER BY id DESC LIMIT 1) AS last_message,
    (SELECT MAX(id) FROM messages m WHERE m.client_id = u.id) AS last_message_id
    FROM users u WHERE u.trainer_id = ? ORDER BY u.name COLLATE NOCASE`, req.user.id)))
  api.post('/clients', (req, res) => {
    const f = clientFields(req.body)
    const mail = req.body.email ? freeEmail(v.email(req.body.email)) : null
    res.status(201).json({ id: db.insert('users', { ...f, email: mail, role: 'client', trainer_id: req.user.id, invite: inviteCode() }) })
  })
  api.get('/clients/:id', (req, res) => {
    const { pass, trainer_id, role, ...c } = clientOf(req, req.params.id)
    const docs = (t) => db.all(`SELECT id, name, active, updated FROM ${t} WHERE client_id = ? ORDER BY active DESC, updated DESC`, c.id)
    const reports = reportsOf(c.id)
    res.json({
      ...c, joined: !!pass, plans: docs('plans'), diets: docs('diets'), reports, workouts: workoutsOf(c.id), habits: habitsOf(c.id),
      nextReport: nextReport(c, reports[0]?.date),
      notes: db.all('SELECT id, text, created FROM notes WHERE client_id = ? ORDER BY id DESC', c.id),
      payments: db.all('SELECT * FROM payments WHERE client_id = ? ORDER BY due DESC', c.id),
    })
  })
  api.patch('/clients/:id', (req, res) => {
    const c = clientOf(req, req.params.id)
    const f = clientFields({ ...c, ...req.body })
    const archived = 'archived' in req.body ? (req.body.archived ? 1 : 0) : c.archived
    db.run('UPDATE users SET name=?, phone=?, goal=?, health=?, report_every=?, start_date=?, archived=? WHERE id=?', ...Object.values(f), archived, c.id)
    res.json({})
  })
  api.delete('/clients/:id', (req, res) => { db.run('DELETE FROM users WHERE id = ?', clientOf(req, req.params.id).id); res.json({}) })
  // Nowy link służy też do odzyskania dostępu: podopieczny ustawia nim nowe hasło.
  api.post('/clients/:id/invite', (req, res) => {
    const invite = inviteCode()
    db.run('UPDATE users SET invite = ? WHERE id = ?', invite, clientOf(req, req.params.id).id)
    res.json({ invite })
  })
  api.post('/clients/:id/notes', (req, res) => {
    const c = clientOf(req, req.params.id)
    res.status(201).json({ id: db.insert('notes', { client_id: c.id, text: v.text(req.body.text, 'notatka', { max: 4000 }), created: now() }) })
  })
  api.post('/clients/:id/habits', (req, res) => {
    const c = clientOf(req, req.params.id)
    res.status(201).json({ id: db.insert('habits', { client_id: c.id, name: v.text(req.body.name, 'nawyk', { max: 80 }), target: v.num(req.body.target, 'cel', { min: 0.01 }), unit: v.text(req.body.unit, 'jednostka', { max: 20, optional: true }) }) })
  })
  for (const t of ['notes', 'habits']) api.delete(`/${t}/:id`, (req, res) => {
    const r = db.run(`DELETE FROM ${t} WHERE id = ? AND client_id IN (SELECT id FROM users WHERE trainer_id = ?)`, idOf(req.params.id), req.user.id)
    if (!r.changes) missing()
    res.json({})
  })
  api.put('/reports/:id/reply', (req, res) => {
    const r = db.get('SELECT id, client_id FROM reports WHERE id = ?', idOf(req.params.id)) || missing()
    clientOf(req, r.client_id)
    db.run('UPDATE reports SET reply = ?, replied = ? WHERE id = ?', v.text(req.body.reply, 'odpowiedź', { max: 4000 }), now(), r.id)
    res.json({})
  })

  // Usuwanie rekordów, których właścicielem jest trener
  const removable = (t) => api.delete(`/${t}/:id`, (req, res) => {
    if (!db.run(`DELETE FROM ${t} WHERE id = ? AND trainer_id = ?`, idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  ;['exercises', 'products', 'plans', 'diets', 'events', 'payments'].forEach(removable)

  api.post('/exercises', (req, res) => {
    const b = req.body
    res.status(201).json({ id: db.insert('exercises', { trainer_id: req.user.id, name: v.text(b.name, 'nazwa', { max: 120 }), muscle: v.text(b.muscle, 'partia', { max: 40 }),
      equipment: v.text(b.equipment, 'sprzęt', { max: 60, optional: true }), tip: v.text(b.tip, 'wskazówka', { max: 1000, optional: true }), video: v.url(b.video) }) })
  })
  api.get('/products', (req, res) => res.json(db.all('SELECT id, name, kcal, p, f, c, trainer_id IS NOT NULL AS own FROM products WHERE trainer_id IS NULL OR trainer_id = ? ORDER BY name COLLATE NOCASE', req.user.id)))
  api.post('/products', (req, res) => {
    const g = (k, l, max = 100) => v.num(req.body[k], l, { max })
    res.status(201).json({ id: db.insert('products', { trainer_id: req.user.id, name: v.text(req.body.name, 'nazwa', { max: 120 }), kcal: g('kcal', 'kcal', 900), p: g('p', 'białko'), f: g('f', 'tłuszcz'), c: g('c', 'węglowodany') }) })
  })

  // Plany i diety mają ten sam cykl życia: szablon → kopia u podopiecznego → aktywacja
  for (const [t, clean] of [['plans', v.planData], ['diets', v.dietData]]) {
    const own = (req, id) => parse(db.get(`SELECT d.*, u.name AS client FROM ${t} d LEFT JOIN users u ON u.id = d.client_id WHERE d.id = ? AND d.trainer_id = ?`, idOf(id), req.user.id)) || missing()
    const activate = (id, clientId) => db.run(`UPDATE ${t} SET active = (id = ?) WHERE client_id = ?`, id, clientId)
    const create = (req, name, data, clientId) => db.tx(() => {
      const id = db.insert(t, { trainer_id: req.user.id, client_id: clientId, name, data: JSON.stringify(data), updated: now() })
      if (clientId) activate(id, clientId)
      return id
    })
    api.get(`/${t}`, (req, res) => res.json(db.all(`SELECT * FROM ${t} WHERE trainer_id = ? AND client_id IS NULL ORDER BY name COLLATE NOCASE`, req.user.id).map((r) => parse(r))))
    api.get(`/${t}/:id`, (req, res) => res.json(own(req, req.params.id)))
    api.post(`/${t}`, (req, res) => {
      const clientId = req.body.clientId ? clientOf(req, req.body.clientId).id : null
      res.status(201).json({ id: create(req, v.text(req.body.name, 'nazwa', { max: 120 }), clean(req.body.data), clientId) })
    })
    api.put(`/${t}/:id`, (req, res) => {
      const d = own(req, req.params.id)
      db.run(`UPDATE ${t} SET name = ?, data = ?, updated = ? WHERE id = ?`, v.text(req.body.name, 'nazwa', { max: 120 }), JSON.stringify(clean(req.body.data)), now(), d.id)
      res.json({})
    })
    // clientId null zapisuje kopię jako szablon
    api.post(`/${t}/:id/copy`, (req, res) => {
      const d = own(req, req.params.id)
      const clientId = req.body.clientId ? clientOf(req, req.body.clientId).id : null
      res.status(201).json({ id: create(req, d.name, d.data, clientId) })
    })
    api.post(`/${t}/:id/activate`, (req, res) => {
      const d = own(req, req.params.id)
      if (!d.client_id) v.bad('Szablon trzeba najpierw przypisać podopiecznemu.')
      activate(d.id, d.client_id)
      res.json({})
    })
  }

  api.get('/events', (req, res) => res.json(db.all('SELECT e.*, u.name AS client FROM events e LEFT JOIN users u ON u.id = e.client_id WHERE e.trainer_id = ? AND e.date BETWEEN ? AND ? ORDER BY e.date, e.time',
    req.user.id, v.date(req.query.from), v.date(req.query.to))))
  api.post('/events', (req, res) => {
    const b = req.body
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) v.bad('Podaj godzinę.')
    const row = { trainer_id: req.user.id, client_id: b.clientId ? clientOf(req, b.clientId).id : null, title: v.text(b.title, 'tytuł', { max: 120 }), time: b.time, minutes: v.num(b.minutes, 'czas trwania', { min: 5, max: 1440, int: true }) }
    const start = v.date(b.date), weeks = v.num(b.weeks ?? 1, 'liczba tygodni', { min: 1, max: 26, int: true })
    db.tx(() => { for (let i = 0; i < weeks; i++) db.insert('events', { ...row, date: addDays(start, i * 7) }) })
    res.status(201).json({})
  })
  api.get('/payments', (req, res) => res.json(db.all('SELECT p.*, u.name AS client FROM payments p JOIN users u ON u.id = p.client_id WHERE p.trainer_id = ? ORDER BY p.due DESC, p.id DESC', req.user.id)))
  api.post('/payments', (req, res) => {
    const b = req.body
    res.status(201).json({ id: db.insert('payments', { trainer_id: req.user.id, client_id: clientOf(req, b.clientId).id, title: v.text(b.title, 'tytuł', { max: 120 }),
      amount: Math.round(v.num(b.amount, 'kwota', { min: 0.01, max: 1e6 }) * 100), due: v.date(b.due, 'termin') }) })
  })
  api.patch('/payments/:id', (req, res) => {
    const paid = req.body.paid ? v.date(req.body.paid) : null
    if (!db.run('UPDATE payments SET paid = ? WHERE id = ? AND trainer_id = ?', paid, idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  api.use(() => missing())

  const dist = resolve(import.meta.dirname, '../dist')
  if (existsSync(dist)) {
    app.use(express.static(dist))
    app.use((req, res, next) => req.method === 'GET' ? res.sendFile('index.html', { root: dist }) : next())
  }
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    const status = err.status || 500
    if (status >= 500) console.error(err)
    const msg = err instanceof HttpError ? err.message : status === 413 ? 'Przesłane pliki są za duże.' : status < 500 ? 'Nieprawidłowe żądanie.' : 'Błąd serwera. Spróbuj ponownie.'
    res.status(status).json({ error: msg })
  })
  return app
}
