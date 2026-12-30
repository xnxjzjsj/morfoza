import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, daysFrom, del, dShort, iso, nf, plural, post, put, useApi } from './lib.js'
import { SaveCtx } from './offline.js'
import { Confirm, Empty, Field, formData, Head, Icon, IconBtn, Load, Modal, useAction, useAsk, useToast } from './ui.jsx'

const much = (c, n) => c.kind === 'workouts' ? plural(n, 'trening', 'treningi', 'treningów') : `${nf(n)} ${c.unit}`
const when = (c) => { const t = iso(), left = -daysFrom(c.end); return c.start > t ? `Start ${dShort(c.start)}` : c.end < t ? `Zakończone ${dShort(c.end)}` : left ? `Jeszcze ${plural(left, 'dzień', 'dni', 'dni')}` : 'Ostatni dzień' }
// Remis to to samo miejsce
const placed = (rows) => [...rows].sort((a, b) => b.value - a.value || a.nick.localeCompare(b.nick, 'pl')).map((r) => ({ ...r, at: 1 + rows.filter((x) => x.value > r.value).length }))
const mine = (c) => placed(c.rows).find((r) => r.me)
const running = (c) => c.start <= iso() && c.end >= iso()

function Board({ c, link }) {
  const rows = placed(c.rows), top = Math.max(...rows.map((r) => r.value), 0), sum = rows.reduce((s, r) => s + r.value, 0)
  return <>{c.goal > 0 && <div className="cgoal"><span>Wspólny cel</span><b className="num">{nf(sum)} / {much(c, c.goal)}</b><i style={{ '--v': Math.min(1, sum / c.goal) }} /></div>}
    {rows.length ? <ol className="cboard">{rows.map((r, i) => <li key={i} className={r.me ? 'me' : ''}><b className="num">{r.at}.</b><span><b>{link && r.id ? <Link to={`/podopieczni/${r.id}`}>{r.name}</Link> : r.nick}{r.me && ' (Ty)'}</b>{link && r.nick !== r.name && <small>podpis: {r.nick}</small>}<i style={{ '--v': top ? r.value / top : 0 }} /></span><span className="num">{much(c, r.value)}</span></li>)}</ol> : <p className="muted">Nikt jeszcze nie dołączył.</p>}</>
}
export function ChallengeStrips({ list = [], all }) {
  const show = list.filter((c) => c.end >= iso() && (all || (c.joined && running(c))))
  return show.map((c) => { const me = c.joined && mine(c); return <Link key={c.id} className="notice plain" to="/wyzwania"><Icon n="cup" /><span><b>{c.name}</b><small>{!c.joined ? `Nowe wyzwanie. ${when(c)}` : !running(c) ? when(c) : `${me.at}. miejsce z ${c.rows.length}, ${much(c, me.value)}`}</small></span><Icon n="right" /></Link> })
}
export function Challenges({ d, user, reload }) {
  const [join, setJoin] = useState(null), ask = useAsk(), [run, busy] = useAction(), list = d.challenges || []
  const leave = async (c) => { if (await ask('Wyjść z wyzwania? Twój wynik zniknie z tabeli.', 'Wyjdź')) run(() => put(`/my/challenges/${c.id}`, { on: false }).then(reload), 'Nie bierzesz już udziału') }
  return <><Head title="Wyzwania" />{!list.length ? <Empty title="Nie ma teraz wyzwań">Gdy trener jakieś ogłosi, dołączysz tutaj.</Empty> : <div className="stack tight">{list.map((c) => <section className="panel" key={c.id}><div className="between"><h2>{c.name}</h2><span className="tag">{when(c)}</span></div>{c.about && <p className="pre">{c.about}</p>}
    {c.joined ? <><Board c={c} />{c.kind === 'own' && c.start <= iso() && <Entry c={c} />}<div className="actions"><button className="btn small" disabled={busy} onClick={() => leave(c)}>Wyjdź z wyzwania</button></div></>
      : <><p className="muted">{c.kind === 'workouts' ? 'Liczą się dni z zapisanym treningiem.' : `Codziennie wpisujesz: ${c.unit}.`} {c.count > 0 ? `Biorą udział: ${c.count}.` : 'Możesz dołączyć jako pierwsza osoba.'}</p>{c.end >= iso() && <div className="actions start"><button className="btn primary" onClick={() => setJoin(c)}>Dołącz</button></div>}</>}</section>)}</div>}
    {join && <Modal title={join.name} onClose={() => setJoin(null)}><form className="form" onSubmit={async (e) => { const b = formData(e); if (await run(() => put(`/my/challenges/${join.id}`, { on: true, ...b }).then(reload), 'Bierzesz udział')) setJoin(null) }}><Field label="Twój podpis w tabeli" name="nick" defaultValue={user.name.split(' ')[0]} required maxLength={30} hint="Może to być pseudonim." /><p className="muted">Uczestnicy zobaczą tylko ten podpis i wynik w wyzwaniu. Nie zobaczą Twojego profilu, wagi ani raportów. Możesz wyjść w każdej chwili.</p><div className="actions"><button className="btn primary" disabled={busy}>Dołącz</button></div></form></Modal>}</>
}
// Wpis za jeden z ostatnich dni; działa też bez zasięgu
function Entry({ c }) {
  const send = useContext(SaveCtx), toast = useToast(), last = c.end < iso() ? c.end : iso(), days = Array.from({ length: 7 }, (_, i) => addDays(last, -i)).filter((x) => x >= c.start && x >= addDays(iso(), -6)), [at, setAt] = useState(last)
  return days.length > 0 && <form className="centry" key={at} onSubmit={(e) => { const b = formData(e); document.activeElement?.blur(); send(`/my/challenges/${c.id}/log`, { date: at, value: Number(b.value) || 0 }); toast('Zapisano') }}><Field label="Dzień" value={at} onChange={(e) => setAt(e.target.value)} options={days.map((x) => [x, x === iso() ? 'Dzisiaj' : x === addDays(iso(), -1) ? 'Wczoraj' : dShort(x)])} /><Field label={c.unit} name="value" type="number" min="0" max="1000000" step="any" inputMode="decimal" defaultValue={c.logs[at] || ''} required /><button className="btn primary">Zapisz</button></form>
}

