// Podgląd bez serwera: prawdziwe server/app.js działa w przeglądarce, a fetch('/api/…') trafia prosto do niego
import './shims/node.js'
import { restored } from './shims/sqlite.js'
import { wipe } from './store.js'
import { openDb } from '../server/db.js'
import { createApp } from '../server/app.js'

const COOKIE = 'morfoza-podglad'
let cookie = ''
try { cookie = localStorage.getItem(COOKIE) || '' } catch { /* brak dostępu do pamięci */ }
const setCookie = (c) => { cookie = c; try { localStorage.setItem(COOKIE, c) } catch { /* jw. */ } }
const app = createApp(openDb(':memory:'), { authLimit: 1000 })
if (!restored) await import('../server/seed.js')

async function call(method, url, body) {
  const u = new URL(url, 'http://x'), out = { status: 200, headers: {} }
  const req = { method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers: { cookie }, ip: 'podglad', is: () => true, body: body ? JSON.parse(body) : undefined }
  const res = {
    headersSent: false,
    set(k, v) { Object.assign(out.headers, typeof k === 'string' ? { [k]: v } : k); return res },
    cookie(n, v) { setCookie(`${n}=${v}`) }, clearCookie() { setCookie('') },
    status(s) { out.status = s; return res }, type() { out.headers['Content-Type'] = 'image/jpeg'; return res },
    json(d) { out.headers['Content-Type'] = 'application/json'; return res.send(JSON.stringify(d)) }, send(b) { out.body = b; res.headersSent = true; return res },
  }
  await app(req, res)
  return new Response(out.body, out)
}
const realFetch = window.fetch.bind(window)
window.fetch = (url, o = {}) => typeof url === 'string' && url.startsWith('/api/') ? call(o.method || 'GET', url, o.body) : realFetch(url, o)

// <img> nie przechodzi przez fetch, więc zdjęcia z raportów podmieniamy na blob:
const photo = async (img) => { const src = img.getAttribute('src'); if (!src?.startsWith('/api/photos/')) return
  img.closest('a')?.removeAttribute('href'); img.src = URL.createObjectURL(await (await fetch(src)).blob()) }
new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'attributes') photo(m.target); for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches('img')) photo(n); n.querySelectorAll('img').forEach(photo) } } })
  .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })

const ROLES = [['trener@demo.pl', 'Trener'], ['klient@demo.pl', 'Podopieczny']]
const signIn = (email) => call('POST', '/api/login', JSON.stringify({ email, password: 'demo1234' }))
if ((await call('GET', '/api/me')).status !== 200) await signIn(ROLES[0][0])
const { mount } = await import('../src/main.jsx')
let unmount = mount()

const bar = document.getElementById('podglad')
const mark = async () => { const r = await call('GET', '/api/me'), role = r.ok ? (await r.json()).role : ''; bar.querySelectorAll('[data-i]').forEach((b) => b.setAttribute('aria-pressed', String((role === 'trainer') === (b.dataset.i === '0') && !!role))) }
const restart = () => { unmount(); unmount = mount(); mark() }
bar.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return
  if (b.dataset.i) { await signIn(ROLES[b.dataset.i][0]); restart() }
  else if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Na pewno?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Od nowa' }, 3000) }
  else { await wipe(); setCookie(''); location.reload() }
})
mark(); setInterval(mark, 2000)
