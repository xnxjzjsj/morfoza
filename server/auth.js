import { randomBytes, scrypt, timingSafeEqual, createHash, randomInt } from 'node:crypto'
import { promisify } from 'node:util'

const kdf = promisify(scrypt)
const DAYS = 30
const COOKIE = 'morfoza'
const sha = (s) => createHash('sha256').update(s).digest('hex')

export async function hashPassword(pw) {
  const salt = randomBytes(16)
  return salt.toString('hex') + ':' + (await kdf(pw, salt, 32)).toString('hex')
}
const DUMMY = await hashPassword(randomBytes(12).toString('hex'))
// Bez hasła też liczymy skrót, żeby czas odpowiedzi nie zdradzał istnienia konta.
export async function checkPassword(pw, stored) {
  const [salt, hash] = (stored || DUMMY).split(':')
  const ok = timingSafeEqual(await kdf(pw, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'))
  return ok && !!stored
}
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const inviteCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.COOKIE_SECURE === '1' })
export function startSession(db, res, userId) {
  const token = randomBytes(32).toString('base64url')
  const ms = DAYS * 864e5
  db.run('DELETE FROM sessions WHERE expires < ?', Date.now())
  db.insert('sessions', { hash: sha(token), user_id: userId, expires: Date.now() + ms })
  res.cookie(COOKIE, token, { ...cookieOpts(), maxAge: ms })
}
const tokenOf = (req) => (req.headers.cookie || '').match(/(?:^|;\s*)morfoza=([\w-]+)/)?.[1] || ''
export function endSession(db, req, res) {
  db.run('DELETE FROM sessions WHERE hash = ?', sha(tokenOf(req)))
  res.clearCookie(COOKIE, cookieOpts())
}
export const currentUser = (db, req) => db.get(
  `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
   WHERE s.hash = ? AND s.expires > ? AND u.archived = 0`, sha(tokenOf(req)), Date.now())

export function limiter(max, windowMs) {
  const hits = new Map()
  return (req, res, next) => {
    const now = Date.now()
    if (hits.size > 5000) for (const [k, h] of hits) if (h.until < now) hits.delete(k)
    let h = hits.get(req.ip)
    if (!h || h.until < now) hits.set(req.ip, h = { n: 0, until: now + windowMs })
    if (++h.n > max) return res.status(429).json({ error: 'Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.' })
    next()
  }
}
