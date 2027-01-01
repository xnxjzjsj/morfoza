import express from 'express'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as v from './validate.js'
import { HttpError } from './validate.js'
import { EXERCISES, FIBRE } from './library.js'
import { privacyText } from './privacy.js'
import { PAGES } from './pages.js'
import { fillDemo } from './demo.js'
import { DIETS, PLANS } from './templates.js'
import { hashPassword, checkPassword, feedKey, inviteCode, INVITE_MS, sha, sessionOf, endOthers, startSession, extendSession, endSession, currentUser, limiter } from './auth.js'
import { countPacks } from './packs.js'

const now = () => new Date().toISOString()
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const day = (offset = 0) => addDays(new Intl.DateTimeFormat('sv-SE', { timeZone: process.env.TZ_APP || 'Europe/Warsaw' }).format(Date.now()), offset)
const per100 = (b) => { const g = (k, l, max = 100) => v.num(b[k], l, { max }); return { name: v.text(b.name, 'nazwa', { max: 120 }), kcal: g('kcal', 'kcal', 900), p: g('p', 'białko'), f: g('f', 'tłuszcz'), c: g('c', 'węglowodany'), fib: v.num(b.fib, 'błonnik', { max: 100, optional: true }) } }
// Dieta i dziennik sprzed wprowadzenia błonnika: produkty ze wspólnej bazy poznajemy po nazwie
const fibre = (items) => items.map((i) => i.fib === undefined && !i.own && FIBRE.has(i.name) ? { ...i, fib: FIBRE.get(i.name) } : i)
const withFibre = (d) => d?.data.meals ? { ...d, data: { ...d.data, meals: d.data.meals.map((m) => ({ ...m, items: fibre(m.items) })) } } : d
const missing = () => { throw new HttpError(404, 'Nie znaleziono.') }
const parse = (row, key = 'data') => row && ({ ...row, [key]: JSON.parse(row[key]) })
const idOf = (x) => ['string', 'number'].includes(typeof x) && /^\d{1,15}$/.test(x) ? Number(x) : missing()
// Pole z treści żądania: cokolwiek innego niż tekst to brak
const str = (x) => typeof x === 'string' ? x : ''

const addMonths = (d, n) => {
  const [y, m, dd] = d.split('-').map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(dd, last))).toISOString().slice(0, 10)
}

// Godzina w strefie trenera → chwila w czasie uniwersalnym, z uwzględnieniem czasu letniego
const utc = (date, time) => {
  const guess = Date.parse(`${date}T${time}:00Z`), shown = new Intl.DateTimeFormat('sv-SE', { timeZone: process.env.TZ_APP || 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'medium' })
  const off = (at) => Date.parse(shown.format(at).replace(' ', 'T') + 'Z') - at
  return guess - off(guess - off(guess))
}
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''), plain = (t) => t.replace(/[\r\n]+/g, ' ').replace(/[\\;,]/g, '\\$&')
// Linie kalendarza mają najwyżej 75 bajtów, dalszy ciąg zaczyna się spacją
const wrapped = (line) => { let out = '', n = 0; for (const ch of line) { const k = Buffer.byteLength(ch); if (n + k > 74) { out += '\r\n '; n = 1 } out += ch; n += k } return out }
// Wpis z godziną (start, minutes) albo całodniowy (date), który nie zajmuje czasu
const vevent = ({ uid, title, start, minutes, date, alarm }) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp(Date.now())}`,
  ...(date ? [`DTSTART;VALUE=DATE:${date.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${addDays(date, 1).replaceAll('-', '')}`, 'TRANSP:TRANSPARENT'] : [`DTSTART:${stamp(start)}`, `DTEND:${stamp(start + minutes * 6e4)}`]), `SUMMARY:${plain(title)}`,
  ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${plain(title)}`, 'TRIGGER:-PT1H', 'END:VALARM'] : []), 'END:VEVENT']
const ics = (list, head = []) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Morfoza//PL', ...head, ...list.flatMap(vevent), 'END:VCALENDAR', ''].map(wrapped).join('\r\n')

