import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDb, candidatesEditable, setContestPhase, CONTEST_PHASES, contestState, contestCandidates, contestMoney, contestCommission, approveContest, rejectContest, closeContest, deleteContest, setContestCommission, recordContestPayout, updateSettings, contestsOn, fcfa, PAYOUT_METHODS } from '../lib/store'
import { Empty } from '../components/ui'
import { stateLabel, fmtDate } from '../components/contest'
import { Candidates } from './Organizer'

export function Row({ admin, c }) {
  const db = useDb()
  const [open, setOpen] = useState(false)
  const [cands, setCands] = useState(false)
  const [err, setErr] = useState('')
  const [pct, setPct] = useState(db.contestPrivate[c.id]?.commissionPct ?? '')
  const [pay, setPay] = useState({ amount: '', method: 'momo', note: '' })
  const st = contestState(c)
  const m = contestMoney(db, c.id)
  const priv = db.contestPrivate[c.id] || {}
  const owner = (db.members || db.users || []).find((x) => x.id === c.ownerId) || (db.users || []).find((x) => x.id === c.ownerId)
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  return (
    <li className="track simple col">
      <div className="row wrap" style={{ margin: 0 }}>
        <div className="tmeta grow"><b>{c.title}</b><span>{stateLabel(c, st)} · {contestCandidates(db, c.id).length} candidats · {m.votes} vote(s) · à verser {fcfa(m.due)}</span></div>
        <button className="btn small ghost" type="button" onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Gérer'}</button>
      </div>
      {open && (
        <div className="stack">
          <p className="muted small">Organisateur : {owner ? `${owner.name} (${owner.email})` : c.ownerId} · Prix du vote {fcfa(c.votePrice)} · Phase : {(CONTEST_PHASES.find(([k]) => k === c.phase) || [])[1]}<br />Versement : {(PAYOUT_METHODS.find(([k]) => k === priv.payoutMethod) || [])[1] || '—'} {priv.payoutNumber || '(non renseigné)'}</p>
          <Link className="small" to={`/concours/${c.id}`}>Voir la page publique</Link>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row wrap">
            {c.status === 'pending' && <button className="btn buy small" type="button" onClick={run(() => approveContest(admin, c.id))}>Valider et ouvrir</button>}
            {c.status === 'pending' && <button className="btn ghost small danger" type="button" onClick={run(async () => { const r = window.prompt('Motif du refus (visible par l’organisateur) :'); if (r != null) await rejectContest(admin, c.id, r) })}>Refuser</button>}
            {c.status === 'live' && <button className="btn ghost small danger" type="button" onClick={run(async () => { const r = window.prompt('Motif de la suspension (visible par l’organisateur) :'); if (r != null) await rejectContest(admin, c.id, r) })}>Suspendre</button>}
            {(c.status === 'live' || c.status === 'closed') && <label className="field"><span>Phase</span><select value={c.phase} onChange={(e) => run(() => setContestPhase(admin, c.id, e.target.value))()}>{CONTEST_PHASES.map(([k, lab]) => <option key={k} value={k}>{lab}</option>)}</select></label>}
            <button className="btn ghost small danger" type="button" onClick={() => window.confirm('Supprimer ce concours, ses candidats et ses votes ?') && run(() => deleteContest(admin, c.id))()}>Supprimer</button>
          </div>
          <button className="btn small ghost" type="button" aria-expanded={cands} onClick={() => setCands(!cands)}>{cands ? 'Masquer les candidats' : 'Gérer les candidats'}</button>
          {cands && <Candidates c={c} locked={!candidatesEditable(db, c)} />}
          <div className="stats">
            <div className="stat"><span>Encaissé</span><b>{fcfa(m.gross)}</b></div>
            <div className="stat"><span>Commission VibeStore</span><b>{fcfa(m.commission)}</b></div>
            <div className="stat"><span>Part organisateur</span><b>{fcfa(m.net)}</b></div>
            <div className="stat"><span>Déjà versé</span><b>{fcfa(m.paid)}</b></div>
          </div>
          <div className="row wrap">
            <label className="field grow"><span>Commission de ce concours (% ; vide = {db.settings.voteCommissionPct} %)</span><input id={'cc' + c.id} type="number" min="0" max="60" value={pct} onChange={(e) => setPct(e.target.value)} /></label>
            <button className="btn small ghost" type="button" onClick={run(() => setContestCommission(admin, c.id, pct))}>Appliquer</button>
          </div>
          <p className="muted small">La commission s’applique aux nouveaux votes ; les votes déjà payés gardent le taux de leur achat. Actuellement : {contestCommission(db, c.id)} %.</p>
          <div className="row wrap">
            <label className="field grow"><span>Montant versé (FCFA)</span><input id={'pa' + c.id} type="number" min="1" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></label>
            <label className="field grow"><span>Moyen</span><select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{PAYOUT_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="field grow2"><span>Note (référence du transfert)</span><input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></label>
            <button className="btn buy small" type="button" onClick={run(async () => { await recordContestPayout(admin, c.id, pay); setPay({ amount: '', method: 'momo', note: '' }) })}>Enregistrer le versement</button>
          </div>
          {db.contestPayouts.filter((p) => p.contestId === c.id).map((p) => <p key={p.id} className="muted small">{fmtDate(p.at)} · {fcfa(p.amount)} · {p.note}</p>)}
        </div>
      )}
    </li>
  )
}

export default function AdminContests({ admin }) {
  const db = useDb()
  const [vc, setVc] = useState(db.settings.voteCommissionPct)
  const [err, setErr] = useState('')
  const pending = db.contests.filter((c) => c.status === 'pending')
  const rest = db.contests.filter((c) => c.status !== 'pending' && c.status !== 'draft')
  return (
    <>
      <section className="panel form">
        <h2>Réglages des concours</h2>
        <p>État : <b>{contestsOn(db) ? 'ouverts' : 'fermés'}</b></p>
        <div className="row wrap">
          <button className={'btn small ' + (contestsOn(db) ? 'ghost' : 'buy')} type="button" onClick={() => updateSettings({ contestsEnabled: !contestsOn(db) }).catch((e) => setErr(e.message))}>{contestsOn(db) ? 'Fermer les concours' : 'Ouvrir les concours'}</button>
          <label className="field grow"><span>Commission sur chaque vote (%)</span><input id="vcpct" type="number" min="0" max="60" value={vc} onChange={(e) => setVc(e.target.value)} /></label>
          <button className="btn small buy" type="button" onClick={() => updateSettings({ voteCommissionPct: Number(vc) }).catch((e) => setErr(e.message))}>Enregistrer</button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
      </section>
      {pending.length > 0 && <section className="panel">
        <h2>Anciennes demandes à traiter ({pending.length})</h2>
        <ul className="tracks">{pending.map((c) => <Row key={c.id} admin={admin} c={c} />)}</ul>
      </section>}
      <section className="panel">
        <h2>Tous les concours</h2>
        {rest.length ? <ul className="tracks">{rest.map((c) => <Row key={c.id} admin={admin} c={c} />)}</ul> : <Empty>Aucun concours pour le moment.</Empty>}
      </section>
    </>
  )
}
