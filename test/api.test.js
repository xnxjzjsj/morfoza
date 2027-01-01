import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../server/db.js'
import { createApp } from '../server/app.js'
import { createPush, pushEndpoint } from '../server/push.js'
import { createFiles } from '../server/files.js'
import { createServer } from 'node:http'
import { createECDH, randomBytes } from 'node:crypto'

let base, server, mem
before(async () => {
  server = createApp(mem = openDb(':memory:'), { authLimit: 1000 }).listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://localhost:${server.address().port}/api`
})
after(() => server.close())

function agent() {
  let cookie = ''
  const call = async (method, path, body, want = 200) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) })
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]
    const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer()
    assert.equal(r.status, want, `${method} ${path}: ${JSON.stringify(data)}`)
    return data
  }
  return { cookie: () => cookie, get: (p, w) => call('GET', p, null, w), post: (p, b, w = 201) => call('POST', p, b, w), put: (p, b, w) => call('PUT', p, b, w), patch: (p, b, w) => call('PATCH', p, b, w), del: (p, w, b) => call('DELETE', p, b, w) }
}
let n = 0
async function pair() {
  const t = agent(), c = agent(), k = ++n
  await t.post('/register', { name: 'Trener', email: `t${k}@x.pl`, password: 'haslo1234' })
  const { id } = await t.post('/clients', { name: 'Klient', start_date: '2026-01-01' })
  const { invite } = await t.get(`/clients/${id}`)
  await c.post('/join', { code: invite, email: `c${k}@x.pl`, password: 'haslo1234', consent: 'on' }, 200)
  return { t, c, id, invite, k }
}
const plan = { note: '', days: [{ name: 'A', items: [{ exerciseId: 1, name: 'Przysiad', sets: 3, reps: '8', rir: '2', rest: 90, note: '' }] }] }
const back = (n) => new Date(Date.parse(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(Date.now())) - n * 864e5).toISOString().slice(0, 10)
const scores = { sleep: 4, energy: 4, stress: 2, diet: 5, training: 5 }

test('zaproszenie działa raz, a nowy link resetuje hasło i wylogowuje stare sesje', async () => {
  const { t, c, id, invite, k } = await pair()
  await agent().post('/join', { code: invite, email: 'z@x.pl', password: 'haslo1234' }, 404)
  const fresh = await t.post(`/clients/${id}/invite`, {}, 200)
  await agent().post('/join', { code: fresh.invite, email: `c${k}@x.pl`, password: 'nowehaslo1' }, 200)
  await c.get('/me', 401)
  await agent().post('/login', { email: `c${k}@x.pl`, password: 'haslo1234' }, 401)
  await agent().post('/login', { email: `c${k}@x.pl`, password: 'nowehaslo1' }, 200)
})

test('plan: szablon → podopieczny → trening; tylko jeden plan aktywny', async () => {
  const { t, c, id } = await pair()
  const tpl = await t.post('/plans', { name: 'FBW', data: plan })
  const a = await t.post(`/plans/${tpl.id}/copy`, { clientId: id })
  const b = await t.post(`/plans/${tpl.id}/copy`, { clientId: id })
  assert.equal((await c.get('/my/home')).plan.id, b.id)
  await t.post(`/plans/${a.id}/activate`, {}, 200)
  assert.equal((await c.get('/my/home')).plan.id, a.id)
  assert.deepEqual((await t.get(`/clients/${id}`)).plans.map((p) => p.active), [1, 0])
  await c.post('/my/workouts', { date: back(1), day: 'A', items: [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: '62,5', r: 8 }] }] })
  assert.equal((await t.get(`/clients/${id}`)).workouts[0].items[0].sets[0].w, 62.5)
  await c.post('/my/workouts', { date: back(1), day: 'A', items: [] }, 400)
  await t.post('/plans', { name: 'X', data: { days: [{ name: 'A', items: [{}] }] } }, 400)
})

test('raport ze zdjęciem: odpowiedź trenera i dostęp do zdjęcia', async () => {
  const { t, c, id } = await pair(), other = await pair()
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')
  const r = await c.post('/my/reports', { date: back(2), data: { weight: 70, ...scores }, photos: { front: jpeg } })
  await c.post('/my/reports', { date: back(2), data: { weight: 70, ...scores }, photos: { front: 'data:image/svg+xml;base64,AA==' } }, 400)
  const seen = (await t.get(`/clients/${id}`)).reports
  assert.equal(seen.length, 1)
  const photo = `/photos/${seen[0].photos[0].id}`
  await t.get(photo); await c.get(photo)
  await other.t.get(photo, 404); await other.c.get(photo, 404); await agent().get(photo, 401)
  await other.t.put(`/reports/${r.id}/reply`, { reply: 'x' }, 404)
  await t.put(`/reports/${r.id}/reply`, { reply: 'Super' })
  const home = await c.get('/my/home')
  assert.equal(home.reports[0].reply, 'Super'); assert.equal(home.nextReport, back(-5))
})

test('dane jednego trenera są niedostępne dla innych', async () => {
  const a = await pair(), b = await pair()
  const { id: p } = await a.t.post('/plans', { name: 'P', data: plan })
  const { id: pay } = await a.t.post('/payments', { clientId: a.id, title: 'Miesiąc', amount: '349,99', due: '2026-01-01' })
  const { id: h } = await a.t.post(`/clients/${a.id}/habits`, { name: 'Woda', target: 2 })
  await b.t.get(`/clients/${a.id}`, 404); await b.t.patch(`/clients/${a.id}`, { name: 'x' }, 404); await b.t.del(`/clients/${a.id}`, 404)
  await b.t.post(`/clients/${a.id}/invite`, {}, 404)
  await b.t.get(`/plans/${p}`, 404); await b.t.put(`/plans/${p}`, { name: 'x', data: plan }, 404); await b.t.del(`/plans/${p}`, 404)
  await b.t.post(`/plans/${p}/copy`, { clientId: b.id }, 404); await a.t.post(`/plans/${p}/copy`, { clientId: b.id }, 404)
  await b.t.patch(`/payments/${pay}`, { paid: '2026-01-02' }, 404); await b.t.del(`/habits/${h}`, 404)
  await b.t.post('/events', { clientId: a.id, title: 'x', date: '2026-01-01', time: '10:00', minutes: 30 }, 404)
  await b.t.get(`/messages/${a.id}`, 404); await b.c.get(`/messages/${a.id}`, 404)
  await b.c.put(`/my/habits/${h}`, { date: back(0), value: 1 }, 404)
  await a.c.get('/clients', 403); await a.c.del(`/clients/${a.id}`, 403); await a.t.get('/my/home', 403)
  assert.equal((await a.t.get('/payments'))[0].amount, 34999)
  assert.equal('health' in await a.c.get('/me'), false)
})

test('czat liczy nieprzeczytane, archiwizacja odcina dostęp, usunięcie kasuje dane', async () => {
  const { t, c, id } = await pair()
  await c.post(`/messages/${id}`, { text: 'Hej' })
  assert.equal((await t.get('/unread')).n, 1)
  assert.equal((await t.get(`/messages/${id}`))[0].mine, 0)
  assert.equal((await t.get('/unread')).n, 0)
  await t.patch(`/clients/${id}`, { archived: true })
  await c.get('/me', 401)
  await t.del(`/clients/${id}`); await t.get(`/clients/${id}`, 404)
})

test('pulpit zgłasza zaległości; wydarzenia mogą się powtarzać', async () => {
  const { t, c, id } = await pair()
  const today = (await t.get('/dashboard')).today
  for (const n of [0, 6, 7, 83, 84]) await c.post('/my/workouts', { date: back(n), day: 'A', items: [{ exerciseId: 1, name: 'P', sets: [{ w: 1, r: 1 }] }] })
  const { id: pay } = await t.post('/payments', { clientId: id, title: 'X', amount: '10,50', due: today })
  await t.patch(`/payments/${pay}`, { paid: today })
  const { series } = await t.get('/dashboard')
  assert.deepEqual(series.workouts.map((p) => p.value), [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2])
  assert.equal(series.workouts.at(-1).date, today)
  assert.equal(series.income.length, 12); assert.equal(series.income.at(-1).value, 10.5)
  await t.post('/payments', { clientId: id, title: 'Miesiąc', amount: 100, due: '2026-01-01' })
  assert.deepEqual((await t.get('/dashboard')).alerts.map((a) => a.kind).sort(), ['late', 'payment', 'plan'])
  await t.post('/events', { title: 'Trening', date: '2026-03-02', time: '10:00', minutes: 60, weeks: 3 })
  assert.deepEqual((await t.get('/events?from=2026-03-01&to=2026-03-31')).map((e) => e.date), ['2026-03-02', '2026-03-09', '2026-03-16'])
})

test('daty z przyszłości i zbyt duże żądania są odrzucane', async () => {
  const { c } = await pair(), items = [{ exerciseId: 1, name: 'P', sets: [{ w: 1, r: 1 }] }]
  for (const date of ['2099-01-01', back(-2), back(200), '2026-02-30']) await c.post('/my/workouts', { date, day: 'A', items }, 400)
  await c.post('/my/reports', { date: back(-3), data: { weight: 70, ...scores } }, 400)
  await agent().post('/login', { email: 'a'.repeat(20000) }, 413)
  await agent().post('/my/reports', { note: 'a'.repeat(200000) }, 401)
})

test('kod odzyskiwania ustawia nowe hasło raz i wylogowuje; usunięcie konta wymaga hasła', async () => {
  const { t, c, k } = await pair(), email = `t${k}@x.pl`
  await t.post('/me/recovery', { password: 'zle-haslo' }, 400); await c.post('/me/recovery', { password: 'haslo1234' }, 403)
  const { code } = await t.post('/me/recovery', { password: 'haslo1234' }, 200)
  assert.equal((await t.get('/me')).recovery, true)
  await agent().post('/recover', { email, code: 'AAAA-AAAA-AAAA-AAAA', password: 'nowehaslo1' }, 401)
  await agent().post('/recover', { email: `c${k}@x.pl`, code, password: 'nowehaslo1' }, 401)
  const fresh = agent()
  await fresh.post('/recover', { email, code: code.toLowerCase(), password: 'nowehaslo1' }, 200)
  await t.get('/me', 401)
  await agent().post('/recover', { email, code, password: 'nowehaslo1' }, 401)
  await fresh.del('/me', 400); await c.del('/me', 400)
  const second = agent(); await second.post('/login', { email, password: 'nowehaslo1' }, 200)
  assert.equal((await fresh.post('/me/logout-others', {}, 200)).count, 1); await second.get('/me', 401)
})

test('edycja działa tylko na własnych rekordach; płatność cykliczna trzyma koniec miesiąca', async () => {
  const a = await pair(), b = await pair()
  const { id } = await a.t.post('/payments', { clientId: a.id, title: 'M', amount: 10, due: '2027-01-31', months: 3 })
  assert.deepEqual((await a.t.get('/payments')).map((p) => p.due), ['2027-03-31', '2027-02-28', '2027-01-31'])
  await a.t.put(`/payments/${id}`, { clientId: a.id, title: '=1+1', amount: 20, due: '2027-01-30' })
  await b.t.put(`/payments/${id}`, { clientId: b.id, title: 'X', amount: 1, due: '2027-01-30' }, 404)
  await a.t.put(`/payments/${id}`, { clientId: b.id, title: 'X', amount: 1, due: '2027-01-30' }, 404)
  const csv = new TextDecoder().decode(await a.t.get('/payments/export')); assert.match(csv, /"'=1\+1";"20,00"/)
  await a.t.post('/events', { title: 'T', date: '2027-01-01', time: '10:00', minutes: 60 })
  const e = (await a.t.get('/events?from=2027-01-01&to=2027-01-02'))[0], ev = { title: 'T2', date: '2027-01-02', time: '11:00', minutes: 30, clientId: a.id }
  await a.t.put(`/events/${e.id}`, ev); await b.t.put(`/events/${e.id}`, { ...ev, clientId: '' }, 404)
  assert.equal((await a.c.get('/my/home')).events[0].title, 'T2')
  await a.t.put('/exercises/1', { name: 'X', muscle: 'Nogi' }, 404) // wspólna biblioteka jest tylko do odczytu
})

test('podopieczny: rekordy, usuwanie własnych wpisów, pytania trenera, eksport', async () => {
  const { t, c } = await pair(), other = await pair()
  const lift = (w) => c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'P', sets: [{ w, r: 5 }] }] })
  assert.deepEqual((await lift(50)).records, []); assert.deepEqual((await lift(50)).records, [])
  const best = await lift(55); assert.deepEqual(best.records, [{ name: 'P', before: 50, w: 55 }])
  await other.c.del(`/my/workouts/${best.id}`, 404); await c.del(`/my/workouts/${best.id}`)
  await t.put('/questions', { questions: ['Jak trawienie?'] })
  assert.deepEqual((await c.get('/my/home')).questions, ['Jak trawienie?'])
  const send = () => c.post('/my/reports', { date: back(0), data: { weight: 70, ...scores, answers: [{ q: 'Jak trawienie?', a: 'Dobrze' }] } })
  const one = await send(), two = await send()
  await c.del(`/my/reports/${one.id}`); await t.put(`/reports/${two.id}/reply`, { reply: 'ok' }); await c.del(`/my/reports/${two.id}`, 400)
  const dump = await c.get('/my/export')
  assert.equal(dump.raporty[0].data.answers[0].a, 'Dobrze'); assert.equal(dump.treningi.length, 2); assert.equal('notatki' in dump, false)
})

test('limity: zapisy na użytkownika, zamknięta rejestracja, wygasłe zaproszenie', async () => {
  const db = openDb(':memory:'), s = createApp(db, { authLimit: 100, writeLimit: 3 }).listen(0), old = base
  await new Promise((r) => s.once('listening', r)); base = `http://localhost:${s.address().port}/api`
  const t = agent(); await t.post('/register', { name: 'T', email: 'l@x.pl', password: 'haslo1234' })
  const { id } = await t.post('/clients', { name: 'K' }), { invite } = await t.get(`/clients/${id}`)
  await agent().get(`/invite/${invite}`); db.run('UPDATE users SET invite_until = 1 WHERE id = ?', id); await agent().get(`/invite/${invite}`, 404)
  await t.post('/clients', { name: 'K' }); await t.post('/clients', { name: 'K' }); await t.post('/clients', { name: 'K' }, 429)
  s.close()
  const closed = createApp(db, { registration: false }).listen(0); await new Promise((r) => closed.once('listening', r)); base = `http://localhost:${closed.address().port}/api`
  await agent().post('/register', { name: 'T', email: 'm@x.pl', password: 'haslo1234' }, 403)
  const fresh = createApp(openDb(':memory:'), { registration: false }).listen(0); await new Promise((r) => fresh.once('listening', r)); base = `http://localhost:${fresh.address().port}/api`
  assert.equal((await agent().get('/status')).registration, true)
  const both = await Promise.allSettled(['n@x.pl', 'o@x.pl'].map((email) => agent().post('/register', { name: 'T', email, password: 'haslo1234' })))
  assert.deepEqual(both.map((r) => r.status).sort(), ['fulfilled', 'rejected']) // tylko pierwsze konto, także przy jednoczesnych próbach
  assert.equal((await agent().get('/status')).registration, false)
  closed.close(); fresh.close(); base = old
})

