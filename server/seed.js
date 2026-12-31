// Dane demonstracyjne: npm run seed (osoby są fikcyjne)
import { openDb } from './db.js'
import { fillDemo } from './demo.js'
import { hashPassword } from './auth.js'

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
fillDemo(db, { pass: await hashPassword('demo1234') })
console.log('Gotowe. Hasło do obu kont: demo1234\n  trener:       trener@demo.pl\n  podopieczny:  klient@demo.pl')
