import { useState } from 'react'
import { useDb, processWithdrawal, updateSettings, fcfa, PAYOUT_METHODS, WITHDRAW_STATUS } from '../lib/store'
import { Empty } from '../components/ui'
import { fmtDate } from '../components/contest'

function Row({ admin, w }) {
  const db = useDb()
  const [err, setErr] = useState('')
  const owner = (db.members || db.users || []).find((x) => x.id === w.ownerId)
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  const mname = (PAYOUT_METHODS.find(([k]) => k === w.method) || [])[1] || w.method
  return (
    <li className="track simple col">
      <div className="tmeta"><b>{fcfa(w.amount)} → {mname} {w.number}</b><span>{owner ? `${owner.name} (${owner.email})` : w.ownerId} · demandé le {fmtDate(w.at)}</span></div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row wrap">
        <button className="btn buy small" type="button" onClick={run(async () => { const n = window.prompt(`Après avoir envoyé ${fcfa(w.amount)} au ${w.number}, indique la référence du transfert (facultatif) :`, ''); if (n != null) await processWithdrawal(admin, w.id, true, n) })}>J’ai envoyé l’argent</button>
        <button className="btn ghost small danger" type="button" onClick={run(async () => { const r = window.prompt('Motif du refus (visible par l’organisateur) :'); if (r != null) await processWithdrawal(admin, w.id, false, r) })}>Refuser</button>
      </div>
    </li>
  )
}

export default function AdminWithdrawals({ admin }) {
  const db = useDb()
  const [hold, setHold] = useState(db.settings.payoutHoldHours)
  const [min, setMin] = useState(db.settings.minWithdrawal)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const pending = db.withdrawals.filter((w) => w.status === 'pending').sort((a, b) => a.at - b.at)
  const done = db.withdrawals.filter((w) => w.status !== 'pending')
  const owner = (id) => { const o = (db.members || db.users || []).find((x) => x.id === id); return o ? o.name : id }
  return (
    <>
      <section className="panel form">
        <h2>Règles des retraits</h2>
        <div className="row wrap">
          <label className="field grow"><span>Délai de déblocage après la fin (heures)</span><input id="hold" type="number" min="0" max="720" value={hold} onChange={(e) => setHold(e.target.value)} /></label>
          <label className="field grow"><span>Retrait minimum (FCFA)</span><input id="minw" type="number" min="100" value={min} onChange={(e) => setMin(e.target.value)} /></label>
          <button className="btn small buy" type="button" onClick={() => { setErr(''); setOk(''); updateSettings({ payoutHoldHours: Number(hold), minWithdrawal: Number(min) }).then(() => setOk('Enregistré.')).catch((e) => setErr(e.message)) }}>Enregistrer</button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}
        <p className="muted small">Les gains d’un événement ou d’un concours deviennent retirables {db.settings.payoutHoldHours} h après sa fin. Ce délai te protège d’un organisateur qui retirerait tout avant d’annuler.</p>
      </section>
      <section className="panel">
        <h2>Retraits à traiter ({pending.length})</h2>
        {pending.length ? <ul className="tracks">{pending.map((w) => <Row key={w.id} admin={admin} w={w} />)}</ul> : <Empty>Aucun retrait en attente.</Empty>}
      </section>
      <section className="panel">
        <h2>Historique</h2>
        {done.length ? <ul className="tracks">{done.slice(0, 100).map((w) => <li key={w.id} className="track simple"><div className="tmeta grow"><b>{fcfa(w.amount)} · {owner(w.ownerId)}</b><span>{WITHDRAW_STATUS[w.status]} · {w.number}{w.doneAt ? ` · ${fmtDate(w.doneAt)}` : ''}{w.note ? ` · ${w.note}` : ''}</span></div></li>)}</ul> : <Empty>Aucun retrait traité.</Empty>}
      </section>
    </>
  )
}
