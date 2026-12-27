// Kopia bazy w trakcie pracy aplikacji: npm run backup [-- katalog]; zostaje 14 ostatnich
import { DatabaseSync } from 'node:sqlite'
import { chmodSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] || 'data/kopie', file = join(dir, `morfoza-${new Date().toISOString().replace(/[:.]/g, '-')}.db`)
mkdirSync(dir, { recursive: true })
const db = new DatabaseSync(process.env.DB_PATH || 'data/morfoza.db', { readOnly: true })
db.prepare('VACUUM INTO ?').run(file)
db.close()
chmodSync(file, 0o600)
for (const f of readdirSync(dir).filter((f) => /^morfoza-.*\.db$/.test(f)).sort().slice(0, -14)) rmSync(join(dir, f))
console.log(`Zapisano ${file}`)