test('IP_HEADER rozdziela limit prób między adresy', async () => {
  const db = openDb(':memory:'), s = createApp(db, { authLimit: 2 }).listen(0); await new Promise((r) => s.once('listening', r))
  process.env.IP_HEADER = 'cf-connecting-ip'
  const hit = async (ip, email) => (await fetch(`http://localhost:${s.address().port}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ email, password: 'x' }) })).status
  try {
    assert.deepEqual([await hit('1.1.1.1', 'a@x.pl'), await hit('1.1.1.1', 'b@x.pl'), await hit('1.1.1.1', 'c@x.pl'), await hit('2.2.2.2', 'd@x.pl')], [401, 401, 429, 401])
  } finally { delete process.env.IP_HEADER; s.close() }
})

const device = (n, host = 'fcm.googleapis.com/fcm/send') => { const e = createECDH('prime256v1'); e.generateKeys(); return { endpoint: `https://${host}/${n}`, keys: { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } } }

test('powiadomienia: kto, kiedy i o czym; bez treści; giną z sesją', async () => {
  const db = openDb(':memory:'), out = []; let gone = false
  const push = createPush(db, { send: async (s, body) => { if (gone) throw Object.assign(new Error('gone'), { statusCode: 410 }); out.push([s.endpoint.split('/').pop(), JSON.parse(body)]) } })
  const app = createApp(db, { authLimit: 100, push, pushEndpoint }), s = app.listen(0), old = base
  await new Promise((r) => s.once('listening', r)); base = `http://localhost:${s.address().port}/api`
  const sent = () => out.splice(0).map(([to, m]) => `${to}: ${m.title}`), subs = () => db.get('SELECT COUNT(*) AS n FROM push_subs').n
  try {
    const { t, c, id, k } = await pair(), other = await pair()
    assert.equal((await t.get('/me')).push, push.key)
    await agent().post('/push', device('x'), 401)
    for (const bad of ['https://evil.example/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.pl/x', 'https://fcm.googleapis.com:8080/x', 'https://a@fcm.googleapis.com/x', 'https://127.0.0.1/x']) await t.post('/push', { ...device('x'), endpoint: bad }, 400)
    await t.post('/push', { ...device('x'), keys: { p256dh: 'abc', auth: 'abc' } }, 400)
    const td = device('trener'), cd = device('klient', 'web.push.apple.com')
    await t.post('/push', td, 200); await t.post('/push', td, 200); await c.post('/push', cd, 200); await other.c.post('/push', device('obcy'), 200)
    assert.equal(subs(), 3)
    // Koniec przerwy między seriami: tylko urządzenie, które o to prosi; powrót do aplikacji odwołuje
    await c.put('/push/rest', { sec: 1, next: 'Przysiad, seria 2' }); await c.put('/push/rest', { sec: 901 }, 400); await new Promise((r) => setTimeout(r, 1100)); assert.equal(out[0][1].body, 'Przysiad, seria 2'); assert.deepEqual(sent(), ['klient: Koniec przerwy'])
    await c.put('/push/rest', { sec: 1 }); await c.put('/push/rest', { sec: 0 }); await new Promise((r) => setTimeout(r, 1100)); assert.deepEqual(sent(), [])
    await t.post(`/messages/${id}`, { text: 'tajna treść' })
    assert.ok(!JSON.stringify(out).includes('tajna')); assert.deepEqual(sent(), ['klient: Nowa wiadomość'])
    await c.post(`/messages/${id}`, { text: 'x' }); assert.equal(out[0][1].url, `/wiadomosci/${id}`); assert.deepEqual(sent(), ['trener: Nowa wiadomość'])
    await t.get(`/messages/${id}`); await c.post(`/messages/${id}`, { text: 'x' }); assert.deepEqual(sent(), []) // trener ma otwarty czat
    const items = [{ exerciseId: 1, name: 'P', sets: 3, reps: '8', rir: '', rest: 60, note: '' }], plan = (i) => ({ name: 'P', data: { note: '', days: [{ name: 'A', items: i }] } })
    const p = await t.post('/plans', { ...plan([]), clientId: id }); assert.deepEqual(sent(), [])
    await t.put(`/plans/${p.id}`, plan(items)); assert.deepEqual(sent(), ['klient: Masz nowy plan treningowy'])
    await t.put(`/plans/${p.id}`, plan(items)); await t.post(`/plans/${p.id}/activate`, {}, 200); await t.post('/plans', plan(items)); assert.deepEqual(sent(), [])
    db.run('UPDATE users SET start_date = ? WHERE id = ?', back(3), id)
    app.remind(7); assert.deepEqual(sent(), []); app.remind(12); app.remind(13); assert.ok(sent().includes('klient: Czas na raport')); app.remind(14); assert.deepEqual(sent(), [])
    const r = await c.post('/my/reports', { date: back(0), data: { weight: 70, ...scores } }); assert.deepEqual(sent(), ['trener: Nowy raport'])
    await t.put(`/reports/${r.id}/reply`, { reply: 'ok' }); await t.put(`/reports/${r.id}/reply`, { reply: 'ok!' }); assert.deepEqual(sent(), ['klient: Trener odpowiedział na raport'])
    app.remind(12); assert.deepEqual(sent(), [])
    // spotkania i płatności: nowe, zmienione, odwołane, przypomnienie raz w dniu terminu
    const ev = { title: 'Trening', date: back(-2), time: '23:59', minutes: 60, clientId: id }
    await t.post('/events', ev); assert.match(out[0][1].body, /^Trening: .+, 23:59$/); assert.deepEqual(sent(), ['klient: Nowe spotkanie'])
    const e = (await t.get(`/events?from=${back(0)}&to=${back(-7)}`))[0]
    await t.put(`/events/${e.id}`, { ...ev, title: 'Konsultacja' }); assert.deepEqual(sent(), [])
    await t.put(`/events/${e.id}`, { ...ev, date: back(0) }); assert.deepEqual(sent(), ['klient: Zmiana terminu spotkania'])
    await t.post('/payments', { clientId: id, title: 'Miesiąc', amount: 349, due: back(0) }); assert.ok(!JSON.stringify(out).includes('349')); assert.deepEqual(sent(), ['klient: Nowa płatność'])
    app.remind(12); assert.deepEqual(sent().sort(), ['klient: Dzisiaj masz spotkanie', 'klient: Dzisiaj mija termin płatności']); app.remind(12); assert.deepEqual(sent(), [])
    // odpowiedź podopiecznego; zmiana terminu ją zeruje
    const said = async () => (await t.get(`/events?from=${back(0)}&to=${back(-7)}`))[0].answer
    await other.c.put(`/my/events/${e.id}`, { answer: 'no' }, 404); await c.put(`/my/events/${e.id}`, { answer: 'no' }); assert.equal(out[0][1].url, '/kalendarz'); assert.deepEqual(sent(), ['trener: Podopieczny nie może przyjść']); assert.equal(await said(), 'no')
    await c.put(`/my/events/${e.id}`, { answer: 'no' }); await c.put(`/my/events/${e.id}`, { answer: 'x' }); assert.deepEqual(sent(), []); await c.put(`/my/events/${e.id}`, { answer: 'yes' }); assert.deepEqual(sent(), ['trener: Spotkanie potwierdzone'])
    await t.put(`/events/${e.id}`, { ...ev, date: back(0), title: 'Inny tytuł' }); assert.equal(await said(), 'yes'); await t.put(`/events/${e.id}`, { ...ev, date: back(0), time: '23:58' }); assert.equal(await said(), ''); sent()
    await other.t.del(`/events/${e.id}`, 404); await t.del(`/events/${e.id}`); assert.deepEqual(sent(), ['klient: Spotkanie odwołane'])
    // propozycja terminu od podopiecznego: najwyżej trzy naraz, trener przyjmuje, zmienia albo odmawia
    const ask = { title: 'Konsultacja', date: back(-3), time: '10:00', minutes: 30 }, week = () => t.get(`/events?from=${back(0)}&to=${back(-7)}`)
    await c.post('/my/events', { ...ask, date: back(0) }, 400); await c.post('/my/events', { ...ask, date: back(-91) }, 400); await c.post('/my/events', { ...ask, time: '25:00' }, 400)
    const a = (await c.post('/my/events', { ...ask, clientId: 1, trainer_id: 1, answer: 'yes' })).id; assert.equal(out[0][1].url, `/kalendarz?dzien=${ask.date}`); assert.deepEqual(sent(), ['trener: Propozycja spotkania'])
    assert.equal((await week())[0].answer, 'ask'); assert.equal((await week())[0].client_id, id); assert.equal((await t.get('/dashboard')).alerts.filter((x) => x.kind === 'ask').length, 1)
    await c.put(`/my/events/${a}`, { answer: 'yes' }, 409); await other.c.del(`/my/events/${a}`, 404); await other.t.post(`/events/${a}/accept`, {}, 404); await c.post(`/events/${a}/accept`, {}, 403)
    await t.post('/events', { ...ask, title: 'Seria', time: '08:00', date: back(0), weeks: 6, clientId: id }); const far = (await c.post('/my/events', { ...ask, date: back(-80) })).id; const seen = (await c.get('/my/home')).events; assert.equal(seen.length, 6); assert.equal(seen.at(-1).id, far); await c.del(`/my/events/${far}`); for (const x of (await t.get(`/events?from=${back(0)}&to=${back(-40)}`))) if (x.title === 'Seria') await t.del(`/events/${x.id}`); sent()
    const b2 = (await c.post('/my/events', ask)).id, b3 = (await c.post('/my/events', ask)).id; await c.post('/my/events', ask, 409); sent()
    await t.post(`/events/${a}/accept`, {}, 200); await t.post(`/events/${a}/accept`, {}, 200); assert.deepEqual(sent(), ['klient: Termin przyjęty']); await c.del(`/my/events/${a}`, 404)
    await t.put(`/events/${b2}`, { ...ask, clientId: id, time: '11:00' }); assert.deepEqual(sent(), ['klient: Trener proponuje inny termin']); assert.equal((await week()).find((x) => x.id === b2).answer, '')
    await t.del(`/events/${b3}`); assert.deepEqual(sent(), ['klient: Ten termin nie pasuje trenerowi']); const b4 = (await c.post('/my/events', ask)).id; await c.del(`/my/events/${b4}`); assert.equal((await week()).length, 2); sent()
    // przypomnienie o treningu w jego dniu: raz, przed wieczorem, nie po treningu
    const wd = (new Date(back(0) + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, onDay = (dow) => ({ name: 'P', data: { note: '', days: [{ name: 'A', items, dow }] } })
    await t.put(`/plans/${p.id}`, onDay([wd % 7 + 1])); app.remind(9); assert.deepEqual(sent(), []); await t.put(`/plans/${p.id}`, onDay([wd])); app.remind(18); assert.deepEqual(sent(), [])
    app.remind(9); app.remind(10); assert.deepEqual(sent(), ['klient: Masz dziś trening']); assert.equal('trained' in await t.get(`/clients/${id}`), false)
    db.run('UPDATE users SET trained = NULL, away_from = ?, away_to = ? WHERE id = ?', back(1), back(0), id); app.remind(9); assert.deepEqual(sent(), []); db.run('UPDATE users SET trained = ?, away_from = NULL, away_to = NULL WHERE id = ?', back(0), id)
    db.run('UPDATE users SET trained = NULL WHERE id = ?', id); await c.put('/push/kinds', { muted: ['train'] }); app.remind(9); assert.deepEqual(sent(), []); await c.put('/push/kinds', { muted: [] })
    db.run('UPDATE users SET trained = NULL WHERE id = ?', id); await c.post('/my/workouts', { date: back(0), uid: 'uid-trening-dnia', day: 'A', note: '', minutes: 30, items: [{ exerciseId: 1, name: 'P', sets: [{ w: 10, r: 5 }] }] }); app.remind(9); assert.deepEqual(sent(), [])
    // Podsumowanie dla trenera: raz dziennie, do południa, i sprawa na pulpicie; wpisany trening je zmienia
    const again = () => db.run("UPDATE users SET trained = NULL WHERE role = 'trainer'"), skipped = async () => (await t.get('/dashboard')).alerts.filter((a) => a.kind === 'skip').map((a) => a.detail)
    await t.put(`/plans/${p.id}`, onDay([wd === 1 ? 7 : wd - 1])); db.run('UPDATE plans SET since = ? WHERE id = ?', back(9), p.id); sent(); again(); app.remind(14); assert.deepEqual(sent(), []); app.remind(9); assert.equal(out.at(-1)[1].body.startsWith('Bez treningu: '), true); assert.deepEqual(sent(), ['trener: Wczorajsze treningi: 0']); app.remind(10); assert.deepEqual(sent(), []); assert.deepEqual(await skipped(), ['A'])
    await t.put('/push/kinds', { muted: ['day'] }); again(); app.remind(9); assert.deepEqual(sent(), []); await t.put('/push/kinds', { muted: [] })
    await c.post('/my/workouts', { date: back(1), uid: 'uid-wczorajszy', day: 'A', note: '', minutes: 30, items: [{ exerciseId: 1, name: 'P', sets: [{ w: 10, r: 5 }] }] }); again(); sent(); app.remind(9); assert.equal(out.at(-1)[1].body, 'Nikt nie opuścił treningu z planu.'); assert.deepEqual(sent(), ['trener: Wczorajsze treningi: 1']); assert.deepEqual(await skipped(), [])
    // Podopieczny: dzień po opuszczonym treningu, raz na tydzień, nie przed 10 i nie w dniu kolejnego treningu
    db.run('DELETE FROM workouts WHERE client_id = ?', id); db.run('UPDATE users SET trained = NULL WHERE id = ?', id); const lost = () => db.run('UPDATE users SET missed = NULL WHERE id = ?', id)
    again(); app.remind(9); sent(); app.remind(9); assert.deepEqual(sent(), []); app.remind(10); app.remind(11); assert.deepEqual(sent(), ['klient: Wczoraj wypadł trening']); assert.equal('missed' in await t.get(`/clients/${id}`), false)
    db.run('UPDATE users SET missed = ? WHERE id = ?', back(6), id); app.remind(11); assert.deepEqual(sent(), []); db.run('UPDATE users SET missed = ? WHERE id = ?', back(7), id); app.remind(11); assert.deepEqual(sent(), ['klient: Wczoraj wypadł trening'])
    lost(); db.run('UPDATE users SET away_from = ?, away_to = ? WHERE id = ?', back(2), back(1), id); app.remind(11); assert.deepEqual(sent(), []); db.run('UPDATE users SET away_from = NULL, away_to = NULL WHERE id = ?', id)
    await t.put(`/plans/${p.id}`, onDay([wd === 1 ? 7 : wd - 1, wd])); app.remind(19); assert.deepEqual(sent(), []); app.remind(11); assert.deepEqual(sent(), ['klient: Masz dziś trening']); app.remind(11); assert.deepEqual(sent(), [])
    await t.put(`/plans/${p.id}`, onDay([wd === 1 ? 7 : wd - 1])); db.run('UPDATE users SET trained = NULL WHERE id = ?', id); db.run('UPDATE plans SET since = ? WHERE id = ?', back(1), p.id); app.remind(11); assert.deepEqual(sent(), []); db.run('UPDATE plans SET since = ? WHERE id = ?', back(9), p.id)
    await c.post('/my/workouts', { date: back(2), uid: 'uid-dzien-wczesniej', day: 'A', note: '', minutes: 30, items: [{ exerciseId: 1, name: 'P', sets: [{ w: 10, r: 5 }] }] }); sent(); app.remind(11); assert.deepEqual(sent(), [])
    // Raport: drugi raz po dwóch dniach i koniec; prośba o zdjęcia co tyle tygodni, ile ustawi trener
    { const old = db.get('SELECT start_date, reminded FROM users WHERE id = ?', id); db.run('UPDATE users SET start_date = ?, reminded = NULL WHERE id = ?', back(3), id); db.run('UPDATE reports SET client_id = ? WHERE client_id = ?', 1, id)
      const every = (photos_every, code) => t.patch(`/clients/${id}`, { photos_every }, code); await every(13, 400); await every(4); assert.equal((await t.get(`/clients/${id}`)).photos_every, 4); assert.equal((await c.get('/my/home')).photosDue, true)
      app.remind(12); app.remind(13); assert.match(out[0][1].body, /zdjęcia sylwetki/); assert.deepEqual(sent(), ['klient: Czas na raport']); db.run('UPDATE users SET reminded_on = ? WHERE id = ?', back(1), id); app.remind(12); assert.deepEqual(sent(), [])
      db.run('UPDATE users SET reminded_on = ? WHERE id = ?', back(2), id); app.remind(12); app.remind(13); assert.deepEqual(sent(), ['klient: Raport wciąż czeka']); assert.equal('reminded_on' in await t.get(`/clients/${id}`), false)
      const r = db.insert('reports', { client_id: id, date: back(20), data: '{}', note: '' }); db.insert('photos', { report_id: r, side: 'front', jpeg: Buffer.from('x') }); assert.equal((await c.get('/my/home')).photosDue, false); db.run('UPDATE reports SET date = ? WHERE id = ?', back(26), r); assert.equal((await c.get('/my/home')).photosDue, true)
      await every(0); assert.equal((await c.get('/my/home')).photosDue, false); db.run('DELETE FROM reports WHERE id = ?', r); db.run('UPDATE reports SET client_id = ? WHERE client_id = 1', id); db.run('UPDATE users SET start_date = ?, reminded = ? WHERE id = ?', old.start_date, old.reminded, id) }
    await t.put(`/plans/${p.id}`, plan(items)); sent()
    // nowy termin płatności przypomina się od nowa
    const pay = (await t.get('/payments'))[0]; await t.put(`/payments/${pay.id}`, { clientId: id, title: 'Miesiąc', amount: 349, due: back(-1) }); await t.put(`/payments/${pay.id}`, { clientId: id, title: 'Miesiąc', amount: 349, due: back(0) }); app.remind(12); assert.deepEqual(sent(), ['klient: Dzisiaj mija termin płatności'])
    assert.equal('reminded' in await t.get(`/clients/${id}`), false)
    // Zadanie: od razu po dodaniu i raz w dniu terminu, a po zmianie samej treści bez powtórki
    sent(); const job = (await t.post(`/clients/${id}/tasks`, { text: 'Badania', due: back(0) })).id; assert.deepEqual(sent(), ['klient: Nowe zadanie od trenera']); app.remind(12); await t.put(`/tasks/${job}`, { text: 'Badania krwi', due: back(0) }); app.remind(12); assert.deepEqual(sent(), ['klient: Dzisiaj mija termin zadania'])
    await t.put(`/tasks/${job}`, { text: 'Badania', due: back(-1) }); await t.put(`/tasks/${job}`, { text: 'Badania', due: back(0) }); await c.put(`/my/tasks/${job}`, { on: true }); app.remind(12); assert.deepEqual(sent(), [])
    await c.post('/push/test', {}, 200); assert.deepEqual(sent(), ['klient: Powiadomienia działają'])
    // wyciszone rodzaje; trener nie wyciszy tego, czego nie dostaje, a wycofanie zgody przychodzi zawsze
    await c.put('/push/kinds', { muted: 'x' }, 400); assert.deepEqual(await c.put('/push/kinds', { muted: ['chat', 'obcy'] }), ['chat']); assert.deepEqual((await c.get('/me')).muted, ['chat'])
    await t.post(`/messages/${id}`, { text: 'x' }); assert.deepEqual(sent(), []); await t.post('/payments', { clientId: id, title: 'M', amount: 1, due: back(0) }); assert.deepEqual(sent(), ['klient: Nowa płatność'])
    assert.deepEqual(await t.put('/push/kinds', { muted: ['pay', 'report', 'chat'] }), ['chat', 'report']); assert.equal('muted' in await t.get(`/clients/${id}`), false); await c.put('/push/kinds', { muted: [] }); await t.put('/push/kinds', { muted: [] })
    const m = await t.post('/materials', { title: 'Zakupy', text: 'x' }); assert.deepEqual(sent(), []); assert.equal((await t.post(`/materials/${m.id}/tell`, {}, 200)).count, 1); assert.deepEqual(sent(), ['klient: Nowy materiał od trenera'])
    await c.put('/push/kinds', { muted: ['guide'] }); await t.post(`/materials/${m.id}/tell`, {}, 200); assert.deepEqual(sent(), []); await c.put('/push/kinds', { muted: [] })
    // nawyki: raz po trzech dniach ciszy, nie w przerwie, a nowy wpis zaczyna liczenie od początku
    { db.run("UPDATE users SET start_date = ? WHERE id = ?", back(0), id); const hb = (await t.post(`/clients/${id}/habits`, { name: 'Woda', target: 2, unit: 'l', dow: [] })).id; db.run('UPDATE habits SET added = ? WHERE id = ?', back(3), hb); app.remind(17); sent(); assert.equal(db.get('SELECT nagged FROM users WHERE id = ?', id).nagged, null)
      db.run('UPDATE habits SET added = ? WHERE id = ?', back(4), hb); app.remind(16); assert.deepEqual(sent(), [])
      db.run('UPDATE users SET away_from = ?, away_to = ? WHERE id = ?', back(2), back(1), id); app.remind(18); assert.deepEqual(sent(), []); db.run('UPDATE users SET away_from = NULL, away_to = NULL WHERE id = ?', id)
      app.remind(18); app.remind(19); assert.deepEqual(sent(), ['klient: Jak idą nawyki?']); await c.put(`/my/habits/${hb}`, { date: back(0), value: 1 }); app.remind(19); assert.deepEqual(sent(), [])
      db.run('UPDATE habit_logs SET date = ? WHERE habit_id = ?', back(4), hb); db.run('UPDATE users SET nagged = ? WHERE id = ?', back(20), id); app.remind(19); assert.deepEqual(sent(), ['klient: Jak idą nawyki?']); assert.equal('nagged' in await t.get(`/clients/${id}`), false); await t.del(`/habits/${hb}`) }
    await other.t.del('/push'); assert.equal(subs(), 3)
    const phone = agent(); await phone.post('/login', { email: `c${k}@x.pl`, password: 'haslo1234' }, 200); await phone.post('/push', cd, 200)
    await c.post('/logout', {}, 200); assert.equal(subs(), 3) // to samo urządzenie po ponownym logowaniu
    await phone.post('/logout', {}, 200); assert.equal(subs(), 2)
    await t.post(`/messages/${id}`, { text: 'x' }); assert.deepEqual(sent(), [])
    gone = true; const err = await t.post('/push/test', {}, 502); assert.match(err.error, /Wyłącz/); assert.equal(subs(), 1)
    assert.equal(createPush(db).key, push.key) // klucze przetrwają restart
  } finally { s.close(); base = old }
})

test('ponowiona wysyłka nie dubluje treningu ani raportu', async () => {
  const { c, id, t } = await pair(), w = { uid: 'abc-12345', date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'P', sets: [{ w: 50, r: 5 }] }] }
  const a = await c.post('/my/workouts', w), b = await c.post('/my/workouts', w)
  assert.equal(a.id, b.id); assert.equal((await c.get('/my/home')).workouts.length, 1)
  await c.post('/my/workouts', { ...w, uid: 'abc-99999' }); await c.post('/my/workouts', { ...w, uid: undefined }); await c.post('/my/workouts', { ...w, uid: undefined })
  assert.equal((await c.get('/my/home')).workouts.length, 4)
  await c.post('/my/workouts', { ...w, uid: "x'; DROP" }, 400)
  const r = { uid: 'rap-12345', date: back(0), data: { weight: 70, ...scores } }
  assert.equal((await c.post('/my/reports', r)).id, (await c.post('/my/reports', r)).id)
  assert.equal((await t.get(`/clients/${id}`)).reports.length, 1)
  const other = await pair(); await other.c.post('/my/workouts', w); assert.equal((await other.c.get('/my/home')).workouts.length, 1) // cudzy identyfikator nie koliduje
})

test('wiadomość do wielu, dane do wpłat, superserie', async () => {
  const { t, c, id } = await pair(), other = await pair()
  const x = await t.post('/clients', { name: 'Drugi' })
  assert.equal((await t.post('/broadcast', { ids: [id, x.id, id], text: 'Hej' })).count, 2)
  assert.deepEqual((await c.get(`/messages/${id}`)).map((m) => [m.text, m.mine]), [['Hej', 0]])
  await t.post('/broadcast', { ids: [id, other.id], text: 'Hej' }, 404); assert.equal((await c.get(`/messages/${id}`)).length, 1) // cudza osoba: nic nie wychodzi
  await t.post('/broadcast', { ids: [], text: 'Hej' }, 400); await c.post('/broadcast', { ids: [id], text: 'Hej' }, 403)
  await t.patch(`/clients/${x.id}`, { archived: true }); assert.equal((await t.post('/broadcast', { ids: [id, x.id], text: 'Hej' })).count, 1)
  await t.put('/pay-info', { text: 'PL 12 3456' }); assert.equal((await c.get('/my/home')).payInfo, 'PL 12 3456'); assert.equal((await other.c.get('/my/home')).payInfo, '')
  await c.put('/pay-info', { text: 'x' }, 403); assert.equal('pay_info' in await t.get(`/clients/${id}`), false)
  const item = { exerciseId: 1, name: 'P', sets: 3, reps: '8', rir: '', rest: 60, note: '' }, p = await t.post('/plans', { name: 'P', data: { note: '', days: [{ name: 'A', items: [{ ...item, ss: 'tak' }, item] }] } })
  assert.deepEqual((await t.get(`/plans/${p.id}`)).data.days[0].items.map((i) => i.ss), [true, undefined])
})

test('waga między raportami i zamiana ćwiczenia', async () => {
  const { t, c, id } = await pair()
  await c.put('/my/weight', { date: back(1), value: '80,4' }); await c.put('/my/weight', { date: back(0), value: 80 }); await c.put('/my/weight', { date: back(0), value: 79.8 })
  assert.deepEqual((await t.get(`/clients/${id}`)).weights, [{ date: back(1), value: 80.4 }, { date: back(0), value: 79.8 }])
  await c.post('/my/reports', { date: back(0), data: { weight: 79, ...scores } })
  assert.deepEqual((await t.get('/dashboard')).people[0].weight.map((p) => p.value), [80.4, 79]) // raport ma pierwszeństwo
  await c.put('/my/weight', { date: back(1), value: '' }); assert.equal((await c.get('/my/home')).weights.length, 1)
  await c.put('/my/weight', { date: back(0), value: 5 }, 400); await c.put('/my/weight', { date: back(90), value: 80 }, 400); await t.put('/my/weight', { date: back(0), value: 80 }, 403)
  await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: 2, name: 'Hack', was: 'Przysiad', sets: [{ w: 50, r: 5 }] }] })
  assert.equal((await t.get(`/clients/${id}`)).workouts[0].items[0].was, 'Przysiad')
})

test('zgoda: wymagana na wejściu, do wycofania i przywrócenia', async () => {
  const t = agent(), c = agent(), other = await pair(), k = ++n
  await t.post('/register', { name: 'Ewa Trener', email: `t${k}@x.pl`, password: 'haslo1234' })
  const { id } = await t.post('/clients', { name: 'Jan' }), { invite } = await t.get(`/clients/${id}`), join = { code: invite, email: `c${k}@x.pl`, password: 'haslo1234' }
  const i = await c.get(`/invite/${invite}`); assert.match(i.privacy, /Ewa Trener/); assert.equal(i.consent, false)
  await c.post('/join', join, 400); await c.post('/join', { ...join, consent: 'on' }, 200)
  assert.ok((await t.get(`/clients/${id}`)).consent); assert.equal('privacy' in await t.get(`/clients/${id}`), false)
  await t.put('/privacy', { text: 'Moja treść' }); assert.equal((await c.get('/my/home')).privacy, 'Moja treść'); assert.notEqual((await other.c.get('/my/home')).privacy, 'Moja treść')
  await t.put('/privacy', { text: '' }); assert.match((await c.get('/my/home')).privacy, /Administratorem/)
  // nowe hasło nie wymaga ponownej zgody
  const again = await t.post(`/clients/${id}/invite`, {}, 200); assert.equal((await c.get(`/invite/${again.invite}`)).consent, true); await c.post('/join', { ...join, code: again.invite }, 200)
  await c.put('/my/consent', { given: false }); await c.put('/my/consent', { given: false })
  assert.equal((await t.get(`/messages/${id}`)).length, 1); assert.equal((await t.get('/dashboard')).alerts[0].kind, 'consent')
  await c.put('/my/weight', { date: back(0), value: 80 }, 403); await c.post('/my/reports', { date: back(0), data: { weight: 70, ...scores } }, 403); await c.get('/my/export')
  await c.put('/my/consent', { given: true }); await c.put('/my/weight', { date: back(0), value: 80 }); assert.equal((await t.get('/dashboard')).alerts.some((a) => a.kind === 'consent'), false)
})

test('zdjęcia trafiają do magazynu, a po usunięciu osoby znikają na dobre', async () => {
  const store = new Map(); let down = false, v = 0
  const s3 = createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), chunks = []
    q.on('data', (d) => chunks.push(d)).on('end', () => {
      assert.match(q.headers.authorization, /^AWS4-HMAC-SHA256 Credential=k\//)
      if (down) { r.statusCode = 503; return r.end('<Error><Code>SlowDown</Code></Error>') }
      if (q.method === 'PUT') { store.set(u.pathname, { body: Buffer.concat(chunks), v: `4_z${++v}` }); r.setHeader('x-amz-version-id', `4_z${v}`); return r.end() }
      const o = store.get(u.pathname)
      if (q.method === 'DELETE') { if (o && u.searchParams.get('versionId') === o.v) store.delete(u.pathname); r.statusCode = 204; return r.end() }
      if (!o) r.statusCode = 404
      r.end(o?.body)
    })
  }).listen(0)
  await new Promise((r) => s3.once('listening', r))
  const db = openDb(':memory:'), files = createFiles(db, { endpoint: `http://localhost:${s3.address().port}`, region: 'x', bucket: 'b', keyId: 'k', key: 's' })
  const s = createApp(db, { authLimit: 100, files }).listen(0), old = base, err = console.error; console.error = () => {}
  await new Promise((r) => s.once('listening', r)); base = `http://localhost:${s.address().port}/api`
  try {
    const { t, c, id } = await pair(), other = await pair(), jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 1, 2, 3]).toString('base64')
    const send = (uid) => c.post('/my/reports', { uid, date: back(0), data: { weight: 70, ...scores }, photos: { front: jpg, side: jpg } }), inDb = () => db.get('SELECT COUNT(*) AS n FROM photos WHERE length(jpeg) > 0').n
    down = true; await send('raport-01'); await files.sync(); assert.equal(inDb(), 2) // awaria magazynu: zdjęcia czekają w bazie i dalej je widać
    const ids = (await t.get(`/clients/${id}`)).reports[0].photos.map((p) => p.id); assert.equal((await t.get(`/photos/${ids[0]}`)).byteLength, 5)
    down = false; await files.sync(); assert.equal(inDb(), 0); assert.equal(store.size, 2)
    assert.deepEqual([...new Uint8Array(await t.get(`/photos/${ids[0]}`))], [0xff, 0xd8, 1, 2, 3]); await c.get(`/photos/${ids[0]}`); await other.t.get(`/photos/${ids[0]}`, 404)
    down = true; await t.get(`/photos/${ids[0]}`, 502)
    const url = `${base}/photos/${ids[0]}`, hdr = { cookie: t.cookie() }; down = false; const tag = (await fetch(url, { headers: hdr })).headers.get('etag'); down = true
    assert.equal((await fetch(url, { headers: { ...hdr, 'if-none-match': tag } })).status, 304); assert.equal((await fetch(url, { headers: { 'if-none-match': tag } })).status, 401)
    down = false; const mid = (await c.post(`/messages/${id}`, { text: '', audio: 'data:audio/mp4;base64,' + Buffer.from('0000ftypisom').toString('base64'), seconds: 3 })).id; await files.sync(); assert.equal(store.size, 3); assert.ok([...store.keys()].some((k) => k.endsWith('.mp4')))
    const note = (await t.get(`/messages/${id}`))[0], r = await fetch(`${base}/photos/${note.voice}`, { headers: hdr }); assert.equal(r.headers.get('content-type'), 'audio/mp4'); assert.equal(await r.text(), '0000ftypisom'); await other.t.get(`/photos/${note.voice}`, 404)
    await c.del(`/messages/${id}/${mid}`); await files.sync(); assert.equal(store.size, 2); down = true
    down = false; const film = { text: 'Przysiad', video: 'data:video/mp4;codecs=avc1.42E01E;base64,' + Buffer.from('0000ftypfilm').toString('base64'), seconds: 9 }; await c.post(`/messages/${id}`, film); assert.equal(store.size, 3); assert.equal(inDb(), 0) // prosto do magazynu
    const clip = (await t.get(`/messages/${id}`)).at(-1); assert.deepEqual([clip.text, clip.seconds, clip.photo, clip.voice], ['Przysiad', 9, null, null]); assert.equal((await t.get(`/photos/${clip.video}`)).byteLength, 12); await other.c.get(`/photos/${clip.video}`, 404)
    await c.del(`/messages/${id}/${clip.id}`); await files.sync(); assert.equal(store.size, 2); down = true; await c.post(`/messages/${id}`, film, 502); assert.equal((await t.get(`/messages/${id}`)).length, 0); assert.equal(db.get('SELECT COUNT(*) AS n FROM file_trash').n, 1)
    await t.del(`/clients/${id}`); await files.sync(); assert.equal(store.size, 2) // nie udało się skasować: ponowimy
    down = false; await files.sync(); assert.equal(store.size, 0); assert.equal(db.get('SELECT COUNT(*) AS n FROM file_trash').n, 0)
  } finally { console.error = err; s.close(); s3.close(); base = old }
})

