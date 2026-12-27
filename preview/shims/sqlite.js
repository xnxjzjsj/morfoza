// node:sqlite na bazie sql.js; wszystkie połączenia dzielą jedną bazę w pamięci
import initSqlJs from 'sql.js/dist/sql-asm.js'
import { load, save } from '../store.js'

const SQL = await initSqlJs()
const bytes = await load()
export const restored = !!bytes
const db = new SQL.Database(bytes)
let timer
const persist = () => { clearTimeout(timer); timer = setTimeout(() => { save(db.export()); db.run('PRAGMA foreign_keys = ON') }, 300) } // export() zeruje pragmy
const one = (sql) => db.exec(sql)[0].values[0][0]
export class DatabaseSync {
  exec(sql) { db.exec(sql) }
  prepare(sql) {
    const rows = (args, max) => {
      const st = db.prepare(sql), out = []
      try { st.bind(args); while (out.length < max && st.step()) out.push(st.getAsObject()); return out } finally { st.free() }
    }
    return {
      all: (...a) => rows(a, Infinity), get: (...a) => rows(a, 1)[0],
      run: (...a) => { db.run(sql, a); const changes = db.getRowsModified(); persist(); return { changes, lastInsertRowid: one('SELECT last_insert_rowid()') } },
    }
  }
  close() {}
}
