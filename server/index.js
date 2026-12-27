import { openDb } from './db.js'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 3000)
createApp(openDb(process.env.DB_PATH || 'data/morfoza.db')).listen(port, () => console.log(`Morfoza działa: http://localhost:${port}`))