test('lewa i prawa strona osobno: zapis, eksport, obce wartości znikają', async () => {
  const { t, c, id } = await pair(), ex = (await t.get('/exercises'))[0]
  await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: ex.id, name: ex.name, sets: [{ w: 10, r: 8, side: 'l' }, { w: 12, r: 8, side: 'r' }, { w: 12, r: 8, side: 'x' }] }] })
  assert.deepEqual((await c.get('/my/home')).workouts[0].items[0].sets, [{ w: 10, r: 8, side: 'l' }, { w: 12, r: 8, side: 'r' }, { w: 12, r: 8 }])
})

test('uwagi trenera przy odpowiedziach raportu', async () => {
  const { t, c } = await pair(), other = await pair(), data = { weight: 70, sleep: 2, energy: 3, stress: 3, diet: 3, training: 3, answers: [{ q: 'Głód?', a: '4', kind: 'scale' }] }
  const r = await c.post('/my/reports', { date: back(0), data, note: '' }), get = async () => (({ reply, marks }) => [reply, marks])((await c.get('/my/home')).reports[0]), say = (b, code) => t.put(`/reports/${r.id}/reply`, b, code)
  assert.deepEqual(await get(), [null, {}]); await other.t.put(`/reports/${r.id}/reply`, { reply: 'x', marks: {} }, 404); await say({ reply: '', marks: { sleep: ' ' } }, 400); await say({ reply: '', marks: ['x'] }, 400); await say({ reply: '', marks: { sleep: 'x'.repeat(501) } }, 400)
  await say({ reply: '', marks: { sleep: 'Połóż się wcześniej', a0: 'Dołóż warzyw', a1: 'obce', note: 'bez notatki', __proto__: 'x' } })
  assert.deepEqual(await get(), ['Uwagi są przy odpowiedziach.', { sleep: 'Połóż się wcześniej', a0: 'Dołóż warzyw' }]); await say({ reply: 'Dobrze' }); assert.deepEqual((await get())[1], { sleep: 'Połóż się wcześniej', a0: 'Dołóż warzyw' }, 'starsza wersja aplikacji nie kasuje uwag')
  await say({ reply: 'Dobrze', marks: { a0: '' } }); assert.deepEqual(await get(), ['Dobrze', {}]); assert.deepEqual((await c.get('/my/export')).raporty[0].uwagi_trenera, {})
})

test('ból przy ćwiczeniu: trener widzi sprawę, dopóki nie skomentuje', async () => {
  const { t, c, id } = await pair(), items = [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: 10, r: 5 }] }], add = (b, code) => c.post('/my/workouts', { date: back(0), day: 'A', items, ...b }, code), hurt = async () => (await t.get('/dashboard')).alerts.filter((a) => a.kind === 'pain')
  await add({}); assert.equal((await hurt()).length, 0); await add({ pain: 'x' }, 400); await add({ pain: [''] }, 400); await add({ date: back(10), pain: ['Dawno'] }); assert.equal((await hurt()).length, 0)
  const w = await add({ pain: ['Przysiad', 'Wykrok', 'Przysiad'] }), [a] = await hurt(); assert.equal(a.detail, 'Przysiad, Wykrok'); assert.equal(a.tab, `trening#trening-${w.id}`)
  assert.deepEqual((await t.get(`/clients/${id}`)).workouts[0].pain, ['Przysiad', 'Wykrok']); await c.put(`/my/workouts/${w.id}`, { date: back(0), items, note: '' }); assert.deepEqual((await c.get('/my/home')).workouts[0].pain, ['Przysiad', 'Wykrok'], 'poprawka serii nie kasuje zgłoszenia')
  await c.put(`/my/workouts/${w.id}`, { date: back(0), items, note: '', pain: ['Wykrok'] }); assert.equal((await hurt())[0].detail, 'Wykrok', 'zgłoszenie można poprawić'); await c.put(`/my/workouts/${w.id}`, { date: back(0), items, note: '', pain: 'x' }, 400); await c.put(`/my/workouts/${w.id}`, { date: back(0), items, note: '', pain: [] }); assert.equal((await hurt()).length, 0)
  const led = await t.post(`/clients/${id}/workouts`, { date: back(0), day: 'Na sali', items, pain: ['Przysiad'] }); assert.equal((await hurt()).length, 0, 'trener wie, co sam zapisał'); assert.deepEqual((await c.get('/my/home')).workouts.find((x) => x.id === led.id).pain, ['Przysiad'])
  await t.put(`/workouts/${w.id}/reply`, { reply: 'Zamień na suwnicę' }); assert.equal((await hurt()).length, 0)
})
test('zamienniki ćwiczeń w planie', async () => {
  const { t } = await pair(), item = { exerciseId: 1, name: 'P', sets: 3, reps: '8', rest: 60 }, save = (subs, code) => t.post('/plans', { name: 'P', data: { days: [{ name: 'A', items: [{ ...item, subs }] }] } }, code)
  const { id } = await save([5, 7, 5]), [p] = (await t.get('/plans')).filter((x) => x.id === id); assert.deepEqual((p.data || (await t.get(`/plans/${id}`)).data).days[0].items[0].subs, [5, 7]); await save([1, 2, 3, 4, 5, 6], 400); await save(['x'], 400)
})

test('kolejna przerwa nie gubi tygodni zatrzymanych przez poprzednią', async () => {
  const { t, c, id } = await pair(), { id: plan } = await t.post('/plans', { name: 'P', clientId: id, data: { days: [{ name: 'A', items: [{ exerciseId: 1, name: 'P', sets: 3, reps: '8', rest: 60 }] }] } }); await t.post(`/plans/${plan}/activate`, {}, 200)
  const held = async () => (await c.get('/my/home')).plan.held, away = (from, to) => t.put(`/clients/${id}/away`, { from, to })
  assert.equal(await held(), 0); mem.run('UPDATE plans SET since = ? WHERE id = ?', back(30), plan)
  await away(back(20), back(0)); await away(null); assert.equal(await held(), 0, 'ostatnia przerwa liczy się na bieżąco')
  await away(back(-5), back(-9)); assert.equal(await held(), 3); assert.deepEqual((await t.get(`/plans/${plan}`)).away, { from: back(-5), to: back(-9) }); assert.equal((await t.get(`/clients/${id}`)).plans[0].held, 3)
  await away(back(-6), back(-9)); assert.equal(await held(), 3, 'zmiana zaplanowanej przerwy nic nie dodaje')
  mem.run('UPDATE plans SET active = 0 WHERE id = ?', plan); await t.post(`/plans/${plan}/activate`, {}, 200); assert.equal(await held(), 0, 'plan włączony od nowa liczy od pierwszego tygodnia')
})

test('cykl: trener widzi go tylko za zgodą, wyłączenie usuwa wpisy', async () => {
  const { t, c, id } = await pair(), add = (n, days = 5, code) => c.put('/my/cycle', { date: back(n), days }, code), mode = (m, code) => c.put('/my/cycle', { mode: m }, code), his = async () => (await t.get(`/clients/${id}`)).cycle, mine = async () => (await c.get('/my/home')).cycle
  assert.equal(await mine(), null); await add(3, 5, 400); await mode(3, 400); await mode(1)
  await add(30); await add(2); await add(2, 4); await add(5, 5, 400); await add(-1, 5, 400); await add(60, 15, 400); await t.put('/my/cycle', { mode: 2 }, 403)
  assert.deepEqual(await mine(), { shared: false, list: [{ date: back(30), days: 5 }, { date: back(2), days: 4 }] }); assert.equal(await his(), null)
  assert.ok(!JSON.stringify(await t.get(`/clients/${id}`)).includes('cycle":{')); assert.ok(!JSON.stringify(await t.get(`/clients/${id}/export`)).includes('cykl')); assert.equal((await c.get('/my/export')).cykl.length, 2)
  await mode(2); assert.equal((await his()).list.length, 2); assert.equal((await t.get(`/clients/${id}/export`)).cykl.length, 2)
  await add(30, 0); assert.equal((await mine()).list.length, 1); await mode(0); assert.equal(await his(), null); await mode(1); assert.deepEqual((await mine()).list, [])
})

test('wersje posiłku: odhacza się jedną, liczą się raz', async () => {
  const { t, c, id } = await pair(), item = { name: 'Ryż', grams: 100, kcal: 350, p: 7, f: 1, c: 78 }, meal = (name, x) => ({ name, items: [item], ...x }), target = { kcal: 1, p: 1, f: 1, c: 1 }
  const meals = [meal('Owsianka', { at: '07:00' }), meal('Jajka', { alt: true }), meal('Obiad'), meal('Zupa', { alt: true })], r = await t.post('/diets', { name: 'D', clientId: id, data: { target, meals } }); await t.post(`/diets/${r.id}/activate`, {}, 200)
  const eat = (meal, on = true) => c.put('/my/meals', { date: back(0), meal, on }), row = async () => { const x = (await t.get(`/clients/${id}`)).meals[0]; return [x.done, x.total] }
  await eat(0); await eat(3); assert.deepEqual(await row(), [[0, 3], 2]); await eat(1); assert.deepEqual(await row(), [[1, 3], 2]); await eat(0, false); assert.deepEqual(await row(), [[1, 3], 2]); await eat(3, false); assert.deepEqual(await row(), [[1], 2])
  // Trener zamienia kolejność i skleja posiłki w jeden: zostaje jedno odhaczenie
  await eat(2); await t.put(`/diets/${r.id}`, { name: 'D', data: { target, meals: [meals[2], { ...meals[1], alt: true }, meals[0]] } }); assert.equal((await row())[0].length, 1)
  await t.post('/diets', { name: 'D', data: { target, meals: Array.from({ length: 25 }, (_, i) => meal('P' + i)) } }, 400)
})

test('posiłki: odhaczanie w aktywnej diecie, zmiana diety zaczyna dzień od nowa', async () => {
  const { t, c, id } = await pair(), other = await pair(), item = { name: 'Ryż', grams: 100, kcal: 350, p: 7, f: 1, c: 78 }
  const diet = async (n) => { const r = await t.post('/diets', { name: 'D', clientId: id, data: { target: { kcal: 1, p: 1, f: 1, c: 1 }, meals: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, items: [item] })) } }); await t.post(`/diets/${r.id}/activate`, {}, 200); return r.id }
  await c.put('/my/meals', { date: back(0), meal: 0, on: true }, 404)
  const a = await diet(3)
  await c.put('/my/meals', { date: back(0), meal: 2, on: true }); await c.put('/my/meals', { date: back(0), meal: 0, on: true }); await c.put('/my/meals', { date: back(0), meal: 0, on: true }); await c.put('/my/meals', { date: back(0), meal: 2, on: false })
  assert.deepEqual((await t.get(`/clients/${id}`)).meals, [{ date: back(0), diet_id: a, done: [0], total: 3 }]); assert.deepEqual((await c.get('/my/home')).meals[0].done, [0])
  await c.put('/my/meals', { date: back(0), meal: 3, on: true }, 404); await c.put('/my/meals', { date: back(30), meal: 0, on: true }, 400); await t.put('/my/meals', {}, 403)
  // Wpis z telefonu bez zasięgu dotyczył poprzedniej diety
  const b = await diet(2); await c.put('/my/meals', { date: back(0), meal: 1, on: true, diet: a }, 409); await c.put('/my/meals', { date: back(0), meal: 1, on: true, diet: b }); assert.deepEqual((await c.get('/my/home')).meals[0].done, [1])
  await t.post('/products', { name: 'Mój produkt', kind: 'Owoce', kcal: 50, p: 1, f: 0, c: 12 }); const seen = (await c.get('/my/products')).map((x) => x.name)
  assert.ok(seen.includes('Mój produkt') && seen.includes('Jajko')); assert.ok(!(await other.c.get('/my/products')).some((x) => x.name === 'Mój produkt'))
})

test('czat: zdjęcie widzą tylko dwie osoby, a wiadomość usuwa jej autor', async () => {
  const { t, c, id } = await pair(), other = await pair(), photo = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 9]).toString('base64')
  await c.post(`/messages/${id}`, { text: '' }, 400); await c.post(`/messages/${id}`, { text: '', photo: 'data:image/png;base64,AAAA' }, 400)
  const m = await c.post(`/messages/${id}`, { photo }), [got] = await t.get(`/messages/${id}`); assert.ok(got.photo); assert.equal(got.text, '')
  assert.equal((await t.get('/clients')).find((x) => x.id === id).last_message, 'Zdjęcie')
  assert.equal((await t.get(`/photos/${got.photo}`)).byteLength, 3); await other.t.get(`/photos/${got.photo}`, 404); await other.c.get(`/photos/${got.photo}`, 404)
  await t.del(`/messages/${id}/${m.id}`, 404); await other.t.del(`/messages/${id}/${m.id}`, 404)
  await c.del(`/messages/${id}/${m.id}`); await t.get(`/photos/${got.photo}`, 404); assert.deepEqual(await t.get(`/messages/${id}`), [])
})

test('gotowe szablony i spotkanie do kalendarza', async () => {
  const { t, c, id } = await pair(), other = await pair()
  for (const kind of ['plans', 'diets']) {
    const list = await t.get(`/ready/${kind}`); assert.ok(list.length > 3)
    for (const x of list) { const r = await t.post(`/ready/${kind}`, { id: x.id }), doc = await t.get(`/${kind}/${r.id}`); assert.equal(doc.name, x.name); await t.put(`/${kind}/${r.id}`, { name: doc.name, data: doc.data }) } // zapis przechodzi walidację
    assert.ok((await t.get(`/ready/${kind}`)).every((x) => x.added)); assert.ok(!(await other.t.get(`/ready/${kind}`)).some((x) => x.added)); await t.post(`/ready/${kind}`, { id: 99 }, 404); await c.get(`/ready/${kind}`, 403)
  }
  for (const [date, utc] of [['2027-01-10', '20270110T170000Z'], ['2027-07-10', '20270710T160000Z'], ['2027-03-28', '20270328T160000Z']]) { // zimą +1, latem +2, dzień zmiany czasu
    await t.post('/events', { clientId: id, title: 'Trening; nogi, plecy', date, time: '18:00', minutes: 90 })
    const e = (await t.get(`/events?from=${date}&to=${date}`))[0], file = Buffer.from(await c.get(`/events/${e.id}/ics`)).toString()
    assert.match(file, new RegExp(`DTSTART:${utc}\r\n`)); assert.match(file, /SUMMARY:Trening\\; nogi\\, plecy \(Trener\)/); await other.t.get(`/events/${e.id}/ics`, 404); await other.c.get(`/events/${e.id}/ics`, 404)
  }
})

test('film i wskazówka do wspólnego ćwiczenia widzi tylko trener i jego podopieczni', async () => {
  const { t, c } = await pair(), other = await pair(), of = async (a) => (await a.get('/exercises')).find((x) => x.id === 1), was = await of(t)
  await t.put('/exercises/1/tip', { tip: 'Moja', video: 'https://film.pl/a' }); for (const a of [t, c]) { const x = await of(a); assert.equal(x.tip, 'Moja'); assert.equal(x.video, 'https://film.pl/a') }
  assert.deepEqual(await of(other.t), was); assert.deepEqual(await of(other.c), was)
  await t.put('/exercises/1/tip', { tip: '', video: 'javascript:alert(1)' }, 400); await c.put('/exercises/1/tip', { tip: 'x' }, 403); await t.put('/exercises/99999/tip', { tip: 'x' }, 404)
  await t.put('/exercises/1/tip', { tip: '', video: '' }); assert.deepEqual(await of(t), was)
})

test('ankieta startowa i cel tygodnia', async () => {
  const { t, c, id } = await pair(), a = { sex: 'k', born: 1990, cm: 168, level: 'new', place: 'gym', active: '1.375', days: '3', goal: 'Siła', health: 'Kolano' }
  assert.equal((await c.get('/my/home')).intake, null)
  await c.put('/my/intake', { ...a, sex: 'x' }, 400); await c.put('/my/intake', { ...a, born: 2024 }, 400); await c.put('/my/intake', { ...a, days: 9 }, 400); await t.put('/my/intake', a, 403)
  await c.put('/my/intake', a); await c.put('/my/intake', { ...a, cm: 169 })
  const p = await t.get(`/clients/${id}`); assert.equal(p.intake.cm, 169); assert.equal(p.intake.active, 1.375); assert.equal(p.intake.date, back(0)); assert.equal((await t.get(`/messages/${id}`)).length, 1)
  assert.equal((await c.get('/my/home')).intake.health, 'Kolano'); assert.equal((await c.get('/my/export')).ankieta.goal, 'Siła')
  await t.patch(`/clients/${id}`, { weekly: '4' }); assert.equal((await c.get('/my/home')).weekly, 4); await t.patch(`/clients/${id}`, { goal: 'x' }); assert.equal((await c.get('/my/home')).weekly, 4)
  await t.patch(`/clients/${id}`, { weekly: '' }); assert.equal((await c.get('/my/home')).weekly, 0); await t.patch(`/clients/${id}`, { weekly: 99 }, 400)
  await c.put('/my/consent', { given: false }); await c.put('/my/intake', a, 403)
})

test('serie: usunięcie jednej pozycji albo wszystkich kolejnych; gotowe odpowiedzi', async () => {
  const { t, id } = await pair(), other = await pair(), ev = () => t.get('/events?from=2027-01-01&to=2027-12-31'), add = (weeks) => t.post('/events', { title: 'T', date: '2027-03-01', time: '10:00', minutes: 60, clientId: id, weeks })
  await add(4); await add(1); let e = (await ev()).filter((x) => x.series); assert.equal(e.length, 4)
  await other.t.del(`/events/${e[1].id}?rest=1`, 404); await t.del(`/events/${e[0].id}`); assert.equal((await ev()).length, 4)
  assert.equal((await t.del(`/events/${e[2].id}?rest=1`)).count, 2); assert.deepEqual((await ev()).map((x) => x.date), ['2027-03-01', '2027-03-08'])
  await t.del(`/events/${(await ev())[0].id}?rest=1`); assert.equal((await ev()).length, 1)
  await t.post('/payments', { clientId: id, title: 'M', amount: 1, due: '2027-01-10', months: 5 }); const p = (await t.get('/payments')).reverse()
  await t.patch(`/payments/${p[3].id}`, { paid: '2027-04-01' }); await other.t.del(`/payments/${p[1].id}?rest=1`, 404); assert.equal((await t.del(`/payments/${p[1].id}?rest=1`)).count, 3)
  assert.deepEqual((await t.get('/payments')).map((x) => x.id), [p[3].id, p[0].id])
  await t.put('/phrases', { phrases: ['Super!', ' Brawo '] }); assert.deepEqual(await t.get('/phrases'), ['Super!', 'Brawo']); assert.deepEqual(await other.t.get('/phrases'), []); await t.put('/phrases', { phrases: [''] }, 400); assert.equal('phrases' in await t.get(`/clients/${id}`), false)
})

test('podpowiedź ciężaru i notatka do ćwiczenia', async () => {
  const { nextLoad } = await import('../src/lib.js'), s = (...r) => r.map(([w, r]) => ({ w, r }))
  assert.equal(nextLoad({ sets: 2, reps: '6-8' }, s([50, 8], [50, 9])).to, 52.5); assert.equal(nextLoad({ sets: 2, reps: '10' }, s([8, 10], [8, 10])).to, 9); assert.equal(nextLoad({ sets: 1, reps: '5' }, s([120, 5])).to, 125)
  for (const [it, l] of [[{ sets: 2, reps: '6-8' }, s([50, 8], [50, 7])], [{ sets: 3, reps: '6-8' }, s([50, 8], [50, 8])], [{ sets: 2, reps: '6-8' }, s([50, 8], [55, 8])], [{ sets: 1, reps: '45' }, s([0, 60])], [{ sets: 1, reps: 'max' }, s([10, 60])], [{ sets: 1, reps: '8' }, []]]) assert.equal(nextLoad(it, l), null)
  const { t, c, id } = await pair(); await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'x', note: 'Bark boli', sets: [{ w: 1, r: 1 }] }] }); assert.equal((await t.get(`/clients/${id}`)).workouts[0].items[0].note, 'Bark boli')
  const data = { note: '', days: [{ name: 'A', items: [] }] }, p = await t.post('/plans', { name: 'P', data: { ...data, hint: false } }); assert.equal((await t.get(`/plans/${p.id}`)).data.hint, false); await t.put(`/plans/${p.id}`, { name: 'P', data }); assert.equal('hint' in (await t.get(`/plans/${p.id}`)).data, false)
})

test('poprawianie zapisanego treningu', async () => {
  const { t, c, id } = await pair(), other = await pair(), items = [{ exerciseId: 1, name: 'x', sets: [{ w: 500, r: 5 }] }], w = await c.post('/my/workouts', { date: back(3), day: 'A', minutes: 40, items })
  const fix = { date: back(4), minutes: '', note: 'ok', items: [{ ...items[0], sets: [{ w: 50, r: 5 }] }] }
  await other.c.put(`/my/workouts/${w.id}`, fix, 404); await c.put(`/my/workouts/${w.id}`, { ...fix, items: [{ ...items[0], sets: [] }] }, 400); await c.put(`/my/workouts/${w.id}`, { ...fix, date: '2020-01-01' }, 400)
  await c.put(`/my/workouts/${w.id}`, fix); const x = (await t.get(`/clients/${id}`)).workouts[0]; assert.deepEqual([x.date, x.day, x.minutes, x.note, x.items[0].sets[0].w], [back(4), 'A', null, 'ok', 50])
})

