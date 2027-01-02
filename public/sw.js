// Dwie role: odbiera powiadomienia i trzyma na telefonie pliki aplikacji, żeby otwierała się bez internetu
// i od razu, gdy darmowy serwer dopiero się budzi. Odpowiedzi /api nigdy tu nie trafiają.
const CACHE = 'morfoza-1', SHELL = '/index.html', EXTRA = ['/logo.svg', '/logo-192.png', '/manifest.webmanifest']
const refs = (html) => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])

async function refresh() {
  const c = await caches.open(CACHE), r = await fetch('/', { cache: 'no-store' }), copy = r.clone(), html = await r.text()
  // W czasie budzenia hosting zwraca własną stronę: zapisujemy tylko naszą
  if (!r.ok || !html.includes('id="root"') || !refs(html).length) return
  for (const u of EXTRA) if (!await c.match(u)) await c.add(u)
  const old = await (await c.match(SHELL))?.text() || ''
  if (old === html) return
  for (const u of refs(html)) if (!await c.match(u)) await c.add(u)
  await c.put(SHELL, copy) // na końcu: strona trafia do pamięci dopiero z kompletem plików
  // Pliki poprzedniej wersji zostają do następnej zmiany, bo otwarta strona może ich jeszcze potrzebować
  const keep = new Set([...refs(html), ...refs(old)])
  for (const k of await c.keys()) { const p = new URL(k.url).pathname; if (/^\/(assets\/.*\.(js|css|bin|webp|png)|icon.*)$/.test(p) && !keep.has(p)) await c.delete(k) }
  if (old) for (const w of await self.clients.matchAll({ type: 'window' })) w.postMessage({ update: true })
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(refresh().catch(() => {})) })
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const { request: r } = e, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return
  // Publiczne strony daje serwer, a nie aplikacja
  if (r.mode === 'navigate' && /^\/(prywatnosc|zasady|usun-konto)$/.test(u.pathname)) return
  if (r.mode === 'navigate') {
    const fresh = refresh().catch(() => {})
    e.waitUntil(fresh)
    e.respondWith(caches.match(SHELL).then((hit) => hit || fetch(r)))
  } else if (u.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(u.pathname).then((hit) => hit || fetch(r).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(u.pathname, copy))) }
      return res
    })))
  } else e.respondWith(fetch(r).catch(async () => await caches.match(u.pathname) || Response.error()))
})

// Aplikacja otwarta z ekranu początkowego potrafi żyć tygodniami bez przeładowania, więc sama pyta o nową wersję
self.addEventListener('message', (e) => { if (e.data === 'sprawdz') e.waitUntil(refresh().catch(() => {})) })
self.addEventListener('push', (e) => {
  let m = {}
  try { m = e.data.json() } catch { /* puste powiadomienie też trzeba pokazać */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Morfoza', { body: m.body || '', tag: m.tag, renotify: !!m.tag, lang: 'pl', icon: '/logo-192.png', badge: '/badge.png', data: m.url || '/' }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data, self.location.origin)
  if (url.origin !== self.location.origin) return
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (all) => {
    const w = all.find((c) => c.visibilityState === 'visible') || all[0]
    if (!w) return self.clients.openWindow(url.href)
    w.postMessage({ go: url.pathname + url.search }) // aplikacja przechodzi sama, więc pyta o niezapisane zmiany
    await w.focus().catch(() => {}) // system może odmówić przeniesienia okna na wierzch
  }))
})
