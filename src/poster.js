import { dLong, nf, plural, real, setCount, volume } from './lib.js'

// Obrazek z treningiem do wysłania znajomym: powstaje w telefonie, nic nie trafia na serwer. w: { day, date, minutes, items, records }
export async function poster(w) {
  const W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H
  const font = (size, weight = 500) => { x.font = `${weight} ${size}px 'Geist Variable', system-ui, sans-serif` }
  await document.fonts?.load("600 60px 'Geist Variable'").catch(() => {})
  const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0b0c0f'); bg.addColorStop(1, '#262932'); x.fillStyle = bg; x.fillRect(0, 0, W, H)
  const glow = x.createRadialGradient(W, 0, 0, W, 0, 800); glow.addColorStop(0, '#2fe08a88'); glow.addColorStop(1, '#2fe08a00'); x.fillStyle = glow; x.fillRect(0, 0, W, H)
  // Tekst zmniejsza się, aż zmieści się w wierszu; skrajnie długi dostaje wielokropek
  const line = (t, y, size, color, weight, max = W - 160, left = 80) => { let s = size; font(s, weight); while (x.measureText(t).width > max && s > size * 0.6) font(--s, weight); while (x.measureText(t).width > max) t = t.replace(/.…?$/u, '…'); x.fillStyle = color; x.fillText(t, left, y) }
  line('TRENING ZROBIONY', 170, 34, '#5ff0ab', 600); line(w.day, 270, 92, '#fff', 600); line(dLong(w.date), 335, 40, '#b3b8c4')
  const kg = volume(w), sets = w.items.reduce((s, i) => s + setCount(real(i.sets)), 0), stats = [[String(sets), plural(sets, 'seria', 'serie', 'serii').replace(/^\S+ /, '')], ...(kg > 0 ? [[nf(kg, 0), 'kg razem']] : []), ...(w.minutes ? [[String(w.minutes), 'min']] : [])]
  stats.forEach(([v, l], i) => { const left = 80 + i * ((W - 160) / stats.length), max = (W - 160) / stats.length - 30; line(v, 510, 110, '#fff', 600, max, left); line(l, 565, 38, '#b3b8c4', 500, max, left) })
  x.fillStyle = '#ffffff24'; x.fillRect(80, 630, W - 160, 2)
  const rec = new Map((w.records || []).map((r) => [r.name, r.w])), rows = [...w.items].sort((a, b) => rec.has(b.name) - rec.has(a.name)), show = rows.slice(0, rows.length > 6 ? 5 : 6)
  show.forEach((i, k) => { const y = 715 + k * 78, top = rec.has(i.name); line(i.name, y, 42, '#fff', 500, 620)
    const t = top ? `rekord ${nf(rec.get(i.name), 2)} kg` : plural(setCount(real(i.sets)), 'seria', 'serie', 'serii'); font(38, top ? 600 : 500); x.textAlign = 'right'; x.fillStyle = top ? '#5ff0ab' : '#b3b8c4'; x.fillText(t, W - 80, y); x.textAlign = 'left' })
  if (rows.length > show.length) line(`i jeszcze ${plural(rows.length - show.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`, 715 + show.length * 78, 38, '#b3b8c4')
  // Znak Morfozy, ten sam co w logo.svg
  x.save(); x.translate(80, 1210); x.scale(1.1, 1.1); x.fillStyle = '#000'; x.beginPath(); x.roundRect(0, 0, 64, 64, 14); x.fill(); x.fillStyle = '#fff'; x.fill(new Path2D('M15 47V17h8.6L32 33.2 40.4 17H49v30h-7.2V29.2L35 42.2h-6L22.2 29.2V47z')); x.restore(); line('Morfoza', 1260, 44, '#fff', 600, 400, 172)
  return new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('Nie udało się utworzyć obrazka.')), 'image/png'))
}
// Systemowe okno udostępniania, a gdzie go nie ma, zapis pliku. Zwraca komunikat albo nic.
export async function sharePoster(w) {
  const file = new File([await poster(w)], `trening-${w.date}.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === 'AbortError') return } }
  const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 6e4)
  return 'Zapisano obrazek'
}
