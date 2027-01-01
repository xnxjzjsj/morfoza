// Zamienniki modułów Node używanych przez kod serwera (tylko w podglądzie)
import { Buffer } from 'buffer'
import { sha256 } from '@noble/hashes/sha2.js'
import { scrypt as kdf } from '@noble/hashes/scrypt.js'
globalThis.Buffer = Buffer
export const randomBytes = (n) => { const b = Buffer.from(crypto.getRandomValues(new Uint8Array(n))); return { toString: () => b.toString('hex') } }
export const randomInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n
const raw = (x) => typeof x === 'string' ? Buffer.from(x) : x instanceof Uint8Array ? x : Buffer.from(x.toString(), 'hex')
export const scrypt = (pw, salt, len, opts, cb) => cb(null, Buffer.from(kdf(raw(pw), raw(salt), { N: 1024, r: 8, p: 1, dkLen: len })))
export const timingSafeEqual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
export const createHash = () => { let d; return { update(s) { d = raw(s); return this }, digest: () => Buffer.from(sha256(d)).toString('hex') } }
export const promisify = (f) => (...a) => new Promise((ok, no) => f(...a, (e, r) => e ? no(e) : ok(r)))
export const existsSync = () => false, readFileSync = () => '', mkdirSync = () => {}, dirname = (s) => s, resolve = (...a) => a.join('/')