test('szablon dla wielu osób i postęp tygodnia na liście', async () => {
  const { t, c, id } = await pair(), other = await pair(), { id: id2 } = await t.post('/clients', { name: 'Drugi' }), day = (name) => ({ name, items: [{ exerciseId: 1, name: 'x', sets: 1, reps: '5', rest: 0 }] })
  const p = await t.post('/plans', { name: 'P', data: { note: '', days: [day('A'), day('B')] } })
  await other.t.post(`/plans/${p.id}/assign`, { ids: [other.id] }, 404); await t.post(`/plans/${p.id}/assign`, { ids: [id, other.id] }, 404); await t.post(`/plans/${p.id}/assign`, { ids: [] }, 400)
  assert.equal((await t.post(`/plans/${p.id}/assign`, { ids: [id, id2, id] })).count, 2); assert.equal((await c.get('/my/home')).plan.name, 'P')
  await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'x', sets: [{ w: 1, r: 1 }] }] })
  const of = async () => { const x = (await t.get('/clients')).find((y) => y.id === id); return [x.week, x.week_goal] }; assert.deepEqual(await of(), [1, 2]); await t.patch(`/clients/${id}`, { weekly: 4 }); assert.deepEqual(await of(), [1, 4])
})

test('plan z datą startu włącza się w swoim dniu, a pusty nie wypiera używanego', async () => {
  const { t, c, id } = await pair(), full = { note: '', days: [{ name: 'A', items: [{ exerciseId: 1, name: 'x', sets: 1, reps: '5', rest: 0 }] }] }, name = async () => (await c.get('/my/home')).plan?.name
  await t.post('/plans', { name: 'Stary', data: full, clientId: id }); const e = await t.post('/plans', { name: 'Pusty', data: { note: '', days: [] }, clientId: id }); assert.equal(await name(), 'Stary')
  await t.post(`/plans/${e.id}/activate`, {}, 400); const tpl = await t.post('/plans', { name: 'Nowy', data: full }); await t.post(`/plans/${tpl.id}/copy`, { clientId: id, from: back(-400) }, 400)
  const n = await t.post(`/plans/${tpl.id}/copy`, { clientId: id, from: back(-3) }); assert.equal(await name(), 'Stary'); assert.deepEqual((await c.get('/my/home')).nextPlan, { name: 'Nowy', starts: back(-3) })
  await t.del(`/plans/${n.id}/start`); assert.equal((await c.get('/my/home')).nextPlan, null); await t.post(`/plans/${n.id}/activate`, { from: back(-1) }, 200); assert.equal(await name(), 'Stary')
  await t.put(`/plans/${n.id}`, { name: 'Nowy', data: { note: '', days: [] } }); assert.equal((await c.get('/my/home')).nextPlan, null); await t.put(`/plans/${n.id}`, { name: 'Nowy', data: full })
  mem.run('UPDATE plans SET starts = ? WHERE id = ?', back(0), n.id); assert.equal(await name(), 'Nowy'); assert.equal((await c.get('/my/home')).nextPlan, null)
  assert.deepEqual((await t.get(`/clients/${id}`)).plans.map((p) => [p.name, p.active, p.starts]), [['Nowy', 1, null], ['Pusty', 0, null], ['Stary', 0, null]].sort((a, b) => b[1] - a[1]))
})

test('waga docelowa', async () => {
  const { t, c, id } = await pair(); assert.equal((await c.get('/my/home')).goal_kg, null); await t.patch(`/clients/${id}`, { goal_kg: 5 }, 400); await t.patch(`/clients/${id}`, { goal_kg: '62.5' })
  assert.equal((await c.get('/my/home')).goal_kg, 62.5); await t.patch(`/clients/${id}`, { archived: 0 }); assert.equal((await t.get(`/clients/${id}`)).goal_kg, 62.5); await t.patch(`/clients/${id}`, { goal_kg: '' }); assert.equal((await t.get(`/clients/${id}`)).goal_kg, null)
})

test('dieta na dzień treningowy i wolny', async () => {
  const { t, c, id } = await pair(), item = { name: 'Ryż', grams: 100, kcal: 350, p: 7, f: 1, c: 78 }, target = { kcal: 2000, p: 1, f: 1, c: 1 }, meals = [{ name: 'A', items: [item] }, { name: 'B', on: 'train', items: [item] }, { name: 'C', on: 'rest', items: [item] }]
  await t.post('/diets', { name: 'D', clientId: id, data: { target, rest: { ...target, kcal: 1700 }, meals } }); const put = (meal, kind, want) => c.put('/my/meals', { date: back(0), meal, on: true, kind }, want), log = async () => { const h = await c.get('/my/home'), m = h.meals.at(-1); return [m.done, m.total] }
  assert.equal((await c.get('/my/home')).diet.data.rest.kcal, 1700); await put(0, 'train'); await put(1, 'train'); assert.deepEqual(await log(), [[0, 1], 2]); await put(1, 'rest', 404)
  await put(2, 'rest'); assert.deepEqual(await log(), [[0, 2], 2]); await t.post('/diets', { name: 'E', clientId: id, data: { target, meals } }); assert.equal((await c.get('/my/home')).diet.data.meals[1].on, undefined); await put(2, 'train'); assert.deepEqual(await log(), [[2], 3])
})

test('plan bez zmian od 8 tygodni trafia na koniec listy spraw', async () => {
  const { t, c, id } = await pair(), p = await t.post('/plans', { name: 'P', data: plan, clientId: id }), kinds = async () => (await t.get('/dashboard')).alerts.map((a) => a.kind)
  assert.equal((await c.get('/my/home')).plan.since, back(0)); assert.ok(!(await kinds()).includes('old')); mem.run('UPDATE plans SET since = ?, updated = ? WHERE id = ?', back(70), back(60), p.id); assert.equal((await kinds()).at(-1), 'old')
  await t.put(`/plans/${p.id}`, { name: 'P', data: plan }); assert.ok(!(await kinds()).includes('old'))
})

test('starsze wiadomości i szukanie w rozmowie', async () => {
  const { t, c, id } = await pair(), other = await pair(); for (let i = 1; i <= 205; i++) mem.run("INSERT INTO messages (client_id, from_trainer, text, sent) VALUES (?, ?, ?, '2026-01-01T10:00:00Z')", id, i % 2, i === 3 ? 'Ból ŁOKCIA, 100%' : 'm' + i)
  const last = await c.get(`/messages/${id}`); assert.equal(last.length, 200); assert.deepEqual((await c.get(`/messages/${id}?before=${last[0].id}`)).map((m) => m.text), ['m1', 'm2', 'Ból ŁOKCIA, 100%', 'm4', 'm5'])
  const find = (q, a = t) => a.get(`/messages/${id}/search?q=${encodeURIComponent(q)}`); assert.equal((await find('łokcia'))[0].mine, 1); assert.equal((await find('lokcia', c))[0].mine, 0); assert.equal((await find('0%')).length, 1); assert.equal((await find('m')).length, 50); await other.t.get(`/messages/${id}/search?q=mm`, 404); await t.get(`/messages/${id}/search?q=`, 400)
})

test('rekordy i zaległe płatności starsze niż ostatnia strona', async () => {
  const { t, c, id } = await pair(), add = (n, w) => mem.run('INSERT INTO workouts (client_id, date, day, items, note) VALUES (?, ?, ?, ?, ?)', id, back(n), 'A', JSON.stringify([{ exerciseId: 1, name: 'Przysiad', sets: [{ w, r: 5 }] }]), '')
  add(500, 150); for (let i = 1; i <= 200; i++) add(i + 1, 100); const h = await c.get('/my/home'); assert.equal(h.workouts.length, 200); assert.deepEqual(h.oldBest, [{ id: 1, name: 'Przysiad', date: back(500), w: 150, r: 5 }]); assert.equal((await t.get(`/clients/${id}`)).oldBest.length, 1)
  assert.deepEqual((await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: 120, r: 5 }] }] })).records, [])
  await t.post('/payments', { clientId: id, title: 'Zaległa', amount: 100, due: back(40) }); await t.post('/payments', { clientId: id, title: 'Seria', amount: 100, due: back(-1), months: 24 }); assert.ok((await c.get('/my/home')).payments.some((p) => p.title === 'Zaległa'))
})

test('ćwiczenia na czas mają jednostkę w planie i historii', async () => {
  const { t, c, id } = await pair(), all = await t.get('/exercises'), plank = all.find((x) => x.name === 'Plank'), run = all.find((x) => x.name === 'Bieg'); assert.deepEqual([plank.unit, run.unit, all.find((x) => x.name === 'Hip thrust').unit], ['s', 'min', ''])
  const mine = await t.post('/exercises', { name: 'Skakanka', muscle: 'Cardio', unit: 'min' }); await t.post('/exercises', { name: 'Zła', muscle: 'Cardio', unit: '<b>' }); assert.equal((await t.get('/exercises')).find((x) => x.name === 'Zła').unit, '')
  await t.post('/plans', { name: 'P', clientId: id, data: { note: '', days: [{ name: 'A', items: [{ exerciseId: plank.id, name: 'Plank', sets: 3, reps: '45', rest: 60 }, { exerciseId: 1, name: 'x', sets: 1, reps: '5', rest: 0 }] }] } })
  await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: mine.id, name: 'Skakanka', sets: [{ w: 0, r: 10 }] }] }); const h = await c.get('/my/home')
  assert.deepEqual(h.plan.data.days[0].items.map((i) => i.u), ['s', undefined]); assert.equal(h.workouts[0].items[0].u, 'min'); assert.equal((await t.get(`/clients/${id}`)).workouts[0].items[0].u, 'min')
})

test('zmiana nawyku i notatki bez utraty historii', async () => {
  const { t, c, id } = await pair(), other = await pair(), h = await t.post(`/clients/${id}/habits`, { name: 'Kroki', target: 8000, unit: '' }), n = await t.post(`/clients/${id}/notes`, { text: 'stara' })
  await c.put(`/my/habits/${h.id}`, { date: back(0), value: 9000 }); await other.t.put(`/habits/${h.id}`, { name: 'x', target: 1 }, 404); await other.t.put(`/notes/${n.id}`, { text: 'x' }, 404); await t.put(`/habits/${h.id}`, { name: 'Kroki', target: 0 }, 400)
  await t.put(`/habits/${h.id}`, { name: 'Kroki', target: 10000, unit: 'kr.' }); await t.put(`/notes/${n.id}`, { text: 'nowa' }); const x = await t.get(`/clients/${id}`)
  assert.deepEqual([x.habits[0].target, x.habits[0].unit, x.habits[0].logs[back(0)], x.notes[0].text], [10000, 'kr.', 9000, 'nowa'])
})

test('suplementy w diecie', async () => {
  const { t, c, id } = await pair(), data = { target: { kcal: 1, p: 1, f: 1, c: 1 }, meals: [{ name: 'A', items: [{ name: 'Ryż', grams: 1, kcal: 1, p: 1, f: 1, c: 1 }] }], supps: [{ name: 'Kreatyna', dose: '5 g', x: 1 }] }
  await t.post('/diets', { name: 'D', clientId: id, data }); assert.deepEqual((await c.get('/my/home')).diet.data.supps, [{ name: 'Kreatyna', dose: '5 g', when: '' }]); await t.post('/diets', { name: 'D', data: { ...data, supps: [{ name: '' }] } }, 400); await t.post('/diets', { name: 'D', data: { ...data, supps: 'x' } }, 400)
})

test('trening zapisany przez trenera', async () => {
  const { t, c, id } = await pair(), other = await pair(), set = (w) => ({ uid: 'liveliveaa', date: back(0), day: 'Trening A', items: [{ exerciseId: 1, name: 'P', sets: [{ w, r: 5 }] }] })
  const a = await t.post(`/clients/${id}/workouts`, set(50)); assert.equal((await t.post(`/clients/${id}/workouts`, set(50))).id, a.id); await t.post(`/clients/${id}/workouts`, { ...set(50), items: [] }, 400)
  assert.equal((await c.get('/my/home')).workouts[0].by_trainer, 1); await t.put(`/workouts/${a.id}`, set(55)); assert.equal((await c.get('/my/home')).workouts[0].items[0].sets[0].w, 55)
  await other.t.post(`/clients/${id}/workouts`, set(1), 404); await other.t.put(`/workouts/${a.id}`, set(1), 404); await other.t.del(`/workouts/${a.id}`, 404)
  const own = await c.post('/my/workouts', { ...set(60), uid: 'wlasnywlas' }); assert.deepEqual(own.records, [{ name: 'P', before: 55, w: 60 }]); await t.put(`/workouts/${own.id}`, set(1), 404); await t.del(`/workouts/${own.id}`, 404)
  await c.put(`/my/workouts/${a.id}`, set(52)); await t.del(`/workouts/${a.id}`); assert.equal((await c.get('/my/home')).workouts.length, 1)
  await c.put('/my/consent', { given: false }); await t.post(`/clients/${id}/workouts`, set(50), 400)
})

test('pomiary między raportami', async () => {
  const { t, c, id } = await pair(), other = await pair(), m = (date, data) => ({ date, data }), get = async () => { const d = await c.get('/my/home'); return [d.weights, d.sizes] }
  await t.put(`/clients/${id}/measures`, m(back(100), { weight: 80, waist: 90 })); await c.put('/my/measures', m(back(0), { waist: 85, weight: '' }))
  assert.deepEqual(await get(), [[{ date: back(100), value: 80 }], [{ date: back(100), waist: 90 }, { date: back(0), waist: 85 }]]); assert.deepEqual((await t.get(`/clients/${id}`)).sizes.length, 2)
  await other.t.put(`/clients/${id}/measures`, m(back(0), { waist: 50 }), 404); await t.put(`/clients/${id}/measures`, m(back(0), { waist: 5 }), 400); await t.put(`/clients/${id}/measures`, m(back(-3), { waist: 50 }), 400)
  await c.put('/my/measures', m(back(100), { hips: 99, weight: '', waist: '' })); assert.deepEqual(await get(), [[], [{ date: back(100), hips: 99 }, { date: back(0), waist: 85 }]]); await t.put(`/clients/${id}/measures`, m(back(0), {})); assert.equal((await get())[1].length, 1)
  // każda strona zapisuje tylko swoje pola
  await c.put('/my/weight', { date: back(5), value: 77 }); await t.put(`/clients/${id}/measures`, m(back(5), { waist: 88 })); await c.put('/my/measures', m(back(5), { hips: 97 }))
  assert.equal((await c.get('/my/home')).weights.at(-1).value, 77); assert.deepEqual((await get())[1].find((x) => x.date === back(5)), { date: back(5), waist: 88, hips: 97 })
  await t.put(`/clients/${id}/measures`, m(back(5), { waist: '' })); assert.deepEqual((await get())[1].find((x) => x.date === back(5)), { date: back(5), hips: 97 }); await t.put(`/clients/${id}/measures`, m(back(5), {})); assert.deepEqual((await get())[0].filter((x) => x.date === back(5)), [])
  assert.equal((await c.get('/my/export')).obwody.length, 1); await c.put('/my/consent', { given: false }); await t.put(`/clients/${id}/measures`, m(back(0), { waist: 85 }), 400)
})

test('jedzenie spoza jadłospisu', async () => {
  const { t, c, id } = await pair(), food = async () => (await t.get(`/clients/${id}`)).food
  await c.put('/my/food', { date: back(1), text: 'ciasto' }); await c.put('/my/food', { date: back(1), text: 'ciasto i latte' }); assert.deepEqual(await food(), [{ date: back(1), text: 'ciasto i latte', items: [] }])
  await c.put('/my/food', { date: back(20), text: 'x' }, 400); assert.equal((await c.get('/my/export')).poza_jadlospisem.length, 1); await c.put('/my/food', { date: back(1), text: ' ' }); assert.deepEqual(await food(), [])
})

test('inne serie w kolejnych tygodniach planu', async () => {
  const { t, c, id: clientId } = await pair(), item = { exerciseId: 1, name: 'Przysiad', sets: 3, reps: '8', rir: '', rest: 90, note: '' }, body = (weeks) => ({ name: 'Plan', data: { days: [{ name: 'A', items: [{ ...item, weeks }] }] }, clientId })
  await t.post('/plans', body([{ sets: 4, reps: '6', rir: '1', x: 1 }])); assert.deepEqual((await c.get('/my/home')).plan.data.days[0].items[0].weeks, [{ sets: 4, reps: '6', rir: '1' }])
  await t.post('/plans', body([])); assert.equal((await c.get('/my/home')).plan.data.days[0].items[0].weeks, undefined)
  await t.post('/plans', body([{ sets: 0, reps: '6' }]), 400); await t.post('/plans', body(Array(12).fill({ sets: 3, reps: '6' })), 400)
})

test('plan zmieniony w drugim oknie nie znika po cichu', async () => {
  const { t } = await pair(), { id } = await t.post('/plans', { name: 'P', data: plan }), { updated } = await t.get(`/plans/${id}`); await new Promise((r) => setTimeout(r, 3))
  const next = await t.put(`/plans/${id}`, { name: 'Nowszy', data: plan, base: updated }); assert.equal(next.updated, (await t.get(`/plans/${id}`)).updated)
  await t.put(`/plans/${id}`, { name: 'Stary', data: plan, base: updated }, 409); assert.equal((await t.get(`/plans/${id}`)).name, 'Nowszy')
  await new Promise((r) => setTimeout(r, 3)); await t.put(`/plans/${id}`, { name: 'Dalej', data: plan, base: next.updated }); await t.put(`/plans/${id}`, { name: 'Mimo to', data: plan }); assert.equal((await t.get(`/plans/${id}`)).name, 'Mimo to')
})

test('odhaczone posiłki idą za nazwą po zmianie jadłospisu', async () => {
  const { t, c, id } = await pair(), target = { kcal: 2000, p: 1, f: 1, c: 1 }, item = { name: 'Ryż', grams: 100, kcal: 100, p: 1, f: 1, c: 1 }, diet = (...names) => ({ name: 'D', data: { note: '', target, meals: names.map((name) => ({ name, recipe: '', items: [item] })) } })
  const d = await t.post('/diets', { ...diet('Śniadanie', 'Obiad', 'Kolacja'), clientId: id }), done = async () => (await c.get('/my/home')).meals.at(-1).done
  for (const meal of [0, 2]) await c.put('/my/meals', { date: back(0), meal, on: true })
  await t.put(`/diets/${d.id}`, diet('Kolacja', 'Śniadanie', 'Przekąska', 'Obiad')); assert.deepEqual(await done(), [0, 1])
  await t.put(`/diets/${d.id}`, diet('Kolacja późna', 'Śniadanie', 'Przekąska', 'Obiad')); assert.deepEqual(await done(), [0, 1])
  await t.put(`/diets/${d.id}`, diet('Śniadanie', 'Obiad')); assert.deepEqual(await done(), [0])
})

test('grupy podopiecznych', async () => {
  const { t, c, id } = await pair(), other = await pair(), tags = async (x = t) => (await x.get('/clients')).map((k) => k.tag)
  await t.patch(`/clients/${id}`, { tag: 'Siłownia' }); const b = await t.post('/clients', { name: 'Drugi', tag: 'SIŁOWNIA' }); assert.deepEqual(await tags(), ['Siłownia', 'Siłownia'])
  await t.patch(`/clients/${b.id}`, { tag: 'online' }); await t.patch(`/clients/${b.id}`, { tag: 'Online' }); assert.deepEqual(await tags(), ['Online', 'Siłownia']); await t.patch(`/clients/${b.id}`, { name: 'Drugi B' }); assert.deepEqual(await tags(), ['Online', 'Siłownia'])
  await other.t.patch(`/clients/${other.id}`, { tag: 'siłownia' }); assert.deepEqual(await tags(other.t), ['siłownia']) // pisownia innego trenera nie przecieka
  for (const x of ['/me', '/my/home', '/my/export']) assert.ok(!JSON.stringify(await c.get(x)).includes('Siłownia'), x)
  await t.patch(`/clients/${id}`, { tag: 'x'.repeat(31) }, 400); await t.patch(`/clients/${id}`, { tag: '' }); assert.deepEqual(await tags(), ['Online', ''])
})

test('materiały od trenera', async () => {
  const { t, c } = await pair(), other = await pair(), x = { title: 'Zakupy', text: 'lista', url: '' }, { id } = await t.post('/materials', x)
  assert.equal((await c.get('/my/materials'))[0].text, 'lista'); assert.equal((await c.get('/my/home')).materials, 1); assert.deepEqual(await other.c.get('/my/materials'), []); assert.deepEqual(await other.t.get('/materials'), [])
  await t.post('/materials', { title: 'A' }, 400); await t.post('/materials', { title: 'A', url: 'javascript:alert(1)' }, 400); await other.t.put(`/materials/${id}`, x, 404); await other.t.del(`/materials/${id}`, 404)
  await t.put(`/materials/${id}`, { ...x, title: 'Nowe' }); assert.equal((await c.get('/my/materials'))[0].title, 'Nowe'); await t.del(`/materials/${id}`); assert.deepEqual(await c.get('/my/materials'), [])
})

test('żądania inne niż JSON są odrzucane', async () => {
  assert.equal((await fetch(base + '/login', { method: 'POST', body: 'a=b' })).status, 415)
})

test('sesja przedłuża się przy wizycie, a po długiej nieobecności wygasa', async () => {
  const { t } = await pair(), hash = mem.get('SELECT hash FROM sessions WHERE user_id = ?', (await t.get('/me')).id).hash
  const at = (ms) => mem.run('UPDATE sessions SET expires = ? WHERE hash = ?', Date.now() + ms, hash), left = () => (mem.get('SELECT expires FROM sessions WHERE hash = ?', hash).expires - Date.now()) / 864e5
  at(5 * 864e5); const was = t.cookie(); await t.get('/me'); assert.ok(left() > 25, `zostało ${left()}`); assert.equal(t.cookie(), was);
  at(5 * 864e5); await t.get('/clients'); assert.ok(left() < 6)
  at(-1000); await t.get('/me', 401)
})

test('dni tygodnia: zapis, porządek i cel tygodnia', async () => {
  const { t, c, id } = await pair(), items = [{ exerciseId: 1, name: 'P', sets: 3, reps: '8', rir: '', rest: 60, note: '' }], plan = (dow, dow2) => ({ clientId: id, name: 'P', data: { note: '', days: [{ name: 'A', items, dow }, { name: 'B', items, dow: dow2 }] } })
  const goal = async () => [(await t.get('/clients')).find((x) => x.id === id).week_goal, (await t.get(`/clients/${id}`)).planDays]
  const p = await t.post('/plans', plan([4, 1, 4], [6])); await t.post(`/plans/${p.id}/activate`, {}, 200)
  assert.deepEqual((await c.get('/my/home')).plan.data.days.map((x) => x.dow), [[1, 4], [6]]); assert.deepEqual(await goal(), [3, 3])
  await t.put(`/plans/${p.id}`, plan([], undefined)); assert.deepEqual((await c.get('/my/home')).plan.data.days.map((x) => x.dow), [undefined, undefined]); assert.deepEqual(await goal(), [2, 2])
  for (const bad of [[0], [8], ['x'], [1.5], 'pon', [1, 2, 3, 4, 5, 6, 7, 1]]) await t.put(`/plans/${p.id}`, plan(bad), 400)
})

