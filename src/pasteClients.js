// Lista podopiecznych z arkusza, z innej aplikacji albo z wiadomości: jedna osoba w wierszu
import { fold } from './lib.js'

const MAIL = /[^\s<>,;|"'()]+@[^\s<>,;|"'()]+\.[^\s<>,;|"'()]{2,}/, PHONE = /(?:\+|00)?\d(?:[\s().-]*\d){8,14}/
const HEADS = { email: /^(e-?mail|adres e-?mail|mail|email address)$/, phone: /^(telefon|tel\.?|nr tel.*|numer tel.*|phone.*|mobile.*|komorka)$/, last: /^(nazwisko|last name|surname)$/, first: /^(imie|first name)$/, name: /^(imie i nazwisko|nazwisko i imie|osoba|klient|klientka|podopieczn[ya]|name|full name|client.*)$/, goal: /^(cel|goal|cele)$/, tag: /^(grupa|group|tag|tagi)$/ }
const clean = (t = '') => t.trim().replace(/^"+|"+$/g, '').replace(/""/g, '"').replace(/\s+/g, ' ').trim()
// Przecinek w cudzysłowie nie dzieli komórki
const split = (line, by) => { const out = ['']; let q = false; for (const c of line) { if (c === '"') q = !q; if (c === by && !q) out.push(''); else out[out.length - 1] += c } return out.map(clean) }
const title = (t) => t === t.toUpperCase() || t === t.toLowerCase() ? t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : t

export function readClients(text) {
  const lines = text.slice(0, 1e5).split(/\r?\n/).filter((l) => l.trim()).slice(0, 500), out = []; let cols = null
  for (const line of lines) {
    const by = ['\t', ';', '|', ','].find((c) => line.includes(c)), cells = by ? split(line, by) : [clean(line)]
    const found = {}; cells.forEach((c, i) => { const k = Object.keys(HEADS).find((k) => HEADS[k].test(fold(c))); if (k && found[k] === undefined) found[k] = i })
    if (!MAIL.test(line) && (found.name ?? found.first ?? found.last) !== undefined && (cells.length > 1 || !out.length)) { cols = found; continue }
    const mail = (line.match(MAIL)?.[0] || '').toLowerCase(), g = (k) => cols?.[k] === undefined ? '' : cells[cols[k]] || ''
    let name = cols ? g('name') || `${g('first')} ${g('last')}`.trim() : '', phone = g('phone')
    if (!cols || !name) {
      // Bez nagłówków: to, co nie jest adresem ani telefonem; imię i nazwisko mogą być w dwóch komórkach
      const rest = cells.map((c) => { const x = clean(c.replace(MAIL, ' ').replace(PHONE, (p) => { phone ||= p; return ' ' }).replace(/[<>()]+/g, ' ')).replace(/^(\d{1,3}[.)]|[-–•*])\s*/, '').replace(/[\s:,–-]+$/, ''); return /\p{L}/u.test(x) ? x : '' }).filter(Boolean)
      name = rest[0] || ''
      if (rest[1] && !name.includes(' ') && !rest[1].includes(' ')) name += ` ${rest[1]}`
    }
    name = title(name).slice(0, 80)
    if (!name && mail) name = title(mail.split('@')[0].replace(/[._\d-]+/g, ' ').trim()) || mail
    if (!name) continue
    if (out.some((x) => mail ? x.email === mail : fold(x.name) === fold(name))) continue
    out.push({ name, email: mail, phone: clean(phone).slice(0, 40), goal: g('goal').slice(0, 500), tag: g('tag').slice(0, 30) })
  }
  return out.slice(0, 100)
}
