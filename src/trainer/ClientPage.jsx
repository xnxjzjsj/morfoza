import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { weekOf, ACTIVE, addDays, ago, daysFrom, LEVELS, PLACES, weekGoal, dLong, dShort, iso, nf, patch, plural, post, put, del, useApi, weighings } from '../lib.js'
import { Avatar, useAsk, Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, Modal, More, useAction } from '../ui.jsx'
import { Phrases, Progress, ReportCard, WorkoutCard } from '../shared.jsx'
import { DownloadLink } from '../shared.jsx'
import { InviteBox, PaymentForm, PaymentRows } from './Trainer.jsx'
import { blank, Start, TplPick } from './Editors.jsx'

export const inviteUrl = (code) => `${location.origin}/dolacz/${code}`
export const ClientForm = ({ c = {}, onSubmit, busy, submit, isNew }) => <form className="form" onSubmit={(e) => onSubmit(formData(e))}><Field label="Imię i nazwisko" name="name" defaultValue={c.name} required maxLength={80} />
  <div className="grid2">{isNew && <Field label="E-mail" suffix="opcjonalnie" name="email" type="email" />}<Field label="Telefon" suffix="opcjonalnie" name="phone" type="tel" defaultValue={c.phone} maxLength={40} /><Field label="Początek współpracy" name="start_date" type="date" defaultValue={c.start_date || iso()} required /><Field label="Raport co ile dni" name="report_every" type="number" min="1" max="90" defaultValue={c.report_every || 7} required /><Field label="Treningi w tygodniu" suffix="opcjonalnie" name="weekly" type="number" min="1" max="14" defaultValue={c.weekly || ''} hint="Puste: tyle, ile dni ma plan." /><Field label="Waga docelowa" suffix="kg, opcjonalnie" name="goal_kg" type="number" min="20" max="400" step="0.1" inputMode="decimal" defaultValue={c.goal_kg ?? ''} /></div>
  <Field label="Cel" name="goal" defaultValue={c.goal} maxLength={500} /><Field textarea label="Zdrowie i ograniczenia" name="health" defaultValue={c.health} maxLength={2000} hint="Kontuzje, choroby, alergie. Widzisz to tylko Ty." /><div className="actions"><button className="btn primary" disabled={busy}>{submit}</button></div></form>