test('ocena wysiłku: opcjonalna, do poprawienia, trener jej nie skasuje', async () => {
  const { t, c, id } = await pair(), date = new Date().toISOString().slice(0, 10), items = [{ exerciseId: 1, name: 'P', sets: [{ w: 10, r: 5 }] }], b = { date, day: 'A', note: '', minutes: 30, items }, all = async () => (await c.get('/my/home')).workouts.map((w) => w.effort)
  for (const effort of [0, 6, 2.5, 'x']) await c.post('/my/workouts', { ...b, effort }, 400)
  const w = await c.post('/my/workouts', { ...b, effort: 4 }); assert.deepEqual(await all(), [4]); await c.put(`/my/workouts/${w.id}`, { ...b, effort: '2' }); assert.deepEqual(await all(), [2]); await c.put(`/my/workouts/${w.id}`, b); assert.deepEqual(await all(), [2])
  await c.put(`/my/workouts/${w.id}`, { ...b, effort: null }); assert.deepEqual(await all(), [null]); await c.del(`/my/workouts/${w.id}`)
  const l = await t.post(`/clients/${id}/workouts`, b); await c.put(`/my/workouts/${l.id}`, { ...b, effort: 5 }); await t.put(`/workouts/${l.id}`, { ...b, note: 'x' }); assert.deepEqual(await all(), [5])
})

test('pulpit: dwa treningi na maksa z rzędu', async () => {
  const { t, c, id } = await pair(), items = [{ exerciseId: 1, name: 'P', sets: [{ w: 10, r: 5 }] }], go = (n, effort) => c.post('/my/workouts', { date: new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), day: 'A', note: '', minutes: 30, items, effort }), hard = async () => (await t.get('/dashboard')).alerts.filter((a) => a.kind === 'hard').length
  await go(20, 5); await go(9, 5); assert.equal(await hard(), 0); await go(7, 5); assert.equal(await hard(), 1); await go(5, 4); assert.equal(await hard(), 0); await go(4, 5); assert.equal(await hard(), 0); await go(3, 5); assert.equal(await hard(), 1)
  await t.post('/plans', { name: 'P', data: { note: '', days: [{ name: 'A', items: [{ exerciseId: 1, name: 'P', sets: 3, reps: '8', rir: '', rest: 60, note: '' }] }] }, clientId: id }); assert.equal(await hard(), 0)
})

test('wdrożenie: nowy serwer wstrzymuje zapisy na starym', async (t) => {
  const db = openDb(':memory:'), app = createApp(db, { handoff: 'tajne' }), s = app.listen(0)
  await new Promise((r) => s.once('listening', r))
  t.after(() => s.close())
  const u = `http://localhost:${s.address().port}/api`, h = { 'Content-Type': 'application/json' }
  const reg = () => fetch(u + '/register', { method: 'POST', headers: h, body: JSON.stringify({ name: 'T', email: 't@x.pl', password: 'haslo1234' }) })
  for (const key of [undefined, '', 'zle']) assert.equal((await fetch(u + '/handoff', { method: 'POST', headers: { ...h, ...(key !== undefined && { 'X-Handoff': key }) }, body: '{}' })).status, 403)
  const r = await reg(), cookie = r.headers.get('set-cookie').split(';')[0]
  assert.equal(r.status, 201)
  assert.equal((await fetch(u + '/handoff', { method: 'POST', headers: { ...h, 'X-Handoff': 'tajne' }, body: '{}' })).status, 200)
  const p = await fetch(u + '/products', { method: 'POST', headers: { ...h, cookie }, body: '{}' })
  assert.equal(p.status, 503)
  assert.match((await p.json()).error, /aktualizacja/)
  assert.equal((await fetch(u + '/me', { headers: { cookie } })).status, 200)
  assert.equal((await fetch(u + '/health')).status, 200)
  // Bez ustawionego hasła adres nie istnieje
  const s2 = createApp(openDb(':memory:')).listen(0)
  await new Promise((r) => s2.once('listening', r))
  t.after(() => s2.close())
  assert.equal((await fetch(`http://localhost:${s2.address().port}/api/handoff`, { method: 'POST', headers: { ...h, 'X-Handoff': '' }, body: '{}' })).status, 401)
})

test('zdjęcie profilowe widzi trener i jego podopieczny, nikt inny', async () => {
  const { t, c, id } = await pair(), other = await pair(), jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 7]).toString('base64')
  const a = await c.put('/me/photo', { photo: jpg }), b = await t.put('/me/photo', { photo: jpg })
  assert.equal((await t.get(`/clients/${id}`)).photo, a.photo); assert.equal((await t.get('/clients')).find((x) => x.id === id).photo, a.photo)
  const me = await c.get('/me'); assert.deepEqual([me.photo, me.trainerPhoto], [a.photo, b.photo])
  for (const n of [a.photo, b.photo]) { for (const x of [t, c]) assert.equal((await x.get(`/photos/${n}`)).byteLength, 3); for (const x of [other.t, other.c]) await x.get(`/photos/${n}`, 404) }
  const next = await c.put('/me/photo', { photo: jpg }); assert.notEqual(next.photo, a.photo); await c.get(`/photos/${a.photo}`, 404)
  await c.put('/me/photo', { photo: 'data:image/png;base64,AA==' }, 400); await c.put('/me/photo', { photo: 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(3e5)]).toString('base64') }, 400)
  await c.del('/me/photo'); await t.get(`/photos/${next.photo}`, 404); assert.equal((await c.get('/me')).photo, undefined)
})

test('nawyk na wybrane dni tygodnia', async () => {
  const { t, c, id } = await pair(), h = await t.post(`/clients/${id}/habits`, { name: 'Bieg', target: 5, unit: 'km', dow: [3, 1, 3] }), of = async () => (await c.get('/my/home')).habits[0].dow
  assert.deepEqual(await of(), [1, 3])
  await t.put(`/habits/${h.id}`, { name: 'Bieg', target: 6, unit: 'km' }); assert.deepEqual(await of(), [1, 3])
  await t.put(`/habits/${h.id}`, { name: 'Bieg', target: 6, dow: [] }); assert.deepEqual(await of(), [])
  await t.put(`/habits/${h.id}`, { name: 'Bieg', target: 6, dow: [8] }, 400); await t.put(`/habits/${h.id}`, { name: 'Bieg', target: 6, dow: 'x' }, 400)
})

test('dziennik jedzenia: produkty z gramami obok opisu', async () => {
  const { t, c, id } = await pair(), of = async () => (await t.get(`/clients/${id}`)).food[0], egg = { name: 'Jajko', grams: 60, kcal: 140, p: 13, f: 10, c: 1 }, own = { name: 'Pizza', grams: 5, kcal: 1200, own: true }
  await c.put('/my/food', { date: back(0), text: '', items: [egg, own] }); assert.deepEqual((await of()).items, [{ ...egg, fib: 0 }, { name: 'Pizza', grams: 100, kcal: 1200, p: 0, f: 0, c: 0, own: true }])
  // Starsza wersja aplikacji wysyła tylko opis
  await c.put('/my/food', { date: back(0), text: 'w pracy' }); let x = await of(); assert.deepEqual([x.text, x.items.length], ['w pracy', 2])
  await c.put('/my/food', { date: back(0), text: '', items: [{ ...egg, kcal: 1200 }] }, 400); await c.put('/my/food', { date: back(0), text: '', items: [{ ...egg, grams: 0 }] }, 400); await c.put('/my/food', { date: back(0), text: '', items: Array(31).fill(egg) }, 400)
  await c.put('/my/food', { date: back(0), text: '', items: [] }); assert.equal(await of(), undefined)
})

test('rekord zostaje przy treningu, trener widzi go na pulpicie', async () => {
  const { t, c, id } = await pair(), lift = (w) => [{ exerciseId: 1, name: 'Przysiad ze sztangą', sets: [{ w, r: 5 }] }], add = (date, w) => c.post('/my/workouts', { date, day: 'A', items: lift(w), minutes: 40 })
  await add(back(9), 50); const b = await add(back(1), 55); assert.equal(b.records.length, 1)
  const seen = async () => (await t.get('/dashboard')).recent; let r = await seen(); assert.deepEqual([r.length, r[0].client_id, r[0].records], [1, id, [{ name: 'Przysiad ze sztangą', w: 55 }]])
  await c.put(`/my/workouts/${b.id}`, { date: back(1), items: lift(45), minutes: 40 }); r = await seen(); assert.deepEqual(r[0].records, [])
  assert.deepEqual((await c.get('/my/home')).workouts.map((w) => w.records), [[], []]); assert.deepEqual((await (await pair()).t.get('/dashboard')).recent, [])
})

test('wzięte suplementy: tylko z aktywnej diety, osobno rano i wieczorem', async () => {
  const { t, c, id } = await pair(), supps = [{ name: 'Magnez', dose: '200 mg', when: 'rano' }, { name: 'Magnez', dose: '200 mg', when: 'wieczorem' }, { name: 'Kreatyna', dose: '5 g' }], take = (supp, on = true, s = 200) => c.put('/my/supps', { date: back(0), supp, on }, s)
  await take('Kreatyna', true, 404)
  await t.post('/diets', { name: 'D', clientId: id, data: { note: '', target: { kcal: 1, p: 1, f: 1, c: 1 }, meals: [], supps } }); const of = async () => (await t.get(`/clients/${id}`)).supps
  await take('Magnez, rano'); await take('Kreatyna'); await take('Kreatyna'); await take('Magnez', true, 404)
  assert.deepEqual(await of(), [{ date: back(0), done: ['Magnez, rano', 'Kreatyna'], total: 3 }]); await take('Kreatyna', false); assert.deepEqual((await c.get('/my/home')).supps[0].done, ['Magnez, rano']); assert.equal((await c.get('/my/export')).suplementy.length, 1)
})

test('przerwa: raport przechodzi na powrót, alarmy milkną, trener dostaje wiadomość', async () => {
  const { t, c, id } = await pair(), off = (from, to, s = 200) => c.put('/my/away', { from, to }, s), home = async () => c.get('/my/home'), kinds = async () => (await t.get('/dashboard')).alerts.map((a) => a.kind), chat = async () => (await t.get(`/messages/${id}`)).messages ?? await t.get(`/messages/${id}`)
  await t.patch(`/clients/${id}`, { start_date: back(20) }); await t.post('/plans', { name: 'P', clientId: id, data: { note: '', days: [{ name: 'A', items: [{ exerciseId: 1, name: 'x', sets: 3, reps: '10', rir: '', rest: 60, note: '' }] }] } })
  assert.ok((await kinds()).includes('late') && (await kinds()).includes('idle'))
  for (const [a, b] of [[back(1), back(2)], [back(9), back(2)], [back(90), back(-2)], [back(0), back(-300)], ['x', back(0)], [back(0), null]]) await off(a, b, 400)
  await off(back(2), back(-5)); let h = await home(); assert.equal(h.nextReport, back(-6)); assert.deepEqual(h.away, { from: back(2), to: back(-5) })
  assert.ok(!(await kinds()).some((k) => k === 'late' || k === 'idle')); assert.equal((await t.get('/clients'))[0].away, back(-5)); assert.equal((await chat()).length, 1); await off(back(2), back(-5)); assert.equal((await chat()).length, 1)
  // Zakończona wcześniej zostaje w historii do wczoraj, a raport jest na dziś
  await off(null); h = await home(); assert.deepEqual([h.away, h.nextReport], [{ from: back(2), to: back(1) }, back(0)]); assert.equal((await t.get('/clients'))[0].away, null); assert.equal((await chat()).length, 2); await off(null); assert.equal((await chat()).length, 2)
  // Zaplanowana przez trenera i odwołana znika bez śladu; obcy trener nie ma dostępu
  await t.put(`/clients/${id}/away`, { from: back(-3), to: back(-9) }); assert.equal((await home()).away.from, back(-3)); assert.equal((await t.get('/clients'))[0].away, null); await t.put(`/clients/${id}/away`, { from: null }); assert.equal((await home()).away, null)
  await (await pair()).t.put(`/clients/${id}/away`, { from: back(0), to: back(-3) }, 404); assert.equal((await chat()).length, 2)
})

test('obiekt zamiast liczby, numeru albo hasła to zwykła odmowa, nie błąd serwera', async () => {
  const { t, c } = await pair(), odd = { toString: 1 }, set = (w, r = 5) => [{ exerciseId: 1, name: 'x', sets: [{ w, r }] }]
  for (const w of [odd, [], true, [5]]) await c.post('/my/workouts', { date: back(0), day: 'A', items: set(w) }, 400)
  await c.post('/my/workouts', { date: back(0), day: 'A', items: set('  ', ' ') }, 400); await c.post('/my/workouts', { date: back(0), day: 'A', items: set('', ' 5 ') })
  await t.post('/events', { clientId: odd, title: 'x', date: back(-1), time: '10:00', minutes: 30 }, 404)
  await agent().post('/login', { email: odd, password: odd }, 401); await agent().post('/recover', { email: odd, code: odd, password: 'haslo1234' }, 401)
})

test('zadania: trener zleca, podopieczny odhacza, po terminie widać je na pulpicie', async () => {
  const { t, c, id } = await pair(), home = async () => (await c.get('/my/home')).tasks, late = async () => (await t.get('/dashboard')).alerts.filter((a) => a.kind === 'task')
  const a = (await t.post(`/clients/${id}/tasks`, { text: ' Kup wagę ', due: back(1) })).id, b = (await t.post(`/clients/${id}/tasks`, { text: 'Badania', due: '' })).id
  assert.deepEqual(await home(), [{ id: a, text: 'Kup wagę', due: back(1), done: null }, { id: b, text: 'Badania', due: null, done: null }]); assert.deepEqual((await late()).map((x) => [x.clientId, x.detail, x.tab]), [[id, back(1), 'nawyki']])
  await t.post(`/clients/${id}/tasks`, { text: '' }, 400); await t.post(`/clients/${id}/tasks`, { text: 'x', due: 'jutro' }, 400)
  await c.put(`/my/tasks/${a}`, { on: true }); const done = (await home())[1].done; assert.ok(done); await c.put(`/my/tasks/${a}`, { on: true }); assert.equal((await home())[1].done, done); assert.equal((await late()).length, 0)
  await c.put(`/my/tasks/${a}`, { on: false }); assert.equal((await home())[0].done, null)
  await t.put(`/tasks/${a}`, { text: 'Kup wagę kuchenną', due: back(-2) }); assert.deepEqual((await t.get(`/clients/${id}`)).tasks[0], { id: a, text: 'Kup wagę kuchenną', due: back(-2), done: null }); assert.equal((await late()).length, 0)
  const o = await pair(); await o.t.put(`/tasks/${a}`, { text: 'x' }, 404); await o.t.del(`/tasks/${a}`, 404); await o.c.put(`/my/tasks/${a}`, { on: true }, 404); await o.t.post(`/clients/${id}/tasks`, { text: 'x' }, 404)
  await t.del(`/tasks/${a}`); assert.deepEqual((await home()).map((x) => x.id), [b])
  // To samo zadanie dla kilku osób; jedna cudza na liście zatrzymuje całość
  const x = (await t.post('/clients', { name: 'Drugi' })).id; assert.equal((await t.post('/tasks', { ids: [id, x, id], text: 'Badania 2' })).count, 2); assert.deepEqual((await t.get(`/clients/${x}`)).tasks.map((y) => y.text), ['Badania 2'])
  await t.post('/tasks', { ids: [id, o.id], text: 'x' }, 404); await t.post('/tasks', { ids: [], text: 'x' }, 400); await t.post('/tasks', { ids: [id], text: '' }, 400); assert.equal((await home()).length, 2)
})

test('rodzaje serii: rozgrzewka nie bije rekordu, zapas i podział planu zostają zapisane', async () => {
  const { t, c, id } = await pair(), one = (sets) => ({ date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'Przysiad', sets }] })
  await c.post('/my/workouts', one([{ w: 100, r: 1, t: 'w' }, { w: 60, r: 5, rir: 2 }, { w: 50, r: 8, t: 'd', rir: '' }, { w: 50, r: 9, t: 'x' }]))
  assert.deepEqual((await c.get('/my/home')).workouts[0].items[0].sets, [{ w: 100, r: 1, t: 'w' }, { w: 60, r: 5, rir: 2 }, { w: 50, r: 8, t: 'd' }, { w: 50, r: 9 }])
  assert.deepEqual((await c.post('/my/workouts', one([{ w: 70, r: 5, t: 'f' }]))).records, [{ name: 'Przysiad', before: 60, w: 70 }]) // 100 z rozgrzewki się nie liczy
  assert.deepEqual((await c.post('/my/workouts', one([{ w: 90, r: 5, t: 'w' }]))).records, []); await c.post('/my/workouts', one([{ w: 1, r: 1, rir: 11 }]), 400)
  const item = { exerciseId: 1, name: 'Przysiad', sets: 3, reps: '5', rir: '', rest: 90, note: '' }, p = await t.post('/plans', { name: 'P', clientId: id, data: { note: '', days: [{ name: 'A', items: [{ ...item, part: 'warm', last: 'f' }, { ...item, part: 'inna', last: 'w' }] }] } })
  const [x, y] = (await t.get(`/plans/${p.id}`)).data.days[0].items; assert.deepEqual([x.part, x.last, 'part' in y, 'last' in y], ['warm', 'f', false, false])
})

test('wiadomości głosowe: format z treści, limit, dostęp i podpis na liście', async () => {
  const { t, c, id } = await pair(), rec = (type, body) => `data:audio/${type};base64,` + Buffer.from(body, 'latin1').toString('base64'), webm = '\x1a\x45\xdf\xa3abc'
  await c.post(`/messages/${id}`, { text: '', audio: rec('webm;codecs=opus', webm), seconds: 12 })
  const [m] = await t.get(`/messages/${id}`); assert.deepEqual([m.photo, m.seconds, m.text, m.mine], [null, 12, '', 0]); assert.ok(m.voice)
  assert.equal((await t.get('/clients')).find((x) => x.id === id).last_message, 'Wiadomość głosowa')
  for (const audio of ['x', 5, {}, rec('webm', '<html>'), rec('mpeg', webm), rec('webm', webm + 'a'.repeat(1.5e6))]) await c.post(`/messages/${id}`, { text: '', audio, seconds: 5 }, 400)
  for (const video of [rec('webm', webm), 'x', 'data:video/mp4;base64,AAAA', 'data:video/webm;base64,' + 'GkXfow' + 'A'.repeat(12.2e6)]) await c.post(`/messages/${id}`, { text: '', video, seconds: 5 }, 400)
  await c.post(`/messages/${id}`, { text: '', video: 'data:video/webm;base64,GkXfowAA', seconds: 5 }); assert.equal((await t.get('/clients')).find((x) => x.id === id).last_message, 'Film'); await c.del(`/messages/${id}/${(await c.get(`/messages/${id}`)).at(-1).id}`)
  for (const seconds of [0, 500, undefined]) await c.post(`/messages/${id}`, { text: '', audio: rec('webm', webm), seconds }, 400)
  assert.equal((await c.get('/my/export')).wiadomosci[0].zalacznik, 'nagranie'); await c.put('/my/consent', { given: false }); await c.post(`/messages/${id}`, { text: '', audio: rec('webm', webm), seconds: 5 }, 403)
})

