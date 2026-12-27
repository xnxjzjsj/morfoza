import { openDb } from './db.js'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 3000), db = openDb(process.env.DB_PATH || 'data/morfoza.db')
const server = createApp(db).listen(port, () => console.log(`Morfoza działa: http://localhost:${port}`))
// Przy wdrożeniu nowej wersji: dokończ trwające żądania i zamknij bazę
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => {
  setTimeout(() => process.exit(1), 8000).unref()
  server.close(() => { db.close(); process.exit(0) })
  server.closeIdleConnections()
})
