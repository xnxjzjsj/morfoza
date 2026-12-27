// Odbiera powiadomienia. Niczego nie zapisuje w pamięci podręcznej, więc nie zatrzyma starej wersji aplikacji.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('push', (e) => {
  let m = {}
  try { m = e.data.json() } catch { /* puste powiadomienie też trzeba pokazać */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Morfoza', { body: m.body || '', tag: m.tag, renotify: !!m.tag, lang: 'pl', icon: '/icon-192.png', badge: '/badge.png', data: m.url || '/' }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data, self.location.origin)
  if (url.origin !== self.location.origin) return
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (all) => {
    const w = all.find((c) => c.visibilityState === 'visible') || all[0]
    if (!w) return self.clients.openWindow(url.href)
    w.postMessage({ go: url.pathname }) // aplikacja przechodzi sama, więc pyta o niezapisane zmiany
    await w.focus().catch(() => {}) // system może odmówić przeniesienia okna na wierzch
  }))
})