test('przełożenie treningu: zasady, powrót na swój dzień, widok trenera i przypomnienie', async () => {
  const { t, c, id } = await pair(), dowAt = (n) => (new Date(back(-n) + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, item = { exerciseId: 1, name: 'Przysiad', sets: 3, reps: '5', rir: '', rest: 90, note: '' }
  const mv = (from, to, code = 200, day = 'A') => c.put('/my/plan/move', { day, from: back(-from), to: back(-to) }, code), home = async () => (await c.get('/my/home')).plan.data.days[0].moved
  await mv(0, 1, 404)
  const p = await t.post('/plans', { name: 'P', clientId: id, data: { note: '', days: [{ name: 'A', dow: [dowAt(0), dowAt(3)], items: [item] }, { name: 'B', items: [item] }] } }); await t.post(`/plans/${p.id}/activate`, {}, 200)
  await mv(0, 1, 404, 'B'); await mv(1, 2, 400); await mv(0, 3, 400); await mv(0, -1, 400); await mv(0, 40, 400); await c.put('/my/plan/move', { day: 'A', from: {}, to: null }, 400); assert.equal(await home(), undefined)
  await mv(0, 1); assert.deepEqual(await home(), [{ day: 'A', from: back(0), to: back(-1) }]); await mv(0, 2, 400) // dzisiaj już nie wypada
  await mv(1, 2); assert.deepEqual((await t.get(`/clients/${id}`)).moves, [{ day: 'A', from: back(0), to: back(-2) }]) // pamięta pierwotny dzień
  await mv(2, 0); assert.equal(await home(), undefined); await mv(-4, 1); assert.deepEqual(await home(), [{ day: 'A', from: back(4), to: back(-1) }]) // nadrabianie opuszczonego
  await t.put('/my/plan/move', {}, 403)
})

test('arkusze: treningi seria po serii i pomiary dzień po dniu', async () => {
  const { t, c, id } = await pair(), other = await pair(), csv = async (x) => new TextDecoder().decode(await t.get(`/clients/${id}/${x}.csv`)).replace('\ufeff', '').split('\r\n')
  assert.equal((await csv('treningi')).length, 1); assert.equal((await csv('pomiary')).length, 1)
  await c.post('/my/workouts', { date: back(1), day: '=HACK()', minutes: 50, items: [{ exerciseId: 1, name: 'Przysiad "low"', note: 'ok', sets: [{ w: 40, r: 5, t: 'w' }, { w: 62.5, r: 5, rir: 0 }, { w: 20, r: 8, side: 'r' }] }] })
  const l = await csv('treningi'); assert.equal(l.length, 4); assert.match(l[3], /"prawa";"20"/); assert.equal(l[2], `"${back(1)}";"'=HACK()";"Przysiad ""low""";"2";"";"";"62,5";"5";"powtórzenia";"0";"50";"";"ok";""`); assert.match(l[1], /"rozgrzewkowa";"";"40"/)
  await c.put('/my/weight', { date: back(2), value: 80.4 }); await t.put(`/clients/${id}/measures`, { date: back(2), data: { waist: 90 } }); await c.post('/my/reports', { date: back(0), data: { weight: 79, sleep: 1, energy: 2, stress: 3, diet: 4, training: 5, answers: [{ q: 'Kawy', a: '1.5', kind: 'number' }, { q: 'Boli?', a: 'tak', kind: 'yes' }, { q: '=Głód', a: '4', kind: 'scale' }] } })
  const none = ';""'.repeat(7); assert.deepEqual(await csv('pomiary'), ['"Data";"Waga, kg";"Talia, cm";"Biodra, cm";"Klatka, cm";"Ramię, cm";"Udo, cm";"Sen 1–5";"Energia 1–5";"Stres 1–5";"Dieta 1–5";"Trening 1–5";"Kawy";"\'=Głód"', `"${back(2)}";"80,4";"90";"";"";"";""${none}`, `"${back(0)}";"79";"";"";"";"";"";"1";"2";"3";"4";"5";"1,5";"4"`])
  await other.t.get(`/clients/${id}/treningi.csv`, 404); await c.get(`/clients/${id}/pomiary.csv`, 403)
})

test('materiały: przeczytane i odsłaniane po dniach', async () => {
  const { t, c } = await pair(), other = await pair(), me = (await t.get('/clients'))[0].id, start = (n) => t.patch(`/clients/${me}`, { start_date: back(n) })
  const a = await t.post('/materials', { title: 'A', text: 'x' }), b = await t.post('/materials', { title: 'B', text: 'x', from: 8 }); await t.post('/materials', { title: 'C', text: 'x', from: 0 }, 400)
  await start(6); assert.deepEqual((await c.get('/my/materials')).map((m) => [m.title, m.read, m.after]), [['A', null, undefined]]); await c.put(`/my/materials/${b.id}/read`, { on: true }, 404); assert.equal((await t.post(`/materials/${b.id}/tell`, {}, 200)).count, 0)
  assert.deepEqual((await t.get(`/materials/${b.id}/reads`)).map((x) => x.opens), [back(-1)]); assert.deepEqual((await t.get('/materials')).map((m) => [m.open, m.reads]), [[1, 0], [0, 0]])
  await start(7); assert.equal((await c.get('/my/home')).unreadMaterials, 2); await c.put(`/my/materials/${b.id}/read`, { on: true }); await c.put(`/my/materials/${b.id}/read`, { on: true }); assert.equal((await c.get('/my/home')).unreadMaterials, 1); assert.deepEqual((await t.get('/materials')).map((m) => m.reads), [0, 1]); assert.ok((await t.get(`/materials/${b.id}/reads`))[0].at)
  await other.c.put(`/my/materials/${a.id}/read`, { on: true }, 404); await other.t.get(`/materials/${a.id}/reads`, 404); await c.put(`/my/materials/${b.id}/read`, { on: false }); assert.equal((await c.get('/my/home')).unreadMaterials, 2)
  await c.put(`/my/materials/${a.id}/read`, { on: true }); await t.del(`/materials/${a.id}`); assert.equal((await c.get('/my/home')).unreadMaterials, 1)
})
test('kto kiedy trenuje: plan, wykonanie, opuszczone i przerwy', async () => {
  const { t, c } = await pair(), other = await pair(), id = (await t.get('/clients'))[0].id, dow = (n) => (new Date(back(n)).getUTCDay() + 6) % 7 + 1, item = { exerciseId: 1, name: 'Przysiad', sets: 3, reps: '8', rest: 90 }
  const see = async (a = 3, b = -2) => (await t.get(`/agenda?from=${back(a)}&to=${back(b)}`)).map((x) => `${x.date} ${x.state} ${x.day}`)
  await t.post('/plans', { name: 'P', clientId: id, data: { note: '', days: [{ name: 'A', dow: [dow(2), dow(-1)], items: [item] }, { name: 'B', items: [item] }] } })
  // Plan przypisany dzisiaj: wcześniejsze dni nie są opuszczone
  assert.deepEqual(await see(), [`${back(-1)} plan A`]); await c.post('/my/workouts', { uid: 'agenda-aa1', date: back(0), day: 'B', items: [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: 1, r: 1 }] }] }); assert.deepEqual(await see(), [`${back(0)} done B`, `${back(-1)} plan A`])
  await c.put('/my/away', { from: back(-1), to: back(-2) }); assert.deepEqual(await see(), [`${back(0)} done B`, `${back(-1)} away `, `${back(-2)} away `])
  assert.deepEqual(await other.t.get(`/agenda?from=${back(3)}&to=${back(-2)}`), []); await t.get(`/agenda?from=${back(0)}&to=${back(1)}`, 400); await t.get(`/agenda?from=${back(0)}&to=${back(-40)}`, 400); await c.get(`/agenda?from=${back(0)}&to=${back(0)}`, 403)
})
test('własne pytania: skala, liczba, tak/nie i zgodność ze starszą aplikacją', async () => {
  const { t, c } = await pair(), ask = (questions, w) => t.put('/questions', { questions }, w), send = (answers, w, uid = 'pytania-01') => c.post('/my/reports', { uid, date: back(0), data: { weight: 70, sleep: 3, energy: 3, stress: 3, diet: 3, training: 3, answers }, note: '' }, w)
  await ask(['To samo', ' To samo ', { q: 'Inne', kind: 'yes' }, { q: 'Inne', kind: 'number' }]); assert.deepEqual((await t.get('/questions?kinds=1')).map((x) => [x.q, x.kind]), [['To samo', ''], ['Inne', 'yes']])
  await ask([{ q: 'Głód', kind: 'scale' }, { q: 'Kawy dziennie', kind: 'number' }, { q: 'Ból', kind: 'yes' }, 'Co dalej?', { q: 'X', kind: 'inne' }])
  assert.deepEqual(await t.get('/questions'), ['Głód', 'Kawy dziennie', 'Ból', 'Co dalej?', 'X']); assert.deepEqual((await t.get('/questions?kinds=1')).map((x) => x.kind), ['scale', 'number', 'yes', '', '']); const h = await c.get('/my/home'); assert.deepEqual([h.questions[0], h.questionKinds], ['Głód', ['scale', 'number', 'yes', '', '']])
  await send([{ q: 'Głód', a: '6', kind: 'scale' }], 400); await send([{ q: 'Głód', a: '2.5', kind: 'scale' }], 400); await send([{ q: 'Kawy', a: 'dużo', kind: 'number' }], 400); await send([{ q: 'Ból', a: 'może', kind: 'yes' }], 400); await send([null], 400)
  await send([{ q: 'Głód', a: '4', kind: 'scale' }, { q: 'Kawy dziennie', a: '2.5', kind: 'number' }, { q: 'Ból', a: '', kind: 'yes' }, { q: 'Co dalej?', a: 'nic' }])
  assert.deepEqual((await c.get('/my/home')).reports[0].data.answers, [{ q: 'Głód', a: '4', kind: 'scale' }, { q: 'Kawy dziennie', a: '2.5', kind: 'number' }, { q: 'Co dalej?', a: 'nic' }])
  // Starsza wersja zapisuje same teksty
  await ask(['Ból', 'Głód', 'Nowe']); assert.deepEqual((await t.get('/questions?kinds=1')).map((x) => x.kind), ['yes', 'scale', '']); assert.ok(!('question_kinds' in await t.get(`/clients/${(await t.get('/clients'))[0].id}`)))
})
test('godzina posiłku: zapis, brak i zła wartość', async () => {
  const { t } = await pair(), meal = { name: 'Obiad', recipe: '', items: [{ name: 'Ryż', grams: 80, kcal: 350, p: 7, f: 1, c: 78 }] }, body = (at) => ({ name: 'Pory', data: { note: '', target: { kcal: 1, p: 1, f: 1, c: 1 }, meals: [{ ...meal, at }] } })
  const d = await t.post('/diets', body('13:30')); assert.equal((await t.get(`/diets/${d.id}`)).data.meals[0].at, '13:30')
  await t.put(`/diets/${d.id}`, body('')); assert.equal('at' in (await t.get(`/diets/${d.id}`)).data.meals[0], false)
  for (const x of ['25:00', '7:00', 5, {}, '12:00<b>']) await t.put(`/diets/${d.id}`, body(x), 400)
})
test('wklejona lista osób: wszyscy albo nikt', async () => {
  const { t } = await pair(), n = async () => (await t.get('/clients')).length, was = await n(), mail = (x) => `${x}${Date.now()}@many.pl`, a = mail('a')
  for (const [list, code] of [[[], 400], ['x', 400], [Array(101).fill({ name: 'x' }), 400], [[{ name: 'Ola', email: a }, { name: '' }], 400], [[{ name: 'Ola', email: a }, { name: 'Jan', email: 'zły' }], 400], [[{ name: 'Ola', email: a }, { name: 'Ewa', email: a }], 409], [[null], 400]]) await t.post('/clients/many', { list }, code)
  await t.post('/clients/many', { list: [{ name: 'Ola' }], kit: 999999 }, 404); assert.equal(await n(), was)
  const r = await t.post('/clients/many', { list: [{ name: 'Ola', email: a, phone: '600', goal: 'siła', tag: 'Online' }, { name: 'Jan', email: '', health: 'x' }] })
  assert.deepEqual([r.length, r.every((x) => x.invite.length > 8), await n()], [2, true, was + 2]); assert.deepEqual((({ email, phone, goal, tag }) => [email, phone, goal, tag])(await t.get(`/clients/${r[0].id}`)), [a, '600', 'siła', 'Online'])
})
test('komentarz do treningu: jeden na trening, poprawka i usunięcie', async () => {
  const { t, c } = await pair(), other = await pair(), w = await c.post('/my/workouts', { date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: 50, r: 5 }] }] }), get = async () => (({ reply, replied }) => [reply, !!replied])((await c.get('/my/home')).workouts[0])
  assert.deepEqual(await get(), ['', false]); await other.t.put(`/workouts/${w.id}/reply`, { reply: 'x' }, 404); await c.put(`/workouts/${w.id}/reply`, { reply: 'x' }, 403); await t.put(`/workouts/${w.id}/reply`, { reply: 'x'.repeat(2001) }, 400)
  await t.put(`/workouts/${w.id}/reply`, { reply: 'Świetne tempo' }); const at = (await c.get('/my/home')).workouts[0].replied; await t.put(`/workouts/${w.id}/reply`, { reply: 'Świetne tempo!' }); assert.deepEqual(await get(), ['Świetne tempo!', true]); assert.equal((await c.get('/my/home')).workouts[0].replied, at)
  // Poprawienie treningu przez podopiecznego nie gubi komentarza
  await c.put(`/my/workouts/${w.id}`, { date: back(0), items: [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: 55, r: 5 }] }] }); assert.deepEqual(await get(), ['Świetne tempo!', true]); assert.equal((await t.get('/dashboard')).recent[0].answered, 1)
  await t.put(`/workouts/${w.id}/reply`, { reply: ' ' }); assert.deepEqual(await get(), ['', false])
})
test('zestaw startowy: wszystko naraz dla nowej i obecnej osoby', async () => {
  const { t, c } = await pair(), other = await pair(), id = (await t.get('/clients'))[0].id, item = { exerciseId: 1, name: 'Przysiad', sets: 3, reps: '8', rest: 90 }
  const p = await t.post('/plans', { name: 'Start', data: { note: '', days: [{ name: 'A', items: [item] }] } }), foreign = await other.t.post('/plans', { name: 'Obcy', data: { note: '', days: [{ name: 'A', items: [item] }] } })
  const k = { name: 'Nowi', planId: p.id, dietId: '', habits: [{ name: 'Kroki', target: 8000, unit: 'kroków', dow: [1, 3] }], tasks: [{ text: 'Zważ się', days: 2 }, { text: 'Kup wagę', days: '' }], message: 'Cześć {imię}! $& Start.' }
  await t.post('/kits', { ...k, planId: foreign.id }, 404); await t.post('/kits', { name: 'Pusty' }, 400); await t.post('/kits', { ...k, habits: [{ name: 'x', target: 0 }] }, 400); await t.post('/kits', { ...k, tasks: [{ text: 'x', days: -1 }] }, 400); await t.post('/kits', { ...k, habits: [null] }, 400)
  const kit = await t.post('/kits', k); assert.deepEqual((await t.get('/kits')).map((x) => [x.name, x.plan, x.diet, x.planGone]), [['Nowi', 'Start', null, false]])
  const n = await t.post('/clients', { name: 'Ola Nowak', kit: kit.id }), ola = await t.get(`/clients/${n.id}`)
  assert.deepEqual([ola.plans.map((x) => [x.name, x.active]), ola.habits.map((h) => [h.name, h.target, h.dow]), ola.tasks.map((x) => x.due).sort()], [[['Start', 1]], [['Kroki', 8000, [1, 3]]], [back(-2), null].sort()])
  assert.equal((await t.get(`/messages/${n.id}`)).at(-1).text, 'Cześć Ola! $& Start.')
  // Zły zestaw nie zostawia po sobie osoby; nawyk o tej samej nazwie się nie dubluje
  await other.t.post('/clients', { name: 'X', kit: kit.id }, 404); assert.equal((await other.t.get('/clients')).length, 1)
  await t.post(`/clients/${id}/kit`, { kit: kit.id }); await t.post(`/clients/${id}/kit`, { kit: kit.id }); assert.equal((await c.get('/my/home')).habits.length, 1); await other.t.post(`/clients/${id}/kit`, { kit: kit.id }, 404)
  // Wiadomości na kolejne dni: w zaplanowanych, po kolei, o 9:00 i z imieniem
  const far = await t.post('/kits', { name: 'Na później', habits: [], tasks: [], letters: [{ day: 7, text: 'Tydzień, {imię}' }, { day: 3, text: 'Trzy dni' }] }), wait = await t.post('/clients', { name: 'Ola Lis', start_date: back(0) }); await t.post(`/clients/${wait.id}/kit`, { kit: far.id })
  const l = await t.get(`/later/${wait.id}`); assert.deepEqual(l.map((x) => [x.text, x.at.slice(0, 10), new Date(x.at).toLocaleTimeString('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit' })]), [['Trzy dni', back(-3), '09'], ['Tydzień, Ola', back(-7), '09']])
  await t.post('/kits', { name: 'x', habits: [], tasks: [], letters: [{ day: 0, text: 'x' }] }, 400); await t.del(`/kits/${far.id}`)
  await t.del(`/plans/${p.id}`); assert.deepEqual((await t.get('/kits')).map((x) => [x.plan, x.planGone]), [[null, true]]); await t.post(`/clients/${id}/kit`, { kit: kit.id }); await other.t.del(`/kits/${kit.id}`, 404); await t.del(`/kits/${kit.id}`); assert.deepEqual(await t.get('/kits'), [])
})
test('pakiet spotkań: zużycie wynika z kalendarza', async () => {
  const { t, c } = await pair(), other = await pair(), id = (await t.get('/clients'))[0].id, packs = async () => (await c.get('/my/home')).packs
  const ev = async (n, o = {}) => { await t.post('/events', { clientId: id, title: 'Trening', date: back(-n), time: '00:00', minutes: 60, ...o }); return (await t.get(`/events?from=${back(-n)}&to=${back(-n)}`)).at(-1) }
  await ev(-20); assert.equal(await packs(), null); assert.equal((await t.get('/clients'))[0].packs, 0)
  await t.post(`/clients/${id}/packs`, { total: 0, start: back(10) }, 400); await t.post(`/clients/${id}/packs`, { total: 3, start: back(10), until: back(11) }, 400); await other.t.post(`/clients/${id}/packs`, { total: 3, start: back(10) }, 404)
  const p = await t.post(`/clients/${id}/packs`, { total: 3, start: back(10), amount: 300 }); const pay = (await t.get(`/clients/${id}`)).payments; assert.deepEqual([pay.length, pay[0].amount, pay[0].title], [1, 30000, 'Pakiet spotkań: 3'])
  const a = await ev(-5), b = await ev(4), k = await packs(); assert.deepEqual([k.left, k.free, k.over, k.list[0].used, k.list[0].planned], [2, 1, 0, [back(5)], 1])
  // Odwołane wraca do puli, chyba że trener każe je odliczyć
  await c.put(`/my/events/${b.id}`, { answer: 'no' }); assert.equal((await packs()).free, 2)
  await t.put(`/events/${b.id}`, { ...b, clientId: id, pack: true }); assert.equal((await packs()).free, 1); await t.put(`/events/${b.id}`, { ...b, clientId: id, pack: false }); assert.equal((await packs()).free, 2)
  await t.put(`/events/${b.id}`, { ...b, clientId: id }); assert.equal((await packs()).free, 2)
  await ev(-4); await ev(-3); await ev(-2); let x = await packs(); assert.deepEqual([x.left, x.over], [0, 1]); assert.ok((await t.get('/dashboard')).alerts.some((y) => y.kind === 'pack' && y.detail === 0))
  // Drugi pakiet przejmuje to, co wyszło ponad pierwszy, od swojego dnia
  await t.post(`/clients/${id}/packs`, { total: 5, start: back(2) }); x = await packs(); assert.deepEqual([x.left, x.over, x.list.map((y) => y.left)], [4, 0, [4, 0]]); assert.ok(!(await t.get('/dashboard')).alerts.some((y) => y.kind === 'pack'))
  await t.del(`/events/${a.id}`); assert.equal((await packs()).left, 5); await other.t.put(`/packs/${p.id}`, { total: 9, start: back(1) }, 404); await other.t.del(`/packs/${p.id}`, 404)
  await t.put(`/packs/${p.id}`, { total: 9, start: back(10), until: back(1) }); x = await packs(); assert.equal(x.list.at(-1).ended, true); assert.equal(x.left, 5); await t.del(`/packs/${p.id}`); assert.equal((await packs()).list.length, 1)
})
test('produkt po kodzie z opakowania i własna etykieta', async () => {
  const { t, c } = await pair(), other = await pair(), code = '4006381333931', x = { name: 'Baton', kcal: 380, p: 30, f: 12, c: 35 }
  await c.get(`/codes/${code}`, 404); await c.get('/codes/4006381333932', 404); await c.put('/my/codes/1', x, 404); await c.put(`/my/codes/${code}`, { ...x, p: 101 }, 400); await c.put(`/my/codes/${code}`, x); await c.put(`/my/codes/${code}`, { ...x, kcal: 390 })
  assert.deepEqual(await c.get(`/codes/${code}`), { ...x, kcal: 390, fib: null, own: true }); await c.put(`/my/codes/${code}`, { ...x, kcal: 390, fib: '6.5' }); assert.equal((await c.get(`/codes/${code}`)).fib, 6.5); await c.put(`/my/codes/${code}`, { ...x, fib: 101 }, 400); await other.c.get(`/codes/${code}`, 404); await t.get(`/codes/${code}`, 404); await t.put(`/my/codes/${code}`, x, 403); assert.equal((await c.get('/my/export')).etykiety[0].name, 'Baton')
})
test('materiały w działach i zamiana ćwiczenia w wielu planach', async () => {
  const { t, c, id } = await pair(), other = await pair(), ex = await t.get('/exercises'), a = ex.find((x) => !x.unit), b = ex.find((x) => !x.unit && x.id !== a.id), plank = ex.find((x) => x.unit === 's')
  await t.post('/materials', { title: 'A', text: 'x', topic: 'Żywienie' }); assert.equal((await c.get('/my/materials'))[0].topic, 'Żywienie'); await t.post('/materials', { title: 'A', text: 'x', topic: 'x'.repeat(61) }, 400)
  const item = (e) => ({ exerciseId: e.id, name: e.name, sets: 4, reps: '6', rir: '1', rest: 90, note: 'uwaga' }), data = { note: '', days: [{ name: 'A', items: [item(a), item(plank)] }, { name: 'B', items: [item(plank)] }] }
  const p1 = (await t.post('/plans', { name: 'Szablon', data })).id, p2 = (await t.post('/plans', { name: 'Anny', clientId: id, data })).id, foreign = (await other.t.post('/plans', { name: 'Obcy', data })).id
  const uses = await t.get(`/exercises/${a.id}/uses`); assert.deepEqual(uses.map((p) => [p.name, p.client, p.days, 'data' in p]), [['Szablon', null, ['A'], false], ['Anny', uses[1].client, ['A'], false]]); assert.ok(uses[1].client)
  const before = (await t.get(`/plans/${p1}`)).updated
  for (const body of [{ to: b.id }, { to: b.id, plans: [] }, { to: b.id, plans: [foreign] }, { to: a.id, plans: [p1] }, { to: plank.id, plans: [p1] }]) await t.post(`/exercises/${a.id}/swap`, body, 400)
  await new Promise((r) => setTimeout(r, 5)); assert.equal((await t.post(`/exercises/${a.id}/swap`, { to: b.id, plans: [p2, foreign] }, 200)).count, 1)
  const got = await t.get(`/plans/${p2}`); assert.deepEqual([got.data.days[0].items[0].exerciseId, got.data.days[0].items[0].name, got.data.days[0].items[0].note, got.data.days[0].items[1].exerciseId], [b.id, b.name, 'uwaga', plank.id])
  assert.equal((await t.get(`/plans/${p1}`)).updated, before); assert.equal((await other.t.get(`/plans/${foreign}`)).data.days[0].items[0].exerciseId, a.id)
  await t.post(`/exercises/999999/swap`, { to: b.id, plans: [p1] }, 404); await c.get(`/exercises/${a.id}/uses`, 403)
})

test('wyzwania: dołącza chętny, widać tylko podpis i wynik', async () => {
  const { t, c, id } = await pair(), other = await pair(), id2 = (await t.post('/clients', { name: 'Druga Osoba', tag: 'Rano' })).id, d = agent(); await d.post('/join', { code: (await t.get(`/clients/${id2}`)).invite, email: `druga${Math.random()}@x.pl`, password: 'haslo1234', consent: 'on' }, 200)
  const x = { name: 'Kroki', kind: 'own', unit: 'kroków', start: back(3), end: back(-10), goal: 1000 }
  for (const bad of [{ name: '' }, { unit: '' }, { end: back(4) }, { start: back(3), end: back(-400) }, { goal: 0.5 }, { start: back(30), end: back(1) }]) await t.post('/challenges', { ...x, ...bad }, 400)
  const { id: ch } = await t.post('/challenges', x), home = async (a) => (await a.get('/my/home')).challenges
  let [w] = await home(c); assert.deepEqual([w.joined, w.count, w.rows, w.tag], [false, 0, [], undefined]); assert.deepEqual(await home(other.c), [])
  await c.put(`/my/challenges/${ch}/log`, { date: back(0), value: 5 }, 404); await other.c.put(`/my/challenges/${ch}`, { on: true, nick: 'X' }, 404); await c.put(`/my/challenges/${ch}`, { on: true, nick: ' ' }, 400)
  await c.put(`/my/challenges/${ch}`, { on: true, nick: 'Błyskawica' }); await d.put(`/my/challenges/${ch}`, { on: true, nick: 'błyskawica' }, 409); await d.put(`/my/challenges/${ch}`, { on: true, nick: 'Druga' })
  await c.put(`/my/challenges/${ch}/log`, { date: back(0), value: 500 }); await c.put(`/my/challenges/${ch}/log`, { date: back(1), value: 300 }); await c.put(`/my/challenges/${ch}/log`, { date: back(1), value: 0 }); await c.put(`/my/challenges/${ch}/log`, { date: back(5), value: 9 }, 400); await c.put(`/my/challenges/${ch}/log`, { date: back(-2), value: 9 }, 400)
  ;[w] = await home(d); assert.deepEqual(w.rows, [{ nick: 'Błyskawica', value: 500 }, { nick: 'Druga', value: 0, me: true }]); assert.deepEqual(w.logs, {})
  assert.equal((await t.get('/challenges'))[0].rows[0].id, id); await t.put(`/challenges/${ch}`, { ...x, kind: 'workouts' }, 409); await t.put(`/challenges/${ch}`, { ...x, name: 'Kroki 2' })
  // Wyjście usuwa wpisy; wycofana zgoda chowa osobę przed innymi
  await c.put(`/my/challenges/${ch}`, { on: false }); await c.put(`/my/challenges/${ch}`, { on: true, nick: 'Znowu' }); assert.equal((await home(c))[0].rows.find((r) => r.me).value, 0)
  await c.put('/my/consent', { given: false }); assert.deepEqual((await home(d))[0].rows.map((r) => r.nick), ['Druga']); await c.put('/my/consent', { given: true })
  // Treningi liczą się same, dwa jednego dnia to jeden; grupa ogranicza, kto widzi
  const { id: tr } = await t.post('/challenges', { name: 'Treningi', kind: 'workouts', start: back(3), end: back(0), tag: 'Rano' }); assert.equal((await home(c)).length, 1); assert.equal((await home(d)).length, 2); assert.equal((await t.post(`/challenges/${tr}/tell`, {}, 200)).count, 1)
  await d.put(`/my/challenges/${tr}`, { on: true, nick: 'Druga' }); for (const [uid, n] of [['wyzw000001', 0], ['wyzw000002', 0], ['wyzw000003', 1], ['wyzw000004', 4]]) await d.post('/my/workouts', { uid, date: back(n), day: 'A', items: [{ exerciseId: 1, name: 'P', sets: [{ w: 1, r: 1 }] }] })
  assert.equal((await home(d)).find((y) => y.id === tr).rows[0].value, 2); await d.put(`/my/challenges/${tr}/log`, { date: back(0), value: 5 }, 404)
  await t.del(`/challenges/${ch}`); assert.equal((await home(c)).length, 0)
})

