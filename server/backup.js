// Kopia bazy w trakcie pracy aplikacji: npm run backup [-- katalog]; zostaje BACKUP_KEEP ostatnich (domyślnie 14)
import { DatabaseSync } from 'node:sqlite'
import { chmodSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] || process.env.BACKUP_DIR || 'data/kopie', keep = Math.max(1, Number(process.env.BACKUP_KEEP) || 14)
const file = join(dir, `morfoza-${new Date().toISOString().replace(/[:.]/g, '-')}.db`), part = join(dir, 'w-trakcie.tmp')
mkdirSync(dir, { recursive: true, mode: 0o700 })
rmSync(part, { force: true })
const db = new DatabaseSync(process.env.DB_PATH || 'data/morfoza.db', { readOnly: true })
try {
  db.prepare('VACUUM INTO ?').run(part)
  chmodSync(part, 0o600)
  renameSync(part, file) // niedokończona kopia (np. pełny dysk) nigdy nie udaje gotowej
} finally { db.close(); rmSync(part, { force: true }) }
for (const f of readdirSync(dir).filter((f) => /^morfoza-.*\.db$/.test(f)).sort().slice(0, -keep)) rmSync(join(dir, f))
console.log(`Zapisano ${file}`)
