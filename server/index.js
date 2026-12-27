import { openDb } from './db.js'
import { createApp } from './app.js'
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'

const port = Number(process.env.PORT || 3000), db = openDb(process.env.DB_PATH || 'data/morfoza.db')
const server = createApp(db).listen(port, () => console.log(`Morfoza działa: http://localhost:${port}`))
// Codzienna kopia w osobnym procesie, gdy ustawiono BACKUP_DIR
if (process.env.BACKUP_DIR) {
  const check = () => {
    let last = ''
    try { last = readdirSync(process.env.BACKUP_DIR).filter((f) => /^morfoza-.*\.db$/.test(f)).sort().at(-1) || '' } catch { /* katalog powstanie przy pierwszej kopii */ }
    if (last.slice(8, 18) !== new Date().toISOString().slice(0, 10)) spawn(process.execPath, [new URL('backup.js', import.meta.url).pathname], { stdio: 'inherit' })
      .on('error', (e) => console.error('Kopia nie powiodła się:', e.message)).on('exit', (c) => { if (c) console.error('Kopia nie powiodła się, kod', c) })
  }
  check()
  setInterval(check, 3600e3).unref()
}
// Przy wdrożeniu nowej wersji: dokończ trwające żądania i zamknij bazę
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => {
  setTimeout(() => process.exit(1), 8000).unref()
  server.close(() => { db.close(); process.exit(0) })
  server.closeIdleConnections()
})
