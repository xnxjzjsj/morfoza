// Początek z aplikacją: krótka lista kroków na głównej i ściąga „Jak korzystać”, zawsze dostępna w Koncie
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, IconBtn, Modal } from '../ui.jsx'
import { store } from '../offline.js'

const HOW = [['lift', 'Trening', 'Dotknij „Zacznij trening”. Przy każdej serii wpisz ciężar i powtórzenia, a potem ją zaznacz. Przerwę odliczy telefon.'],
  ['food', 'Dieta', 'Zaznaczaj zjedzone posiłki. Dotknij produktu, żeby zobaczyć, czym możesz go zastąpić.'],
  ['heart', 'Nawyki', 'Wpisuj, ile masz za sobą, na przykład kroki albo szklanki wody.'],
  ['report', 'Raport', 'W umówionym dniu wyślij wagę, obwody i zdjęcia. Trener odpisze pod raportem.'],
  ['chat', 'Czat', 'Tu zapytasz trenera o wszystko. Możesz wysłać zdjęcie albo nagrać głos.'],
  ['check', 'Bez internetu', 'Na siłowni bez zasięgu zapisuj jak zwykle. Wszystko wyśle się samo, gdy wróci internet.']]
export const HowTo = ({ onClose }) => <Modal title="Jak korzystać z Morfozy" onClose={onClose}><ul className="howto">{HOW.map(([n, t, s]) => <li key={t}><span className="chip"><Icon n={n} size={18} /></span><span><b>{t}</b><small>{s}</small></span></li>)}</ul><div className="actions"><button type="button" className="btn primary" onClick={onClose}>Rozumiem</button></div></Modal>
export function Help() { const [open, setOpen] = useState(false); return <section className="panel"><h2>Pomoc</h2><p className="muted">Krótka ściąga: trening, dieta, nawyki, raport i czat.</p><div className="actions start gap"><button type="button" className="btn" onClick={() => setOpen(true)}>Jak korzystać z Morfozy</button></div>{open && <HowTo onClose={() => setOpen(false)} />}</section> }

const KEY = 'morfoza-kroki', toWeigh = () => { const x = document.querySelector('.weigh input'); x?.closest('.card').scrollIntoView({ block: 'center', inline: 'start' }); x?.focus({ preventScroll: true }) }
// Trzy treningi za sobą albo dwa raporty: to już nie początek
export const isNew = (d) => d.workouts.length < 3 && d.reports.length < 2
export function FirstSteps({ d }) {
  const [was, setWas] = useState(() => store.get(KEY) || {}), [how, setHow] = useState(false), mark = (p) => { const x = { ...was, ...p }; store.set(KEY, x); setWas(x) }
  const steps = [[was.how, () => { mark({ how: 1 }); setHow(true) }, 'Zobacz, jak to działa', 'Sześć krótkich podpowiedzi'],
    [d.intake, '/ankieta', 'Wypełnij ankietę startową', 'Około 2 minut. Trener ułoży na jej podstawie Twój plan.'],
    [d.weights?.length || d.reports.length, toWeigh, 'Zapisz pierwszą wagę', 'Od niej policzymy postępy'],
    [d.workouts.length, '/trening', 'Zrób pierwszy trening', d.plan ? 'Plan już czeka' : 'Trener przygotowuje plan']]
  if (!isNew(d) || was.off || steps.every(([ok]) => ok) && !how) return null
  const row = (ok, t, s, i) => <><span className={'chip' + (ok ? ' k-report' : '')}>{ok ? <Icon n="check" size={18} /> : i + 1}</span><span><b>{t}{!!ok && <span className="sr"> (zrobione)</span>}</b><small>{s}</small></span></>
  return <section className="panel start first"><div className="between"><h2>Pierwsze kroki</h2><IconBtn n="x" label="Ukryj pierwsze kroki" onClick={() => mark({ off: 1 })} /></div>
    <ol className="rows links">{steps.map(([ok, to, t, s], i) => <li key={t}>{typeof to === 'string' ? <Link to={to} className={ok ? 'ok-step' : ''}>{row(ok, t, s, i)}</Link> : <button type="button" className={ok ? 'ok-step' : ''} onClick={to}>{row(ok, t, s, i)}</button>}</li>)}</ol>{how && <HowTo onClose={() => setHow(false)} />}</section>
}
