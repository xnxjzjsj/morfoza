// Testy w prawdziwej przeglądarce: npm run test:ui [-- nazwa…]. Każdy ma własny serwer, port i bazę z danymi przykładowymi, więc biegną równolegle.
// Potrzebny jest Playwright (npm i -g playwright && npx playwright install chromium); aplikacja go nie używa, więc nie ma go w package.json.
// Zmienne: OUT katalog na zrzuty ekranu, AXE ścieżka do axe.min.js (sprawdzanie dostępności).
import { spawn, execSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { availableParallelism, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const here = import.meta.dirname, root = resolve(here, '../..'), wanted = process.argv.slice(2)
const names = readdirSync(here).filter((f) => f.endsWith('.cjs')).map((f) => f.slice(0, -4)).filter((n) => !wanted.length || wanted.includes(n))
const jobs = names.flatMap((n) => n === 'podglad' ? [[n, { STRICT: '1' }], [n, {}]] : [[n, {}]])
const out = process.env.OUT ? resolve(process.env.OUT) + '/' : mkdtempSync(join(tmpdir(), 'morfoza-ui-')) + '/'
mkdirSync(out, { recursive: true })
const run = (args, env) => new Promise((ok) => { let text = ''; const p = spawn(process.execPath, args, { cwd: root, env: { ...process.env, ...env } }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { text += d }); const t = setTimeout(() => p.kill(), 90e3); p.on('exit', (code) => { clearTimeout(t); ok({ code, text }) }) })
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => ok(port)) }) })
// Moduł bywa zainstalowany globalnie, a testy są w projekcie
const globals = [process.env.NODE_PATH, execSync('npm root -g').toString().trim()].filter(Boolean).join(':')

async function one([name, extra], i) {
  const port = await freePort(), dir = join(out, `${name}-${i}`), env = { NODE_PATH: globals, DB_PATH: join(dir, 'test.db'), URL_APP: `http://localhost:${port}`, OUT: dir + '/', PORT: String(port), NODE_NO_WARNINGS: '1', TZ: 'Europe/Warsaw', ...extra }
  mkdirSync(dir, { recursive: true })
  // Zawsze czysta baza, także gdy OUT wskazuje katalog z poprzedniego uruchomienia
  for (const f of ['test.db', 'test.db-wal', 'test.db-shm', 'app']) rmSync(join(dir, f), { recursive: true, force: true })
  let server
  if (name !== 'podglad') await run(['server/seed.js'], env)
  if (name === 'offline') { // podmienia pliki aplikacji, więc pracuje na kopii
    for (const f of ['server', 'dist', 'package.json']) cpSync(join(root, f), join(dir, 'app', f), { recursive: true })
    symlinkSync(join(root, 'node_modules'), join(dir, 'app', 'node_modules'))
  } else if (name !== 'podglad') {
    server = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] })
    await new Promise((ok, no) => { server.stdout.on('data', (d) => /działa/.test(d) && ok()); server.on('exit', () => no(new Error(`${name}: serwer nie wstał`))) })
  }
  const { code, text } = await run([join(here, name + '.cjs')], env)
  server?.removeAllListeners('exit'); server?.kill()
  // Każda linia poza „ok …” i pustą listą błędów to kłopot
  const bad = text.split('\n').filter((l) => l.trim() && !/^ok |^(OK|błędy \S+) \[\]$/.test(l))
  const good = !code && !bad.length && /\[\]/.test(text)
  console.log(`${good ? 'ok  ' : 'BŁĄD'} ${name}${extra.STRICT ? ' (ramka)' : ''}: ${text.match(/^ok /gm)?.length || 0} kroków${good ? '' : `, kod ${code}\n${bad.join('\n').slice(0, 1500)}`}`)
  return good
}
const LONG = ['widoki', 'przeplyw', 'podopieczny', 'konto', 'offline', 'podglad'] // najdłuższe idą pierwsze
const started = Date.now(), results = []
// Dwa testy na rdzeń: więcej naraz zwalnia przeglądarki tak, że nie mieszczą się w limitach czasu
const queue = jobs.map((j, i) => [j, i]).sort(([a], [b]) => LONG.includes(b[0]) - LONG.includes(a[0]))
await Promise.all(Array.from({ length: availableParallelism() * 2 }, async () => { for (let x; (x = queue.shift());) results.push(await one(...x)) }))
console.log(`${results.filter(Boolean).length} z ${results.length} testów, ${Math.round((Date.now() - started) / 1000)} s. Zrzuty: ${out}`)
process.exit(results.every(Boolean) ? 0 : 1)
