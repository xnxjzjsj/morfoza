// Pakiety spotkań. Nic nie jest odejmowane na stałe: zużycie wynika z kalendarza, więc usunięte albo przełożone spotkanie samo wraca do puli.
// Spotkanie liczy się, gdy trener nie wyłączył tego (counts = 0) i podopieczny nie odmówił; counts = 2 liczy także odwołane za późno.
const counted = (e) => e.counts === 2 || (e.counts === 1 && !['no', 'ask'].includes(e.answer))

export function countPacks(packs, events, today, clock) {
  const list = [...packs].sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id).map((p) => ({ ...p, used: [], planned: 0 })), over = []
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))) if (counted(e)) {
    const gone = e.date < today || (e.date === today && e.time <= clock), p = list.find((x) => x.start <= e.date && (!x.until || e.date <= x.until) && x.used.length + x.planned < x.total)
    if (p) { if (gone) p.used.push(e.date); else p.planned++ } else if (list.length && e.date >= list[0].start) over.push(e.date)
  }
  const packs2 = list.map((p) => ({ ...p, left: p.total - p.used.length, ended: !!p.until && p.until < today })), open = packs2.filter((p) => !p.ended && p.left > 0)
  // left: do wykorzystania razem; free: bez terminu w kalendarzu; over: odbyte lub umówione ponad pakiet
  return { list: packs2.reverse(), left: open.reduce((n, p) => n + p.left, 0), free: open.reduce((n, p) => n + p.left - p.planned, 0), over: over.length, last: [...packs2.flatMap((p) => p.used), ...over.filter((d) => d <= today)].sort().at(-1) || null }
}