test('wiadomość zaplanowana wychodzi o swojej porze', async () => {
  const { t, c, id } = await pair(), other = await pair(), msgs = async () => (await c.get(`/messages/${id}`)).map((m) => m.text)
  for (const bad of [{ date: back(1), time: '10:00' }, { date: back(-120), time: '10:00' }, { date: back(-1), time: '' }, { date: back(-1), time: '25:00' }, { date: 'x', time: '10:00' }]) await t.post('/broadcast', { ids: [id], text: 'Hej', ...bad }, 400)
  assert.equal((await t.post('/broadcast', { ids: [id], text: 'Jutro rano', date: back(-1), time: '08:00' })).count, 1); await t.post('/broadcast', { ids: [id], text: 'Druga', date: back(-2), time: '08:00' })
  const list = await t.get(`/later/${id}`); assert.deepEqual(list.map((l) => l.text), ['Jutro rano', 'Druga']); assert.deepEqual(await msgs(), [])
  await other.t.get(`/later/${id}`, 404); await other.t.del(`/later/${list[0].id}`, 404); await c.get(`/later/${id}`, 403); await t.del(`/later/${list[1].id}`)
  mem.run('UPDATE later SET at = ? WHERE id = ?', '2026-01-02T07:00:00.000Z', list[0].id); assert.equal((await c.get('/unread')).n, 1); assert.deepEqual(await msgs(), ['Jutro rano']); assert.equal((await c.get(`/messages/${id}`))[0].sent, '2026-01-02T07:00:00.000Z'); assert.deepEqual(await t.get(`/later/${id}`), [])
  await t.post('/broadcast', { ids: [id], text: 'Nie wyjdzie', date: back(-1), time: '08:00' }); await t.patch(`/clients/${id}`, { name: 'Anna', start_date: back(0), report_every: 7, archived: true }); assert.equal(mem.all('SELECT * FROM later WHERE client_id = ?', id).length, 0)
})

test('podopieczny sam usuwa konto, a trenerowi zostają tylko opłacone płatności', async () => {
  const { t, c, id, k } = await pair(), other = await pair()
  const paid = await t.post('/payments', { clientId: id, title: 'Styczeń', amount: 200, due: '2026-01-10' }); await t.patch(`/payments/${paid.id}`, { paid: '2026-01-05' })
  await t.post('/payments', { clientId: id, title: 'Luty', amount: 200, due: '2026-02-10' })
  await c.post(`/messages/${id}`, { text: 'hej' }); await c.put('/my/weight', { value: 80, date: new Date().toISOString().slice(0, 10) })
  await c.del('/me', 400, { password: 'zle-haslo' }); await c.del('/me', 200, { password: 'haslo1234' }); await c.get('/me', 401)
  await agent().post('/login', { email: `c${k}@x.pl`, password: 'haslo1234' }, 401); await t.get(`/clients/${id}`, 404)
  for (const x of ['messages', 'payments', 'workouts', 'weights', 'plans']) assert.equal(mem.get(`SELECT COUNT(*) AS n FROM ${x} WHERE client_id = ?`, id).n, 0, x)
  const [g] = await t.get('/gone'); assert.equal(g.name, 'Klient'); assert.deepEqual(g.paid.map((p) => [p.title, p.amount]), [['Styczeń', 20000]]); assert.ok(g.paid[0].paid)
  const { alerts } = await t.get('/dashboard'); assert.ok(alerts.some((a) => a.kind === 'gone' && a.name === 'Klient' && a.tab === '/konto'))
  assert.deepEqual(await other.t.get('/gone'), []); await other.t.del(`/gone/${g.id}`, 404)
  await t.del(`/gone/${g.id}`); assert.deepEqual(await t.get('/gone'), [])
})

test('blokada rozmowy: nikt nie pisze, a zdejmuje ją ten, kto ją założył', async () => {
  const { t, c, id } = await pair()
  assert.deepEqual(await c.get(`/messages/${id}/block`), { mine: false, other: false })
  await c.put(`/messages/${id}/block`, { on: true }); assert.deepEqual(await t.get(`/messages/${id}/block`), { mine: false, other: true })
  await t.post(`/messages/${id}`, { text: 'x' }, 403); await c.post(`/messages/${id}`, { text: 'x' }, 403)
  await t.put(`/messages/${id}/block`, { on: false }); await t.post(`/messages/${id}`, { text: 'x' }, 403) // cudzej blokady nie zdejmie
  assert.equal((await t.post('/broadcast', { ids: [id], text: 'do wszystkich' })).count, 0)
  mem.insert('later', { client_id: id, text: 'na później', at: '2020-01-01T00:00:00.000Z' }); await t.get('/me')
  assert.equal((await c.get(`/messages/${id}`)).length, 0); assert.equal(mem.get('SELECT COUNT(*) AS n FROM later WHERE client_id = ?', id).n, 1)
  await c.put(`/messages/${id}/block`, { on: false }); await t.get('/me'); assert.deepEqual((await c.get(`/messages/${id}`)).map((m) => m.text), ['na później'])
  await t.post(`/messages/${id}`, { text: 'x' })
})

test('zgłoszenia, kontakt i konto testowe widzi tylko właściciel aplikacji', async () => {
  const db = openDb(':memory:'), srv = createApp(db, { authLimit: 1000, registration: false }).listen(0); await new Promise((r) => srv.once('listening', r)); const at = `http://localhost:${srv.address().port}`
  const who = () => { let cookie = ''; return async (m, p, b, want) => { const r = await fetch(at + '/api' + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: m === 'GET' ? undefined : JSON.stringify(b ?? {}) }); const x = r.headers.get('set-cookie'); if (x) cookie = x.split(';')[0]; const j = await r.json(); if (want) assert.equal(r.status, want, `${m} ${p}: ${JSON.stringify(j)}`); else assert.ok(r.ok, `${m} ${p} ${r.status}: ${JSON.stringify(j)}`); return j } }
  const boss = who(), c = who()
  await boss('POST', '/register', { name: 'Właściciel', email: 'w@x.pl', password: 'haslo1234' }); assert.equal((await boss('GET', '/me')).owner, true)
  const { id } = await boss('POST', '/clients', { name: 'Klient' }); await c('POST', '/join', { code: (await boss('GET', `/clients/${id}`)).invite, email: 'c@x.pl', password: 'haslo1234', consent: 'on' }); assert.equal((await c('GET', '/me')).owner, undefined)
  // zgłoszenie z kopią wiadomości, także po jej usunięciu
  const m = await boss('POST', `/messages/${id}`, { text: 'brzydkie słowo' }), own = await c('POST', `/messages/${id}`, { text: 'moje' })
  await c('POST', `/messages/${id}/flag`, { message: m.id, reason: 'xx' }, 400); await c('POST', `/messages/${id}/flag`, { message: own.id, reason: 'abuse' }, 404); await c('POST', `/messages/${id}/flag`, { message: m.id, reason: 'abuse', note: 'nie chcę' }); await boss('POST', `/messages/${id}/flag`, { reason: 'spam' })
  await boss('DELETE', `/messages/${id}/${m.id}`)
  const { flags } = await boss('GET', '/owner'); assert.deepEqual(flags.map((f) => [f.reporter, f.about, f.text, f.reason, f.note]), [['Właściciel', 'Klient', '', 'spam', ''], ['Klient', 'Właściciel', 'brzydkie słowo', 'abuse', 'nie chcę']])
  assert.equal((await boss('GET', '/dashboard')).alerts.filter((a) => a.kind === 'flag').length, 2); await boss('DELETE', `/owner/flags/${flags[0].id}`); assert.equal((await boss('GET', '/owner')).flags.length, 1)
  // uwaga o aplikacji: osobno od zgłoszeń, bez całego opisu przeglądarki
  await c('POST', '/feedback', { text: '  ' }, 400); await c('POST', '/feedback', { text: 'Stoper się zacina' })
  const o = await boss('GET', '/owner'); assert.equal(o.flags.length, 1); assert.deepEqual(o.ideas.map((x) => [x.reporter, x.note, x.phone.length < 60]), [['Klient', 'Stoper się zacina', true]])
  assert.ok((await boss('GET', '/dashboard')).alerts.some((x) => x.kind === 'idea' && x.name === 'Klient')); await boss('DELETE', `/owner/flags/${o.ideas[0].id}`); assert.equal((await boss('GET', '/owner')).ideas.length, 0)
  // publiczne strony: działają bez logowania, a wpisany kontakt nie wykona się jako kod
  const page = async (p) => { const r = await fetch(at + p); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/); return r.text() }
  assert.ok(!(await page('/prywatnosc')).includes('w@x.pl')); await boss('PUT', '/owner/contact', { contact: 'Firma <script>x</script>\nkontakt@firma.pl' })
  for (const p of ['/prywatnosc', '/zasady', '/usun-konto']) { const h = await page(p); assert.ok(h.includes('Morfoza') && h.includes('mailto:kontakt@firma.pl') && h.includes('&lt;script&gt;') && !h.includes('<script'), p) }
  assert.match(await page('/usun-konto'), /href="\/konto"/)
  // konto testowe jest osobne i nie otwiera rejestracji ani nie przejmuje roli właściciela
  const s = await boss('POST', '/owner/store'); assert.ok(s.password.length >= 12); const g = who(), gc = who()
  assert.equal((await g('POST', '/login', { email: s.trainer, password: s.password })).owner, undefined); await gc('POST', '/login', { email: s.client, password: s.password }); assert.ok((await gc('GET', '/my/home')).plan)
  const seen = await g('GET', '/clients'); assert.ok(seen.length >= 4 && seen.every((x) => x.id !== id)); await g('GET', '/owner', null, 403); await g('GET', `/clients/${id}`, null, 404); assert.equal((await boss('GET', '/clients')).length, 1)
  const again = await boss('POST', '/owner/store', { keep: true }); assert.equal(again.password, undefined); await who()('POST', '/login', { email: s.trainer, password: s.password })
  const next = await boss('POST', '/owner/store'); await who()('POST', '/login', { email: s.trainer, password: s.password }, 401); await who()('POST', '/login', { email: s.trainer, password: next.password })
  await c('GET', '/owner', null, 403); await boss('DELETE', '/me', { password: 'haslo1234' }); assert.equal(db.get('SELECT COUNT(*) AS n FROM users').n, 0)
  srv.close()
})

test('wolne terminy: limit miejsc, rezygnacja, zajęty trener, grupa', async () => {
  const db = openDb(':memory:'), srv = createApp(db, { authLimit: 1000 }).listen(0); await new Promise((r) => srv.once('listening', r)); const at = `http://localhost:${srv.address().port}`
  const who = () => { let cookie = ''; return async (m, p, b, want) => { const r = await fetch(at + '/api' + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: m === 'GET' ? undefined : JSON.stringify(b ?? {}) }); const x = r.headers.get('set-cookie'); if (x) cookie = x.split(';')[0]; const j = await r.json(); if (want) assert.equal(r.status, want, `${m} ${p}: ${JSON.stringify(j)}`); else assert.ok(r.ok, `${m} ${p} ${r.status}: ${JSON.stringify(j)}`); return j } }
  const t = who(), a = who(), b = who(); await t('POST', '/register', { name: 'Trener', email: 'sl@t.pl', password: 'haslo1234' })
  const mk = async (c, k) => { const { id } = await t('POST', '/clients', { name: `Osoba ${k}`, tag: k === 'a' ? 'Online' : '' }); await c('POST', '/join', { code: (await t('GET', `/clients/${id}`)).invite, email: `sl${k}@t.pl`, password: 'haslo1234', consent: 'on' }); return id }
  const ia = await mk(a, 'a'), ib = await mk(b, 'b'), d = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })
  const row = { title: 'Trening', date: d(3), time: '16:00', minutes: 60, seats: 1, cutoff: 24, tag: '' }, list = async (c) => (await c('GET', '/my/home')).slots, week = () => t('GET', `/slots?from=${d(0)}&to=${d(20)}`)
  await t('POST', '/slots', { ...row, time: '22:00', row: 3 }, 400); await t('POST', '/slots', { ...row, date: d(-1) }, 400); await t('POST', '/slots', { ...row, seats: 0 }, 400)
  assert.equal((await t('POST', '/slots', { ...row, row: 3, weeks: 2 })).count, 6)
  const l = await list(a); assert.deepEqual(l.slice(0, 3).map((s) => s.time), ['16:00', '17:00', '18:00']); assert.equal(l.length, 6)
  // jedno miejsce: drugi się nie zapisze i już tego terminu nie widzi
  await a('POST', `/my/slots/${l[0].id}`); await a('POST', `/my/slots/${l[0].id}`, {}, 409); await b('POST', `/my/slots/${l[0].id}`, {}, 409); assert.equal((await list(b)).length, 5); assert.equal((await list(a)).length, 5)
  const mine = (await a('GET', '/my/home')).events[0]; assert.deepEqual([mine.slot, mine.answer, mine.late], [l[0].id, 'yes', false]); assert.equal('name' in (await list(b))[0] || 'people' in (await list(b))[0], false)
  await a('PUT', `/my/events/${mine.id}`, { answer: 'no' }, 409); await b('DELETE', `/my/slots/${l[0].id}`, {}, 404)
  // termin przesunięty przez trenera trzeba potwierdzić, a zrezygnować można mimo limitu godzin
  await t('PUT', `/slots/${l[0].id}`, { ...row, date: d(0), time: '23:59', minutes: 5 }); const m2 = (await a('GET', '/my/home')).events.find((e) => e.slot === l[0].id); assert.deepEqual([m2.answer, m2.late, m2.time], ['', false, '23:59'])
  await a('PUT', `/my/events/${m2.id}`, { answer: 'yes' }); assert.equal((await a('GET', '/my/home')).events.find((e) => e.slot).late, true); await a('DELETE', `/my/slots/${l[0].id}`, {}, 409)
  await t('PUT', `/slots/${l[0].id}`, { ...row, cutoff: 0 }); await a('DELETE', `/my/slots/${l[0].id}`); assert.equal((await list(b)).length, 6)
  // inne spotkanie trenera zasłania terminy, które się z nim nakładają
  await t('POST', '/events', { title: 'Lekarz', date: d(3), time: '16:30', minutes: 60 }); assert.deepEqual((await list(b)).filter((s) => s.date === d(3)).map((s) => s.time), ['18:00']); await b('POST', `/my/slots/${l[1].id}`, {}, 409)
  // zajęcia grupowe: trener dopisuje, miejsc nie może być mniej niż osób, na pulpicie jeden wiersz
  await t('POST', '/slots', { ...row, title: 'Grupa', date: d(5), time: '09:00', seats: 2 }); const g = (await week()).find((s) => s.title === 'Grupa'); await t('POST', `/slots/${g.id}/people`, { clientId: ia }); await t('POST', `/slots/${g.id}/people`, { clientId: ia }, 409)
  assert.equal((await list(b)).find((s) => s.id === g.id).free, 1); await b('POST', `/my/slots/${g.id}`); await t('PUT', `/slots/${g.id}`, { ...row, title: 'Grupa', date: d(5), time: '09:00', seats: 1 }, 400)
  assert.deepEqual((await t('GET', '/dashboard')).events.filter((e) => e.title === 'Grupa').map((e) => e.client), ['osoby: 2']); assert.deepEqual((await week()).find((s) => s.id === g.id).people.map((p) => p.id), [ia, ib])
  // tylko dla grupy
  await t('POST', '/slots', { ...row, title: 'Online', date: d(6), tag: 'Online' }); assert.equal((await list(a)).some((s) => s.title === 'Online'), true); assert.equal((await list(b)).some((s) => s.title === 'Online'), false)
  // usunięcie: zapisy znikają, a seria kasuje tylko tę samą godzinę
  await t('DELETE', `/slots/${g.id}`); assert.equal((await b('GET', '/my/home')).events.length, 0); assert.equal((await t('DELETE', `/slots/${l[1].id}?rest=1`)).count, 2); assert.equal((await week()).filter((s) => s.time === '18:00').length, 2)
  srv.close()
})

test('obwód na czas: serie z rund i wynik słowami', async () => {
  const { circuitSets, scoreText, setsText, timedOf } = await import('../src/lib.js'), { planData, workoutItems } = await import('../server/validate.js')
  const g = [{ w: 0, r: 5 }, { w: 20, r: 10 }], n = (l) => l.map((x) => x.map((s) => s.r))
  assert.deepEqual(n(circuitSets(g, 'amrap', { rounds: 2, extra: 7 })), [[5, 5, 5], [10, 10, 2]]); assert.deepEqual(n(circuitSets(g, 'time', { rounds: 1, extra: 7 })), [[5, 5], [10, 2]])
  assert.deepEqual(n(circuitSets(g, 'emom', { mins: 5, missed: [2] })), [[5, 5], [10, 10]])
  assert.equal(scoreText({ t: 'time', n: 5, rounds: 5, sec: 502 }), 'Na czas, 5 rund: 8:22'); assert.equal(scoreText({ t: 'amrap', n: 12, rounds: 7, extra: 0, sec: 0 }), 'AMRAP 12 min: 7 rund')
  assert.equal(setsText(Array(7).fill({ w: 20, r: 10 })), '20 kg × 10 (7 serii)'); assert.equal(setsText([{ w: 0, r: 8 }, { w: 0, r: 8 }]), '8, 8')
  const it = (x) => ({ exerciseId: 1, name: 'x', sets: 1, reps: '5', rest: 0, ...x }), t = { t: 'amrap', n: 10 }, d = planData({ days: [{ name: 'a', items: [it({ ss: true, timed: t }), it({ timed: t })] }] }).days[0].items
  assert.deepEqual([d[0].timed, d[1].timed, timedOf(d, 1)], [t, undefined, t]); assert.throws(() => planData({ days: [{ name: 'a', items: [it({ timed: { t: 'zly', n: 10 } })] }] }))
  assert.equal(workoutItems([{ exerciseId: 1, name: 'x', sets: Array(60).fill({ w: 0, r: 5 }), score: { ...t, rounds: 60 } }])[0].score.rounds, 60)
})

test('przepisy podopiecznego: porcja jako zwykły wpis w dzienniku', async () => {
  const srv = createApp(openDb(':memory:')).listen(0); await new Promise((r) => srv.once('listening', r))
  const who = () => { let k = ''; return async (m, p, b) => { const r = await fetch(`http://localhost:${srv.address().port}/api${p}`, { method: m, headers: { 'content-type': 'application/json', cookie: k }, body: m === 'GET' ? undefined : JSON.stringify(b ?? {}) }); k = r.headers.get('set-cookie')?.split(';')[0] || k; return { s: r.status, j: await r.json() } } }
  const t = who(), c = who(); await t('POST', '/register', { name: 'T', email: 't@x.pl', password: 'haslo1234' }); const { id } = (await t('POST', '/clients', { name: 'K', email: 'k@x.pl' })).j
  const code = (await t('GET', `/clients/${id}`)).j.invite; assert.ok((await c('POST', '/join', { code, email: 'k@x.pl', password: 'haslo1234', consent: 'on', name: 'K' })).s < 300)
  const items = [{ name: 'Ryż', grams: 200, kcal: 350, p: 7, f: 1, c: 78 }, { name: 'Kurczak', grams: 300, kcal: 110, p: 23, f: 1.5, c: 0 }], r = { name: 'Ryż z kurczakiem', portions: 4, items }
  assert.equal((await c('POST', '/my/recipes', { ...r, items: [] })).s, 400); assert.equal((await c('POST', '/my/recipes', { ...r, portions: 0 })).s, 400); const made = (await c('POST', '/my/recipes', r)).j.id
  const [got] = (await c('GET', '/my/recipes')).j, { portionOf, macros } = await import('../src/lib.js'), x = portionOf(got, 2)
  assert.deepEqual([x.grams, x.kcal, portionOf(got, 0.5).grams], [250, 206, 63]); assert.equal(Math.round(macros([x]).kcal), 515); assert.ok(!Number.isNaN(portionOf({ name: '', portions: '', items: [] }).kcal))
  assert.equal((await c('PUT', '/my/food', { date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }), text: '', items: [x] })).s, 200); assert.equal((await c('GET', '/my/export')).j.przepisy[0].name, r.name)
  assert.equal((await c('PUT', `/my/recipes/${made}`, { ...r, portions: 2 })).s, 200); assert.equal((await c('GET', '/my/recipes')).j[0].portions, 2); assert.equal((await t('GET', '/my/recipes')).s, 403)
  assert.equal((await c('DELETE', `/my/recipes/${made}`)).s, 200); assert.equal((await c('DELETE', `/my/recipes/${made}`)).s, 404); srv.close()
})

test('szukanie: nazwa od początku wyżej, słowa w dowolnej kolejności', async () => {
  const { search } = await import('../src/lib.js'), l = ['Komosa ryżowa', 'Mleko ryżowe', 'Ryż basmati', 'Ryżanka', 'Pierś z kurczaka', 'Wafle, ryż'].map((name) => ({ name, m: 'Nogi' })), n = (...a) => search(l, ...a).map((x) => x.name)
  assert.deepEqual(n('ryz'), ['Ryż basmati', 'Ryżanka', 'Wafle, ryż', 'Komosa ryżowa', 'Mleko ryżowe']); assert.deepEqual(n('kurczak PIERŚ'), ['Pierś z kurczaka']); assert.deepEqual(n('  '), l.map((x) => x.name))
  assert.deepEqual(n('nogi basm', (x) => x.m), ['Ryż basmati']); assert.deepEqual(n('zupa'), [])
})