export function TrainerChallenges() {
  const q = useApi('/challenges'), people = useApi('/clients'), [edit, setEdit] = useState(null), [rm, setRm] = useState(null), [kind, setKind] = useState('workouts'), [run, busy] = useAction(), open = (c) => { setKind(c.kind || 'workouts'); setEdit(c) }
  const tags = [...new Set((people.data || []).filter((c) => !c.archived).map((c) => c.tag).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pl'))
  const save = async (e) => { const { tell, ...b } = formData(e); if (await run(async () => { const { id = edit.id } = await (edit.id ? put(`/challenges/${edit.id}`, b) : post('/challenges', b)); setEdit((x) => x && { ...x, id }); if (tell) await post(`/challenges/${id}/tell`); await q.reload() }, edit.id ? 'Zapisano zmiany' : 'Wyzwanie ogłoszone')) setEdit(null) }
  return <><Head title="Wyzwania" about="Wspólna motywacja: dołączają tylko chętni"><button className="btn primary" onClick={() => open({})}><Icon n="plus" /> Nowe wyzwanie</button></Head>
    <Load q={q}>{(list) => list.length ? <div className="stack tight">{list.map((c) => <section className="panel" key={c.id}><div className="between"><h2>{c.name}</h2><span className="tag">{when(c)}</span></div><p className="muted">{dShort(c.start)} – {dShort(c.end)}{c.tag && `, grupa ${c.tag}`}{c.kind === 'workouts' ? ', liczą się treningi' : `, licznik: ${c.unit}`}</p>{c.about && <p className="pre">{c.about}</p>}<Board c={c} link /><div className="actions"><IconBtn n="edit" label={`Edytuj: ${c.name}`} onClick={() => open(c)} /><IconBtn n="trash" label={`Usuń: ${c.name}`} onClick={() => setRm(c)} /></div></section>)}</div>
      : <Empty title="Nie masz jeszcze wyzwań">Na przykład: najwięcej treningów w miesiącu albo wspólny milion kroków.</Empty>}</Load>
    {edit && <Modal title={edit.id ? 'Edytuj wyzwanie' : 'Nowe wyzwanie'} onClose={() => setEdit(null)}><form className="form" onSubmit={save}><Field label="Nazwa" name="name" defaultValue={edit.name} required maxLength={80} placeholder="Na przykład: Aktywny styczeń" />
      {edit.rows?.length ? <input type="hidden" name="kind" value={edit.kind} /> : <Field label="Co się liczy" name="kind" value={kind} onChange={(e) => setKind(e.target.value)} options={[['workouts', 'Dni z zapisanym treningiem'], ['own', 'Własny licznik, np. kroki']]} />}
      {kind === 'own' && <Field label="Co wpisują" name="unit" defaultValue={edit.unit} required maxLength={20} placeholder="kroków" />}
      <div className="grid2"><Field label="Od" name="start" type="date" defaultValue={edit.start || iso()} required /><Field label="Do" name="end" type="date" defaultValue={edit.end || addDays(iso(), 27)} required /></div>
      <Field label="Wspólny cel" suffix="opcjonalnie" name="goal" type="number" min="1" max="1000000000" inputMode="numeric" defaultValue={edit.goal || ''} hint="Suma wyników wszystkich osób." />{tags.length > 0 && <Field label="Dla kogo" name="tag" defaultValue={edit.tag || ''} options={[['', 'Wszyscy podopieczni'], ...tags.map((x) => [x, `Grupa: ${x}`])]} />}
      <Field textarea label="Opis" suffix="opcjonalnie" name="about" defaultValue={edit.about} maxLength={1000} /><label className="check"><input type="checkbox" name="tell" defaultChecked={!edit.id} /><span>Powiadom podopiecznych<small>Dostaną je osoby, które mają włączone powiadomienia.</small></span></label><div className="actions"><button className="btn primary" disabled={busy}>{edit.id ? 'Zapisz' : 'Ogłoś'}</button></div></form></Modal>}
    {rm && <Confirm title={`Usunąć: ${rm.name}?`} text="Tabela i wpisy uczestników znikną. Zapisane treningi zostaną." action="Usuń wyzwanie" onClose={() => setRm(null)} onYes={() => del(`/challenges/${rm.id}`).then(q.reload)} />}</>
}