export function createApp(db, { authLimit = 30, writeLimit = 400, registration = process.env.REGISTRATION !== 'closed', handoff = '', push = null, pushEndpoint, files = null, lookup = null } = {}) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin',
      ...(process.env.COOKIE_SECURE === '1' && { 'Strict-Transport-Security': 'max-age=31536000' }),
    })
    next()
  })

  // Właściciel instalacji: pierwszy prawdziwy trener. Odpowiada za publiczne strony, zgłoszenia i konto testowe.
  const owner = () => db.get("SELECT * FROM users WHERE role = 'trainer' AND sandbox = 0 ORDER BY id LIMIT 1")
  for (const [path, html] of Object.entries(PAGES)) app.get(path, (req, res) => { res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.send(html(owner()?.contact || '')) })

  // Kalendarz do telefonu: pobiera go Google albo Apple, bez logowania, więc kluczem jest długi, tajny adres
  app.get('/cal/:file', limiter(120, 10 * 60e3), (req, res) => {
    const key = req.params.file.match(/^([0-9a-f]{48})\.ics$/)?.[1], u = key && db.get('SELECT * FROM users WHERE feed = ? AND archived = 0 AND consent_off IS NULL', key)
    if (!u) return res.status(404).type('text').send('Nie ma takiego kalendarza.')
    res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }).send(feedOf(u))
  })
  const api = express.Router()
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    // Wymóg JSON razem z SameSite=Lax blokuje żądania z obcych stron (CSRF).
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) throw new HttpError(415, 'Wymagany format JSON.')
    next()
  })
  // Wdrożenie: nowy serwer prosi o wstrzymanie zapisów, zanim odtworzy bazę z kopii. Bez tego zmiany z tej chwili zostałyby
  // tylko na znikającym serwerze. Gdy nowy nie wstanie, zapisy wracają same po trzech minutach.
  let held = 0
  const paused = () => Date.now() < held
  if (handoff) api.post('/handoff', (req, res) => {
    if (sha(String(req.get('x-handoff'))) !== sha(handoff)) throw new HttpError(403, 'Brak dostępu.')
    held = Date.now() + 180e3
    res.json({})
  })
  api.use((req, res, next) => {
    if (paused() && req.method !== 'GET') throw new HttpError(503, 'Trwa aktualizacja aplikacji. Spróbuj ponownie za minutę.')
    next()
  })
  // Bez logowania przyjmujemy tylko małe żądania; duże (zdjęcia) dopiero po sprawdzeniu sesji
  const json = (limit) => express.json({ limit }), body = (req, res, next) => { req.body = req.body && typeof req.body === 'object' ? req.body : {}; next() }
  for (const p of ['/register', '/join', '/login', '/recover', '/trener']) api.use(p, json('10kb'), body)

  api.get('/health', (req, res) => { db.get('SELECT 1'); res.json({ ok: true }) })
  // Zamknięta rejestracja przepuszcza tylko pierwsze konto, żeby właściciel nie odciął się od pustej instalacji
  const canRegister = () => registration || !owner()
  api.get('/status', (req, res) => res.json({ registration: canRegister() }))

  // --- konto ---
  const slow = limiter(authLimit, 10 * 60e3)
  // Drugi limit na konto: zmiana adresu IP nie daje nowych prób
  const perAccount = limiter(authLimit, 10 * 60e3, (req) => str(req.body.email).trim().toLowerCase())
  const faceOf = (id) => db.get('SELECT id FROM photos WHERE user_id = ?', id)?.id
  const me = (u) => ({
    id: u.id, role: u.role, name: u.name, email: u.email, recovery: u.role === 'trainer' ? !!u.recovery : undefined,
    push: push?.key, muted: JSON.parse(u.muted), owner: u.role === 'trainer' && owner()?.id === u.id || undefined, feed: u.feed || undefined,
    trainer: u.trainer_id ? db.get('SELECT name FROM users WHERE id = ?', u.trainer_id).name : undefined,
    photo: faceOf(u.id), trainerPhoto: u.trainer_id ? faceOf(u.trainer_id) : undefined,
  })
  const freeEmail = (mail, exceptId = 0) => {
    if (db.get('SELECT 1 FROM users WHERE email = ? AND id <> ?', mail, exceptId)) throw new HttpError(409, 'Konto z tym adresem e-mail już istnieje.')
    return mail
  }
  const trainerOf = (u) => db.get('SELECT * FROM users WHERE id = ?', u.trainer_id)
  const byInvite = (code) => db.get(
    "SELECT u.*, t.name AS trainer FROM users u JOIN users t ON t.id = u.trainer_id WHERE u.invite = ? AND u.invite_until > ? AND u.archived = 0",
    String(code || '').trim().toUpperCase(), Date.now()) || (() => { throw new HttpError(404, 'To zaproszenie wygasło albo zostało już użyte. Poproś trenera o nowy link.') })()

  api.post('/register', slow, async (req, res) => {
    const gate = () => { if (!canRegister()) throw new HttpError(403, 'Rejestracja nowych trenerów jest wyłączona.') }
    gate()
    const name = v.text(req.body.name, 'imię i nazwisko', { max: 80 })
    const mail = freeEmail(v.email(req.body.email))
    const pass = await hashPassword(v.password(req.body.password))
    gate() // ponownie: w czasie liczenia hasła ktoś mógł założyć pierwsze konto
    const id = db.insert('users', { role: 'trainer', name, email: freeEmail(mail), pass })
    startSession(db, res, id)
    res.status(201).json(me(db.get('SELECT * FROM users WHERE id = ?', id)))
  })
  api.get('/invite/:code', slow, (req, res) => {
    const u = byInvite(req.params.code)
    res.json({ name: u.name, email: u.email, trainer: u.trainer, consent: !!u.consent, privacy: privacyText(trainerOf(u)) })
  })
  api.post('/join', slow, async (req, res) => {
    // Link do nowego hasła też tędy przechodzi, a zgoda wyrażona wcześniej dalej obowiązuje
    if (!byInvite(req.body.code).consent && req.body.consent !== 'on') v.bad('Bez zgody na przetwarzanie danych o zdrowiu nie można założyć konta.')
    const mail = v.email(req.body.email)
    const pass = await hashPassword(v.password(req.body.password))
    const u = byInvite(req.body.code) // ponownie: kod mógł zostać użyty w trakcie liczenia skrótu
    db.tx(() => {
      db.run('UPDATE users SET email = ?, pass = ?, invite = NULL, consent = COALESCE(consent, ?), consent_off = NULL WHERE id = ?', freeEmail(mail, u.id), pass, now(), u.id)
      db.run('DELETE FROM sessions WHERE user_id = ?', u.id)
    })
    startSession(db, res, u.id)
    res.json(me({ ...u, email: mail }))
  })
  // Odzyskanie konta trenera jednorazowym kodem, bez wysyłania e-maili
  api.post('/recover', slow, perAccount, async (req, res) => {
    const pass = await hashPassword(v.password(req.body.password))
    const code = str(req.body.code).toUpperCase().replace(/[^A-Z0-9]/g, '')
    const u = db.get("SELECT * FROM users WHERE email = ? AND recovery = ? AND role = 'trainer'", str(req.body.email).trim().toLowerCase(), sha(code))
    if (!u) throw new HttpError(401, 'Nieprawidłowy e-mail lub kod odzyskiwania.')
    db.tx(() => {
      db.run('UPDATE users SET pass = ?, recovery = NULL WHERE id = ?', pass, u.id)
      db.run('DELETE FROM sessions WHERE user_id = ?', u.id)
    })
    startSession(db, res, u.id)
    res.json(me({ ...u, recovery: null }))
  })
  api.post('/login', slow, perAccount, async (req, res) => {
    const u = db.get('SELECT * FROM users WHERE email = ?', str(req.body.email).trim().toLowerCase())
    const ok = await checkPassword(str(req.body.password).slice(0, 200), u?.pass)
    if (!ok || u.archived) throw new HttpError(401, 'Nieprawidłowy e-mail lub hasło.')
    startSession(db, res, u.id)
    res.json(me(u))
  })
  // Strona trenera dla osób, które jeszcze nie mają konta: imię, zdjęcie, kilka słów i formularz. Widać ją tylko, gdy trener ją włączy.
  const pageOf = (code) => db.get("SELECT * FROM users WHERE page = ? AND page_on = 1 AND role = 'trainer'", String(code || '').toLowerCase())
  const publicPage = (req) => pageOf(req.params.code) || (() => { throw new HttpError(404, 'Ta strona jest wyłączona albo link jest niepełny.') })()
  const looks = limiter(200, 10 * 60e3), asks = limiter(Math.max(20, authLimit), 60 * 60e3)
  api.get('/trener/:code', looks, (req, res) => { const t = publicPage(req); res.json({ name: t.name, text: t.page_text, photo: !!faceOf(t.id) }) })
  api.get('/trener/:code/photo', looks, async (req, res) => {
    const p = db.get('SELECT jpeg, file FROM photos WHERE user_id = ?', publicPage(req).id) || (() => { throw new HttpError(404, 'Nie znaleziono.') })()
    let jpeg = p.jpeg
    if (p.file) try { jpeg = await files.get(p.file) } catch (e) { console.error(e.message); throw new HttpError(502, 'Nie udało się pobrać zdjęcia.') }
    res.set('Cache-Control', 'public, max-age=3600').type('jpeg').send(Buffer.from(jpeg))
  })
  api.post('/trener/:code', asks, (req, res) => {
    const t = publicPage(req), b = req.body
    if (b.www) return res.status(201).json({}) // pole ukryte przed ludźmi wypełniają tylko automaty
    if (b.agree !== 'on') v.bad('Zaznacz zgodę na kontakt.')
    const lead = { name: v.text(b.name, 'imię i nazwisko', { max: 80 }), email: b.email ? v.email(b.email) : '', phone: v.text(b.phone, 'telefon', { max: 40, optional: true }), text: v.text(b.text, 'wiadomość', { max: 1000, optional: true }) }
    if (!lead.email && !/\d{6}/.test(lead.phone.replace(/\D/g, ''))) v.bad('Podaj e-mail albo numer telefonu, żeby można było odpowiedzieć.')
    if (db.get('SELECT COUNT(*) AS n FROM leads WHERE trainer_id = ?', t.id).n >= 200) throw new HttpError(409, 'Zgłoszeń jest teraz za dużo. Spróbuj za kilka dni.')
    // Drugie dotknięcie „Wyślij” albo poprawka nie tworzy drugiego zgłoszenia
    db.tx(() => { db.run('DELETE FROM leads WHERE trainer_id = ? AND name = ? AND email = ? AND phone = ?', t.id, lead.name, lead.email, lead.phone); db.insert('leads', { trainer_id: t.id, ...lead, created: now() }) })
    notify(t.id, 'Ktoś chce zacząć współpracę', lead.name, '/podopieczni', 'lead')
    res.status(201).json({})
  })
  api.post('/logout', (req, res) => { endSession(db, req, res); res.json({}) })

  api.use((req, res, next) => {
    req.user = currentUser(db, req)
    if (!req.user) throw new HttpError(401, 'Zaloguj się.')
    if (!paused()) { startDocs(); app.deliver() }
    next()
  })
  // Zaplanowane plany i diety włączają się przy pierwszym zapytaniu danego dnia, bo serwer może spać o północy
  const startDocs = () => {
    for (const t of ['plans', 'diets']) for (const d of db.all(`SELECT id, client_id FROM ${t} WHERE starts <= ? ORDER BY starts, id`, day()))
      turnOn(t, d.id, d.client_id)
  }
  const turnOn = (t, id, clientId) => { db.run(`UPDATE ${t} SET active = 0 WHERE client_id = ?`, clientId); db.run(`UPDATE ${t} SET active = 1, starts = NULL, since = ?, held = 0 WHERE id = ?`, day(), id) }
  // Zaplanowane wiadomości wychodzą co minutę, a po uśpieniu serwera przy pierwszym wejściu kogokolwiek, z godziną ustawioną przez trenera
  app.deliver = () => {
    if (paused() || !db.get('SELECT 1 FROM later WHERE at <= ? LIMIT 1', now())) return
    const list = db.tx(() => db.all('SELECT l.*, t.name AS trainer FROM later l JOIN users u ON u.id = l.client_id JOIN users t ON t.id = u.trainer_id WHERE l.at <= ? AND u.chat_off = 0 ORDER BY l.at, l.id', now()).map((l) => { db.run('DELETE FROM later WHERE id = ?', l.id); db.insert('messages', { client_id: l.client_id, from_trainer: 1, text: l.text, sent: l.at }); return l }))
    for (const l of list) notify(l.client_id, 'Nowa wiadomość', `Od: ${l.trainer}`, '/czat', `czat-${l.client_id}`)
  }
  const byUser = (req) => req.user.id
  const writes = limiter(writeLimit, 5 * 60e3, byUser), uploads = limiter(20, 864e5, byUser), chatPhotos = limiter(60, 864e5, byUser), clips = limiter(15, 864e5, byUser), codes = limiter(40, 10 * 60e3, byUser), flagged = limiter(20, 864e5, byUser), dished = limiter(40, 864e5, byUser)
  api.use((req, res, next) => req.method === 'GET' ? next() : writes(req, res, next))
  // Usunięcie raportu, osoby lub konta zostawia pliki zdjęć do skasowania
  if (files) api.use((req, res, next) => { if (req.method === 'DELETE') res.on('finish', () => files.sync()); next() })
  api.use('/my/reports', json('9mb'))
  api.use('/my/dishes', json('3mb'))
  api.use('/messages', json('13mb'))
  api.use(json('1mb'), body)
  const confirmed = async (req) => { if (!await checkPassword(str(req.body.password).slice(0, 200), req.user.pass)) v.bad('Obecne hasło jest nieprawidłowe.') }
  api.get('/me', (req, res) => { extendSession(db, req, res); res.json(me(req.user)) })
  api.patch('/me', slow, async (req, res) => {
    const u = req.user
    const name = v.text(req.body.name, 'imię i nazwisko', { max: 80 })
    let pass = u.pass
    if (req.body.newPassword) {
      await confirmed(req)
      pass = await hashPassword(v.password(req.body.newPassword))
    }
    db.run('UPDATE users SET name = ?, pass = ? WHERE id = ?', name, pass, u.id)
    if (pass !== u.pass) { db.run('DELETE FROM sessions WHERE user_id = ?', u.id); startSession(db, res, u.id) }
    res.json(me({ ...u, name }))
  })

  // Zdjęcie profilowe widzi tylko trener i jego podopieczni. Nowe ma nowy numer, więc przeglądarka nie pokaże starego.
  api.put('/me/photo', chatPhotos, (req, res) => {
    if (req.user.consent_off) throw new HttpError(403, 'Zgoda na przetwarzanie danych jest wycofana. Przywrócisz ją w zakładce Konto.')
    const jpeg = v.photo(req.body.photo, 2e5)
    res.json({ photo: db.tx(() => { db.run('DELETE FROM photos WHERE user_id = ?', req.user.id); return db.insert('photos', { user_id: req.user.id, jpeg }) }) })
  })
  // Włączenie, nowy adres (stary przestaje działać) albo wyłączenie
  api.put('/me/calendar', (req, res) => {
    const feed = req.body.on ? feedKey() : null
    db.run('UPDATE users SET feed = ? WHERE id = ?', feed, req.user.id); res.json({ feed })
  })
  api.delete('/me/photo', (req, res) => { db.run('DELETE FROM photos WHERE user_id = ?', req.user.id); res.json({}) })
  api.post('/me/logout-others', (req, res) => res.json({ count: Number(endOthers(db, req).changes) }))
  api.post('/me/recovery', slow, async (req, res) => {
    if (req.user.role !== 'trainer') throw new HttpError(403, 'Brak dostępu.')
    await confirmed(req)
    const code = inviteCode(16)
    db.run('UPDATE users SET recovery = ? WHERE id = ?', sha(code), req.user.id)
    res.json({ code: code.match(/.{4}/g).join('-') })
  })
  // Konto trenera znika razem z danymi wszystkich jego podopiecznych (kaskada w bazie). Po podopiecznym trenerowi zostają
  // tylko nazwisko i opłacone płatności, bo tego wymagają przepisy podatkowe.
  api.delete('/me', slow, async (req, res) => {
    await confirmed(req)
    const u = req.user
    db.tx(() => {
      if (u.role === 'client') db.insert('gone', { trainer_id: u.trainer_id, name: u.name, at: now(), paid: JSON.stringify(db.all('SELECT title, amount, paid FROM payments WHERE client_id = ? AND paid IS NOT NULL ORDER BY paid', u.id)) })
      else if (owner()?.id === u.id) db.run('DELETE FROM users WHERE sandbox = 1')
      db.run('DELETE FROM users WHERE id = ?', u.id)
    })
    if (u.role === 'client') notify(u.trainer_id, 'Usunięte konto', u.name, '/konto', `konto-${u.id}`)
    endSession(db, req, res)
    res.json({})
  })

  // --- powiadomienia ---
  // Treść widać na zablokowanym ekranie, więc podajemy tylko, że coś przyszło, bez tekstu wiadomości i danych o zdrowiu
  // Rodzaj wynika z początku znacznika; wycofania zgody na dane nie da się wyciszyć
  const KIND = { bol: 'report', konto: 'report', zgloszenie: 'report', czat: 'chat', komentarz: 'chat', raport: 'report', ankieta: 'report', odpowiedz: 'report', termin: 'report', plans: 'plan', diets: 'plan', spotkanie: 'event', platnosc: 'pay', material: 'guide', trening: 'train', zadanie: 'task', nawyki: 'task', wyzwanie: 'fun', dzien: 'day' }
  const KINDS = { trainer: ['chat', 'report', 'event', 'day'], client: ['chat', 'plan', 'train', 'report', 'event', 'pay', 'guide', 'task', 'fun'] }
  const hourOf = v.hour
  const eventRow = (b) => {
    hourOf(b.time)
    return { title: v.text(b.title, 'tytuł', { max: 120 }), date: v.date(b.date), time: b.time, minutes: v.num(b.minutes, 'czas trwania', { min: 5, max: 1440, int: true }) }
  }
  // Wolne terminy: kto się zapisał i czy trener nie ma w tym czasie czegoś innego (wtedy termin znika podopiecznym)
  const clock = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), untilStart = (e) => (Date.parse(e.date) - Date.parse(day())) / 6e4 + clock(e.time) - clock(clockNow())
  const slotsOf = (trainerId, from, to, id) => {
    const near = db.all("SELECT e.id, e.client_id, e.date, e.time, e.minutes, e.answer, e.slot, u.name FROM events e LEFT JOIN users u ON u.id = e.client_id WHERE e.trainer_id = ? AND e.date BETWEEN ? AND ? AND e.answer NOT IN ('no', 'ask') ORDER BY e.id", trainerId, from, to)
    return db.all(`SELECT * FROM slots WHERE trainer_id = ? AND date BETWEEN ? AND ?${id ? ' AND id = ?' : ''} ORDER BY date, time, id`, trainerId, from, to, ...(id ? [id] : [])).map((s) => ({ ...s,
      people: near.filter((e) => e.slot === s.id).map((e) => ({ event: e.id, id: e.client_id, name: e.name, answer: e.answer })),
      busy: near.some((e) => e.slot !== s.id && e.date === s.date && clock(e.time) < clock(s.time) + s.minutes && clock(s.time) < clock(e.time) + e.minutes) }))
  }
  const join = (s, c, answer) => db.insert('events', { trainer_id: s.trainer_id, client_id: c.id, title: s.title, date: s.date, time: s.time, minutes: s.minutes, counts: s.counts, slot: s.id, answer })
  const eventText = (e) => `${e.title}: ${longDate(e.date)}, ${e.time}`
  const notify = (userId, title, body, url, tag) => {
    if (!push || JSON.parse(db.get('SELECT muted FROM users WHERE id = ?', userId)?.muted || '[]').includes(KIND[tag.split('-')[0]])) return
    push.notify(userId, { title, body, url, tag }).catch((e) => console.error('Powiadomienie nie wyszło:', e.message))
  }
  if (push) {
    api.post('/push', (req, res) => {
      const { endpoint } = req.body, u = req.user.id
      if (typeof endpoint !== 'string' || !pushEndpoint(endpoint)) v.bad('Ta przeglądarka nie obsługuje powiadomień.')
      const { p256dh, auth } = v.pushKeys(req.body.keys)
      db.run(`INSERT INTO push_subs (endpoint, user_id, session, p256dh, auth) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, session = excluded.session, p256dh = excluded.p256dh, auth = excluded.auth`, endpoint, u, sessionOf(req), p256dh, auth)
      db.run('DELETE FROM push_subs WHERE user_id = ? AND rowid NOT IN (SELECT rowid FROM push_subs WHERE user_id = ? ORDER BY rowid DESC LIMIT 10)', u, u)
      res.json({})
    })
    api.delete('/push', (req, res) => { db.run('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?', str(req.body.endpoint), req.user.id); res.json({}) })
    api.put('/push/kinds', (req, res) => { const m = v.muted(req.body.muted, KINDS[req.user.role]); db.run('UPDATE users SET muted = ? WHERE id = ?', JSON.stringify(m), req.user.id); res.json(m) })
    // Zgaszony telefon zatrzymuje stoper w przeglądarce, więc o końcu przerwy mówi serwer: tylko temu urządzeniu i tylko w pamięci
    const rests = new Map()
    api.put('/push/rest', limiter(300, 60 * 60e3, byUser), (req, res) => {
      const s = sessionOf(req), sec = v.num(req.body.sec, 'przerwa', { max: 900, int: true }), body = v.text(req.body.next, 'seria', { max: 200, optional: true }), u = req.user.id
      clearTimeout(rests.get(s)); rests.delete(s)
      if (sec) rests.set(s, setTimeout(() => { rests.delete(s); push.notify(u, { title: 'Koniec przerwy', body, url: '/trening/w-toku', tag: 'przerwa', ttl: 60 }, s).catch((e) => console.error('Powiadomienie nie wyszło:', e.message)) }, sec * 1000).unref())
      res.json({})
    })
    api.post('/push/test', limiter(10, 10 * 60e3, byUser), async (req, res) => {
      if (!await push.notify(req.user.id, { title: 'Powiadomienia działają', body: 'Tak będą wyglądać na tym urządzeniu.', url: '/konto', tag: 'test' }, sessionOf(req))) throw new HttpError(502, 'Nie udało się wysłać powiadomienia. Wyłącz je i włącz ponownie.')
      res.json({})
    })
  }

  // --- wspólne dla obu ról ---
  const clientOf = (req, id) => (req.user.role === 'trainer'
    ? db.get("SELECT * FROM users WHERE id = ? AND trainer_id = ?", idOf(id), req.user.id)
    : Number(id) === req.user.id && req.user) || missing()
  const trainerId = (req) => req.user.role === 'trainer' ? req.user.id : req.user.trainer_id

  // Produkt po kodzie z opakowania: najpierw własne wartości z etykiety, potem Open Food Facts
  const codeOf = (x) => v.validCode(String(x)) ? String(x) : missing()
  api.get('/codes/:code', codes, async (req, res) => {
    const code = codeOf(req.params.code), own = db.get('SELECT name, kcal, p, f, c, fib FROM labels WHERE client_id = ? AND code = ?', req.user.id, code)
    if (own) return res.json({ ...own, own: true })
    let x = null
    try { x = lookup && await lookup(code) } catch (e) { console.warn('Baza produktów nie odpowiada:', e.message); throw new HttpError(503, 'Baza produktów nie odpowiada. Przepisz wartości z etykiety.') }
    res.json(x || (() => { throw new HttpError(404, 'Nie znamy tego produktu.') })())
  })
  const productsFor = (t) => db.all('SELECT id, name, kind, kcal, p, f, c, fib, trainer_id IS NOT NULL AS own FROM products WHERE trainer_id IS NULL OR trainer_id = ? ORDER BY name COLLATE NOCASE', t)
  api.get('/exercises', (req, res) => res.json(db.all(
    `SELECT e.id, e.name, e.muscle, e.equipment, e.unit, e.figure, COALESCE(t.tip, e.tip) AS tip, COALESCE(t.video, e.video) AS video, e.trainer_id IS NOT NULL AS own, t.exercise_id IS NOT NULL AS changed
      FROM exercises e LEFT JOIN exercise_tips t ON t.exercise_id = e.id AND t.trainer_id = ? WHERE e.trainer_id IS NULL OR e.trainer_id = ? ORDER BY e.name COLLATE NOCASE`, trainerId(req), trainerId(req)).map((x) => x.unit ? { ...x, tip: x.tip.replace(/\s*Powtórzenia to (sekundy|minuty|metry)\.?/, '') } : x)))
  api.get('/photos/:id', async (req, res) => {
    const p = db.get('SELECT p.jpeg, p.file, p.audio, p.user_id, COALESCE(r.client_id, m.client_id, p.food_client, p.user_id) AS client_id FROM photos p LEFT JOIN reports r ON r.id = p.report_id LEFT JOIN messages m ON m.id = p.message_id WHERE p.id = ?', idOf(req.params.id)) || missing()
    if (!p.user_id || ![req.user.id, req.user.trainer_id].includes(p.user_id)) clientOf(req, p.client_id)
    // Przeglądarka zachowuje zdjęcie, ale przed pokazaniem pyta nas o dostęp; bez zmian nie pobieramy go drugi raz z magazynu
    const tag = `"${sha(p.file || Buffer.from(p.jpeg)).slice(0, 32)}"`
    res.set({ 'Cache-Control': p.user_id ? 'private, max-age=86400' : 'private, no-cache', ETag: tag })
    if (req.headers['if-none-match'] === tag) return res.status(304).end()
    let jpeg = p.jpeg
    if (p.file) try { jpeg = await files.get(p.file) } catch (e) { console.error(e.message); throw new HttpError(502, `Nie udało się pobrać ${p.audio?.startsWith('video') ? 'filmu' : p.audio ? 'nagrania' : 'zdjęcia'}. Spróbuj ponownie.`) }
    res.type(p.audio || 'jpeg').send(Buffer.from(jpeg))
  })
  const watching = new Map() // kto ma teraz otwarty czat, tego nie powiadamiamy o każdej wiadomości
  api.get('/messages/:client', (req, res) => {
    const c = clientOf(req, req.params.client)
    if (push) watching.set(`${req.user.id}/${c.id}`, Date.now())
    const mine = req.user.role === 'trainer' ? 1 : 0
    db.run('UPDATE messages SET read = 1 WHERE client_id = ? AND from_trainer = ? AND read = 0', c.id, 1 - mine)
    res.json(db.all(`SELECT * FROM (SELECT m.id, text, sent, read, from_trainer = ? AS mine, CASE WHEN p.audio IS NULL THEN p.id END AS photo, CASE WHEN p.audio LIKE 'audio/%' THEN p.id END AS voice, CASE WHEN p.audio LIKE 'video/%' THEN p.id END AS video, p.seconds FROM messages m LEFT JOIN photos p ON p.message_id = m.id WHERE m.client_id = ? AND m.id < ? ORDER BY m.id DESC LIMIT 200) ORDER BY id`, mine, c.id, req.query.before ? idOf(req.query.before) : Number.MAX_SAFE_INTEGER))
  })
  // SQLite nie rozróżnia wielkości liter tylko w ASCII, więc polskie znaki porównujemy tutaj
  const plain = (s) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  api.get('/messages/:client/search', (req, res) => {
    const c = clientOf(req, req.params.client), t = plain(v.text(req.query.q, 'szukany tekst', { max: 100 })), mine = req.user.role === 'trainer' ? 1 : 0
    res.json(db.all("SELECT id, text, sent, from_trainer = ? AS mine FROM messages WHERE client_id = ? AND text != '' ORDER BY id DESC", mine, c.id).filter((m) => plain(m.text).includes(t)).slice(0, 50))
  })
  api.post('/messages/:client', (req, res, next) => req.body.video ? clips(req, res, next) : req.body.photo || req.body.audio ? chatPhotos(req, res, next) : next(), async (req, res) => {
    const c = clientOf(req, req.params.client), jpeg = req.body.photo ? v.photo(req.body.photo) : null
    const voice = !jpeg && req.body.audio ? { ...v.voice(req.body.audio), seconds: v.num(req.body.seconds, 'czas', { min: 1, max: 125, int: true }) } : null
    const film = !jpeg && !voice && req.body.video ? { ...v.clip(req.body.video), seconds: v.num(req.body.seconds, 'czas', { min: 1, max: 35, int: true }) } : null, clip = voice || film
    if ((jpeg || clip) && req.user.consent_off) throw new HttpError(403, 'Zgoda na przetwarzanie danych jest wycofana. Przywrócisz ją w zakładce Konto.')
    const text = v.text(req.body.text, 'wiadomość', { max: 4000, optional: !!(jpeg || clip) }), shut = blockOf(req, c)
    if (shut.mine || shut.other) throw new HttpError(403, shut.mine ? 'Rozmowa jest zablokowana. Odblokuj ją, żeby napisać.' : 'Druga strona zablokowała rozmowę.')
    const save = (file) => {
      const mid = db.insert('messages', { client_id: c.id, from_trainer: req.user.role === 'trainer' ? 1 : 0, text, sent: now() })
      if (jpeg) db.insert('photos', { message_id: mid, jpeg })
      if (clip) db.insert('photos', { message_id: mid, jpeg: file ? Buffer.alloc(0) : clip.data, audio: clip.audio, seconds: clip.seconds, ...(file && { file }) })
      return mid
    }
    let id
    if (film && files) try { id = await files.direct(film.data, film.audio, save) } catch (e) { console.error(e.message); throw new HttpError(502, 'Nie udało się zapisać filmu. Spróbuj ponownie.') }
    else id = db.tx(() => save())
    if (jpeg || voice) files?.sync()
    const toClient = req.user.role === 'trainer', to = toClient ? c.id : c.trainer_id
    if (Date.now() - (watching.get(`${to}/${c.id}`) || 0) > 8e3) notify(to, film ? 'Nowy film' : voice ? 'Nowa wiadomość głosowa' : jpeg ? 'Nowe zdjęcie' : 'Nowa wiadomość', `Od: ${req.user.name}`, toClient ? '/czat' : `/wiadomosci/${c.id}`, `czat-${c.id}`)
    res.status(201).json({ id })
  })
  // Spotkanie jako plik do kalendarza w telefonie
  api.get('/events/:id/ics', (req, res) => {
    const col = req.user.role === 'trainer' ? 'trainer_id' : 'client_id'
    const e = db.get(`SELECT e.*, u.name AS client, t.name AS trainer FROM events e LEFT JOIN users u ON u.id = e.client_id JOIN users t ON t.id = e.trainer_id WHERE e.id = ? AND e.${col} = ?`, idOf(req.params.id), req.user.id) || missing()
    const who = req.user.role === 'trainer' ? e.client : e.trainer
    attach(res, 'spotkanie.ics', 'text/calendar; charset=utf-8', ics([{ uid: `spotkanie-${e.id}@morfoza`, title: who ? `${e.title} (${who})` : e.title, start: utc(e.date, e.time), minutes: e.minutes, alarm: true }]))
  })
  // Blokada działa w obie strony, a zdejmuje ją ten, kto ją założył. Zgłoszenie dostaje właściciel aplikacji, razem z treścią wiadomości.
  const bit = (req) => req.user.role === 'trainer' ? 2 : 1
  const blockOf = (req, c) => ({ mine: !!(c.chat_off & bit(req)), other: !!(c.chat_off & (3 - bit(req))) })
  api.get('/messages/:client/block', (req, res) => res.json(blockOf(req, clientOf(req, req.params.client))))
  api.put('/messages/:client/block', (req, res) => {
    const c = clientOf(req, req.params.client), off = req.body.on ? c.chat_off | bit(req) : c.chat_off & ~bit(req)
    db.run('UPDATE users SET chat_off = ? WHERE id = ?', off, c.id)
    res.json(blockOf(req, { chat_off: off }))
  })
  api.post('/messages/:client/flag', flagged, (req, res) => {
    const c = clientOf(req, req.params.client), mine = req.user.role === 'trainer' ? 1 : 0
    const m = req.body.message == null ? null : db.get('SELECT m.text, p.id AS photo, p.audio FROM messages m LEFT JOIN photos p ON p.message_id = m.id WHERE m.id = ? AND m.client_id = ? AND m.from_trainer = ?', idOf(req.body.message), c.id, 1 - mine) || missing()
    const kind = m?.photo && (m.audio?.startsWith('video') ? 'film' : m.audio ? 'nagranie głosowe' : 'zdjęcie')
    db.insert('flags', { reporter: req.user.name, about: mine ? c.name : trainerOf(c).name, text: m ? [kind && `[${kind}]`, m.text].filter(Boolean).join(' ') : '', reason: v.flagReason(req.body.reason), note: v.text(req.body.note, 'opis', { max: 1000, optional: true }), created: now() })
    const boss = owner(); if (boss) notify(boss.id, 'Nowe zgłoszenie', 'Ktoś zgłosił treść lub rozmówcę.', '/konto', 'zgloszenie-nowe')
    res.status(201).json({})
  })
  // Uwaga o aplikacji, na przykład od testera ze sklepu. Typ urządzenia pomaga odtworzyć kłopot.
  api.post('/feedback', flagged, (req, res) => {
    const agent = str(req.headers['user-agent']), phone = [/iPhone|iPad/.test(agent) ? 'iPhone lub iPad' : agent.match(/Android [\d.]+/)?.[0] || (agent ? 'komputer' : ''), agent.match(/(Firefox|FxiOS|SamsungBrowser|Edg|Chrome|CriOS)\/(\d+)/)?.slice(1).join(' ')].filter(Boolean).join(', ')
    db.insert('flags', { reporter: req.user.name, about: 'Aplikacja', text: phone, reason: 'app', note: v.text(req.body.text, 'uwaga', { max: 2000 }), created: now() })
    const boss = owner(); if (boss && boss.id !== req.user.id) notify(boss.id, 'Uwaga o aplikacji', `Od: ${req.user.name}`, '/konto', 'zgloszenie-uwaga')
    res.status(201).json({})
  })
  api.delete('/messages/:client/:id', (req, res) => {
    const c = clientOf(req, req.params.client)
    if (!db.run('DELETE FROM messages WHERE id = ? AND client_id = ? AND from_trainer = ?', idOf(req.params.id), c.id, req.user.role === 'trainer' ? 1 : 0).changes) missing()
    res.json({})
  })
  api.get('/unread', (req, res) => res.json(req.user.role === 'trainer'
    ? db.get('SELECT COUNT(*) AS n FROM messages m JOIN users u ON u.id = m.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND m.from_trainer = 0 AND m.read = 0', req.user.id)
    : db.get('SELECT COUNT(*) AS n FROM messages WHERE client_id = ? AND from_trainer = 1 AND read = 0', req.user.id)))

  const reportsOf = (id) => {
    const ph = db.all('SELECT p.id, p.side, p.report_id FROM photos p JOIN reports r ON r.id = p.report_id WHERE r.client_id = ?', id)
    return db.all('SELECT * FROM reports WHERE client_id = ? ORDER BY date DESC, id DESC', id)
      .map((r) => ({ ...parse(parse(r), 'marks'), photos: ph.filter((p) => p.report_id === r.id) }))
  }
  // Jednostka zależy od ćwiczenia, więc dopisujemy ją przy odczycie: działa też dla dawnych treningów
  const units = (id) => { const l = Object.fromEntries(db.all("SELECT id, unit FROM exercises WHERE unit != ''").map((x) => [x.id, x.unit])); return id === undefined ? (i) => l[i.exerciseId] ? { ...i, u: l[i.exerciseId] } : i : l[id] }
  // Najlepsze serie z treningów starszych niż te, które oddaje workoutsOf; bez nich rekordy zapominałyby o początkach
  const oldBest = (id) => {
    const best = new Map()
    for (const w of db.all('SELECT date, items FROM workouts WHERE client_id = ? ORDER BY date DESC, id DESC LIMIT -1 OFFSET 200', id).reverse()) for (const i of JSON.parse(w.items)) for (const s of v.real(i.sets)) {
      const b = best.get(i.exerciseId); if (s.w > 0 && (!b || s.w > b.w || (s.w === b.w && s.r > b.r))) best.set(i.exerciseId, { id: i.exerciseId, name: i.name, date: w.date, w: s.w, r: s.r })
    }
    return [...best.values()].map((x) => { const u = units(x.id); return u ? { ...x, u } : x })
  }
  const workoutsOf = (id) => { const unit = units(); return db.all('SELECT * FROM workouts WHERE client_id = ? ORDER BY date DESC, id DESC LIMIT 200', id).map((w) => parse(parse(parse(w, 'items'), 'records'), 'pain')).map((w) => ({ ...w, items: w.items.map(unit) })) }
  const habitsOf = (id) => {
    const logs = db.all('SELECT l.* FROM habit_logs l JOIN habits h ON h.id = l.habit_id WHERE h.client_id = ? AND l.date >= ?', id, day(-30))
    return db.all('SELECT id, name, target, unit, dow FROM habits WHERE client_id = ? ORDER BY id', id)
      .map((h) => ({ ...h, dow: JSON.parse(h.dow), logs: Object.fromEntries(logs.filter((l) => l.habit_id === h.id).map((l) => [l.date, l.value])) }))
  }
  // Ważenia między raportami; waga z raportu dokłada się dopiero w przeglądarce
  // Tabela wyzwania. Wynik treningowy liczymy z dziennika, więc nie da się go wpisać ręcznie.
  const boardOf = (c) => db.all(`SELECT m.client_id AS id, m.nick, u.name, ${c.kind === 'workouts' ? '(SELECT COUNT(DISTINCT date) FROM workouts w WHERE w.client_id = m.client_id AND w.date BETWEEN ? AND ?)' : '(SELECT COALESCE(SUM(value), 0) FROM challenge_logs l WHERE l.challenge_id = m.challenge_id AND l.client_id = m.client_id AND l.date BETWEEN ? AND ?)'} AS value
    FROM challenge_members m JOIN users u ON u.id = m.client_id WHERE m.challenge_id = ? AND u.archived = 0 AND u.consent_off IS NULL ORDER BY m.joined`, c.start, c.end, c.id)
  const CH = 'id, name, about, kind, unit, goal, tag, start, "end"'
  // Kto nie dołączył, widzi tylko liczbę osób; uczestnik widzi podpisy i wyniki, nigdy nazwiska ani numery
  const forClient = (u) => db.all(`SELECT ${CH} FROM challenges c WHERE trainer_id = ? AND "end" >= ? AND (tag = '' OR tag = ? OR EXISTS (SELECT 1 FROM challenge_members m WHERE m.challenge_id = c.id AND m.client_id = ?)) ORDER BY "end", id LIMIT 20`, u.trainer_id, day(-14), u.tag, u.id).map(({ tag, ...c }) => {
    const rows = boardOf(c), joined = rows.some((r) => r.id === u.id)
    return { ...c, joined, count: rows.length, rows: joined ? rows.map((r) => ({ nick: r.nick, value: r.value, ...(r.id === u.id && { me: true }) })) : [], logs: joined ? Object.fromEntries(db.all('SELECT date, value FROM challenge_logs WHERE challenge_id = ? AND client_id = ?', c.id, u.id).map((l) => [l.date, l.value])) : {} }
  })
  const materialsOf = (trainerId) => db.all('SELECT id, title, text, url, topic, after, updated FROM materials WHERE trainer_id = ? ORDER BY after, title COLLATE NOCASE LIMIT 200', trainerId)
  // Materiał „od 8. dnia współpracy” ma after = 7; bez daty startu widać wszystko
  const dayNo = (u) => u.start_date ? Math.round((Date.parse(day()) - Date.parse(u.start_date)) / 864e5) : 1e6, opened = (m, u) => !m.after || m.after <= dayNo(u)
  const guidesOf = (u) => { const read = new Map(db.all('SELECT material_id, at FROM material_reads WHERE client_id = ?', u.id).map((r) => [r.material_id, r.at])); return materialsOf(u.trainer_id).filter((m) => opened(m, u)).map(({ after, ...m }) => ({ ...m, read: read.get(m.id) || null })) }
  const foodOf = (id, from = '') => db.all('SELECT date, text, items FROM food_notes WHERE client_id = ? AND date > ? ORDER BY date DESC', id, from).map((r) => { const x = parse(r, 'items'); return { ...x, items: fibre(x.items) } })
  const dishesOf = (id) => db.all('SELECT id, food_date AS date, food_at AS at FROM photos WHERE food_client = ? ORDER BY id', id)
  const cycleOf = (u) => u.cycle ? { shared: u.cycle === 2, list: db.all('SELECT date, days FROM periods WHERE client_id = ? ORDER BY date', u.id) } : null
  const sizesOf = (id) => db.all('SELECT date, data FROM sizes WHERE client_id = ? ORDER BY date', id).map((r) => ({ date: r.date, ...JSON.parse(r.data) }))
  // Zmienia tylko przysłane pola (puste usuwa), żeby trener i podopieczny nie kasowali sobie wpisów; pusty komplet usuwa cały pomiar
  const setMeasures = (id, b) => {
    const date = v.recent(b.date, day(), 3700), { weight, ...rest } = v.measures(b.data), given = Object.keys(b.data || {}), all = !given.length
    db.tx(() => {
      if (weight != null) setWeight(id, date, weight); else if (all || given.includes('weight')) db.run('DELETE FROM weights WHERE client_id = ? AND date = ?', id, date)
      const old = all ? {} : JSON.parse(db.get('SELECT data FROM sizes WHERE client_id = ? AND date = ?', id, date)?.data || '{}'), next = { ...Object.fromEntries(Object.entries(old).filter(([k]) => !given.includes(k))), ...rest }
      if (Object.keys(next).length) db.run('INSERT INTO sizes VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET data = excluded.data', id, date, JSON.stringify(next)); else db.run('DELETE FROM sizes WHERE client_id = ? AND date = ?', id, date)
    })
    return {}
  }
  const setWeight = (id, date, value) => db.run('INSERT INTO weights VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value', id, date, value)
  const weightsOf = (id) => db.all('SELECT date, value FROM weights WHERE client_id = ? ORDER BY date', id)
  const lastReport = '(SELECT MAX(date) FROM reports r WHERE r.client_id = u.id)'
  // Termin wypadający w przerwie, a także zaległy w chwili jej rozpoczęcia, przechodzi na pierwszy dzień po niej
  const clockNow = () => new Intl.DateTimeFormat('en-GB', { timeZone: process.env.TZ_APP || 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(Date.now())
  const packsOf = (id) => {
    const packs = db.all('SELECT id, total, start, until FROM packs WHERE client_id = ?', id)
    return packs.length ? countPacks(packs, db.all('SELECT date, time, answer, counts FROM events WHERE client_id = ? AND date >= ?', id, packs.map((p) => p.start).sort()[0]), day(), clockNow()) : null
  }
  // Trener prosi o zdjęcia co kilka tygodni; dwa dni zapasu, bo raport rzadko wypada co do dnia
  const photosDue = (u) => { const last = u.photos_every && db.get('SELECT MAX(r.date) AS d FROM reports r JOIN photos p ON p.report_id = r.id WHERE r.client_id = ?', u.id).d; return !!u.photos_every && (!last || last <= day(2 - u.photos_every * 7)) }
  const nextReport = (u, last) => { const due = addDays(last || u.start_date, last ? u.report_every : 0); return u.away_to && due <= u.away_to && (due >= u.away_from || u.away_from <= day()) ? addDays(u.away_to, 1) : due }
  const awayOf = (u) => u.away_from ? { from: u.away_from, to: u.away_to } : null
  const isAway = (u) => !!u.away_from && u.away_from <= day() && u.away_to >= day()
  // Pusta data „od” kończy przerwę: trwająca zostaje w historii do wczoraj, zaplanowana znika
  const setAway = (u, b) => {
    let from = null, to = null
    if (b.from) {
      from = v.date(b.from, 'początek przerwy'); to = v.date(b.to, 'koniec przerwy')
      if (to < from) v.bad('Koniec przerwy wypada przed początkiem.')
      if (to < day()) v.bad('Ta przerwa już minęła.')
      if (from < day(-60) || from > day(365)) v.bad('Sprawdź datę początku przerwy.')
      if (to > addDays(from, 180)) v.bad('Przerwa może trwać najwyżej pół roku.')
    } else if (u.away_from && u.away_from < day()) { from = u.away_from; to = u.away_to < day() ? u.away_to : day(-1) }
    // Nowa przerwa zastępuje poprzednią; tygodnie zabrane przez tamtą zostają zapisane przy planie
    const was = u.away_from && { from: u.away_from, to: u.away_to < day() ? u.away_to : day(-1) }, past = was && from > was.to && was.to >= was.from
    db.tx(() => {
      if (past) for (const t of ['plans', 'diets']) for (const p of db.all(`SELECT id, since FROM ${t} WHERE client_id = ? AND active = 1`, u.id)) db.run(`UPDATE ${t} SET held = held + ? WHERE id = ?`, v.heldWeeks(p.since, was, day()), p.id)
      db.run('UPDATE users SET away_from = ?, away_to = ? WHERE id = ?', from, to, u.id)
    })
    return { from, to }
  }

  // Odhaczone posiłki z ostatnich dwóch tygodni
  const cuesOf = (id) => Object.fromEntries(db.all('SELECT exercise_id, text FROM cues WHERE client_id = ?', id).map((r) => [r.exercise_id, r.text]))
  const suppsOf = (id, from = '') => db.all('SELECT date, done, total FROM supp_logs WHERE client_id = ? AND date > ? ORDER BY date', id, from).map((r) => parse(r, 'done'))
  const mealsOf = (id) => db.all('SELECT date, diet_id, done, total FROM meal_logs WHERE client_id = ? AND date > ? ORDER BY date', id, day(-30)).map((r) => parse(r, 'done'))
  const intakeOf = (u) => u.intake ? JSON.parse(u.intake) : null
  // Otwarte, najpilniejsze pierwsze, a pod nimi niedawno zrobione
  const tasksOf = (id, from) => db.all('SELECT id, text, due, done FROM tasks WHERE client_id = ? AND (done IS NULL OR done > ?) ORDER BY done IS NOT NULL, done DESC, due IS NULL, due, id', id, from)
  const exportOf = (u, extra) => ({
    wygenerowano: now(), osoba: Object.fromEntries(['name', 'email', 'phone', 'goal', 'goal_kg', 'weekly', 'start_date'].map((k) => [k, u[k]])), przerwa: awayOf(u), ankieta: intakeOf(u),
    plany: db.all('SELECT name, data, active, updated FROM plans WHERE client_id = ?', u.id).map((r) => parse(r)), diety: db.all('SELECT name, data, active, updated FROM diets WHERE client_id = ?', u.id).map((r) => parse(r)),
    treningi: db.all('SELECT date, day, items, minutes, note, effort AS wysilek_1_do_5, pain AS bol_przy, reply AS komentarz_trenera FROM workouts WHERE client_id = ? ORDER BY date', u.id).map((r) => parse(parse(r, 'items'), 'bol_przy')),
    raporty: db.all('SELECT date, data, note, reply, marks AS uwagi_trenera FROM reports WHERE client_id = ? ORDER BY date', u.id).map((r) => parse(parse(r), 'uwagi_trenera')),
    wazenia: weightsOf(u.id), obwody: sizesOf(u.id), poza_jadlospisem: foodOf(u.id), suplementy: suppsOf(u.id), pakiety: db.all('SELECT total, start, until FROM packs WHERE client_id = ? ORDER BY start', u.id), etykiety: db.all('SELECT code, name, kcal, p, f, c, fib FROM labels WHERE client_id = ? ORDER BY name', u.id), karteczki: db.all('SELECT e.name AS cwiczenie, c.text AS tekst FROM cues c JOIN exercises e ON e.id = c.exercise_id WHERE c.client_id = ? ORDER BY e.name', u.id), przepisy: recipesOf(u.id).map(({ id, ...r }) => r), przeczytane_materialy: db.all('SELECT m.title, r.at FROM material_reads r JOIN materials m ON m.id = r.material_id WHERE r.client_id = ? ORDER BY r.at', u.id), zadania: tasksOf(u.id, ''), posilki: db.all('SELECT date, done, total FROM meal_logs WHERE client_id = ? ORDER BY date', u.id).map((r) => parse(r, 'done')), nawyki: db.all('SELECT h.name, h.target, h.unit, l.date, l.value FROM habits h JOIN habit_logs l ON l.habit_id = h.id WHERE h.client_id = ? ORDER BY l.date', u.id), wyzwania: db.all('SELECT c.name, c.unit, m.nick AS podpis, m.joined, l.date, l.value FROM challenge_members m JOIN challenges c ON c.id = m.challenge_id LEFT JOIN challenge_logs l ON l.challenge_id = m.challenge_id AND l.client_id = m.client_id WHERE m.client_id = ? ORDER BY c.id, l.date', u.id),
    wiadomosci: db.all("SELECT sent, from_trainer, text, CASE WHEN p.audio LIKE 'video/%' THEN 'film' WHEN p.audio IS NOT NULL THEN 'nagranie' WHEN p.id THEN 'zdjęcie' END AS zalacznik FROM messages m LEFT JOIN photos p ON p.message_id = m.id WHERE m.client_id = ? ORDER BY m.id", u.id), platnosci: db.all('SELECT title, amount / 100.0 AS kwota, due, paid FROM payments WHERE client_id = ? ORDER BY due', u.id), ...extra,
  })
  // Apostrof przed =, +, -, @ chroni arkusz przed wykonaniem wpisanego tekstu jako formuły; przecinek w liczbach i średnik między polami rozumie polski Excel
  const cell = (x) => `"${String(x ?? '').replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`, pl = (n) => n == null ? '' : String(n).replace('.', ',')
  const sheet = (res, name, head, rows) => attach(res, name, 'text/csv; charset=utf-8', '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n'))
  const attach = (res, name, type, text) => { res.set({ 'Content-Disposition': `attachment; filename="${name}"`, 'Content-Type': type }); res.send(text) }

  // --- podopieczny ---
  const my = express.Router()
  api.use('/my', (req, res, next) => { if (req.user.role !== 'client') throw new HttpError(403, 'Brak dostępu.'); next() }, my)
  // Po wycofaniu zgody nie przyjmujemy nowych danych o zdrowiu; podgląd i pobranie swoich danych działają dalej
  my.use((req, res, next) => { if (req.user.consent_off && req.method !== 'GET' && req.path !== '/consent') throw new HttpError(403, 'Zgoda na przetwarzanie danych jest wycofana. Przywrócisz ją w zakładce Konto.'); next() })
  my.put('/consent', (req, res) => {
    const u = req.user
    if (req.body.given) db.run('UPDATE users SET consent = ?, consent_off = NULL WHERE id = ?', now(), u.id)
    else if (!u.consent_off) {
      db.tx(() => {
        db.run('UPDATE users SET consent = NULL, feed = NULL, consent_off = ? WHERE id = ?', now(), u.id)
        db.insert('messages', { client_id: u.id, from_trainer: 0, text: 'Wycofuję zgodę na przetwarzanie moich danych o zdrowiu i proszę o ich usunięcie.', sent: now() })
      })
      notify(u.trainer_id, 'Wycofana zgoda', `Od: ${u.name}`, `/podopieczni/${u.id}`, `zgoda-${u.id}`)
    }
    res.json({})
  })

  my.put('/intake', (req, res) => {
    const u = req.user
    if (!u.consent) throw new HttpError(403, 'Najpierw potwierdź zgodę na dane w zakładce Konto.')
    const data = JSON.stringify({ ...v.intake(req.body, Number(day().slice(0, 4))), date: day() })
    db.tx(() => {
      db.run('UPDATE users SET intake = ? WHERE id = ?', data, u.id)
      if (!u.intake) db.insert('messages', { client_id: u.id, from_trainer: 0, text: 'Ankieta startowa gotowa. Znajdziesz ją w moim profilu.', sent: now() })
    })
    notify(u.trainer_id, u.intake ? 'Zmieniona ankieta' : 'Ankieta startowa', `Od: ${u.name}`, `/podopieczni/${u.id}`, `ankieta-${u.id}`)
    res.json({})
  })
  // Trening ze stałym dniem wypada danego dnia, chyba że podopieczny go przełożył
  const dowOf = (date) => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1
  const movesOf = (p) => p ? JSON.parse(p.moves) : [], onDay = (x, date, moves) => x.items.length > 0 && !!x.dow?.length && (moves.some((m) => m.day === x.name && m.to === date) || (x.dow.includes(dowOf(date)) && !moves.some((m) => m.day === x.name && m.from === date)))
  my.put('/plan/move', (req, res) => {
    const p = db.get('SELECT id, data, moves FROM plans WHERE client_id = ? AND active = 1', req.user.id) || missing(), x = parse(p).data.days.find((d) => d.name === req.body.day && d.items.length && d.dow?.length) || missing()
    const from = v.date(req.body.from), to = v.date(req.body.to), old = movesOf(p).filter((m) => m.to >= day(-14)), had = old.find((m) => m.day === x.name && m.to === from)
    if (from < day(-7) || from > day(21) || to < day() || to > day(21)) v.bad('Wybierz dzień z najbliższych trzech tygodni.')
    if (!onDay(x, from, old)) v.bad('Ten trening nie wypada w tym dniu. Odśwież ekran.')
    // Przełożony drugi raz pamięta pierwotny dzień, a powrót na niego kasuje zmianę
    const origin = had ? had.from : from, rest = old.filter((m) => m !== had)
    if (to !== from && onDay(x, to, [...rest, { day: x.name, from: origin, to: '' }]) && to !== origin) v.bad('Ten trening i tak wypada w tym dniu.')
    const moves = to === origin ? rest : [...rest, { day: x.name, from: origin, to }]
    db.run('UPDATE plans SET moves = ? WHERE id = ?', JSON.stringify(moves), p.id)
    res.json({ moves })
  })
  // Gdy trener nie przypisał treningów do dni tygodnia, podopieczny ustala je sam i może je potem zmienić
  my.put('/plan/days', (req, res) => {
    const p = db.get('SELECT id, data, moves, updated FROM plans WHERE client_id = ? AND active = 1', req.user.id) || missing(), { mine, ...data } = JSON.parse(p.data), list = v.weekDays(req.body.days)
    if (!mine && data.days.some((x) => x.items.length && x.dow?.length)) v.bad('Dni treningów ustala trener. Możesz przełożyć pojedynczy trening.')
    if ((req.body.updated && req.body.updated !== p.updated) || list.length !== data.days.length) throw new HttpError(409, 'Trener właśnie zmienił plan. Odśwież ekran.')
    data.days = data.days.map(({ dow: _, ...x }, i) => x.items.length && list[i].length ? { ...x, dow: list[i] } : x)
    const any = data.days.some((x) => x.dow), names = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd']
    db.run('UPDATE plans SET data = ?, moves = ?, updated = ? WHERE id = ?', JSON.stringify(v.planData({ ...data, mine: any && day() })), JSON.stringify(movesOf(p).filter((m) => m.to < day())), now(), p.id)
    if (any) notify(req.user.trainer_id, `${req.user.name}: dni treningów`, data.days.filter((x) => x.dow).map((x) => `${x.name}: ${x.dow.map((n) => names[n - 1]).join(', ')}`).join('; '), `/podopieczni/${req.user.id}/trening`, `termin-dni-${req.user.id}`)
    res.json({})
  })
  // Nazwisk innych zapisanych osób nie wysyłamy, tylko liczbę wolnych miejsc
  const openSlots = (u) => slotsOf(u.trainer_id, day(), day(60)).filter((s) => !s.busy && (!s.tag || s.tag === u.tag) && untilStart(s) > 0 && !s.people.some((p) => p.id === u.id) && (s.seats > 1 || !s.people.length)).slice(0, 80)
    .map((s) => ({ id: s.id, title: s.title, date: s.date, time: s.time, minutes: s.minutes, seats: s.seats, free: Math.max(0, s.seats - s.people.length), cutoff: s.cutoff }))
  // Spotkania od miesiąca wstecz, a u podopiecznego także treningi ze stałym dniem na cztery tygodnie naprzód. Same nazwy, bez ćwiczeń i wyników.
  const feedOf = (u) => {
    const trainer = u.role === 'trainer', list = db.all(`SELECT e.id, e.title, e.date, e.time, e.minutes, c.name AS client FROM events e LEFT JOIN users c ON c.id = e.client_id WHERE e.${trainer ? 'trainer_id' : 'client_id'} = ? AND e.date >= ? AND e.answer NOT IN ('no', 'ask') ORDER BY e.date, e.time LIMIT 1000`, u.id, day(-30))
      .map((e) => ({ uid: `spotkanie-${e.id}@morfoza`, title: trainer && e.client ? `${e.title} (${e.client})` : e.title, start: utc(e.date, e.time), minutes: e.minutes }))
    const plan = !trainer && db.get('SELECT data, moves FROM plans WHERE client_id = ? AND active = 1', u.id), moves = plan ? movesOf(plan) : []
    if (plan) for (let k = 0; k < 28; k++) { const date = day(k); if (!(u.away_from <= date && u.away_to >= date)) JSON.parse(plan.data).days.forEach((x, n) => { if (onDay(x, date, moves)) list.push({ uid: `trening-${date}-${n}-${u.id}@morfoza`, title: x.name, date }) }) }
    return ics(list, ['X-WR-CALNAME:Morfoza', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'])
  }
  my.get('/home', (req, res) => {
    const u = req.user
    const timed = (p) => { if (p) { const unit = units(); p.data.days = p.data.days.map((x) => ({ ...x, items: x.items.map(unit) })) } return p }
    const soon = (t) => db.get(`SELECT name, starts FROM ${t} WHERE client_id = ? AND starts IS NOT NULL ORDER BY starts, id`, u.id) || null
    const active = (t) => parse(db.get(`SELECT id, name, data, updated, since, held FROM ${t} WHERE client_id = ? AND active = 1`, u.id)) || null
    const moves = movesOf(db.get('SELECT moves FROM plans WHERE client_id = ? AND active = 1', u.id)), shifted = (p) => { if (p) p.data.days = p.data.days.map((x) => { const l = moves.filter((m) => m.day === x.name); return l.length ? { ...x, moved: l } : x }); return p }
    const reports = reportsOf(u.id)
    const extras = db.all("SELECT id, name, data FROM plans WHERE trainer_id = ? AND client_id IS NULL AND json_extract(data, '$.open') = 1 ORDER BY name COLLATE NOCASE LIMIT 20", u.trainer_id).map((r) => { const { id, name, data } = timed(parse(r)); return { id, name, days: data.days.map(({ name, items }) => ({ name, items })) } })
    res.json({
      extras,
      plan: shifted(timed(active('plans'))), diet: withFibre(active('diets')), nextPlan: soon('plans'), nextDiet: soon('diets'), questions: JSON.parse(trainerOf(u).questions), questionKinds: JSON.parse(trainerOf(u).question_kinds), habits: habitsOf(u.id), challenges: forClient(u), workouts: workoutsOf(u.id), oldBest: oldBest(u.id), reports, weights: weightsOf(u.id), sizes: sizesOf(u.id), ...((l) => ({ materials: l.length, unreadMaterials: l.filter((m) => !m.read).length }))(guidesOf(u)), food: foodOf(u.id, day(-90)), dishes: dishesOf(u.id), supps: suppsOf(u.id, day(-30)), tasks: tasksOf(u.id, day(-14)), meals: mealsOf(u.id),
      cycle: cycleOf(u), nextReport: nextReport(u, reports[0]?.date), photosDue: photosDue(u), cues: cuesOf(u.id), payInfo: trainerOf(u).pay_info, privacy: privacyText(trainerOf(u)), consent: u.consent, consentOff: u.consent_off, intake: intakeOf(u), weekly: u.weekly, goal_kg: u.goal_kg, away: awayOf(u), packs: packsOf(u.id),
      // Pięć najbliższych, a własne propozycje zawsze, żeby dało się je wycofać
      events: db.all('SELECT e.id, e.title, e.date, e.time, e.minutes, e.answer, e.slot, s.cutoff FROM events e LEFT JOIN slots s ON s.id = e.slot WHERE e.client_id = ? AND e.date >= ? ORDER BY e.date, e.time', u.id, day()).filter((e, i) => i < 5 || e.answer === 'ask' || e.slot).map(({ cutoff, ...e }) => ({ ...e, ...(e.slot && { late: !!e.answer && untilStart(e) < cutoff * 60 }) })),
      slots: openSlots(u),
      // Nieopłacone od najstarszych, żeby seria na przyszłość nie zasłoniła zaległej
      payments: [...db.all('SELECT id, title, amount, due, paid FROM payments WHERE client_id = ? AND paid IS NULL ORDER BY due LIMIT 24', u.id), ...db.all('SELECT id, title, amount, due, paid FROM payments WHERE client_id = ? AND paid IS NOT NULL ORDER BY due DESC LIMIT 24', u.id)].sort((a, b) => b.due.localeCompare(a.due)),
    })
  })
  // Okrągłe liczby treningów: 10, 25, 50, 75, 100, a potem co 50
  const round = (n) => [10, 25, 75].includes(n) || n > 0 && n % 50 === 0
  const effortOf = (b) => v.num(b.effort, 'wysiłek', { min: 1, max: 5, optional: true, int: true })
  const addWorkout = (clientId, b, by_trainer = 0) => {
    const items = v.workoutItems(b.items)
    if (!items.length) v.bad('Zaznacz co najmniej jedną wykonaną serię.')
    // Telefon ponawia wysyłkę po zerwanym połączeniu: ten sam trening zapisujemy raz
    const uid = v.uid(b.uid), again = uid && db.get('SELECT id FROM workouts WHERE client_id = ? AND uid = ?', clientId, uid)
    if (again) return { ...again, records: [] }
    const best = {}
    for (const w of db.all('SELECT items FROM workouts WHERE client_id = ?', clientId)) for (const i of JSON.parse(w.items)) best[i.exerciseId] = Math.max(best[i.exerciseId] || 0, ...v.real(i.sets).map((s) => s.w))
    const records = items.map((i) => ({ name: i.name, before: best[i.exerciseId], w: Math.max(...v.real(i.sets).map((s) => s.w)) })).filter((r) => r.before > 0 && r.w > r.before)
    const pain = v.pain(b.pain)
    if (pain.length && !by_trainer) { const u = db.get('SELECT name, trainer_id FROM users WHERE id = ?', clientId); notify(u.trainer_id, `Ból na treningu: ${u.name}`, pain.join(', '), `/podopieczni/${clientId}/trening`, `bol-${clientId}`) }
    const id = db.insert('workouts', {
      pain: JSON.stringify(pain), client_id: clientId, uid, by_trainer, records: JSON.stringify(records.map(({ name, w }) => ({ name, w }))), date: v.recent(b.date, day(), 120), day: v.text(b.day, 'dzień'), items: JSON.stringify(items),
      minutes: v.num(b.minutes, 'czas', { max: 1440, optional: true, int: true }), note: v.text(b.note, 'notatka', { max: 2000, optional: true }), effort: effortOf(b) })
    const { n } = db.get('SELECT COUNT(*) AS n FROM workouts WHERE client_id = ?', clientId)
    return { records, id, ...(round(n) && { nth: n }) }
  }
  const fixWorkout = (old, b) => {
    const items = v.workoutItems(b.items), date = v.date(b.date)
    if (!items.length) v.bad('Zostaw co najmniej jedną serię albo usuń cały trening.')
    // Poprawiony ciężar: rekord zostaje tylko wtedy, gdy nadal jest w tym treningu
    const records = JSON.parse(old.records).filter((r) => items.some((i) => i.name === r.name && Math.max(...v.real(i.sets).map((s) => s.w)) === r.w))
    db.run('UPDATE workouts SET records = ?, date = ?, items = ?, minutes = ?, note = ?, effort = ?, pain = ? WHERE id = ?', JSON.stringify(records), date === old.date ? date : v.recent(date, day(), 120), JSON.stringify(items),
      v.num(b.minutes, 'czas', { max: 1440, optional: true, int: true }), v.text(b.note, 'notatka', { max: 2000, optional: true }), 'effort' in b ? effortOf(b) : old.effort, 'pain' in b ? JSON.stringify(v.pain(b.pain)) : old.pain, old.id)
    return {}
  }
  my.post('/workouts', (req, res) => res.status(201).json(addWorkout(req.user.id, req.body)))
  my.put('/workouts/:id', (req, res) => res.json(fixWorkout(db.get('SELECT * FROM workouts WHERE id = ? AND client_id = ?', idOf(req.params.id), req.user.id) || missing(), req.body)))
  my.delete('/workouts/:id', (req, res) => {
    if (!db.run('DELETE FROM workouts WHERE id = ? AND client_id = ?', idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  my.delete('/reports/:id', (req, res) => {
    if (!db.run('DELETE FROM reports WHERE id = ? AND client_id = ? AND replied IS NULL', idOf(req.params.id), req.user.id).changes) v.bad('Trener już odpowiedział na ten raport, więc nie można go usunąć.')
    res.json({})
  })
  my.get('/export', (req, res) => attach(res, 'moje-dane.json', 'application/json', JSON.stringify(exportOf(req.user, { cykl: cycleOf(req.user)?.list }), null, 2)))
  my.post('/reports', uploads, (req, res) => {
    const uid = v.uid(req.body.uid), again = uid && db.get('SELECT id FROM reports WHERE client_id = ? AND uid = ?', req.user.id, uid)
    if (again) return res.status(201).json(again)
    const data = v.reportData(req.body.data)
    const pics = v.photos(req.body.photos)
    const row = { client_id: req.user.id, uid, date: v.recent(req.body.date, day(), 31), data: JSON.stringify(data), note: v.text(req.body.note, 'notatka', { max: 4000, optional: true }) }
    const id = db.tx(() => {
      const rid = db.insert('reports', row)
      for (const [side, jpeg] of pics) db.insert('photos', { report_id: rid, side, jpeg })
      return rid
    })
    if (pics.length) files?.sync()
    notify(req.user.trainer_id, 'Nowy raport', `Od: ${req.user.name}`, `/podopieczni/${req.user.id}/raporty`, `raport-${req.user.id}`)
    res.status(201).json({ id })
  })
  // Numer posiłku w aktywnej diecie; po zmianie diety dzień liczy się od nowa
  my.put('/meals', (req, res) => {
    const u = req.user, date = v.recent(req.body.date, day(), 7), diet = parse(db.get('SELECT id, data FROM diets WHERE client_id = ? AND active = 1', u.id)) || missing()
    const n = v.num(req.body.meal, 'posiłek', { max: v.MEALS - 1, int: true }), at = v.versions(diet.data.meals), today = v.mealOn(diet.data, req.body.kind === 'rest' ? 'rest' : 'train'), valid = diet.data.meals.flatMap((m, i) => today(m) ? [i] : []), total = valid.filter((i) => at[i] === i).length
    // Wpis zrobiony bez zasięgu mógł dotyczyć poprzedniej diety
    if (req.body.diet !== undefined && req.body.diet !== diet.id) throw new HttpError(409, 'Dieta zmieniła się, zanim posiłek został wysłany.')
    if (!valid.includes(n)) missing()
    const old = db.get('SELECT done FROM meal_logs WHERE client_id = ? AND date = ? AND diet_id = ?', u.id, date, diet.id)
    const done = new Set(old ? JSON.parse(old.done).filter((x) => valid.includes(x) && !(req.body.on && at[x] === at[n])) : []) // z kilku wersji posiłku zjada się jedną
    done[req.body.on ? 'add' : 'delete'](n)
    db.run('INSERT INTO meal_logs VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET diet_id = excluded.diet_id, done = excluded.done, total = excluded.total', u.id, date, diet.id, JSON.stringify([...done].sort((a, b) => a - b)), total)
    res.json({})
  })
  my.put('/supps', (req, res) => {
    const id = req.user.id, date = v.recent(req.body.date, day(), 7), diet = parse(db.get('SELECT data FROM diets WHERE client_id = ? AND active = 1', id)) || missing(), all = [...new Set((diet.data.supps || []).map(v.suppKey))], key = v.text(req.body.supp, 'suplement', { max: 200 })
    if (!all.includes(key)) missing()
    const done = new Set(JSON.parse(db.get('SELECT done FROM supp_logs WHERE client_id = ? AND date = ?', id, date)?.done || '[]').filter((x) => all.includes(x)))
    done[req.body.on ? 'add' : 'delete'](key)
    db.run('INSERT INTO supp_logs VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET done = excluded.done, total = excluded.total', id, date, JSON.stringify([...done]), all.length)
    res.json({})
  })
  my.get('/materials', (req, res) => res.json(guidesOf(req.user)))
  my.put('/materials/:id/read', (req, res) => {
    const m = guidesOf(req.user).find((x) => x.id === idOf(req.params.id)) || missing()
    if (req.body.on) db.run('INSERT INTO material_reads VALUES (?, ?, ?) ON CONFLICT DO NOTHING', m.id, req.user.id, now())
    else db.run('DELETE FROM material_reads WHERE material_id = ? AND client_id = ?', m.id, req.user.id)
    res.json({})
  })
  my.put('/food', (req, res) => {
    const date = v.recent(req.body.date, day(), 7), t = v.text(req.body.text, 'opis', { max: 1000, optional: true })
    // Starsza wersja aplikacji wysyła sam opis: produkty zostają wtedy bez zmian
    const items = req.body.items === undefined ? db.get('SELECT items FROM food_notes WHERE client_id = ? AND date = ?', req.user.id, date)?.items || '[]' : JSON.stringify(v.foodItems(req.body.items))
    if (t || items !== '[]') db.run('INSERT INTO food_notes (client_id, date, text, items) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET text = excluded.text, items = excluded.items', req.user.id, date, t, items); else db.run('DELETE FROM food_notes WHERE client_id = ? AND date = ?', req.user.id, date)
    res.json({})
  })
  // Zdjęcie zamiast liczenia: trener widzi, co było na talerzu
  my.post('/dishes', dished, (req, res) => {
    const date = v.recent(req.body.date, day(), 7), jpeg = v.photo(req.body.photo, 1.5e6)
    if (db.get('SELECT COUNT(*) AS n FROM photos WHERE food_client = ? AND food_date = ?', req.user.id, date).n >= 8) v.bad('Jednego dnia zmieści się 8 zdjęć.')
    res.status(201).json({ id: db.insert('photos', { jpeg, food_client: req.user.id, food_date: date, food_at: now() }) })
  })
  my.delete('/dishes/:id', (req, res) => { if (!db.run('DELETE FROM photos WHERE id = ? AND food_client = ?', idOf(req.params.id), req.user.id).changes) missing(); res.json({}) })
  my.put('/codes/:code', (req, res) => {
    const code = codeOf(req.params.code), x = per100(req.body)
    if (db.get('SELECT COUNT(*) AS n FROM labels WHERE client_id = ?', req.user.id).n >= 1000) v.bad('Masz już tysiąc zapisanych etykiet.')
    db.run('INSERT INTO labels (client_id, code, name, kcal, p, f, c, fib) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET name = excluded.name, kcal = excluded.kcal, p = excluded.p, f = excluded.f, c = excluded.c, fib = excluded.fib', req.user.id, code, x.name, x.kcal, x.p, x.f, x.c, x.fib)
    res.json({})
  })
  my.put('/cues/:id', (req, res) => {
    const e = db.get('SELECT id FROM exercises WHERE id = ? AND (trainer_id IS NULL OR trainer_id = ?)', idOf(req.params.id), req.user.trainer_id) || missing(), t = v.text(req.body.text, 'karteczka', { max: 300, optional: true })
    if (t) db.run('INSERT INTO cues VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET text = excluded.text', req.user.id, e.id, t); else db.run('DELETE FROM cues WHERE client_id = ? AND exercise_id = ?', req.user.id, e.id)
    res.json({})
  })
  const recipesOf = (id) => db.all('SELECT id, name, portions, items FROM recipes WHERE client_id = ? ORDER BY name COLLATE NOCASE', id).map((r) => parse(r, 'items'))
  const recipeRow = (b) => { const items = v.foodItems(b.items); if (!items.length) v.bad('Dodaj składniki.'); return { name: v.text(b.name, 'nazwa', { max: 120 }), portions: v.num(b.portions, 'liczba porcji', { min: 1, max: 50, int: true }), items: JSON.stringify(items) } }
  my.get('/recipes', (req, res) => res.json(recipesOf(req.user.id)))
  my.post('/recipes', (req, res) => {
    if (db.get('SELECT COUNT(*) AS n FROM recipes WHERE client_id = ?', req.user.id).n >= 200) v.bad('Masz już dwieście przepisów. Usuń któryś, żeby dodać nowy.')
    res.status(201).json({ id: db.insert('recipes', { client_id: req.user.id, ...recipeRow(req.body) }) })
  })
  my.put('/recipes/:id', (req, res) => {
    const r = recipeRow(req.body)
    if (!db.run('UPDATE recipes SET name = ?, portions = ?, items = ? WHERE id = ? AND client_id = ?', r.name, r.portions, r.items, idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  my.delete('/recipes/:id', (req, res) => { if (!db.run('DELETE FROM recipes WHERE id = ? AND client_id = ?', idOf(req.params.id), req.user.id).changes) missing(); res.json({}) })
  my.get('/products', (req, res) => res.json(productsFor(req.user.trainer_id)))
  // Pusta wartość usuwa pomiar z danego dnia
  my.put('/weight', (req, res) => {
    const date = v.recent(req.body.date, day(), 60), value = v.num(req.body.value, 'waga', { min: 20, max: 400, optional: true })
    if (value === null) db.run('DELETE FROM weights WHERE client_id = ? AND date = ?', req.user.id, date)
    else setWeight(req.user.id, date, value)
    res.json({})
  })
  // Jedna trasa: wybór, kto widzi cykl (0 usuwa wpisy), albo wpis z danego dnia; zero dni go usuwa
  my.put('/cycle', (req, res) => {
    const id = req.user.id, b = req.body
    if (b.mode !== undefined) { const mode = v.num(b.mode, 'wybór', { max: 2, int: true }); db.tx(() => { db.run('UPDATE users SET cycle = ? WHERE id = ?', mode, id); if (!mode) db.run('DELETE FROM periods WHERE client_id = ?', id) }); return res.json({}) }
    if (!req.user.cycle) v.bad('Najpierw włącz zapisywanie cyklu w zakładce Konto.')
    const date = v.recent(b.date, day(), 400), days = v.num(b.days, 'liczba dni', { max: 14, int: true })
    if (!days) db.run('DELETE FROM periods WHERE client_id = ? AND date = ?', id, date)
    else {
      const near = db.get('SELECT date FROM periods WHERE client_id = ? AND date <> ? AND date > ? AND date < ?', id, date, addDays(date, -14), addDays(date, 14))
      if (near) v.bad(`Masz już wpis z ${near.date.split('-').reverse().join('.')}. Popraw go albo usuń.`)
      db.run('INSERT INTO periods VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET days = excluded.days', id, date, days)
    }
    res.json({})
  })
  my.put('/events/:id', (req, res) => {
    const e = db.get('SELECT * FROM events WHERE id = ? AND client_id = ? AND date >= ?', idOf(req.params.id), req.user.id, day()) || missing(), a = ['yes', 'no'].includes(req.body.answer) ? req.body.answer : ''
    if (e.answer === 'ask') throw new HttpError(409, 'Trener jeszcze nie odpowiedział na tę propozycję.')
    if (e.slot && a !== 'yes') throw new HttpError(409, 'Z tego terminu zrezygnujesz przyciskiem „Zrezygnuj”.')
    db.run('UPDATE events SET answer = ? WHERE id = ?', a, e.id)
    if (a && a !== e.answer) notify(e.trainer_id, a === 'yes' ? 'Spotkanie potwierdzone' : 'Podopieczny nie może przyjść', `${req.user.name}, ${eventText(e)}`, '/kalendarz', `spotkanie-${e.id}`)
    res.json({})
  })
  // Propozycja terminu to spotkanie z odpowiedzią „ask”: czeka, aż trener ją przyjmie albo usunie
  my.post('/events', (req, res) => {
    const u = req.user, row = { ...eventRow(req.body), client_id: u.id, trainer_id: u.trainer_id, answer: 'ask' }
    if (row.date <= day() || row.date > day(90)) v.bad('Wybierz dzień od jutra do 90 dni naprzód.')
    if (db.get("SELECT COUNT(*) AS n FROM events WHERE client_id = ? AND answer = 'ask' AND date >= ?", u.id, day()).n >= 3) throw new HttpError(409, 'Trzy propozycje już czekają na odpowiedź trenera.')
    const id = db.insert('events', row)
    notify(u.trainer_id, 'Propozycja spotkania', `${u.name}, ${eventText(row)}`, `/kalendarz?dzien=${row.date}`, `spotkanie-${id}`)
    res.status(201).json({ id })
  })
  my.delete('/events/:id', (req, res) => { if (!db.run("DELETE FROM events WHERE id = ? AND client_id = ? AND answer = 'ask'", idOf(req.params.id), req.user.id).changes) missing(); res.json({}) })
  my.post('/slots/:id', (req, res) => {
    const u = req.user, id = idOf(req.params.id)
    const e = db.tx(() => {
      const s = openSlots(u).find((x) => x.id === id)
      if (!s?.free) throw new HttpError(409, 'Ten termin jest już zajęty. Wybierz inny.')
      const row = db.get('SELECT * FROM slots WHERE id = ?', id)
      return { ...row, id: join(row, u, 'yes') }
    })
    notify(u.trainer_id, 'Zapis na termin', `${u.name}, ${eventText(e)}`, `/kalendarz?dzien=${e.date}`, `spotkanie-${e.id}`)
    res.status(201).json({ id: e.id })
  })
  my.delete('/slots/:id', (req, res) => {
    const u = req.user, e = db.get('SELECT e.*, s.cutoff FROM events e JOIN slots s ON s.id = e.slot WHERE e.slot = ? AND e.client_id = ?', idOf(req.params.id), u.id) || missing()
    // Po zmianie terminu przez trenera (answer puste) zrezygnować można zawsze
    if (untilStart(e) <= 0 || (e.answer && untilStart(e) < e.cutoff * 60)) throw new HttpError(409, 'Na rezygnację jest już za późno. Napisz do trenera.')
    db.run('DELETE FROM events WHERE id = ?', e.id)
    notify(u.trainer_id, 'Rezygnacja z terminu', `${u.name}, ${eventText(e)}`, `/kalendarz?dzien=${e.date}`, `spotkanie-${e.id}`)
    res.json({})
  })
  // Trener dowiaduje się o przerwie z czatu
  my.put('/away', (req, res) => {
    const u = req.user, had = u.away_to >= day(), pl = (d) => d.split('-').reverse().join('.')
    const r = db.tx(() => {
      const r = setAway(u, req.body), text = req.body.from ? `Mam przerwę od ${pl(r.from)} do ${pl(r.to)}.` : 'Kończę przerwę, wracam do planu.'
      const same = req.body.from && r.from === u.away_from && r.to === u.away_to
      if (!same && (req.body.from || had)) { db.insert('messages', { client_id: u.id, from_trainer: 0, text, sent: now() }); return { ...r, text } }
      return r
    })
    if (r.text) notify(u.trainer_id, req.body.from ? 'Przerwa podopiecznego' : 'Koniec przerwy', `${u.name}: ${r.text}`, `/wiadomosci/${u.id}`, `czat-${u.id}`)
    res.json({})
  })
  my.put('/measures', (req, res) => res.json(setMeasures(req.user.id, req.body)))
  my.put('/habits/:id', (req, res) => {
    const h = db.get('SELECT id FROM habits WHERE id = ? AND client_id = ?', idOf(req.params.id), req.user.id) || missing()
    db.run('INSERT INTO habit_logs VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value', h.id, v.recent(req.body.date, day(), 31), v.num(req.body.value, 'wartość'))
    res.json({})
  })
  const challenge = (req) => forClient(req.user).find((c) => c.id === idOf(req.params.id)) || missing()
  my.put('/challenges/:id', (req, res) => {
    const c = challenge(req), u = req.user
    if (!req.body.on) { db.run('DELETE FROM challenge_members WHERE challenge_id = ? AND client_id = ?', c.id, u.id); return res.json({}) }
    const nick = v.text(req.body.nick, 'podpis', { max: 30 })
    if (!c.joined && c.end < day()) throw new HttpError(409, 'To wyzwanie już się skończyło.')
    if (db.all('SELECT nick FROM challenge_members WHERE challenge_id = ? AND client_id <> ?', c.id, u.id).some((m) => m.nick.toLowerCase() === nick.toLowerCase())) throw new HttpError(409, 'Ktoś już ma taki podpis. Wybierz inny.')
    db.run('INSERT INTO challenge_members VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET nick = excluded.nick', c.id, u.id, nick, now())
    res.json({})
  })
  my.put('/challenges/:id/log', (req, res) => {
    const c = challenge(req), date = v.recent(req.body.date, day(), 7), value = v.num(req.body.value, 'wynik', { max: 1e6 })
    if (!c.joined || c.kind !== 'own') missing()
    if (date < c.start || date > c.end) v.bad('Ten dzień nie należy do wyzwania.')
    if (value) db.run('INSERT INTO challenge_logs VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value', c.id, req.user.id, date, value)
    else db.run('DELETE FROM challenge_logs WHERE challenge_id = ? AND client_id = ? AND date = ?', c.id, req.user.id, date)
    res.json({})
  })
  my.put('/tasks/:id', (req, res) => {
    // Powtórzone odhaczenie nie przesuwa daty
    if (!db.run('UPDATE tasks SET done = CASE WHEN ? THEN COALESCE(done, ?) END WHERE id = ? AND client_id = ?', req.body.on ? 1 : 0, now(), idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })

  // --- trener ---
  api.use((req, res, next) => { if (req.user.role !== 'trainer') throw new HttpError(403, 'Brak dostępu.'); next() })

  // Jedna cudza osoba na liście i nie wychodzi nic
  const people = (req) => {
    const ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids)] : []
    if (!ids.length || ids.length > 500) v.bad('Wybierz co najmniej jedną osobę.')
    return ids.map((id) => clientOf(req, id)).filter((c) => !c.archived)
  }
  // Ta sama wiadomość do wielu osób; każda widzi ją we własnej rozmowie
  api.post('/broadcast', (req, res) => {
    const msg = v.text(req.body.text, 'wiadomość', { max: 4000 }), to = people(req)
    if (req.body.date) {
      const at = new Date(utc(v.date(req.body.date), hourOf(req.body.time))).toISOString()
      if (at <= now()) v.bad('Ta godzina już minęła.')
      if (req.body.date > day(90)) v.bad('Wiadomość można zaplanować najwyżej na 90 dni naprzód.')
      if (db.get('SELECT COUNT(*) AS n FROM later l JOIN users u ON u.id = l.client_id WHERE u.trainer_id = ?', req.user.id).n + to.length > 1000) throw new HttpError(409, 'Czeka już za dużo zaplanowanych wiadomości.')
      db.tx(() => { for (const c of to) db.insert('later', { client_id: c.id, text: msg, at }) })
      return res.status(201).json({ count: to.length, at })
    }
    const open = to.filter((c) => !db.get('SELECT chat_off FROM users WHERE id = ?', c.id).chat_off) // kto zablokował rozmowę, nic nie dostaje
    db.tx(() => { for (const c of open) db.insert('messages', { client_id: c.id, from_trainer: 1, text: msg, sent: now() }) })
    for (const c of open) notify(c.id, 'Nowa wiadomość', `Od: ${req.user.name}`, '/czat', `czat-${c.id}`)
    res.status(201).json({ count: open.length })
  })

  api.get('/later/:client', (req, res) => res.json(db.all('SELECT id, text, at FROM later WHERE client_id = ? ORDER BY at, id', clientOf(req, req.params.client).id)))
  api.delete('/later/:id', (req, res) => {
    if (!db.run('DELETE FROM later WHERE id = ? AND client_id IN (SELECT id FROM users WHERE trainer_id = ?)', idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })

  api.get('/dashboard', (req, res) => {
    const t = req.user.id, today = day()
    const alerts = []
    const add = (kind, c, detail, tab) => alerts.push({ kind, clientId: c.id, name: c.name, detail, tab })
    const clients = db.all(`SELECT u.id, u.name, u.start_date, u.report_every, u.away_from, u.away_to, u.consent_off, u.goal_kg, u.pass IS NOT NULL AS joined, ${lastReport} AS last,
      (SELECT MAX(date) FROM workouts w WHERE w.client_id = u.id) AS workout,
      (SELECT COUNT(*) FROM reports r WHERE r.client_id = u.id AND r.replied IS NULL) AS waiting,
      EXISTS(SELECT 1 FROM plans p WHERE p.client_id = u.id AND p.active = 1) AS plan,
      (SELECT MAX(p.since, substr(p.updated, 1, 10)) FROM plans p WHERE p.client_id = u.id AND p.active = 1) AS fresh, EXISTS(SELECT 1 FROM plans p WHERE p.client_id = u.id AND p.starts IS NOT NULL) AS next
      FROM users u WHERE u.trainer_id = ? AND u.archived = 0 ORDER BY u.name COLLATE NOCASE`, t)
    if (owner()?.id === t) for (const f of db.all('SELECT reporter, about, reason FROM flags ORDER BY id')) add(f.reason === 'app' ? 'idea' : 'flag', { id: 0, name: f.reason === 'app' ? f.reporter : f.about }, f.reporter, '/konto')
    for (const g of db.all('SELECT name, at FROM gone WHERE trainer_id = ? ORDER BY id', t)) add('gone', { id: 0, name: g.name }, g.at.slice(0, 10), '/konto')
    for (const l of db.all('SELECT name, created FROM leads WHERE trainer_id = ? ORDER BY id DESC', t)) add('lead', { id: 0, name: l.name }, l.created.slice(0, 10), '/podopieczni')
    for (const c of clients) if (c.consent_off) add('consent', c, c.consent_off.slice(0, 10), '')
    for (const e of db.all("SELECT e.*, u.name FROM events e JOIN users u ON u.id = e.client_id WHERE e.trainer_id = ? AND e.answer = 'ask' AND e.date >= ? AND u.archived = 0 ORDER BY e.date, e.time", t, today))
      add('ask', { id: e.client_id, name: e.name }, e.date, `/kalendarz?dzien=${e.date}`)
    // Bolało w ostatnim tygodniu, a trening nie ma jeszcze komentarza trenera; jeden wpis na osobę
    for (const c of clients) { const w = db.get("SELECT id, pain FROM workouts WHERE client_id = ? AND pain != '[]' AND by_trainer = 0 AND replied IS NULL AND date >= ? ORDER BY date DESC, id DESC", c.id, day(-7)); if (w) add('pain', c, JSON.parse(w.pain).join(', '), `trening#trening-${w.id}`) }
    // Dwa ostatnie treningi „na maksa”; znika po lżejszym treningu albo po zmianie planu. Wysoko, bo pulpit pokazuje najpierw pięć spraw
    for (const c of clients) if (c.workout >= day(-14) && !(c.fresh >= c.workout)) {
      const last = db.all('SELECT date, effort FROM workouts WHERE client_id = ? ORDER BY date DESC, id DESC LIMIT 2', c.id)
      if (last.length === 2 && last.every((w) => w.effort === 5 && w.date >= day(-14))) add('hard', c, c.workout, 'trening')
    }
    for (const c of clients) if (c.waiting) add('report', c, c.last, 'raporty')
    for (const p of db.all('SELECT p.*, u.name FROM payments p JOIN users u ON u.id = p.client_id WHERE p.trainer_id = ? AND p.paid IS NULL AND p.due < ? ORDER BY p.due', t, today))
      add('payment', { id: p.client_id, name: p.name }, p.due, 'platnosci')
    for (const c of clients) {
      if (!c.joined) { add('invite', c, null, ''); continue }
      if (!c.plan) add('plan', c, null, 'trening')
      const due = nextReport(c, c.last)
      if (due < today && !c.waiting) add('late', c, due, 'raporty')
      // Po przerwie tydzień liczy się od powrotu
      if (c.plan && [c.workout || c.start_date, c.away_from <= today ? c.away_to : ''].sort()[1] < day(-7)) add('idle', c, c.workout, 'trening')
      // Jeszcze trenuje, ale wyraźnie rzadziej niż przez cztery wcześniejsze tygodnie; przerwa w tym czasie zaburza porównanie
      else if (c.plan && c.start_date <= day(-42) && !(c.away_to >= day(-42))) {
        const n = db.get('SELECT SUM(date > ?) AS now, SUM(date <= ?) AS was FROM workouts WHERE client_id = ? AND date > ? AND date <= ?', day(-14), day(-14), c.id, day(-42), today), usual = n.was / 2
        if (usual >= 3 && n.now <= usual * 0.6) add('slow', c, [n.now, Math.round(usual)], 'trening')
      }
    }
    // Wczoraj był dzień treningu z planu, a treningu nie ma; kto nie ćwiczy od tygodnia, jest już wyżej
    for (const x of agendaOf(t, day(-1), day(-1))) if (x.state === 'missed' && clients.some((c) => c.id === x.id && c.joined) && !alerts.some((a) => a.clientId === x.id && ['idle', 'slow'].includes(a.kind))) add('skip', x, x.day, 'trening')
    // Jeden wpis na osobę, z najstarszym terminem
    for (const x of db.all('SELECT x.client_id, u.name, MIN(x.due) AS due FROM tasks x JOIN users u ON u.id = x.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND x.done IS NULL AND x.due < ? GROUP BY u.id ORDER BY due', t, today))
      add('task', { id: x.client_id, name: x.name }, x.due, 'nawyki')
    // Pakiet się kończy: najwyżej jedno spotkanie w zapasie, a ostatnie było niedawno
    for (const c of clients) { const k = packsOf(c.id); if (k && k.left <= 1 && k.last >= day(-14)) add('pack', c, k.left, 'platnosci') }
    // Na końcu listy: plan bez zmian od 8 tygodni i nic nowego w kolejce
    for (const c of clients) if (c.joined && c.fresh && c.fresh <= day(-56) && !c.next) add('old', c, c.fresh, 'trening')
    // 12 kolejnych okien 7-dniowych (ostatnie kończy się dziś) i 12 miesięcy
    const weekly = (table) => {
      const n = Array(12).fill(0)
      for (const r of db.all(`SELECT x.date FROM ${table} x JOIN users u ON u.id = x.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND x.date > ? AND x.date <= ?`, t, addDays(today, -84), today))
        n[11 - Math.floor((Date.parse(today) - Date.parse(r.date)) / (7 * 864e5))]++
      return n.map((value, i) => ({ date: addDays(today, (i - 11) * 7), value }))
    }
    // Ostatnie 12 ważeń osoby, z raportów i spoza nich; tego samego dnia ważniejszy jest raport
    const weighed = (id, max = 12, days = 180) => {
      const last = (sql) => db.all(sql + ' AND date > ? ORDER BY date DESC LIMIT ?', id, addDays(today, -days), max).map((x) => [x.date, x.value])
      const l = new Map([...last('SELECT date, value FROM weights WHERE client_id = ?'), ...last("SELECT date, json_extract(data, '$.weight') AS value FROM reports WHERE client_id = ?")])
      return [...l].sort((a, b) => a[0].localeCompare(b[0])).slice(-max).map(([date, value]) => ({ date, value }))
    }
    // Powody do pochwały z ostatniego tygodnia: okrągły trening, rocznica współpracy, pierwszy raz waga docelowa
    const wins = []
    for (const c of clients) {
      if (!c.joined || c.consent_off || !(c.workout >= day(-14))) continue
      const win = (kind, detail, date) => wins.push({ kind, clientId: c.id, name: c.name, photo: faceOf(c.id), detail, date })
      const w = db.get('SELECT COUNT(*) AS n, SUM(date > ?) AS fresh FROM workouts WHERE client_id = ?', day(-7), c.id)
      for (let n = w.n; n > w.n - w.fresh; n--) if (round(n)) { win('nth', n, db.get('SELECT date FROM workouts WHERE client_id = ? ORDER BY date, id LIMIT 1 OFFSET ?', c.id, n - 1).date); break }
      const months = [1, 3, 6, 12, 24, 36, 48, 60].find((m) => { const d = addMonths(c.start_date, m); return d <= today && d > day(-7) })
      if (months) win('time', months, addMonths(c.start_date, months))
      const kg = c.goal_kg && weighed(c.id, 1000, 3650), down = kg && kg[0]?.value > c.goal_kg, hit = kg && kg.length > 1 && kg[0].value !== c.goal_kg && kg.find((x) => down ? x.value <= c.goal_kg : x.value >= c.goal_kg)
      if (hit && hit.date > day(-7)) win('kg', c.goal_kg, hit.date)
    }
    const paid = Object.fromEntries(db.all('SELECT substr(paid, 1, 7) AS m, SUM(amount) AS n FROM payments WHERE trainer_id = ? AND paid IS NOT NULL GROUP BY m', t).map((r) => [r.m, r.n]))
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(today.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + i - 11); return d.toISOString().slice(0, 10) })
    res.json({
      today, alerts, wins: wins.sort((a, b) => b.date.localeCompare(a.date)), clients: clients.length, templates: db.get('SELECT COUNT(*) AS n FROM plans WHERE trainer_id = ? AND client_id IS NULL', t).n, planned: clients.some((c) => c.plan),
      series: { workouts: weekly('workouts'), reports: weekly('reports'), income: months.map((date) => ({ date, value: (paid[date.slice(0, 7)] || 0) / 100 })) },
      people: clients.map((c) => ({ id: c.id, name: c.name, photo: faceOf(c.id), workout: c.workout, weight: weighed(c.id) })),
      recent: db.all('SELECT w.id, w.client_id, w.day, w.date, w.effort, w.note, w.records, w.replied IS NOT NULL AS answered, u.name FROM workouts w JOIN users u ON u.id = w.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND w.by_trainer = 0 AND w.date >= ? ORDER BY w.date DESC, w.id DESC LIMIT 6', t, day(-3)).map((w) => ({ ...parse(w, 'records'), photo: faceOf(w.client_id) })),
      // Zajęcia grupowe to jeden wiersz, nie osobny dla każdej osoby
      events: db.all('SELECT e.*, u.name AS client FROM events e LEFT JOIN users u ON u.id = e.client_id WHERE e.trainer_id = ? AND e.date BETWEEN ? AND ? ORDER BY e.date, e.time, e.id', t, today, day(6)).filter((e, i, l) => !e.slot || l.findIndex((x) => x.slot === e.slot) === i)
        .map((e, i, l) => { const n = e.slot ? db.get("SELECT COUNT(*) AS n FROM events WHERE slot = ? AND answer != 'no'", e.slot).n : 1; return n > 1 ? { ...e, client: `osoby: ${n}`, answer: '' } : e }),
    })
  })

  const longDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const monday = () => addDays(day(), -((new Date(day() + 'T00:00:00Z').getUTCDay() + 6) % 7))
  const clientFields = (b, trainerId, id = 0) => ({
    name: v.text(b.name, 'imię i nazwisko', { max: 80 }), phone: v.text(b.phone, 'telefon', { max: 40, optional: true }),
    goal: v.text(b.goal, 'cel', { max: 500, optional: true }), health: v.text(b.health, 'zdrowie i ograniczenia', { max: 2000, optional: true }),
    report_every: v.num(b.report_every ?? 7, 'co ile dni raport', { min: 1, max: 90, int: true }), start_date: v.date(b.start_date || day(), 'data startu'),
    weekly: v.num(b.weekly ?? 0, 'treningi w tygodniu', { max: 14, optional: true, int: true }) ?? 0,
    goal_kg: v.num(b.goal_kg, 'waga docelowa', { min: 20, max: 400, optional: true }), tag: groupName(b.tag, trainerId, id),
    photos_every: v.num(b.photos_every ?? 0, 'co ile tygodni zdjęcia', { min: 0, max: 12, int: true }),
  })
  // Ile treningów w tygodniu wynika z planu: z dni tygodnia, a bez nich z liczby treningów
  const perWeek = "COALESCE(NULLIF((SELECT SUM(json_array_length(j.value, '$.dow')) FROM json_each(p.data, '$.days') j WHERE json_array_length(j.value, '$.items') > 0), 0), json_array_length(p.data, '$.days'))"
  // „online” i „Online” to ta sama grupa: zostaje pisownia, która już jest
  const groupName = (x, trainerId, id) => { const t = v.text(x, 'grupa', { max: 30, optional: true }); return t && (db.all('SELECT DISTINCT tag FROM users WHERE trainer_id = ? AND id <> ?', trainerId, id).find((r) => r.tag.toLowerCase() === t.toLowerCase())?.tag || t) }
  api.get('/clients', (req, res) => res.json(db.all(`SELECT u.id, u.name, u.email, u.goal, u.tag, u.archived, CASE WHEN u.away_from <= ? AND u.away_to >= ? THEN u.away_to END AS away, u.pass IS NOT NULL AS joined, EXISTS(SELECT 1 FROM packs WHERE client_id = u.id) AS packs, (SELECT id FROM photos WHERE user_id = u.id) AS photo, ${lastReport} AS last_report,
    (SELECT MAX(date) FROM workouts w WHERE w.client_id = u.id) AS last_workout,
    (SELECT name FROM plans p WHERE p.client_id = u.id AND p.active = 1) AS plan,
    (SELECT COUNT(*) FROM workouts w WHERE w.client_id = u.id AND w.date >= ?) AS week,
    COALESCE(NULLIF(u.weekly, 0), (SELECT ${perWeek} FROM plans p WHERE p.client_id = u.id AND p.active = 1), 0) AS week_goal,
    (SELECT COUNT(*) FROM messages m WHERE m.client_id = u.id AND m.from_trainer = 0 AND m.read = 0) AS unread,
    (SELECT CASE WHEN m.text != '' THEN m.text ELSE (SELECT CASE WHEN p.audio LIKE 'video/%' THEN 'Film' WHEN p.audio IS NOT NULL THEN 'Wiadomość głosowa' ELSE 'Zdjęcie' END FROM photos p WHERE p.message_id = m.id) END FROM messages m WHERE m.client_id = u.id ORDER BY id DESC LIMIT 1) AS last_message,
    (SELECT MAX(id) FROM messages m WHERE m.client_id = u.id) AS last_message_id
    FROM users u WHERE u.trainer_id = ? ORDER BY u.name COLLATE NOCASE`, day(), day(), monday(), req.user.id)))
  const addClient = (req, b, kit) => db.tx(() => {
    const f = clientFields(b, req.user.id), email = b.email ? freeEmail(v.email(b.email)) : null, invite = inviteCode()
    const c = { id: db.insert('users', { ...f, email, role: 'client', trainer_id: req.user.id, invite, invite_until: Date.now() + INVITE_MS }), name: f.name, invite }
    if (kit) giveKit(req, kit, c)
    if (b.lead) db.run('DELETE FROM leads WHERE id = ? AND trainer_id = ?', idOf(b.lead), req.user.id)
    return c
  })
  api.post('/clients', (req, res) => res.status(201).json({ id: addClient(req, req.body, req.body.kit ? kitOf(req, req.body.kit) : null).id }))
  // Cała lista naraz: błąd w jednym wierszu nie dodaje nikogo i mówi, o kogo chodzi
  api.post('/clients/many', (req, res) => {
    const list = v.few(req.body.list, 'osoby', 100), kit = req.body.kit ? kitOf(req, req.body.kit) : null
    if (!list.length) v.bad('Wybierz co najmniej jedną osobę.')
    res.status(201).json(db.tx(() => list.map(({ name, email, phone, goal, tag }) => {
      try { return addClient(req, { name, email, phone, goal, tag }, kit) } catch (e) { throw e instanceof HttpError ? new HttpError(e.status, `${String(name || 'Osoba bez nazwy').slice(0, 80)}: ${e.message}`) : e }
    })))
  })
  api.get('/clients/:id', (req, res) => {
    const { pass, trainer_id, role, recovery, questions, question_kinds, reminded, reminded_on, missed, feed, nagged, trained, pay_info, privacy, intake, phrases, muted, lesson, cycle, contact, sandbox, chat_off, page, page_on, page_text, ...c } = clientOf(req, req.params.id)
    const docs = (t) => db.all(`SELECT id, name, active, starts, since, held, updated FROM ${t} WHERE client_id = ? ORDER BY active DESC, starts IS NULL, starts, updated DESC`, c.id)
    const reports = reportsOf(c.id)
    res.json({
      ...c, cycle: cycle === 2 ? cycleOf({ ...c, cycle }) : null, away: awayOf(c), photo: faceOf(c.id), intake: intakeOf({ intake }), joined: !!pass, planDays: db.get(`SELECT ${perWeek} AS n FROM plans p WHERE client_id = ? AND active = 1`, c.id)?.n || 0, plans: docs('plans'), moves: movesOf(db.get('SELECT moves FROM plans WHERE client_id = ? AND active = 1', c.id)).filter((m) => m.to >= day()), diets: docs('diets'), reports, weights: weightsOf(c.id), sizes: sizesOf(c.id), food: foodOf(c.id, day(-90)), dishes: dishesOf(c.id), supps: suppsOf(c.id, day(-30)), tasks: tasksOf(c.id, day(-90)), meals: mealsOf(c.id), workouts: workoutsOf(c.id), oldBest: oldBest(c.id), habits: habitsOf(c.id), cues: cuesOf(c.id),
      nextReport: nextReport(c, reports[0]?.date),
      notes: db.all('SELECT id, text, created FROM notes WHERE client_id = ? ORDER BY id DESC', c.id),
      payments: db.all('SELECT * FROM payments WHERE client_id = ? ORDER BY due DESC', c.id), packs: packsOf(c.id),
    })
  })
  api.patch('/clients/:id', (req, res) => {
    const c = clientOf(req, req.params.id)
    const f = clientFields({ ...c, ...req.body }, req.user.id, c.id)
    const archived = 'archived' in req.body ? (req.body.archived ? 1 : 0) : c.archived
    db.run('UPDATE users SET name=?, phone=?, goal=?, health=?, report_every=?, start_date=?, weekly=?, goal_kg=?, tag=?, photos_every=?, archived=? WHERE id=?', ...Object.values(f), archived, c.id)
    // Do osoby z archiwum nic już samo nie wychodzi
    if (archived) db.run('DELETE FROM later WHERE client_id = ?', c.id)
    res.json({})
  })
  api.delete('/clients/:id', (req, res) => { db.run('DELETE FROM users WHERE id = ?', clientOf(req, req.params.id).id); res.json({}) })
  // Nowy link służy też do odzyskania dostępu: podopieczny ustawia nim nowe hasło.
  api.post('/clients/:id/invite', (req, res) => {
    const invite = inviteCode()
    db.run('UPDATE users SET invite = ?, invite_until = ? WHERE id = ?', invite, Date.now() + INVITE_MS, clientOf(req, req.params.id).id)
    res.json({ invite })
  })
  api.get('/clients/:id/export', (req, res) => {
    const c = clientOf(req, req.params.id)
    attach(res, `podopieczny-${c.id}.json`, 'application/json', JSON.stringify(exportOf(c, { ...(c.cycle === 2 && { cykl: cycleOf(c).list }), zdrowie: c.health, grupa: c.tag, notatki: db.all('SELECT text, created FROM notes WHERE client_id = ?', c.id) }), null, 2))
  })
  // Arkusze dla trenera: jeden wiersz to jedna seria albo jeden dzień pomiarów
  api.get('/clients/:id/treningi.csv', (req, res) => {
    const c = clientOf(req, req.params.id), kinds = { w: 'rozgrzewkowa', d: 'drop set', f: 'do upadku' }, rows = []
    for (const w of db.all('SELECT * FROM workouts WHERE client_id = ? ORDER BY date, id', c.id)) for (const i of JSON.parse(w.items)) i.sets.forEach((s, n) => rows.push([w.date, w.day, i.name, n + 1, kinds[s.t] || '', { l: 'lewa', r: 'prawa' }[s.side] || '', pl(s.w), pl(s.r), { s: 'sekundy', min: 'minuty', m: 'metry' }[i.u] || 'powtórzenia', s.rir, w.minutes, w.effort, i.note, w.note]))
    sheet(res, `treningi-${c.id}.csv`, ['Data', 'Trening', 'Ćwiczenie', 'Seria', 'Rodzaj serii', 'Strona', 'Ciężar, kg', 'Wynik', 'Jednostka', 'Zapas (RIR)', 'Czas treningu, min', 'Wysiłek 1–5', 'Uwaga do ćwiczenia', 'Uwaga do treningu'], rows)
  })
  api.get('/clients/:id/pomiary.csv', (req, res) => {
    const c = clientOf(req, req.params.id), by = {}, cols = [['weight', 'Waga, kg'], ['waist', 'Talia, cm'], ['hips', 'Biodra, cm'], ['chest', 'Klatka, cm'], ['arm', 'Ramię, cm'], ['thigh', 'Udo, cm']]
    const add = (date, x) => { by[date] = { ...by[date], ...x } }
    // Oceny i odpowiedzi z liczbą: każde pytanie to osobna kolumna
    const marks = Object.entries(v.SCORES).map(([k, l]) => [k, `${l[0].toUpperCase()}${l.slice(1)} 1–5`]), asked = []
    for (const r of reportsOf(c.id)) {
      const said = Object.fromEntries((r.data.answers || []).filter((x) => ['scale', 'number'].includes(x.kind)).map((x) => ['?' + x.q, x.a]))
      add(r.date, { ...r.data, ...said }); for (const k in said) if (!asked.some(([q]) => q === k)) asked.push([k, k.slice(1)])
    }
    cols.push(...marks, ...asked)
    for (const { date, ...x } of sizesOf(c.id)) add(date, x)
    for (const { date, value } of weightsOf(c.id)) add(date, { weight: value })
    sheet(res, `pomiary-${c.id}.csv`, ['Data', ...cols.map(([, l]) => l)], Object.keys(by).sort().map((d) => [d, ...cols.map(([k]) => pl(by[d][k]))]).filter((r) => r.slice(1).some(Boolean)))
  })
  api.get('/questions', (req, res) => {
    const l = JSON.parse(req.user.questions), kinds = JSON.parse(req.user.question_kinds)
    res.json(req.query.kinds ? l.map((q, i) => ({ q, kind: kinds[i] || '' })) : l)
  })
  api.put('/questions', (req, res) => {
    // Starsza wersja aplikacji wysyła same teksty: znane pytania zachowują wtedy swój rodzaj
    const was = JSON.parse(req.user.questions), kinds = JSON.parse(req.user.question_kinds), l = v.questions(req.body.questions)
    db.run('UPDATE users SET questions = ?, question_kinds = ? WHERE id = ?', JSON.stringify(l.map((x) => x.q)), JSON.stringify(l.map((x) => x.kind ?? kinds[was.indexOf(x.q)] ?? '')), req.user.id)
    res.json({})
  })
  // Trening prowadzony na miejscu: wpisuje go trener i tylko takie wpisy może potem zmieniać
  api.post('/clients/:id/workouts', (req, res) => {
    const c = clientOf(req, req.params.id)
    if (c.consent_off) v.bad('Ta osoba wycofała zgodę na przetwarzanie danych.')
    res.status(201).json(addWorkout(c.id, req.body, 1))
  })
  api.put('/clients/:id/away', (req, res) => { setAway(clientOf(req, req.params.id), req.body); res.json({}) })
  api.put('/clients/:id/measures', (req, res) => {
    const c = clientOf(req, req.params.id)
    if (c.consent_off) v.bad('Ta osoba wycofała zgodę na przetwarzanie danych.')
    res.json(setMeasures(c.id, req.body))
  })
  const ledWorkout = (req) => db.get('SELECT * FROM workouts WHERE id = ? AND by_trainer = 1 AND client_id IN (SELECT id FROM users WHERE trainer_id = ?)', idOf(req.params.id), req.user.id) || missing()
  api.put('/workouts/:id', (req, res) => res.json(fixWorkout(ledWorkout(req), req.body)))
  api.delete('/workouts/:id', (req, res) => { db.run('DELETE FROM workouts WHERE id = ?', ledWorkout(req).id); res.json({}) })
  api.get('/phrases', (req, res) => res.json(JSON.parse(req.user.phrases)))
  api.put('/phrases', (req, res) => { const l = v.phrases(req.body.phrases); db.run('UPDATE users SET phrases = ? WHERE id = ?', JSON.stringify(l), req.user.id); res.json(l) })
  api.post('/clients/:id/notes', (req, res) => {
    const c = clientOf(req, req.params.id)
    res.status(201).json({ id: db.insert('notes', { client_id: c.id, text: v.text(req.body.text, 'notatka', { max: 4000 }), created: now() }) })
  })
  api.post('/clients/:id/habits', (req, res) => {
    const c = clientOf(req, req.params.id)
    res.status(201).json({ id: db.insert('habits', { client_id: c.id, added: day(), ...habitRow(req.body) }) })
  })
  const habitRow = (b) => ({ name: v.text(b.name, 'nawyk', { max: 80 }), target: v.num(b.target, 'cel', { min: 0.01 }), unit: v.text(b.unit, 'jednostka', { max: 20, optional: true }), ...(b.dow !== undefined && { dow: JSON.stringify(v.dow(b.dow)) }) })
  for (const [t, row] of [['habits', habitRow], ['notes', (b) => ({ text: v.text(b.text, 'notatka', { max: 4000 }) })]]) api.put(`/${t}/:id`, (req, res) => {
    const f = row(req.body), r = db.run(`UPDATE ${t} SET ${Object.keys(f).map((k) => k + ' = ?')} WHERE id = ? AND client_id IN (SELECT id FROM users WHERE trainer_id = ?)`, ...Object.values(f), idOf(req.params.id), req.user.id)
    if (!r.changes) missing()
    res.json({})
  })
  const taskRow = (b) => ({ text: v.text(b.text, 'zadanie', { max: 300 }), due: b.due ? v.date(b.due) : null })
  const giveTask = (to, body) => {
    const row = taskRow(body), ids = db.tx(() => to.map((c) => db.insert('tasks', { client_id: c.id, ...row, created: now() })))
    to.forEach((c, i) => notify(c.id, 'Nowe zadanie od trenera', 'Otwórz, żeby zobaczyć szczegóły.', '/nawyki', `zadanie-${ids[i]}`))
    return ids
  }
  api.post('/clients/:id/tasks', (req, res) => res.status(201).json({ id: giveTask([clientOf(req, req.params.id)], req.body)[0] }))
  api.post('/tasks', (req, res) => res.status(201).json({ count: giveTask(people(req), req.body).length }))
  api.put('/tasks/:id', (req, res) => {
    const x = taskRow(req.body) // nowy termin, nowe przypomnienie
    if (!db.run('UPDATE tasks SET text = ?, reminded = CASE WHEN due IS ? THEN reminded ELSE 0 END, due = ? WHERE id = ? AND client_id IN (SELECT id FROM users WHERE trainer_id = ?)', x.text, x.due, x.due, idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  for (const t of ['notes', 'habits', 'tasks']) api.delete(`/${t}/:id`, (req, res) => {
    const r = db.run(`DELETE FROM ${t} WHERE id = ? AND client_id IN (SELECT id FROM users WHERE trainer_id = ?)`, idOf(req.params.id), req.user.id)
    if (!r.changes) missing()
    res.json({})
  })
  // Pusty komentarz usuwa poprzedni; o poprawkach nie powiadamiamy drugi raz
  api.put('/workouts/:id/reply', (req, res) => {
    const w = db.get('SELECT id, client_id, day, reply, replied FROM workouts WHERE id = ?', idOf(req.params.id)) || missing(), reply = v.text(req.body.reply, 'komentarz', { max: 2000, optional: true })
    clientOf(req, w.client_id)
    db.run('UPDATE workouts SET reply = ?, replied = ? WHERE id = ?', reply, reply ? w.replied || now() : null, w.id)
    if (reply && !w.reply) notify(w.client_id, 'Trener skomentował trening', w.day, `/trening#trening-${w.id}`, `komentarz-${w.id}`)
    res.json({})
  })
  // Ostatnie 7 dni każdej osoby obok poprzednich 7: decyzje podejmuje się na średnich, nie na jednym dniu
  api.get('/week', (req, res) => {
    const today = day(), cut = day(-7), start = day(-14), part = (a, b) => b ? Math.round(a / b * 100) : null
    const people = db.all(`SELECT u.id, u.name, u.away_from, u.away_to, (SELECT id FROM photos WHERE user_id = u.id) AS photo, COALESCE(NULLIF(u.weekly, 0), (SELECT ${perWeek} FROM plans p WHERE p.client_id = u.id AND p.active = 1), 0) AS goal FROM users u WHERE u.trainer_id = ? AND u.archived = 0 ORDER BY u.name COLLATE NOCASE`, req.user.id)
    res.json(people.map(({ away_from, away_to, ...u }) => {
      const both = (rows, f) => ({ now: f(rows.filter((r) => r.date > cut)), was: f(rows.filter((r) => r.date <= cut)) }), off = (d) => !!away_from && away_from <= d && away_to >= d
      const since = (sql) => db.all(`${sql} AND date > ? AND date <= ? ORDER BY date`, u.id, start, today)
      const marks = habitsOf(u.id).flatMap((h) => { const from = Object.keys(h.logs).sort()[0], l = []
        if (from) for (let n = -13; n <= 0; n++) { const d = day(n), hit = h.logs[d] >= h.target; if (d >= from && (!h.dow.length || h.dow.includes(dowOf(d))) && (hit || (n && !off(d)))) l.push({ date: d, hit }) }
        return l })
      const kg = new Map([...since('SELECT date, value FROM weights WHERE client_id = ?'), ...since("SELECT date, json_extract(data, '$.weight') AS value FROM reports WHERE client_id = ?")].filter((x) => x.value).map((x) => [x.date, x]))
      return { ...u, away: off(today) ? away_to : null,
        workouts: both(since('SELECT date FROM workouts WHERE client_id = ?'), (l) => l.length),
        meals: both(since('SELECT date, json_array_length(done) AS done, total FROM meal_logs WHERE client_id = ?'), (l) => part(l.reduce((s, x) => s + x.done, 0), l.reduce((s, x) => s + x.total, 0))),
        habits: both(marks, (l) => part(l.filter((x) => x.hit).length, l.length)),
        weight: both([...kg.values()], (l) => l.length ? Math.round(l.reduce((s, x) => s + x.value, 0) / l.length * 10) / 10 : null) }
    }))
  })
  // Do edytora planu: ostatni wynik w każdym ćwiczeniu i to, na co ta osoba zamieniła ćwiczenie z planu
  api.get('/clients/:id/last', (req, res) => {
    const last = {}, swaps = {}, met = new Set()
    for (const w of db.all('SELECT date, items, pain FROM workouts WHERE client_id = ? ORDER BY date DESC, id DESC LIMIT 60', clientOf(req, req.params.id).id)) {
      const pain = JSON.parse(w.pain || '[]')
      for (const i of JSON.parse(w.items)) {
        const sets = v.real(i.sets), plan = i.was || i.name
        if (sets.length) last[i.exerciseId] ??= { date: w.date, sets, ...(pain.includes(i.name) && { pain: true }) }
        if (!met.has(plan)) { met.add(plan); if (i.was) swaps[plan] = { date: w.date, name: i.name } }
      }
    }
    res.json({ last, swaps })
  })
  // Kto czeka na odpowiedź, od najdłużej czekającej osoby: po wysłaniu jednej trener przechodzi prosto do następnej
  api.get('/reports/waiting', (req, res) => res.json(db.all('SELECT u.id, u.name, MIN(r.date) AS date FROM reports r JOIN users u ON u.id = r.client_id WHERE u.trainer_id = ? AND u.archived = 0 AND r.replied IS NULL GROUP BY u.id ORDER BY date, u.id', req.user.id)))
  api.put('/reports/:id/reply', (req, res) => {
    const r = parse(db.get('SELECT id, client_id, replied, data, note, marks FROM reports WHERE id = ?', idOf(req.params.id))) || missing()
    clientOf(req, r.client_id)
    const marks = req.body.marks === undefined ? r.marks : JSON.stringify(v.marks(req.body.marks, r)), some = marks !== '{}'
    db.run('UPDATE reports SET reply = ?, replied = ?, marks = ? WHERE id = ?', v.text(req.body.reply, 'odpowiedź', { max: 4000, optional: some }) || 'Uwagi są przy odpowiedziach.', now(), marks, r.id)
    if (!r.replied) notify(r.client_id, 'Trener odpowiedział na raport', 'Otwórz, żeby przeczytać odpowiedź.', '/raporty', 'odpowiedz')
    res.json({})
  })

  // Usuwanie rekordów, których właścicielem jest trener
  const removable = (t) => api.delete(`/${t}/:id`, (req, res) => {
    if (!db.run(`DELETE FROM ${t} WHERE id = ? AND trainer_id = ?`, idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  ;['exercises', 'products', 'plans', 'diets', 'materials', 'challenges'].forEach(removable)

  const change = (req, t, row) => {
    const k = Object.keys(row)
    if (!db.run(`UPDATE ${t} SET ${k.map((c) => c + ' = ?')} WHERE id = ? AND trainer_id = ?`, ...Object.values(row), idOf(req.params.id), req.user.id).changes) missing()
  }
  const editable = (t, read) => {
    api.post(`/${t}`, (req, res) => res.status(201).json({ id: db.insert(t, { trainer_id: req.user.id, ...read(req.body) }) }))
    api.put(`/${t}/:id`, (req, res) => { change(req, t, read(req.body)); res.json({}) })
  }
  const challengeRow = (b) => {
    const start = v.date(b.start), end = v.date(b.end), kind = b.kind === 'own' ? 'own' : 'workouts'
    if (end < start) v.bad('Koniec nie może być przed początkiem.')
    if (end > addDays(start, 366)) v.bad('Wyzwanie może trwać najwyżej rok.')
    return { name: v.text(b.name, 'nazwa', { max: 80 }), about: v.text(b.about, 'opis', { max: 1000, optional: true }), kind, unit: kind === 'own' ? v.text(b.unit, 'co wpisują', { max: 20 }) : '', goal: v.num(b.goal, 'wspólny cel', { min: 1, max: 1e9, optional: true }), tag: v.text(b.tag, 'grupa', { max: 30, optional: true }), start, end }
  }
  api.get('/challenges', (req, res) => res.json(db.all(`SELECT ${CH} FROM challenges WHERE trainer_id = ? ORDER BY "end" < ?, CASE WHEN "end" < ? THEN '' ELSE start END, "end" DESC, id LIMIT 100`, req.user.id, day(), day()).map((c) => ({ ...c, rows: boardOf(c) }))))
  api.post('/challenges', (req, res) => {
    const row = challengeRow(req.body)
    if (row.end < day()) v.bad('Koniec wyzwania już minął.')
    if (db.get('SELECT COUNT(*) AS n FROM challenges WHERE trainer_id = ? AND "end" >= ?', req.user.id, day()).n >= 20) throw new HttpError(409, 'Trwa już 20 wyzwań. Zakończ albo usuń któreś z nich.')
    res.status(201).json({ id: db.insert('challenges', { trainer_id: req.user.id, ...row }) })
  })
  // Po dołączeniu pierwszej osoby nie zmieniamy tego, co się liczy
  api.put('/challenges/:id', (req, res) => {
    const c = db.get('SELECT id, kind FROM challenges WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing(), row = challengeRow(req.body)
    if (row.kind !== c.kind && db.get('SELECT 1 FROM challenge_members WHERE challenge_id = ?', c.id)) throw new HttpError(409, 'Ktoś już dołączył, więc nie można zmienić tego, co się liczy.')
    change(req, 'challenges', row); res.json({})
  })
  api.post('/challenges/:id/tell', (req, res) => {
    const c = db.get('SELECT id, name, tag FROM challenges WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing()
    const to = db.all("SELECT id FROM users WHERE trainer_id = ? AND archived = 0 AND pass IS NOT NULL AND consent_off IS NULL AND (? = '' OR tag = ?)", req.user.id, c.tag, c.tag)
    for (const u of to) notify(u.id, 'Nowe wyzwanie', c.name, '/wyzwania', `wyzwanie-${c.id}`)
    res.json({ count: to.length })
  })
  // Podopieczni, którzy już korzystają z aplikacji
  const using = (trainerId) => db.all('SELECT id, name, start_date FROM users WHERE trainer_id = ? AND archived = 0 AND pass IS NOT NULL AND consent_off IS NULL ORDER BY name COLLATE NOCASE', trainerId)
  api.get('/materials', (req, res) => {
    const who = using(req.user.id), read = db.all('SELECT r.material_id, r.client_id FROM material_reads r JOIN materials m ON m.id = r.material_id WHERE m.trainer_id = ?', req.user.id)
    res.json(materialsOf(req.user.id).map((m) => { const see = new Set(who.filter((u) => opened(m, u)).map((u) => u.id)); return { ...m, open: see.size, reads: read.filter((r) => r.material_id === m.id && see.has(r.client_id)).length } }))
  })
  api.get('/materials/:id/reads', (req, res) => {
    const m = db.get('SELECT id, after FROM materials WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing(), at = new Map(db.all('SELECT client_id, at FROM material_reads WHERE material_id = ?', m.id).map((r) => [r.client_id, r.at]))
    res.json(using(req.user.id).map((u) => ({ id: u.id, name: u.name, at: at.get(u.id) || null, opens: opened(m, u) ? null : addDays(u.start_date, m.after) })))
  })
  api.post('/materials/:id/tell', (req, res) => {
    const m = db.get('SELECT id, after FROM materials WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing()
    const to = using(req.user.id).filter((u) => opened(m, u))
    for (const c of to) notify(c.id, 'Nowy materiał od trenera', 'Otwórz, żeby przeczytać.', '/materialy', `material-${m.id}`)
    res.json({ count: to.length })
  })
  editable('materials', (b) => {
    const row = { title: v.text(b.title, 'tytuł', { max: 120 }), text: v.text(b.text, 'treść', { max: 10000, optional: true }), url: v.url(b.url), topic: v.text(b.topic, 'dział', { max: 60, optional: true }), after: Math.max(0, v.num(b.from ?? 1, 'dzień współpracy', { min: 1, max: 366, int: true }) - 1), updated: now() }
    return row.text || row.url ? row : v.bad('Dodaj treść albo link.')
  })
  editable('exercises', (b) => ({ name: v.text(b.name, 'nazwa', { max: 120 }), muscle: v.text(b.muscle, 'partia', { max: 40 }), equipment: v.text(b.equipment, 'sprzęt', { max: 60, optional: true }), tip: v.text(b.tip, 'wskazówka', { max: 1000, optional: true }), video: v.url(b.video), figure: EXERCISES.some(([n]) => n === b.figure) ? b.figure : '', unit: ['s', 'min', 'm'].includes(b.unit) ? b.unit : '' }))
  // Zamiana jednego ćwiczenia w wielu planach: najpierw lista, gdzie jest, potem podmiana w zaznaczonych
  const mine = (req, id) => db.get('SELECT id, name, unit FROM exercises WHERE id = ? AND (trainer_id IS NULL OR trainer_id = ?)', idOf(id), req.user.id) || missing()
  const plansWith = (req, id) => db.all('SELECT p.id, p.name, p.data, p.active, p.starts, u.name AS client FROM plans p LEFT JOIN users u ON u.id = p.client_id WHERE p.trainer_id = ? AND COALESCE(u.archived, 0) = 0 ORDER BY p.client_id IS NOT NULL, u.name COLLATE NOCASE, p.active DESC, p.name COLLATE NOCASE', req.user.id)
    .map((p) => parse(p)).map((p) => ({ ...p, days: p.data.days.filter((d) => d.items.some((i) => i.exerciseId === id)).map((d) => d.name) })).filter((p) => p.days.length)
  api.get('/exercises/:id/uses', (req, res) => res.json(plansWith(req, mine(req, req.params.id).id).map(({ data, ...p }) => p)))
  api.post('/exercises/:id/swap', (req, res) => {
    const x = mine(req, req.params.id), to = mine(req, req.body.to), pick = Array.isArray(req.body.plans) ? req.body.plans : []
    if (x.id === to.id) v.bad('Wybierz inne ćwiczenie.')
    if (x.unit !== to.unit) v.bad('Te ćwiczenia liczy się inaczej (powtórzenia, czas albo metry), więc zamień je w planie ręcznie.')
    const list = plansWith(req, x.id).filter((p) => pick.includes(p.id))
    if (!list.length) v.bad('Zaznacz co najmniej jeden plan.')
    db.tx(() => { for (const p of list) db.run('UPDATE plans SET data = ?, updated = ? WHERE id = ?', JSON.stringify({ ...p.data, days: p.data.days.map((d) => ({ ...d, items: d.items.map((i) => i.exerciseId === x.id ? { ...i, exerciseId: to.id, name: to.name } : i) })) }), now(), p.id) })
    res.json({ count: list.length })
  })
  // Dwa puste pola przywracają wskazówkę ze wspólnej bazy
  api.put('/exercises/:id/tip', (req, res) => {
    const e = db.get('SELECT id FROM exercises WHERE id = ? AND trainer_id IS NULL', idOf(req.params.id)) || missing()
    const tip = v.text(req.body.tip, 'wskazówka', { max: 1000, optional: true }), video = v.url(req.body.video)
    if (!tip && !video) db.run('DELETE FROM exercise_tips WHERE trainer_id = ? AND exercise_id = ?', req.user.id, e.id)
    else db.run('INSERT INTO exercise_tips VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET tip = excluded.tip, video = excluded.video', req.user.id, e.id, tip, video)
    res.json({})
  })
  editable('products', (b) => {
    return { ...per100(b), kind: v.text(b.kind, 'rodzaj', { max: 40, optional: true }) }
  })
  api.get('/products', (req, res) => res.json(productsFor(req.user.id)))

  // Odhaczone dziś posiłki są zapisane numerami: po zmianie kolejności idą za nazwą, a gdy zmieniła się tylko nazwa, zostają na miejscu
  const keepTicks = (diet, data) => {
    const log = db.get('SELECT done FROM meal_logs WHERE client_id = ? AND date = ? AND diet_id = ?', diet.client_id, day(), diet.id)
    if (!log) return
    const was = diet.data.meals.map((m) => m.name), is = data.meals.map((m) => m.name), at = v.versions(data.meals), used = new Set(), to = was.map((n) => { const k = is.findIndex((x, i) => x === n && !used.has(i)); if (k >= 0) used.add(k); return k })
    const done = JSON.parse(log.done).map((k) => to[k] >= 0 ? to[k] : was.length === is.length && !used.has(k) ? k : -1).filter((k) => k >= 0).filter((k, i, l) => l.findIndex((x) => at[x] === at[k]) === i)
    db.run('UPDATE meal_logs SET done = ? WHERE client_id = ? AND date = ?', JSON.stringify(done.sort((a, b) => a - b)), diet.client_id, day())
  }
  // Zestawy startowe
  const kitOf = (req, id) => parse(db.get('SELECT * FROM kits WHERE id = ? AND trainer_id = ?', idOf(id), req.user.id)) || missing()
  const template = (req, t, id) => id ? parse(db.get(`SELECT id, name, data FROM ${t} WHERE id = ? AND trainer_id = ? AND client_id IS NULL`, id, req.user.id)) : null
  const giveDoc = {}
  // Nawyk o tej samej nazwie zostaje taki, jaki jest; plan i dieta zastępują obecne tak samo jak przy zwykłym przypisaniu
  const giveKit = (req, { data: k }, c) => {
    for (const [t, id] of [['plans', k.planId], ['diets', k.dietId]]) { const d = template(req, t, id); if (d) giveDoc[t](req, d.name, d.data, c.id) }
    const have = new Set(db.all('SELECT name FROM habits WHERE client_id = ?', c.id).map((h) => h.name.toLowerCase()))
    for (const h of k.habits) if (!have.has(h.name.toLowerCase())) db.insert('habits', { client_id: c.id, added: day(), name: h.name, target: h.target, unit: h.unit, dow: JSON.stringify(h.dow) })
    for (const x of k.tasks) db.insert('tasks', { client_id: c.id, text: x.text, due: x.days === null ? null : addDays(day(), x.days), created: now() })
    const named = (text) => text.replace(/\{imi[eę]\}/gi, () => c.name.split(' ')[0])
    if (k.message && !c.chat_off) db.insert('messages', { client_id: c.id, from_trainer: 1, text: named(k.message), sent: now() })
    if (!c.chat_off) for (const x of k.letters || []) db.insert('later', { client_id: c.id, text: named(x.text), at: new Date(utc(addDays(day(), x.day), '09:00')).toISOString() })
  }
  const kitRow = (req) => {
    const b = req.body, ref = (t, id) => id ? (template(req, t, idOf(id)) || missing()).id : null
    const data = { planId: ref('plans', b.planId), dietId: ref('diets', b.dietId), habits: v.few(b.habits, 'nawyki', 10).map((h) => ({ name: v.text(h?.name, 'nawyk', { max: 80 }), target: v.num(h.target, 'cel', { min: 0.01 }), unit: v.text(h.unit, 'jednostka', { max: 20, optional: true }), dow: v.dow(h.dow ?? []) })),
      tasks: v.few(b.tasks, 'zadania', 10).map((x) => ({ text: v.text(x?.text, 'zadanie', { max: 300 }), days: v.num(x.days, 'ile dni na zadanie', { max: 365, int: true, optional: true }) })), message: v.text(b.message, 'powitanie', { max: 2000, optional: true }),
      // Wiadomości na kolejne dni: trafiają do zaplanowanych, więc trener może każdą odwołać
      letters: v.few(b.letters ?? [], 'wiadomości', 10).map((x) => ({ day: v.num(x?.day, 'dzień wiadomości', { min: 1, max: 90, int: true }), text: v.text(x.text, 'wiadomość', { max: 2000 }) })).sort((a, c) => a.day - c.day) }
    if (!data.planId && !data.dietId && !data.habits.length && !data.tasks.length && !data.message && !data.letters.length) v.bad('Dodaj do zestawu choć jedną rzecz.')
    return { name: v.text(b.name, 'nazwa', { max: 80 }), data: JSON.stringify(data) }
  }
  api.get('/kits', (req, res) => res.json(db.all('SELECT id, name, data FROM kits WHERE trainer_id = ? ORDER BY name COLLATE NOCASE', req.user.id).map((r) => parse(r)).map(({ data, ...k }) => {
    const plan = template(req, 'plans', data.planId), diet = template(req, 'diets', data.dietId)
    return { ...k, letters: [], ...data, plan: plan?.name || null, diet: diet?.name || null, planGone: !!data.planId && !plan, dietGone: !!data.dietId && !diet }
  })))
  api.post('/kits', (req, res) => {
    if (db.get('SELECT COUNT(*) AS n FROM kits WHERE trainer_id = ?', req.user.id).n >= 50) throw new HttpError(409, 'Masz już 50 zestawów. Usuń któryś z nich.')
    res.status(201).json({ id: db.insert('kits', { trainer_id: req.user.id, ...kitRow(req) }) })
  })
  api.put('/kits/:id', (req, res) => { kitOf(req, req.params.id); change(req, 'kits', kitRow(req)); res.json({}) })
  api.delete('/kits/:id', (req, res) => { db.run('DELETE FROM kits WHERE id = ?', kitOf(req, req.params.id).id); res.json({}) })
  api.post('/clients/:id/kit', (req, res) => {
    const c = clientOf(req, req.params.id), k = kitOf(req, req.body.kit)
    if (c.archived) v.bad('Ta osoba jest w archiwum.')
    db.tx(() => giveKit(req, k, c))
    if (k.data.message || k.data.habits.length || k.data.tasks.length) notify(c.id, 'Nowe rzeczy od trenera', 'Otwórz, żeby zobaczyć szczegóły.', '/', `zadanie-zestaw-${k.id}`)
    res.status(201).json({})
  })
  // Plany i diety mają ten sam cykl życia: szablon → kopia u podopiecznego → aktywacja
  for (const [t, clean] of [['plans', v.planData], ['diets', v.dietData]]) {
    const own = (req, id) => parse(db.get(`SELECT d.*, u.name AS client FROM ${t} d LEFT JOIN users u ON u.id = d.client_id WHERE d.id = ? AND d.trainer_id = ?`, idOf(id), req.user.id)) || missing()
    const activate = (id, clientId) => turnOn(t, id, clientId)
    // Dzisiaj albo brak daty: od razu; później: czeka na swój dzień
    const startOf = (b) => { const d = b.from ? v.date(b.from) : day(); if (d > addDays(day(), 366)) v.bad('Data startu może być najwyżej rok do przodu.'); return d > day() ? d : null }
    // Puste dokumenty pomijamy: trener dopiero zaczyna je układać
    const filled = (d) => (d.days || d.meals).some((x) => x.items.length)
    const announce = (clientId, data, from) => {
      if (clientId && filled(data)) notify(clientId, t === 'plans' ? 'Masz nowy plan treningowy' : 'Masz nową dietę', from ? `Zaczniesz: ${longDate(from)}.` : 'Otwórz, żeby zobaczyć szczegóły.', t === 'plans' ? '/trening' : '/dieta', t)
    }
    // Pusty dokument nie wypiera używanego: podopieczny zostałby bez planu, dopóki trener nie skończy układać
    const inUse = (clientId) => { const d = parse(db.get(`SELECT data FROM ${t} WHERE client_id = ? AND active = 1`, clientId)); return !!d && filled(d.data) }
    const create = (req, name, data, clientId, from = null) => { const id = store(req, name, data, clientId, from); announce(clientId, data, from); return id }
    const store = (req, name, data, clientId, from) => db.tx(() => {
      const id = db.insert(t, { trainer_id: req.user.id, client_id: clientId, name, data: JSON.stringify(data), updated: now(), starts: from })
      if (clientId && !from && (filled(data) || !inUse(clientId))) activate(id, clientId)
      return id
    })
    giveDoc[t] = create
    // Gotowe szablony: trener bierze kopię i zmienia ją po swojemu
    const ready = t === 'plans' ? PLANS : DIETS
    api.get(`/ready/${t}`, (req, res) => { const mine = new Set(db.all(`SELECT name FROM ${t} WHERE trainer_id = ? AND client_id IS NULL`, req.user.id).map((x) => x.name)); res.json(ready.map(([name, about], id) => ({ id, name, about, added: mine.has(name) }))) })
    api.post(`/ready/${t}`, (req, res) => {
      const [name, , data] = ready[v.num(req.body.id, 'szablon', { max: 1000, int: true })] || missing()
      const move = (i) => ({ exerciseId: db.get('SELECT id FROM exercises WHERE trainer_id IS NULL AND name = ?', i.name).id, ...i })
      res.status(201).json({ id: create(req, name, t === 'plans' ? { ...data, days: data.days.map((d) => ({ ...d, items: d.items.map(move) })) } : data, null) })
    })
    api.get(`/${t}`, (req, res) => res.json(db.all(`SELECT * FROM ${t} WHERE trainer_id = ? AND client_id IS NULL ORDER BY name COLLATE NOCASE`, req.user.id).map((r) => withFibre(parse(r)))))
    api.get(`/${t}/:id`, (req, res) => { const x = withFibre(own(req, req.params.id)); res.json(x.client_id ? { ...x, away: awayOf(db.get('SELECT away_from, away_to FROM users WHERE id = ?', x.client_id)) } : x) })
    api.post(`/${t}`, (req, res) => {
      const clientId = req.body.clientId ? clientOf(req, req.body.clientId).id : null
      res.status(201).json({ id: create(req, v.text(req.body.name, 'nazwa', { max: 120 }), clean(req.body.data), clientId) })
    })
    api.put(`/${t}/:id`, (req, res) => {
      const d = own(req, req.params.id), data = clean(req.body.data), updated = now()
      // base: wersja, od której zaczęto edycję; inna w bazie oznacza zapis z drugiego okna albo urządzenia
      if (req.body.base && req.body.base !== d.updated) throw new HttpError(409, 'Nie zapisano: w międzyczasie powstała nowsza wersja.')
      db.run(`UPDATE ${t} SET name = ?, data = ?, updated = ? WHERE id = ?`, v.text(req.body.name, 'nazwa', { max: 120 }), JSON.stringify(data), updated, d.id)
      if (t === 'diets' && d.active) keepTicks(d, data)
      if (d.starts && !filled(data)) db.run(`UPDATE ${t} SET starts = NULL WHERE id = ?`, d.id) // opróżniony plan nie może sam się włączyć
      if (d.active && !filled(d.data)) announce(d.client_id, data)
      res.json({ updated })
    })
    // Jeden szablon dla wielu osób: każda dostaje własną kopię
    api.post(`/${t}/:id/assign`, (req, res) => {
      const d = own(req, req.params.id), ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids)] : []
      if (!ids.length || ids.length > 500) v.bad('Wybierz co najmniej jedną osobę.')
      const to = ids.map((id) => clientOf(req, id)).filter((c) => !c.archived), from = startOf(req.body)
      for (const c of to) create(req, d.name, d.data, c.id, from)
      res.status(201).json({ count: to.length })
    })
    // clientId null zapisuje kopię jako szablon
    api.post(`/${t}/:id/copy`, (req, res) => {
      const d = own(req, req.params.id)
      const clientId = req.body.clientId ? clientOf(req, req.body.clientId).id : null
      res.status(201).json({ id: create(req, d.name, d.data, clientId, clientId && startOf(req.body)) })
    })
    api.post(`/${t}/:id/activate`, (req, res) => {
      const d = own(req, req.params.id)
      if (!d.client_id) v.bad('Szablon trzeba najpierw przypisać podopiecznemu.')
      if (d.active) return res.json({})
      if (!filled(d.data)) v.bad(t === 'plans' ? 'Najpierw dodaj ćwiczenia do planu.' : 'Najpierw dodaj produkty do diety.')
      const from = startOf(req.body)
      if (from) db.run(`UPDATE ${t} SET starts = ? WHERE id = ?`, from, d.id); else activate(d.id, d.client_id)
      announce(d.client_id, d.data, from)
      res.json({})
    })
    api.delete(`/${t}/:id/start`, (req, res) => { db.run(`UPDATE ${t} SET starts = NULL WHERE id = ?`, own(req, req.params.id).id); res.json({}) })
  }

  api.get('/events', (req, res) => res.json(db.all('SELECT e.*, u.name AS client FROM events e LEFT JOIN users u ON u.id = e.client_id WHERE e.trainer_id = ? AND e.date BETWEEN ? AND ? ORDER BY e.date, e.time',
    req.user.id, v.date(req.query.from), v.date(req.query.to))))
  // Treningi wszystkich podopiecznych w wybranych dniach: zrobione i te ze stałym dniem w planie, a do tego przerwy
  // Zrobione, zaplanowane, opuszczone i przerwy wszystkich podopiecznych, dzień po dniu
  const agendaOf = (trainerId, from, to) => {
    const today = day(), days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5)
    const people = db.all('SELECT u.id, u.name, u.away_from, u.away_to, p.data, p.moves, p.since FROM users u LEFT JOIN plans p ON p.client_id = u.id AND p.active = 1 WHERE u.trainer_id = ? AND u.archived = 0 AND u.consent_off IS NULL ORDER BY u.name COLLATE NOCASE', trainerId)
    const done = db.all('SELECT w.client_id, w.date, w.day FROM workouts w JOIN users u ON u.id = w.client_id WHERE u.trainer_id = ? AND w.date BETWEEN ? AND ? ORDER BY w.id', trainerId, from, to), out = []
    for (const u of people) {
      const mine = done.filter((w) => w.client_id === u.id), plan = u.data ? JSON.parse(u.data).days.filter((x) => x.dow?.length && x.items.length) : [], moves = plan.length ? movesOf(u) : []
      for (let i = 0; i <= days; i++) {
        const date = addDays(from, i), did = mine.filter((w) => w.date === date), off = !!u.away_from && u.away_from <= date && u.away_to >= date, add = (state, name) => out.push({ date, id: u.id, name: u.name, state, day: name })
        for (const w of did) add('done', w.day)
        if (off) { if (!did.length) add('away', ''); continue }
        // Wczorajszy i starszy bez wpisu to opuszczony; przed startem obecnego planu nie wiadomo, co było zaplanowane
        if ((!u.since || date >= u.since) && (date >= today || !(JSON.parse(u.data || '{}').mine >= date))) for (const x of plan) if (onDay(x, date, moves) && !did.some((w) => w.day === x.name) && !(did.length && date < today)) add(date < today ? 'missed' : 'plan', x.name)
      }
    }
    return out
  }
  api.get('/agenda', (req, res) => {
    const from = v.date(req.query.from), to = v.date(req.query.to), days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5)
    if (days < 0 || days > 31) v.bad('Wybierz najwyżej 31 dni.')
    res.json(agendaOf(req.user.id, from, to))
  })
  const eventFor = (req) => ({ client_id: req.body.clientId ? clientOf(req, req.body.clientId).id : null, ...eventRow(req.body), ...(req.body.pack !== undefined && { counts: req.body.pack === 'on' || req.body.pack === true ? 1 : 0 }) })
  const eventNews = (title, e) => { if (e.client_id && e.date >= day()) notify(e.client_id, title, eventText(e), '/', 'spotkanie') }
  api.post('/events', (req, res) => {
    const row = eventFor(req), weeks = v.num(req.body.weeks ?? 1, 'liczba tygodni', { min: 1, max: 26, int: true }), series = weeks > 1 ? now() : null
    db.tx(() => { for (let i = 0; i < weeks; i++) db.insert('events', { trainer_id: req.user.id, ...row, date: addDays(row.date, i * 7), series }) })
    eventNews(weeks > 1 ? `Nowe spotkania (${weeks})` : 'Nowe spotkanie', row)
    res.status(201).json({})
  })
  const eventOf = (req) => db.get('SELECT * FROM events WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing()
  api.put('/events/:id', (req, res) => {
    const old = eventOf(req), row = eventFor(req), moved = old.date !== row.date || old.time !== row.time, same = old.client_id === row.client_id
    // Zaznaczone odliczanie przy odwołanym spotkaniu: odlicz mimo to
    if (row.counts === 1 && same && !moved && old.answer === 'no') row.counts = 2
    change(req, 'events', { ...row, ...((moved || !same) && { slot: null }), ...(moved && { reminded: 0 }), ...(moved || !same ? { answer: '' } : old.answer === 'ask' && { answer: 'yes' }) })
    if (old.client_id && old.client_id !== row.client_id) eventNews('Spotkanie odwołane', old)
    if (old.client_id !== row.client_id) eventNews('Nowe spotkanie', row)
    else if (moved) eventNews(old.answer === 'ask' ? 'Trener proponuje inny termin' : 'Zmiana terminu spotkania', row)
    else if (old.answer === 'ask') eventNews('Termin przyjęty', row)
    res.json({})
  })
  api.post('/events/:id/accept', (req, res) => {
    const e = eventOf(req)
    if (e.answer === 'ask') { db.run("UPDATE events SET answer = 'yes' WHERE id = ?", e.id); eventNews('Termin przyjęty', e) }
    res.json({})
  })
  // ?rest=1: razem z kolejnymi z tej samej serii
  api.delete('/events/:id', (req, res) => {
    const e = eventOf(req), n = req.query.rest && e.series ? db.run('DELETE FROM events WHERE trainer_id = ? AND series = ? AND (date >= ? OR id = ?)', req.user.id, e.series, e.date, e.id).changes : db.run('DELETE FROM events WHERE id = ?', e.id).changes
    eventNews(n > 1 ? `Odwołane spotkania (${n})` : e.answer === 'ask' ? 'Ten termin nie pasuje trenerowi' : 'Spotkanie odwołane', e)
    res.json({ count: n })
  })
  const slotRow = (b) => ({ ...eventRow(b), seats: v.num(b.seats, 'liczba miejsc', { min: 1, max: 100, int: true }), tag: v.text(b.tag, 'grupa', { max: 40, optional: true }), cutoff: v.num(b.cutoff ?? 12, 'czas na rezygnację', { min: 0, max: 168, int: true }), counts: b.pack === false ? 0 : 1 })
  const slotOf = (req) => db.get('SELECT * FROM slots WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing()
  api.get('/slots', (req, res) => res.json(slotsOf(req.user.id, v.date(req.query.from), v.date(req.query.to))))
  // row: ile terminów jeden po drugim tego samego dnia, weeks: przez ile tygodni
  api.post('/slots', (req, res) => {
    const t = req.user.id, s = slotRow(req.body), row = v.num(req.body.row ?? 1, 'liczba terminów', { min: 1, max: 16, int: true }), weeks = v.num(req.body.weeks ?? 1, 'liczba tygodni', { min: 1, max: 26, int: true }), series = weeks > 1 ? now() : null
    if (clock(s.time) + s.minutes * row > 1440) v.bad('Ostatni termin kończyłby się po północy.')
    if (s.date < day()) v.bad('Wybierz dzień od dzisiaj.')
    if (db.get('SELECT COUNT(*) AS n FROM slots WHERE trainer_id = ? AND date >= ?', t, day()).n + row * weeks > 500) v.bad('Możesz mieć najwyżej 500 przyszłych terminów.')
    db.tx(() => { for (let w = 0; w < weeks; w++) for (let i = 0; i < row; i++) { const m = clock(s.time) + i * s.minutes; db.insert('slots', { trainer_id: t, ...s, date: addDays(s.date, w * 7), time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, series }) } })
    if (req.body.tell) for (const c of db.all('SELECT id FROM users WHERE trainer_id = ? AND archived = 0 AND pass IS NOT NULL AND consent_off IS NULL AND (? = \'\' OR tag = ?)', t, s.tag, s.tag)) notify(c.id, 'Nowe terminy do wyboru', eventText(s), '/spotkania', 'spotkanie-wolne')
    res.status(201).json({ count: row * weeks })
  })
  api.put('/slots/:id', (req, res) => {
    const old = slotOf(req), s = slotRow(req.body), moved = old.date !== s.date || old.time !== s.time, people = db.all("SELECT * FROM events WHERE slot = ? AND answer != 'no'", old.id)
    if (people.length > s.seats) v.bad(`Zapisane osoby: ${people.length}. Zostaw co najmniej tyle miejsc.`)
    db.tx(() => {
      change(req, 'slots', s)
      db.run(`UPDATE events SET title = ?, date = ?, time = ?, minutes = ?${moved ? ", reminded = 0, answer = ''" : ''} WHERE slot = ?`, s.title, s.date, s.time, s.minutes, old.id)
    })
    if (moved) for (const e of people) eventNews('Zmiana terminu spotkania', { ...s, client_id: e.client_id })
    res.json({})
  })
  // Trener dopisuje osobę sam; wypisuje ją usunięciem spotkania
  api.post('/slots/:id/people', (req, res) => {
    const s = slotOf(req), c = clientOf(req, req.body.clientId)
    db.tx(() => {
      const in_ = db.all("SELECT client_id, answer FROM events WHERE slot = ? AND answer != 'no'", s.id)
      if (in_.some((e) => e.client_id === c.id)) throw new HttpError(409, 'Ta osoba jest już zapisana.')
      if (in_.length >= s.seats) throw new HttpError(409, 'Nie ma już wolnych miejsc.')
      join(s, c, '')
    })
    eventNews('Nowe spotkanie', { ...s, client_id: c.id })
    res.status(201).json({})
  })
  // Przyszłe zapisy znikają razem z terminem, a odbyte spotkania zostają w kalendarzu i w pakietach
  api.delete('/slots/:id', (req, res) => {
    const s = slotOf(req), all = req.query.rest && s.series ? db.all('SELECT * FROM slots WHERE trainer_id = ? AND series = ? AND time = ? AND (date >= ? OR id = ?)', req.user.id, s.series, s.time, s.date, s.id) : [s], off = []
    db.tx(() => { for (const x of all) { if (untilStart(x) > 0) { off.push(...db.all('SELECT * FROM events WHERE slot = ?', x.id)); db.run('DELETE FROM events WHERE slot = ?', x.id) } db.run('DELETE FROM slots WHERE id = ?', x.id) } })
    for (const id of new Set(off.map((e) => e.client_id))) { const mine = off.filter((e) => e.client_id === id); eventNews(mine.length > 1 ? `Odwołane spotkania (${mine.length})` : 'Spotkanie odwołane', mine[0]) }
    res.json({ count: all.length })
  })
  api.get('/gone', (req, res) => res.json(db.all('SELECT id, name, at, paid FROM gone WHERE trainer_id = ? ORDER BY id DESC', req.user.id).map((g) => parse(g, 'paid'))))
  api.delete('/gone/:id', (req, res) => { if (!db.run('DELETE FROM gone WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id).changes) missing(); res.json({}) })
  // --- właściciel aplikacji ---
  const boss = express.Router()
  api.use('/owner', (req, res, next) => { if (owner()?.id !== req.user.id) throw new HttpError(403, 'Brak dostępu.'); next() }, boss)
  const STORE = { trainer: 'sklep-trener@example.com', client: 'sklep-klient@example.com' }
  boss.get('/', (req, res) => res.json({ contact: req.user.contact, flags: db.all("SELECT * FROM flags WHERE reason != 'app' ORDER BY id DESC"), ideas: db.all("SELECT id, reporter, text AS phone, note, created FROM flags WHERE reason = 'app' ORDER BY id DESC LIMIT 200"), store: db.get('SELECT 1 FROM users WHERE sandbox = 1') ? STORE : null }))
  boss.put('/contact', (req, res) => { const contact = v.text(req.body.contact, 'kontakt', { max: 500, optional: true }); db.run('UPDATE users SET contact = ? WHERE id = ?', contact, req.user.id); res.json({ contact }) })
  boss.delete('/flags/:id', (req, res) => { if (!db.run('DELETE FROM flags WHERE id = ?', idOf(req.params.id)).changes) missing(); res.json({}) })
  // Konto testowe dla osoby sprawdzającej w sklepie: osobny trener z fikcyjnymi podopiecznymi. keep odświeża dane bez zmiany hasła.
  boss.post('/store', slow, async (req, res) => {
    const was = req.body.keep ? db.get('SELECT pass FROM users WHERE sandbox = 1')?.pass : null, password = was ? undefined : inviteCode(12), pass = was || await hashPassword(password)
    db.tx(() => { db.run('DELETE FROM users WHERE sandbox = 1'); fillDemo(db, { pass, sandbox: 1, mail: (m) => m === 'trener@demo.pl' ? STORE.trainer : m === 'klient@demo.pl' ? STORE.client : `sklep-${m.split('@')[0]}@example.com` }) })
    res.status(201).json({ ...STORE, password })
  })
  boss.delete('/store', (req, res) => { db.run('DELETE FROM users WHERE sandbox = 1'); res.json({}) })

  // Adres strony trenera: z imienia i nazwiska, a potem taki, jaki trener wpisze
  const slug = (x) => String(x).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '')
  const taken = (code, id) => db.get('SELECT 1 FROM users WHERE page = ? AND id <> ?', code, id)
  const freePage = (u) => { const base = slug(u.name).padEnd(3, 'x').slice(0, 36); for (let n = 1; ; n++) { const c = n > 1 ? `${base}-${n}` : base; if (!taken(c, u.id)) return c } }
  api.get('/page', (req, res) => res.json({ on: !!req.user.page_on, code: req.user.page || freePage(req.user), text: req.user.page_text }))
  api.put('/page', (req, res) => {
    const on = req.body.on ? 1 : 0, code = slug(v.text(req.body.code, 'adres strony', { max: 60 })), text = v.text(req.body.text, 'kilka słów o Tobie', { max: 1500, optional: true })
    if (code.length < 3) v.bad('Adres strony musi mieć co najmniej 3 litery lub cyfry.')
    if (taken(code, req.user.id)) throw new HttpError(409, 'Ten adres jest już zajęty. Wpisz inny.')
    db.run('UPDATE users SET page = ?, page_on = ?, page_text = ? WHERE id = ?', code, on, text, req.user.id)
    res.json({ on: !!on, code, text })
  })
  const LEAD_DAYS = 90
  app.forget = () => { db.run('DELETE FROM leads WHERE created < ?', new Date(Date.now() - LEAD_DAYS * 864e5).toISOString()); db.run('DELETE FROM photos WHERE food_client IS NOT NULL AND food_date < ?', day(-60)) }
  api.get('/leads', (req, res) => { app.forget(); res.json(db.all('SELECT id, name, email, phone, text, created FROM leads WHERE trainer_id = ? ORDER BY id DESC', req.user.id)) })
  api.delete('/leads/:id', (req, res) => { if (!db.run('DELETE FROM leads WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id).changes) missing(); res.json({}) })
  api.get('/privacy', (req, res) => res.json({ text: privacyText(req.user), own: !!req.user.privacy }))
  api.put('/privacy', (req, res) => { db.run('UPDATE users SET privacy = ? WHERE id = ?', v.text(req.body.text, 'informacja o danych', { max: 20000, optional: true }), req.user.id); res.json({}) })
  api.get('/pay-info', (req, res) => res.json({ text: req.user.pay_info }))
  api.put('/pay-info', (req, res) => { db.run('UPDATE users SET pay_info = ? WHERE id = ?', v.text(req.body.text, 'dane do wpłat', { max: 500, optional: true }), req.user.id); res.json({}) })
  api.get('/payments', (req, res) => res.json(db.all('SELECT p.*, u.name AS client FROM payments p JOIN users u ON u.id = p.client_id WHERE p.trainer_id = ? ORDER BY p.due DESC, p.id DESC', req.user.id)))
  api.get('/payments/export', (req, res) => {
    const rows = db.all('SELECT u.name, p.title, p.amount, p.due, p.paid FROM payments p JOIN users u ON u.id = p.client_id WHERE p.trainer_id = ? ORDER BY p.due, p.id', req.user.id)
    sheet(res, 'platnosci.csv', ['Podopieczny', 'Tytuł', 'Kwota', 'Termin', 'Opłacono'], rows.map((r) => [r.name, r.title, (r.amount / 100).toFixed(2).replace('.', ','), r.due, r.paid]))
  })
  const paymentRow = (req) => ({ client_id: clientOf(req, req.body.clientId).id, title: v.text(req.body.title, 'tytuł', { max: 120 }), amount: Math.round(v.num(req.body.amount, 'kwota', { min: 0.01, max: 1e6 }) * 100), due: v.date(req.body.due, 'termin') })
  const packRow = (b) => {
    const row = { total: v.num(b.total, 'liczba spotkań', { min: 1, max: 500, int: true }), start: v.date(b.start, 'od kiedy'), until: b.until ? v.date(b.until, 'ważny do') : null }
    return row.until && row.until < row.start ? v.bad('Koniec ważności jest wcześniej niż początek.') : row
  }
  api.post('/clients/:id/packs', (req, res) => {
    const c = clientOf(req, req.params.id), row = packRow(req.body), pay = req.body.amount ? { ...paymentRow({ user: req.user, body: { clientId: c.id, title: `Pakiet spotkań: ${row.total}`, amount: req.body.amount, due: row.start } }) } : null
    const id = db.tx(() => { if (pay) db.insert('payments', { trainer_id: req.user.id, ...pay }); return db.insert('packs', { trainer_id: req.user.id, client_id: c.id, ...row }) })
    if (pay) notify(c.id, 'Nowa płatność', 'Otwórz, żeby zobaczyć kwotę i termin.', '/platnosci', 'platnosc')
    res.status(201).json({ id })
  })
  api.put('/packs/:id', (req, res) => { change(req, 'packs', packRow(req.body)); res.json({}) })
  api.delete('/packs/:id', (req, res) => { if (!db.run('DELETE FROM packs WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id).changes) missing(); res.json({}) })
  api.post('/payments', (req, res) => {
    const row = paymentRow(req), months = v.num(req.body.months ?? 1, 'liczba miesięcy', { min: 1, max: 24, int: true }), series = months > 1 ? now() : null
    const ids = db.tx(() => Array.from({ length: months }, (_, i) => db.insert('payments', { trainer_id: req.user.id, ...row, due: addMonths(row.due, i), series })))
    notify(row.client_id, 'Nowa płatność', 'Otwórz, żeby zobaczyć kwotę i termin.', '/platnosci', 'platnosc')
    res.status(201).json({ id: ids[0] })
  })
  // ?rest=1: razem z kolejnymi z serii; opłacone zostają w ewidencji
  api.delete('/payments/:id', (req, res) => {
    const p = db.get('SELECT * FROM payments WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing()
    const n = db.run('DELETE FROM payments WHERE id = ? OR (? AND trainer_id = ? AND series = ? AND due > ? AND paid IS NULL)', p.id, req.query.rest ? 1 : 0, req.user.id, p.series, p.due).changes
    res.json({ count: n })
  })
  api.put('/payments/:id', (req, res) => {
    const row = paymentRow(req), old = db.get('SELECT due FROM payments WHERE id = ? AND trainer_id = ?', idOf(req.params.id), req.user.id) || missing()
    change(req, 'payments', { ...row, ...(old.due !== row.due && { reminded: 0 }) }) // nowy termin, nowe przypomnienie
    res.json({})
  })
  api.patch('/payments/:id', (req, res) => {
    const paid = req.body.paid ? v.date(req.body.paid) : null
    if (!db.run('UPDATE payments SET paid = ? WHERE id = ? AND trainer_id = ?', paid, idOf(req.params.id), req.user.id).changes) missing()
    res.json({})
  })
  api.use(() => missing())

  const dist = resolve(import.meta.dirname, '../dist')
  if (existsSync(dist)) {
    // Pliki w /assets mają skrót treści w nazwie, więc przeglądarka może trzymać je na stałe
    app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '365d' }), (req, res) => { res.status(404).type('text').send('Nie znaleziono.') })
    // Potwierdza Androidowi, że aplikacja ze sklepu lub pliku należy do tej strony (katalogi z kropką są domyślnie pomijane)
    app.use('/.well-known', express.static(resolve(dist, '.well-known')), (req, res) => { res.status(404).type('text').send('Nie znaleziono.') })
    app.use(express.static(dist))
    // Telefony z poprzednią wersją pytają jeszcze o dawne ikony
    app.get(/^\/icon(-\d+\.png|\.svg)$/, (req, res) => res.redirect('/logo' + req.params[0]))
    // Link do strony trenera wklejony na czacie albo na Instagramie pokazuje jego imię, nie nazwę aplikacji
    const shell = readFileSync(resolve(dist, 'index.html'), 'utf8'), esc = (x) => x.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
    app.get('/trener/:code', (req, res) => {
      const t = pageOf(req.params.code), title = t && esc(`${t.name}: zacznij współpracę`), lead = t && esc(t.page_text.replace(/\s+/g, ' ').slice(0, 180) || 'Plan treningowy, dieta i stały kontakt z trenerem.')
      res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).send(!t ? shell : shell.replace(/<title>.*?<\/title>/, () => `<title>${title}</title><meta property="og:title" content="${title}"><meta property="og:description" content="${lead}">`).replace(/(<meta name="description" content=")[^"]*/, (_, a) => a + lead))
    })
    app.use((req, res, next) => req.method === 'GET' ? res.sendFile('index.html', { root: dist }) : next())
  }
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    const status = err.status || 500
    if (status >= 500 && status !== 503) console.error(err)
    const msg = err instanceof HttpError ? err.message : status === 413 ? 'Przesłane pliki są za duże.' : status < 500 ? 'Nieprawidłowe żądanie.' : 'Błąd serwera. Spróbuj ponownie.'
    res.status(status).json({ error: msg })
  })
  const guidesDue = (u) => !!db.get('SELECT 1 FROM materials m WHERE trainer_id = ? AND after = ? AND NOT EXISTS (SELECT 1 FROM material_reads r WHERE r.material_id = m.id AND r.client_id = ?)', u.trainer_id, dayNo(u), u.id)
  // Przypomnienia o raporcie, spotkaniu i płatności: raz na termin, w ciągu dnia. Uruchamia je index.js, gdy serwer nie śpi.
  // Cisza w nawykach: ostatni wpis (albo dzień dodania nawyku), po którym minęły już co najmniej trzy dni z nawykiem. Dni przerwy się nie liczą.
  const quietHabits = (u) => {
    const list = db.all('SELECT dow, added FROM habits WHERE client_id = ? AND added IS NOT NULL', u.id).map((h) => ({ added: h.added, dow: JSON.parse(h.dow) }))
    if (!list.length) return ''
    const last = db.get('SELECT MAX(l.date) AS d FROM habit_logs l JOIN habits h ON h.id = l.habit_id WHERE h.client_id = ?', u.id).d, from = [last, list.map((h) => h.added).sort()[0]].filter(Boolean).sort().at(-1)
    const due = (date) => !(u.away_from <= date && u.away_to >= date) && list.some((h) => h.added <= date && (!h.dow.length || h.dow.includes(dowOf(date))))
    let n = 0
    for (let k = -1; k >= -30 && day(k) > from && n < 3; k--) if (due(day(k))) n++
    return n >= 3 && due(day()) ? from : ''
  }
  // Wczorajszy trening z planu, którego nie ma ani wpisanego, ani przełożonego
  const lostDay = (u, plan) => {
    const d = day(-1), moves = movesOf(plan)
    if (plan.since && plan.since >= d || u.away_from <= d && u.away_to >= d) return false
    const { days, mine } = JSON.parse(plan.data)
    if (mine >= d) return false
    return !days.some((x) => onDay(x, day(), moves)) && days.some((x) => onDay(x, d, moves) && !db.get('SELECT 1 FROM workouts WHERE client_id = ? AND date >= ? AND (day = ? OR date >= ?)', u.id, day(-3), x.name, d))
  }
  app.remind = (hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: process.env.TZ_APP || 'Europe/Warsaw', hour: '2-digit', hourCycle: 'h23' }).format(Date.now()))) => {
    if (!paused()) app.forget()
    if (!push || paused() || hour < 8 || hour >= 21) return
    for (const u of db.all(`SELECT u.*, ${lastReport} AS last FROM users u WHERE u.role = 'client' AND u.archived = 0 AND EXISTS (SELECT 1 FROM push_subs p WHERE p.user_id = u.id)`)) {
      // Trening ze stałym dniem tygodnia: raz, najpóźniej przed wieczorem i tylko gdy jeszcze go nie ma
      const today = day(), plan = db.get('SELECT data, moves, since FROM plans WHERE client_id = ? AND active = 1', u.id)
      if (hour < 18 && !isAway(u) && u.trained !== today && !u.consent_off && !db.get('SELECT 1 FROM workouts WHERE client_id = ? AND date = ?', u.id, today)
        && plan && JSON.parse(plan.data).days.some((x) => onDay(x, today, movesOf(plan)))) {
        db.run('UPDATE users SET trained = ? WHERE id = ?', today, u.id)
        notify(u.id, 'Masz dziś trening', 'Otwórz, żeby zobaczyć ćwiczenia.', '/trening', 'trening')
      } else if (hour >= 10 && !isAway(u) && u.trained !== today && !u.consent_off && plan && !(u.missed > day(-7)) && lostDay(u, plan)) {
        // Najwyżej raz na tydzień i nie w dniu kolejnego treningu: ma pomóc wrócić, a nie wypominać
        db.run('UPDATE users SET missed = ? WHERE id = ?', today, u.id)
        notify(u.id, 'Wczoraj wypadł trening', 'Możesz go przełożyć na inny dzień albo wpisać, jeśli był bez telefonu.', '/trening', 'trening')
      }
      // Materiał, który otwiera się dzisiaj
      const fresh = u.lesson !== today && !u.consent_off && !isAway(u) && dayNo(u) > 0 && guidesDue(u)
      if (fresh) { db.run('UPDATE users SET lesson = ? WHERE id = ?', today, u.id); notify(u.id, 'Nowy materiał od trenera', 'Otwórz, żeby przeczytać.', '/materialy', 'material') }
      const quiet = hour >= 17 && !u.consent_off && !isAway(u) && quietHabits(u)
      if (quiet && u.nagged !== quiet) { db.run('UPDATE users SET nagged = ? WHERE id = ?', quiet, u.id); notify(u.id, 'Jak idą nawyki?', 'Od kilku dni nic tu nie ma. Możesz zacząć od dziś, zaległości nie musisz nadrabiać.', '/nawyki', 'nawyki') }
      const due = nextReport(u, u.last)
      if (due > today) continue
      const photos = photosDue(u) ? ' Tym razem prosi też o zdjęcia sylwetki.' : ''
      if (u.reminded !== due) {
        db.run('UPDATE users SET reminded = ?, reminded_on = ? WHERE id = ?', due, today, u.id)
        notify(u.id, 'Czas na raport', 'Trener czeka na Twój raport.' + photos, '/raport', 'termin')
      } else if (u.reminded_on && u.reminded_on <= day(-2) && !isAway(u) && !u.consent_off) {
        // Drugi i ostatni raz, po dwóch dniach
        db.run('UPDATE users SET reminded_on = NULL WHERE id = ?', u.id)
        notify(u.id, 'Raport wciąż czeka', 'Zajmie kilka minut, a wymagana jest tylko waga i samopoczucie.', '/raport', 'termin')
      }
    }
    // Trener dostaje rano jedno podsumowanie wczorajszego dnia; nic się nie działo, nie ma powiadomienia
    if (hour < 13) for (const t of db.all("SELECT id FROM users WHERE role = 'trainer' AND trained IS NOT ? AND EXISTS (SELECT 1 FROM push_subs p WHERE p.user_id = users.id)", day())) {
      db.run('UPDATE users SET trained = ? WHERE id = ?', day(), t.id)
      const l = agendaOf(t.id, day(-1), day(-1)), done = l.filter((x) => x.state === 'done').length, out = [...new Set(l.filter((x) => x.state === 'missed').map((x) => x.name))]
      if (done || out.length) notify(t.id, `Wczorajsze treningi: ${done}`, out.length ? `Bez treningu: ${out.slice(0, 3).join(', ')}${out.length > 3 ? ` i jeszcze ${out.length - 3}` : ''}.` : 'Nikt nie opuścił treningu z planu.', '/', 'dzien')
    }
    const due = (t, when) => db.all(`SELECT x.* FROM ${t} x JOIN users u ON u.id = x.client_id WHERE ${when} AND x.reminded = 0 AND u.archived = 0`, day()).map((x) => { db.run(`UPDATE ${t} SET reminded = 1 WHERE id = ?`, x.id); return x })
    const clock = clockNow()
    for (const e of due('events', "x.answer NOT IN ('no', 'ask') AND x.date = ?")) if (e.time > clock) notify(e.client_id, 'Dzisiaj masz spotkanie', `${e.title}, ${e.time}`, '/', 'spotkanie')
    for (const p of due('payments', 'x.paid IS NULL AND x.due = ?')) notify(p.client_id, 'Dzisiaj mija termin płatności', 'Otwórz, żeby zobaczyć szczegóły.', '/platnosci', 'platnosc')
    for (const x of due('tasks', 'x.done IS NULL AND x.due = ?')) notify(x.client_id, 'Dzisiaj mija termin zadania', 'Otwórz, żeby zobaczyć szczegóły.', '/nawyki', `zadanie-${x.id}`)
  }
  return app
}