test('błonnik: wspólna baza, starsze diety, sumy i to, czego nie wiadomo', async () => {
  const { PRODUCTS, FIBRE } = await import('../server/library.js'), { asItem, fibText, macros, portionOf } = await import('../src/lib.js')
  assert.deepEqual(PRODUCTS.filter((x) => !FIBRE.has(x[0])).map((x) => x[0]), []); assert.equal([...FIBRE.keys()].filter((n) => !PRODUCTS.some((x) => x[0] === n)).join(), '')
  const { t, c, id } = await pair(), all = await t.get('/products'), oats = all.find((x) => x.name === 'Płatki owsiane'); assert.ok(oats.fib > 5); assert.equal(all.some((x) => x.fib === null), false)
  const old = { name: oats.name, grams: 50, kcal: oats.kcal, p: oats.p, f: oats.f, c: oats.c }, own = { name: 'Zupa mamy', grams: 100, kcal: 60, p: 2, f: 2, c: 8 }
  const data = { note: '', target: { kcal: 2000, p: 140, f: 65, c: 210 }, meals: [{ name: 'Śniadanie', recipe: '', items: [old, { ...old, name: 'Baton', fib: 4 }, own] }] }
  const { id: d } = await t.post('/diets', { name: 'Stara', clientId: id, active: true, data }), items = (await t.get(`/diets/${d}`)).data.meals[0].items
  assert.deepEqual(items.map((x) => x.fib), [oats.fib, 4, undefined]); assert.deepEqual((await c.get('/my/home')).diet.data.meals[0].items.map((x) => x.fib), items.map((x) => x.fib))
  const s = macros(items); assert.equal(s.fib, oats.fib / 2 + 2); assert.match(fibText(s), /^co najmniej /); assert.equal(fibText(macros(items.slice(0, 2))), '7 g'); assert.equal(fibText(macros([own])), '')
  assert.equal(portionOf({ name: 'x', portions: 2, items }).fib, undefined); assert.equal(portionOf({ name: 'x', portions: 2, items: items.slice(0, 2) }).fib, 7); assert.equal(asItem({ name: 'a', fib: null }, 1).fib, undefined); assert.equal(asItem({ name: 'a', fib: '' }, 1).fib, undefined)
  const p = (await t.post('/products', { name: 'Bułka domowa', kcal: 250, p: 8, f: 3, c: 45, kind: 'Inne', fib: '' })).id, mine = async () => (await t.get('/products')).find((x) => x.id === p); assert.equal((await mine()).fib, null)
  await t.put(`/products/${p}`, { name: 'Bułka domowa', kcal: 250, p: 8, f: 3, c: 45, kind: 'Inne', fib: '5.5' }); assert.equal((await mine()).fib, 5.5); await t.put(`/products/${p}`, { name: 'x', kcal: 1, p: 1, f: 1, c: 1, fib: -1 }, 400)
})

test('karteczka przy ćwiczeniu: jedna na ćwiczenie, puste pole usuwa, trener widzi', async () => {
  const { t, c, id } = await pair(), other = await pair(), mine = (await t.post('/exercises', { name: 'Maszyna u Jana', muscle: 'Nogi' })).id, of = async () => (await c.get('/my/home')).cues
  await c.put('/my/cues/1', { text: 'Siedzisko na 4' }); await c.put('/my/cues/1', { text: 'Siedzisko na 5' }); await c.put(`/my/cues/${mine}`, { text: 'x' }); assert.deepEqual(await of(), { 1: 'Siedzisko na 5', [mine]: 'x' })
  assert.deepEqual((await t.get(`/clients/${id}`)).cues, await of()); await other.c.put(`/my/cues/${mine}`, { text: 'x' }, 404); await c.put('/my/cues/999999', { text: 'x' }, 404); await c.put('/my/cues/1', { text: 'x'.repeat(301) }, 400); await t.put('/my/cues/1', { text: 'x' }, 403)
  assert.deepEqual((await c.get('/my/export')).karteczki.map((x) => x.tekst).sort(), ['Siedzisko na 5', 'x']); await c.put('/my/cues/1', { text: ' ' }); await t.del(`/exercises/${mine}`); assert.deepEqual(await of(), {})
})

test('ćwiczenie na później: serie, notatki i wyniki idą za nim, superserie się nie mieszają', async () => {
  const { postpone } = await import('../src/lib.js'), it = (name, ss) => ({ name, ss })
  const s = { items: [it('A', true), it('B'), it('C'), it('D', true)], rows: [['a'], ['b'], ['c'], ['d']], notes: { 1: 'nb', 3: 'nd' }, pains: { 0: 'A' }, rings: { 2: 'rc' } }, x = postpone(s, 0)
  assert.deepEqual([x.items.map((i) => i.name).join(''), x.rows.join(''), x.notes, x.pains, x.rings], ['CABD', 'cabd', { 2: 'nb', 3: 'nd' }, { 1: 'A' }, { 0: 'rc' }]); assert.deepEqual(postpone(x, 0).items.map((i) => i.name).join(''), 'ABCD')
  const y = postpone(s, 1); assert.deepEqual(y.items.map((i) => [i.name, !!i.ss]), [['A', true], ['B', false], ['D', false], ['C', false]]); assert.equal(postpone(s, 2), s); assert.equal(s.items[3].ss, true)
})

test('pulpit: trenuje rzadziej niż zwykle, zanim zupełnie przestanie', async () => {
  const { t, id } = await pair(), db = mem, slow = async () => (await t.get('/dashboard')).alerts.filter((a) => a.kind === 'slow').map((a) => a.detail)
  await t.post('/plans', { name: 'P', clientId: id, active: true, data: { note: '', days: [{ name: 'A', items: [{ exerciseId: 1, name: 'x', sets: 3, reps: '8', rest: 90 }] }] } }); db.run('UPDATE users SET start_date = ? WHERE id = ?', back(60), id)
  const w = (n) => db.insert('workouts', { client_id: id, uid: 'dzien-' + n, date: back(n), day: 'A', items: '[]', minutes: 30, note: '' })
  ;[15, 18, 20, 22, 25, 27, 30, 32, 35, 38].forEach(w); w(2); w(5); w(9); assert.deepEqual(await slow(), [[3, 5]]); w(7); assert.deepEqual(await slow(), [])
  db.run('DELETE FROM workouts WHERE client_id = ? AND date > ?', id, back(8)); assert.deepEqual(await slow(), []); w(2); assert.deepEqual(await slow(), [[2, 5]]) // tydzień ciszy to osobna sprawa
  db.run('UPDATE users SET away_from = ?, away_to = ? WHERE id = ?', back(20), back(16), id); assert.deepEqual(await slow(), []); db.run('UPDATE users SET away_from = NULL, away_to = NULL, start_date = ? WHERE id = ?', back(30), id); assert.deepEqual(await slow(), [])
})

test('kalendarz telefonu: tajny adres, spotkania i treningi z planu, unieważnienie', async () => {
  const { t, c, id } = await pair(), read = async (feed) => { const r = await fetch(new URL(`/cal/${feed}.ics`, base)), x = await r.text(); return { s: r.status, x, h: r.headers, flat: x.replace(/\r\n /g, '') } }, dow = (k) => (new Date(back(-k) + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1
  await t.post('/plans', { name: 'P', clientId: id, active: true, data: { note: '', days: [{ name: 'Nogi, pośladki', dow: [dow(1)], items: [{ exerciseId: 1, name: 'SEKRETNE', sets: 3, reps: '8', rest: 90 }] }] } })
  await t.post('/events', { clientId: id, title: 'Konsultacja żywieniowa, bardzo długa nazwa, żeby linia się zawinęła', date: back(-2), time: '18:00', minutes: 45 })
  assert.equal((await c.get('/me')).feed, undefined); const { feed } = await c.put('/me/calendar', { on: true }); assert.match(feed, /^[0-9a-f]{48}$/); assert.equal((await c.get('/me')).feed, feed)
  const r = await read(feed); assert.equal(r.s, 200); assert.match(r.h.get('content-type'), /^text\/calendar/); assert.equal(r.h.get('cache-control'), 'private, no-store'); assert.ok(r.x.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
  assert.equal(r.flat.match(/SUMMARY:Nogi\\, pośladki/g).length, 4); assert.ok(r.flat.includes(`DTSTART;VALUE=DATE:${back(-1).replaceAll('-', '')}`)); assert.ok(r.flat.includes('SUMMARY:Konsultacja żywieniowa\\, bardzo')); assert.ok(!r.x.includes('SEKRETNE')); assert.equal(new Set(r.flat.match(/UID:.*/g)).size, 5)
  const mine = (await t.put('/me/calendar', { on: true })).feed, tr = (await read(mine)).flat; assert.ok(tr.includes('(Klient)') && !tr.includes('Nogi')); assert.equal('feed' in await t.get(`/clients/${id}`), false)
  await c.put('/my/away', { from: back(0), to: back(-10) }); assert.equal((await read(feed)).flat.match(/SUMMARY:Nogi/g).length, 2)
  const next = (await c.put('/me/calendar', { on: true })).feed; assert.notEqual(next, feed); assert.equal((await read(feed)).s, 404); await c.put('/me/calendar', { on: false }); assert.equal((await read(next)).s, 404); assert.equal((await read('x')).s, 404)
})

test('powody do pochwały: okrągły trening, rocznica i waga docelowa', async () => {
  const { t, c, id } = await pair(), wins = async () => (await t.get('/dashboard')).wins.map((w) => [w.kind, w.detail]), w = (n) => c.post('/my/workouts', { uid: `pochwala-${n}`, date: back(0), day: 'A', items: [{ exerciseId: 1, name: 'Przysiad', sets: [{ w: 50, r: 5 }] }], minutes: 30, note: '' })
  mem.run('UPDATE users SET start_date = ? WHERE id = ?', back(200), id); assert.deepEqual(await wins(), [])
  for (let n = 1; n < 10; n++) assert.equal((await w(n)).nth, undefined)
  assert.equal((await w(10)).nth, 10); assert.equal((await w(10)).nth, undefined, 'powtórka wysyłki'); await w(11); assert.deepEqual(await wins(), [['nth', 10]])
  mem.run('UPDATE workouts SET date = ? WHERE client_id = ?', back(9), id); assert.deepEqual(await wins(), [], 'po tygodniu znika')
  mem.run('UPDATE users SET goal_kg = 70 WHERE id = ?', id); for (const [d, kg] of [[20, 75], [10, 71], [2, 69.8], [0, 70.5]]) mem.insert('weights', { client_id: id, date: back(d), value: kg }); assert.deepEqual(await wins(), [['kg', 70]])
  mem.insert('weights', { client_id: id, date: back(15), value: 69 }); assert.deepEqual(await wins(), [], 'liczy się pierwszy raz')
  const d = new Date(back(2) + 'T00:00:00Z'); d.setUTCDate(Math.min(d.getUTCDate(), 28)); d.setUTCMonth(d.getUTCMonth() - 3); mem.run('UPDATE users SET start_date = ? WHERE id = ?', d.toISOString().slice(0, 10), id); assert.deepEqual(await wins(), [['time', 3]])
  mem.run('UPDATE users SET consent_off = ? WHERE id = ?', back(0), id); assert.deepEqual(await wins(), [])
})

test('raporty bez odpowiedzi: od najdłużej czekającej osoby', async () => {
  const { t, c, id } = await pair(), other = await pair(), put = (cid, d) => mem.insert('reports', { client_id: cid, date: back(d), data: '{"weight":70}', note: '' }), two = await t.post('/clients', { name: 'Druga', start_date: back(30) })
  put(id, 1); put(two.id, 3); put(other.id, 9); const list = await t.get('/reports/waiting'); assert.deepEqual(list.map((x) => [x.name, x.date]), [['Druga', back(3)], ['Klient', back(1)]])
  await t.put(`/reports/${(await t.get(`/clients/${two.id}`)).reports[0].id}/reply`, { reply: 'Dobrze' }); assert.deepEqual((await t.get('/reports/waiting')).map((x) => x.id), [id]); await c.get('/reports/waiting', 403)
})

test('wykonane serie na partię: ten tydzień obok średniej z poprzednich', async () => {
  const { muscleSets } = await import('../src/lib.js'), today = '2027-01-15', ago = (n) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10), set = { w: 50, r: 5 }, lib = [{ id: 1, muscle: 'Nogi' }, { id: 2, muscle: 'Plecy' }]
  const w = (n, ...items) => ({ date: ago(n), items: items.map(([exerciseId, k]) => ({ exerciseId, sets: [{ ...set, t: 'w' }, ...Array(k).fill(set)] })) })
  assert.deepEqual(muscleSets([w(0, [1, 4]), w(6, [1, 2], [9, 1])], lib, today), [{ m: 'Nogi', now: 6, was: null }, { m: 'Inne', now: 1, was: null }])
  assert.deepEqual(muscleSets([w(0, [1, 4]), w(7, [1, 3], [2, 6]), w(14, [1, 3]), w(20, [2, 2]), w(40, [2, 50])], lib, today), [{ m: 'Nogi', now: 4, was: 3 }, { m: 'Plecy', now: 0, was: 4 }])
})

test('edytor planu: ostatni wynik i zamiana tej osoby', async () => {
  const { t, c, id } = await pair(), ex = await t.get('/exercises'), [a, b, z] = ex.filter((x) => !x.unit), other = await pair(), item = (x, ...sets) => ({ exerciseId: x.id, name: x.name, sets })
  const go = (n, uid, items, more) => c.post('/my/workouts', { uid, date: back(n), day: 'A', items, seconds: 600, ...more })
  await go(5, 'ostatni-wynik-1', [item(a, { w: 50, r: 8 }), item(b, { w: 20, r: 10 })]); await go(2, 'ostatni-wynik-2', [item(a, { w: 20, r: 8, t: 'w' }, { w: 55, r: 6 }), { ...item(z, { w: 30, r: 9 }), was: b.name }], { pain: [a.name] })
  const r = await t.get(`/clients/${id}/last`); assert.deepEqual(r.last[a.id], { date: back(2), sets: [{ w: 55, r: 6 }], pain: true }); assert.deepEqual(r.last[b.id].date, back(5)); assert.deepEqual(r.swaps, { [b.name]: { date: back(2), name: z.name } })
  await go(1, 'ostatni-wynik-3', [item(b, { w: 22, r: 10 })]); assert.deepEqual((await t.get(`/clients/${id}/last`)).swaps, {}); await other.t.get(`/clients/${id}/last`, 404)
})

test('podopieczny wybiera dni treningów, dopóki nie ustali ich trener', async () => {
  const { t, c, id } = await pair(), [e] = await t.get('/exercises'), items = [{ exerciseId: e.id, name: e.name, sets: 3, reps: '8', rir: '', rest: 60, note: '' }], data = { days: [{ name: 'A', items }, { name: 'B', items }, { name: 'Pusty', items: [] }] }
  const { id: p } = await t.post('/plans', { name: 'Plan', clientId: id, data }); await t.post(`/plans/${p}/activate`, {}, 200)
  const plan = async () => (await c.get('/my/home')).plan
  mem.run('UPDATE plans SET since = ? WHERE id = ?', back(20), p); const first = await plan(); await c.put('/my/plan/days', { days: [[1]] }, 409); await c.put('/my/plan/days', { days: [[8], [], []] }, 400)
  await c.put('/my/plan/days', { days: [[3, 1], [5], [7]], updated: first.updated }); const got = await plan(); assert.deepEqual(got.data.days.map((x) => x.dow), [[1, 3], [5], undefined]); assert.equal(got.data.mine, back(0)); assert.equal((await t.get(`/agenda?from=${back(14)}&to=${back(1)}`)).length, 0); mem.run('UPDATE plans SET data = json_set(data, \'$.mine\', ?) WHERE id = ?', back(20), p); assert.ok((await t.get(`/agenda?from=${back(14)}&to=${back(1)}`)).length > 3)
  await c.put('/my/plan/days', { days: [[2], [], []], updated: first.updated }, 409); await c.put('/my/plan/days', { days: [[], [], []] }); assert.equal((await plan()).data.mine, undefined)
  await t.put(`/plans/${p}`, { name: 'Plan', data: { days: [{ name: 'A', items, dow: [2] }, { name: 'B', items }] } }); await c.put('/my/plan/days', { days: [[1], [2]] }, 400)
})

test('tydzień wszystkich podopiecznych: średnie z 7 dni i poprzednich 7', async () => {
  const { t, c, id } = await pair(), two = await t.post('/clients', { name: 'Adam', start_date: back(30) }), other = await pair(), [e] = await t.get('/exercises')
  for (const [n, d] of [0, 3, 8].entries()) await c.post('/my/workouts', { uid: `tydzien-wszystkich-${n}`, date: back(d), day: 'A', items: [{ exerciseId: e.id, name: e.name, sets: [{ w: 10, r: 10 }] }], seconds: 600 })
  for (const [d, value] of [[1, 80], [2, 81], [9, 82]]) mem.insert('weights', { client_id: id, date: back(d), value })
  mem.insert('reports', { client_id: id, date: back(2), data: '{"weight":80.5}', note: '' })
  for (const [d, done, total] of [[1, '[0,1,2]', 4], [2, '[0]', 4], [10, '[0,1]', 2]]) mem.insert('meal_logs', { client_id: id, date: back(d), diet_id: 1, done, total })
  const h = (await t.post(`/clients/${id}/habits`, { name: 'Kroki', target: 100, unit: 'k' })).id; for (const [d, value] of [[9, 100], [8, 20], [2, 150], [1, 100]]) mem.insert('habit_logs', { habit_id: h, date: back(d), value })
  const l = await t.get('/week'); assert.deepEqual(l.map((x) => x.name), ['Adam', 'Klient']); const x = l[1]
  assert.deepEqual([x.workouts, x.meals, x.weight], [{ now: 2, was: 1 }, { now: 50, was: 100 }, { now: 80.3, was: 82 }]); assert.deepEqual(x.habits, { now: 33, was: 33 })
  assert.deepEqual(l[0].meals, { now: null, was: null }); assert.equal(two.id, l[0].id); assert.ok(!(await other.t.get('/week')).some((y) => y.id === id)); await c.get('/week', 403)
})

test('rozpisanie tygodni: zapas maleje, serie rosną, ostatni tydzień lżejszy', async () => {
  const { spreadWeeks } = await import('../src/lib.js'), it = { sets: 4, reps: '6-8', rir: '2' }, short = (l) => l.map((w) => `${w.sets}×${w.reps} ${w.rir}`)
  assert.deepEqual(short(spreadWeeks(it, { n: 5, how: 'rir', light: true })), ['4×6-8 1', '4×6-8 0', '4×6-8 0', '2×6-8 4']); assert.deepEqual(short(spreadWeeks({ ...it, rir: '2-3' }, { n: 3, how: 'rir' })), ['4×6-8 1-2', '4×6-8 0-1'])
  assert.deepEqual(short(spreadWeeks({ sets: 3, reps: '10', rir: '' }, { n: 5, how: 'set' })), ['3×10 ', '4×10 ', '4×10 ', '5×10 ']); assert.deepEqual(short(spreadWeeks({ sets: 1, reps: '10', rir: '' }, { n: 2, how: '', light: true })), ['1×10 '])
})

test('strona trenera: wyłączona na starcie, zgłoszenie trafia tylko do niego i zamienia się w podopiecznego', async () => {
  const { t, c } = await pair(), anon = agent(), other = agent(), face = 'data:image/jpeg;base64,/9j/4AAQ'
  await other.post('/register', { name: 'Inny Trener', email: 'inny-strona@x.pl', password: 'haslo1234' })
  const p = await t.get('/page'); assert.equal(p.on, false); assert.match(p.code, /^[a-z0-9-]{3,40}$/); await anon.get(`/trener/${p.code}`, 404)
  await t.put('/page', { on: true, code: 'Żaneta Łąka!', text: 'Pomagam <b>wrócić</b> do formy' }); assert.equal((await t.get('/page')).code, 'zaneta-laka'); await t.put('/me/photo', { photo: face })
  const { name, ...seen } = await anon.get('/trener/zaneta-laka'); assert.ok(name); assert.deepEqual(seen, { text: 'Pomagam <b>wrócić</b> do formy', photo: true }); await anon.get('/trener/inny', 404)
  await other.put('/page', { on: true, code: 'zaneta-laka', text: '' }, 409); await other.put('/page', { on: true, code: '!!', text: '' }, 400); await c.get('/leads', 403); await c.get('/page', 403)
  const at = '/trener/zaneta-laka', b = { name: 'Ola Nowa', email: 'ola.nowa@x.pl', phone: '', text: 'Schudnąć 5 kg', agree: 'on' }
  await anon.post(at, { ...b, agree: '' }, 400); await anon.post(at, { ...b, email: '', phone: '12' }, 400); await anon.post(at, { ...b, email: 'zły' }, 400); await anon.post(at, { ...b, www: 'x' }); assert.deepEqual(await t.get('/leads'), [])
  await anon.post(at, b); await anon.post(at, { ...b, text: 'Poprawka' }); await anon.post(at, { ...b, name: 'Jan', email: '', phone: '600 700 800' })
  const l = await t.get('/leads'); assert.deepEqual(l.map((x) => [x.name, x.text]), [['Jan', 'Schudnąć 5 kg'], ['Ola Nowa', 'Poprawka']]); assert.deepEqual(await other.get('/leads'), []); assert.deepEqual((await t.get('/dashboard')).alerts.filter((a) => a.kind === 'lead').map((a) => a.name), ['Jan', 'Ola Nowa'])
  await other.del(`/leads/${l[0].id}`, 404); await other.post('/clients', { name: 'Cudza', lead: l[0].id }); assert.equal((await t.get('/leads')).length, 2)
  const made = await t.post('/clients', { name: 'Ola Nowa', email: 'ola.nowa@x.pl', lead: l[1].id }), prof = await t.get(`/clients/${made.id}`); assert.ok(!('page' in prof) && !('page_text' in prof)); await t.del(`/leads/${l[0].id}`); assert.deepEqual(await t.get('/leads'), [])
  // Po 90 dniach zgłoszenie znika samo, a wyłączona strona przestaje odpowiadać
  await anon.post(at, b); mem.run('UPDATE leads SET created = ?', new Date(Date.now() - 91 * 864e5).toISOString()); assert.deepEqual(await t.get('/leads'), [])
  await t.put('/page', { on: false, code: 'zaneta-laka', text: '' }); await anon.get(at, 404); await anon.post(at, b, 404)
})

test('zdjęcia posiłków: widzi trener, obcy nie, limit dnia i kasowanie po 60 dniach', async () => {
  const { t, c, id } = await pair(), other = await pair(), photo = 'data:image/jpeg;base64,/9j/4AAQ', date = back(0)
  const a = await c.post('/my/dishes', { date, photo }); await c.post('/my/dishes', { date: back(-2), photo }, 400); await c.post('/my/dishes', { date, photo: 'x' }, 400); await t.post('/my/dishes', { date, photo }, 403)
  assert.deepEqual((await c.get('/my/home')).dishes.map((x) => [x.id, x.date]), [[a.id, date]]); assert.equal((await t.get(`/clients/${id}`)).dishes.length, 1)
  await t.get(`/photos/${a.id}`); await c.get(`/photos/${a.id}`); await other.t.get(`/photos/${a.id}`, 404); await other.c.get(`/photos/${a.id}`, 404); await other.c.del(`/my/dishes/${a.id}`, 404)
  for (let i = 0; i < 7; i++) await c.post('/my/dishes', { date, photo }); await c.post('/my/dishes', { date, photo }, 400); await c.del(`/my/dishes/${a.id}`); assert.equal((await c.get('/my/home')).dishes.length, 7)
  mem.run('UPDATE photos SET food_date = ? WHERE food_client = ?', back(61), id); await t.get('/leads'); assert.deepEqual((await c.get('/my/home')).dishes, [])
})

test('treningi do wyboru: widzą je wszyscy podopieczni tego trenera, a kopia w planie nic nie zmienia', async () => {
  const { t, c, id } = await pair(), other = await pair(), open = { ...plan, open: true, days: [{ ...plan.days[0], name: 'Rozciąganie' }] }
  const p = await t.post('/plans', { name: 'Na wyjazd', data: open }); await t.post('/plans', { name: 'Zwykły', data: plan })
  const copy = await t.post('/plans', { name: 'Kopia', data: open, clientId: id }); assert.ok(copy.id)
  const l = (await c.get('/my/home')).extras; assert.deepEqual(l.map((x) => [x.id, x.name, x.days[0].name, x.days[0].items.length]), [[p.id, 'Na wyjazd', 'Rozciąganie', 1]]); assert.deepEqual((await other.c.get('/my/home')).extras, [])
  await t.put(`/plans/${p.id}`, { name: 'Na wyjazd', data: { ...open, open: false } }); assert.deepEqual((await c.get('/my/home')).extras, [])
})
