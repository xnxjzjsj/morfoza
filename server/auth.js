import { randomBytes, scrypt, timingSafeEqual, createHash, randomInt } from 'node:crypto'
import { promisify } from 'node:util'

const kdf = promisify(scrypt)
const DAYS = 30
const COOKIE = 'morfoza'
const COST = 5 // scrypt N=2^14, r=8, p=5 (zalecenie OWASP); zapisane przy haśle, więc można je zmieniać
export const sha = (s) => createHash('sha256').update(s).digest('hex')

export async function hashPassword(pw) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await kdf(pw, salt, 32, { p: COST })).toString('hex')}:${COST}`
}
const DUMMY = await hashPassword(randomBytes(12).toString('hex'))
// Bez hasła też liczymy skrót, żeby czas odpowiedzi nie zdradzał istnienia konta.
export async function checkPassword(pw, stored) {
  const [salt, hash, p = 1] = (stored || DUMMY).split(':')
  const ok = timingSafeEqual(await kdf(pw, Buffer.from(salt, 'hex'), 32, { p: Number(p) }), Buffer.from(hash, 'hex'))
  return ok && !!stored
}
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const feedKey = () => randomBytes(24).toString('hex')
export const INVITE_MS = 14 * 864e5
export const inviteCode = (length = 10) => Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.COOKIE_SECURE === '1' })
export function startSession(db, res, userId) {
  const token = randomBytes(32).toString('base64url')
  const ms = DAYS * 864e5
  db.run('DELETE FROM sessions WHERE expires < ?', Date.now())
  db.insert('sessions', { hash: sha(token), user_id: userId, expires: Date.now() + ms })
  res.cookie(COOKIE, token, { ...cookieOpts(), maxAge: ms })
}
// Kto zagląda do aplikacji, nie musi logować się od nowa, a z sesją nie giną powiadomienia. Bez wizyty wygasa jak dotąd.
export function extendSession(db, req, res) {
  const end = Date.now() + DAYS * 864e5
  if (db.run('UPDATE sessions SET expires = ? WHERE hash = ? AND expires < ?', end, sha(tokenOf(req)), end - 864e5).changes) res.cookie(COOKIE, tokenOf(req), { ...cookieOpts(), maxAge: DAYS * 864e5 })
}
const tokenOf = (req) => (req.headers.cookie || '').match(/(?:^|;\s*)morfoza=([\w-]+)/)?.[1] || ''
export const sessionOf = (req) => sha(tokenOf(req))
export const endOthers = (db, req) => db.run('DELETE FROM sessions WHERE user_id = ? AND hash <> ?', req.user.id, sha(tokenOf(req)))
export function endSession(db, req, res) {
  db.run('DELETE FROM sessions WHERE hash = ?', sha(tokenOf(req)))
  res.clearCookie(COOKIE, cookieOpts())
}
export const currentUser = (db, req) => db.get(
  `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
   WHERE s.hash = ? AND s.expires > ? AND u.archived = 0`, sha(tokenOf(req)), Date.now())

// Za Cloudflare (np. na Renderze) liczba pośredników bywa różna, więc adres bierzemy z ich nagłówka.
// Ustawiaj IP_HEADER tylko wtedy, gdy cały ruch przechodzi przez serwer, który ten nagłówek nadpisuje.
const ipOf = (req) => (process.env.IP_HEADER && req.get(process.env.IP_HEADER)) || req.ip
export function limiter(max, windowMs, key = ipOf) {
  const hits = new Map()
  return (req, res, next) => {
    const now = Date.now()
    if (hits.size > 5000) for (const [k, h] of hits) if (h.until < now) hits.delete(k)
    const k = key(req)
    let h = hits.get(k)
    if (!h || h.until < now) hits.set(k, h = { n: 0, until: now + windowMs })
    if (++h.n > max) return res.status(429).json({ error: 'Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.' })
    next()
  }
}
