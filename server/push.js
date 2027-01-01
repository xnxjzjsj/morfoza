// Powiadomienia Web Push. Klucze serwera powstają same przy pierwszym starcie i zostają w bazie.
import * as webpush from 'web-push'

// Adres przesyła przeglądarka, więc wysyłamy tylko do znanych usług (inaczej serwer dałoby się nakłonić do żądań w dowolne miejsce)
const HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.(apple\.com|services\.mozilla\.com)|([\w-]+\.)+notify\.windows\.com)$/
export const pushEndpoint = (s) => { try { const u = new URL(s); return s.length <= 1000 && u.protocol === 'https:' && !u.port && !u.username && HOSTS.test(u.hostname) } catch { return false } }

export function createPush(db, { send = webpush.sendNotification, subject = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'https://localhost' } = {}) {
  let keys = db.get("SELECT value FROM settings WHERE key = 'vapid'")?.value
  if (!keys) db.insert('settings', { key: 'vapid', value: keys = JSON.stringify(webpush.generateVAPIDKeys()) })
  keys = JSON.parse(keys)
  const deliver = async (s, { ttl = 86400, ...msg }) => {
    try {
      await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: ttl, urgency: 'high', timeout: 10e3, vapidDetails: { subject, ...keys } })
      return true
    } catch (e) {
      // 404 i 410: przeglądarka wycofała zgodę albo aplikację odinstalowano
      if (e.statusCode === 404 || e.statusCode === 410) db.run('DELETE FROM push_subs WHERE endpoint = ?', s.endpoint)
      else console.error('Powiadomienie nie wyszło:', e.statusCode || '', e.message)
      return false
    }
  }
  return {
    key: keys.publicKey,
    // Zwraca liczbę urządzeń, które przyjęły powiadomienie; nigdy nie rzuca błędu
    async notify(userId, msg, session = null) {
      const subs = db.all(`SELECT p.* FROM push_subs p JOIN sessions s ON s.hash = p.session JOIN users u ON u.id = p.user_id
        WHERE p.user_id = ? AND s.expires > ? AND u.archived = 0 AND p.session = COALESCE(?, p.session)`, userId, Date.now(), session)
      return (await Promise.all(subs.map((s) => deliver(s, msg)))).filter(Boolean).length
    },
  }
}