const TABS = [['', 'Przegląd'], ['trening', 'Trening'], ['dieta', 'Dieta'], ['raporty', 'Raporty'], ['postepy', 'Postępy'], ['platnosci', 'Płatności']]
export default function ClientPage() {
  const { id, tab = '' } = useParams(), q = useApi(`/clients/${id}`), nav = useNavigate(), [m, setM] = useState(null), [run, busy] = useAction()
  useEffect(() => { document.querySelector('.tabs .active')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [tab, !q.data])
  const save = async (b, ok = 'Zapisano') => { if (await run(() => patch(`/clients/${id}`, b), ok)) { setM(null); q.reload() } }
  const invite = async (c) => { if (await run(() => post(`/clients/${id}/invite`))) { await q.reload(); setM('invite') } }
  return <Load q={q}>{(c) => <><Head lead={<Avatar name={c.name} />} title={c.name} sub={c.goal}><Link className="btn" to={`/wiadomosci/${c.id}`}><Icon n="chat" /> Napisz</Link><button className="btn" onClick={() => setM('edit')}>Edytuj dane</button></Head>
    {!!c.archived && <div className="notice flat"><Icon n="alert" /><span><b>W archiwum</b><small>Podopieczny nie ma dostępu do aplikacji.</small></span><button className="btn small" onClick={() => save({ archived: false }, 'Przywrócono')}>Przywróć</button></div>}
    {!c.joined && !c.archived && <div className="notice flat"><Icon n="user" /><span><b>Konto czeka na aktywację</b><small>Wyślij link, żeby podopieczny ustawił hasło.</small></span><button className="btn small" onClick={() => setM('invite')}>Pokaż link</button></div>}
    {c.consent_off && <div className="notice flat"><Icon n="alert" /><span><b>Zgoda na dane wycofana {dLong(c.consent_off.slice(0, 10))}</b><small>Ta osoba prosi o usunięcie danych. Dane potrzebne do rozliczeń pobierz wcześniej w Płatnościach.</small></span><button className="btn small danger" onClick={() => setM('del')}>Usuń dane</button></div>}
    <nav className="tabs" aria-label="Profil">{TABS.map(([k, l]) => <NavLink key={k} end to={`/podopieczni/${c.id}${k && '/' + k}`}>{l}{k === 'raporty' && c.reports.some((r) => !r.reply) && <i className="dot" title="Czeka na odpowiedź" />}</NavLink>)}</nav>
    {tab === '' && <Overview c={c} reload={q.reload} />}
    {tab === 'trening' && <><Docs kind="plany" list={c.plans} c={c} reload={q.reload} /><h2 className="sec">Wykonane treningi</h2>{c.workouts.length ? <More list={c.workouts} first={10}>{(w) => <WorkoutCard key={w.id} w={w}><div className="actions start"><Link className="btn small" to={`/wiadomosci/${c.id}`} state={{ about: `${w.day}, ${dLong(w.date)}: ` }}><Icon n="chat" size={16} /> Napisz o tym treningu</Link></div></WorkoutCard>}</More> : <Empty title="Brak zapisanych treningów" />}</>}
    {tab === 'dieta' && <Docs kind="diety" list={c.diets} c={c} reload={q.reload} />}
    {tab === 'raporty' && (c.reports.length ? <More list={c.reports} first={5} className="stack">{(r, i) => <Answer key={r.id} r={r} c={c} prev={c.reports[i + 1]} reload={q.reload} />}</More> : <Empty title="Nie ma jeszcze raportów">Pierwszy termin: {dLong(c.nextReport)}</Empty>)}
    {tab === 'postepy' && <Progress {...c} />}
    {tab === 'platnosci' && <><div className="actions start"><button className="btn primary" onClick={() => setM('pay')}><Icon n="plus" /> Dodaj płatność</button></div>{c.payments.length ? <section className="panel"><PaymentRows list={c.payments} reload={q.reload} /></section> : <Empty title="Brak płatności" />}</>}
    {m === 'pay' && <PaymentForm clientId={c.id} onDone={q.reload} onClose={() => setM(null)} />}
    {m === 'invite' && <Modal title="Link dla podopiecznego" onClose={() => setM(null)}><InviteBox client={c} /></Modal>}
    {m === 'edit' && <Modal title="Dane podopiecznego" onClose={() => setM(null)}><ClientForm c={c} busy={busy} onSubmit={save} submit="Zapisz" /><hr />{c.joined && <p className="muted">Zgoda na dane o zdrowiu: {c.consent ? dLong(c.consent.slice(0, 10)) : 'jeszcze niepotwierdzona, aplikacja o nią prosi'}.</p>}<div className="actions start">{DownloadLink(`/clients/${c.id}/export`, 'Pobierz dane')}{c.joined && !c.archived && <button className="btn small" disabled={busy} onClick={() => invite(c)}>Link do nowego hasła</button>}{!c.archived && <button className="btn small" disabled={busy} onClick={() => save({ archived: true }, 'Przeniesiono do archiwum')}>Do archiwum</button>}<button className="btn small danger" onClick={() => setM('del')}>Usuń na stałe</button></div></Modal>}
    {m === 'del' && <Confirm title={`Usunąć: ${c.name}?`} text="Znikną treningi, raporty, zdjęcia, wiadomości i płatności. Tego nie da się cofnąć. Jeśli tylko kończycie współpracę, wybierz archiwum." action="Usuń na stałe" onClose={() => setM(null)} onYes={async () => { await del(`/clients/${c.id}`); nav('/podopieczni') }} />}</>}</Load>
}
// Co działo się od poprzedniego raportu. Nawyki i posiłki serwer oddaje z ostatnich 30 dni.
export function period(c, r, prev) {
  const from = prev?.date || addDays(r.date, -7), days = Math.max(1, daysFrom(from) - daysFrom(r.date)), inside = (d) => d > from && d <= r.date
  const goal = Math.round((c.weekly || c.planDays) * days / 7), done = c.workouts.filter((w) => inside(w.date)).length, out = [['Treningi', goal ? `${done} z ${goal}` : String(done), goal > 0 && done >= goal]]
  if (daysFrom(from) > 30) return { days, out }
  const meals = c.meals.filter((m) => inside(m.date)), sum = (f) => meals.reduce((s, m) => s + f(m), 0)
  if (meals.length) out.push(['Posiłki z diety', `${Math.round(sum((m) => m.done.length) / sum((m) => m.total) * 100)}%`, sum((m) => m.done.length) >= sum((m) => m.total) * 0.8])
  for (const h of c.habits) { const v = Object.entries(h.logs).filter(([d]) => inside(d)).map(([, x]) => x), hit = v.filter((x) => x >= h.target).length; if (v.length) out.push([h.name, `śr. ${nf(v.reduce((s, x) => s + x, 0) / v.length, h.target >= 100 ? 0 : 1)} ${h.unit}`, hit * 2 >= v.length, `cel w ${hit} z ${days} dni`]) }
  return { days, out }
}
function Answer({ r, c, prev, reload }) {
  const [edit, setEdit] = useState(false), p = period(c, r, prev)
  return <ReportCard r={edit ? { ...r, reply: null } : r} prev={prev} onEdit={() => setEdit(true)}><div className="period"><small>{prev ? 'Od poprzedniego raportu' : 'Tydzień przed raportem'} ({plural(p.days, 'dzień', 'dni', 'dni')})</small><dl className="facts">{p.out.map(([l, x, ok, more]) => <div key={l}><dt>{l}</dt><dd className={ok ? 'hit' : ''}><b className="num">{x}</b>{more && <small>{more}</small>}</dd></div>)}</dl></div>{(!r.reply || edit) && <Reply r={r} reload={async () => { await reload(); setEdit(false) }} onCancel={edit && (() => setEdit(false))} />}</ReportCard>
}
function Reply({ r, reload, onCancel }) {
  const [run, busy] = useAction(), form = useRef(), box = () => form.current.elements.reply
  return <form className="form" ref={form} onSubmit={(e) => { const b = formData(e); run(() => put(`/reports/${r.id}/reply`, b).then(reload), onCancel ? 'Zapisano zmiany' : 'Odpowiedź wysłana') }}><Field textarea label="Twoja odpowiedź" name="reply" defaultValue={r.reply} required maxLength={4000} /><Phrases text={() => box().value} onPick={(x) => { const b = box(); b.value = (b.value.trim() ? b.value.trimEnd() + ' ' : '') + x; b.focus() }} /><div className="actions gap">{onCancel && <button type="button" className="btn" onClick={onCancel}>Anuluj</button>}<button className="btn primary" disabled={busy}>{onCancel ? 'Zapisz' : 'Wyślij odpowiedź'}</button></div></form>
}
const HabitFields = ({ h = {} }) => <><Field label="Nazwa" name="name" placeholder="Kroki" required maxLength={80} defaultValue={h.name} /><Field label="Cel dzienny" name="target" type="number" min="0.01" step="any" required defaultValue={h.target} /><Field label="Jednostka" name="unit" maxLength={20} defaultValue={h.unit} /></>
function Overview({ c, reload }) {
  const ask = useAsk(), [run, busy] = useAction(), [add, setAdd] = useState(false), [edit, setEdit] = useState(null), week = Array.from({ length: 7 }, (_, i) => addDays(iso(), i - 6)), w = weighings(c), goal = weekGoal(c.workouts, c.weekly || c.planDays), table = useRef()
  // Na telefonie tabela się nie mieści: najpierw widać dzisiejszy dzień
  useEffect(() => { if (table.current) table.current.scrollLeft = 1e4 }, [c.habits.length])
  const act = (fn, ok) => run(() => fn().then(reload), ok)
  return <><dl className="kpis"><div><dt>Waga</dt><dd className="num">{w.length ? nf(w.at(-1).value) + ' kg' : '–'}</dd>{w.length > 1 && <dd className="note">{w.at(-1).value > w[0].value && '+'}{nf(w.at(-1).value - w[0].value)} kg od {dShort(w[0].date)}</dd>}</div><div><dt>Ostatni trening</dt><dd className="num">{ago(c.workouts[0]?.date)}</dd>{goal.goal > 0 && <dd className="note">{goal.done} z {goal.goal} w tym tygodniu{goal.row > 1 && `, cel ${goal.row} tyg. z rzędu`}</dd>}</div><div><dt>Następny raport</dt><dd className="num">{ago(c.nextReport)}</dd></div></dl>
    <div className="split"><div className="stack">
      {c.health && <section className="panel health"><h2><Icon n="alert" /> Zdrowie i ograniczenia</h2><p className="pre">{c.health}</p></section>}
      {c.intake ? <IntakeCard a={c.intake} /> : c.joined && c.workouts.length < 5 && <section className="panel"><h2>Ankieta startowa</h2><p className="muted">Czeka na wypełnienie. Podopieczny widzi ją na ekranie głównym.</p></section>}
      <section className="panel"><div className="between"><h2>Nawyki</h2><button className="btn small" onClick={() => setAdd(!add)}>{add ? 'Anuluj' : 'Dodaj nawyk'}</button></div>
        {add && <form className="form inline" onSubmit={async (e) => { const b = formData(e); if (await act(() => post(`/clients/${c.id}/habits`, b), 'Dodano nawyk')) setAdd(false) }}><HabitFields /><button className="btn primary" disabled={busy}>Dodaj</button></form>}
        {c.habits.length || c.meals.length ? <div className="scroll" ref={table}><table className="habits"><thead><tr><th>Nawyk</th>{week.map((d) => <th key={d} className="r">{dShort(d)}</th>)}<th><span className="sr">Zmiany</span></th></tr></thead><tbody>{c.meals.length > 0 && <tr><td><b>Posiłki z diety</b><small>zjedzone</small></td>{week.map((d) => { const r = c.meals.find((x) => x.date === d); return <td key={d} className={'r' + (r?.done.length === r?.total && r ? ' hit' : '')}>{r ? <>{r.done.length === r.total && <Icon n="check" size={13} />}{r.done.length}/{r.total}</> : '–'}</td> })}<td /></tr>}{c.habits.map((h) => <tr key={h.id}><td><b>{h.name}</b><small>cel {nf(h.target, 2)} {h.unit}</small></td>{week.map((d) => { const v = h.logs[d]; return <td key={d} className={'r' + (v >= h.target ? ' hit' : '')}>{v === undefined ? '–' : <>{v >= h.target && <Icon n="check" size={13} />}{nf(v, 2)}</>}</td> })}<td className="two"><IconBtn n="edit" label={`Popraw nawyk: ${h.name}`} onClick={() => setEdit({ habit: h })} /><IconBtn n="trash" label={`Usuń nawyk: ${h.name}`} onClick={async () => await ask(`Usunąć nawyk „${h.name}” razem z historią?`, 'Usuń nawyk') && act(() => del(`/habits/${h.id}`), 'Usunięto nawyk')} /></td></tr>)}</tbody></table></div> : !add && <Empty title="Brak nawyków">Dodaj na przykład kroki, wodę lub sen.</Empty>}</section></div>
      <section className="panel"><h2>Notatki</h2><p className="muted">Widzisz je tylko Ty.</p><form className="form" onSubmit={async (e) => { const f = e.currentTarget, b = formData(e); if (await act(() => post(`/clients/${c.id}/notes`, b))) f.reset() }}><Field textarea label="Nowa notatka" name="text" required maxLength={4000} /><div className="actions"><button className="btn" disabled={busy}>Dodaj notatkę</button></div></form>
        <ul className="rows">{c.notes.map((n) => <li key={n.id}><span><span className="pre">{n.text}</span><small>{dLong(n.created)}</small></span><IconBtn n="edit" label="Popraw notatkę" onClick={() => setEdit({ note: n })} /><IconBtn n="trash" label="Usuń notatkę" onClick={async () => await ask('Usunąć notatkę?', 'Usuń notatkę') && act(() => del(`/notes/${n.id}`))} /></li>)}</ul></section></div>
    {edit && <Modal title={edit.habit ? 'Popraw nawyk' : 'Popraw notatkę'} onClose={() => setEdit(null)}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await act(() => put(edit.habit ? `/habits/${edit.habit.id}` : `/notes/${edit.note.id}`, b), 'Zapisano zmiany')) setEdit(null) }}>
      {edit.habit ? <><HabitFields h={edit.habit} /><p className="muted">Historia zostaje. Wcześniejsze dni też policzą się według nowego celu.</p></> : <Field textarea rows={6} label="Notatka" name="text" required maxLength={4000} defaultValue={edit.note.text} />}
      <div className="actions"><button className="btn primary" disabled={busy}>Zapisz</button></div></form></Modal>}</>
}
const label = (list, v) => list.find((x) => x[0] === v)?.[1]
function IntakeCard({ a }) {
  return <section className="panel"><div className="between"><h2>Ankieta startowa</h2><span className="muted">{dLong(a.date)}</span></div>
    <dl className="answers"><div><dt>Osoba</dt><dd>{a.sex === 'k' ? 'Kobieta' : 'Mężczyzna'}, {plural(new Date().getFullYear() - a.born, 'rok', 'lata', 'lat')}, {nf(a.cm)} cm</dd></div><div><dt>Doświadczenie</dt><dd>{label(LEVELS, a.level)}</dd></div><div><dt>Miejsce</dt><dd>{label(PLACES, a.place)}</dd></div><div><dt>Dni na trening</dt><dd>{a.days} w tygodniu</dd></div><div><dt>Aktywność</dt><dd>{label(ACTIVE, a.active)}</dd></div>
      {[['goal', 'Cel'], ['health', 'Kontuzje, choroby, leki'], ['food', 'Alergie i czego nie je'], ['gear', 'Sprzęt'], ['more', 'Coś jeszcze']].map(([k, l]) => a[k] && <div key={k} className="wide"><dt>{l}</dt><dd className="pre">{a[k]}</dd></div>)}</dl></section>
}
function Docs({ kind, list, c, reload }) {
  const plan = kind === 'plany', path = plan ? '/plans' : '/diets', nav = useNavigate(), [run, busy] = useAction(), [pick, setPick] = useState(false), [start, setStart] = useState(null), [rm, setRm] = useState(null)
  const create = async () => { const r = await run(() => post(path, { name: plan ? 'Nowy plan' : 'Nowa dieta', data: blank(kind), clientId: c.id })); if (r) nav(`/${kind}/${r.id}`) }
  return <><div className="actions start"><button className="btn primary" onClick={() => setPick(true)}>Przypisz z szablonu</button><button className="btn" disabled={busy} onClick={create}>{plan ? 'Ułóż nowy plan' : 'Ułóż nową dietę'}</button></div>
    {list.length ? <section className="panel"><ul className="rows">{list.map((d) => <li key={d.id}><span><b><Link to={`/${kind}/${d.id}`}>{d.name}</Link></b><small>{d.active && d.since ? `${weekOf(d.since)}. tydzień, ` : ''}zmieniono {dLong(d.updated)}</small></span>{d.active ? <span className="tag on"><Icon n="check" size={14} /> aktywny</span> : <>{d.starts && <span className="tag"><Icon n="cal" size={14} /> od {dShort(d.starts)}</span>}<button className="btn small" aria-label={`Ustaw start: ${d.name}`} onClick={() => setStart(d)}>{d.starts ? 'Zmień' : 'Ustaw start'}</button></>}
      <IconBtn n="trash" label={`Usuń: ${d.name}`} onClick={() => setRm(d)} /></li>)}</ul></section> : <Empty title={plan ? 'Brak planu treningowego' : 'Brak diety'}>Przypisz gotowy szablon albo ułóż coś od zera.</Empty>}
    {pick && <TplPick kind={kind} clientId={c.id} reload={reload} onClose={() => setPick(false)} />}
    {start && <Start kind={kind} doc={start} reload={reload} onClose={() => setStart(null)} />}
    {rm && <Confirm title={`Usunąć: ${rm.name}?`} text={rm.active ? 'Podopieczny używa tej wersji i straci do niej dostęp. Historia zostanie.' : 'Historia podopiecznego zostanie.'} action="Usuń" onClose={() => setRm(null)} onYes={() => del(`${path}/${rm.id}`).then(reload)} />}</>
}
