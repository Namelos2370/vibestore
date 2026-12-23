import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDb, eventState, eventTypes, eventMoney, eventCommission, approveEvent, rejectEvent, closeEvent, deleteEvent, setEventCommission, recordEventPayout, updateSettings, ticketsOn, fcfa, PAYOUT_METHODS } from '../lib/store'
import { Empty } from '../components/ui'
import { evStateLabel, fmtDate, evPlace } from '../components/contest'

export function Row({ admin, e }) {
  const db = useDb()
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')
  const [pct, setPct] = useState(db.eventPrivate[e.id]?.commissionPct ?? '')
  const [pay, setPay] = useState({ amount: '', method: 'momo', note: '' })
  const m = eventMoney(db, e.id)
  const priv = db.eventPrivate[e.id] || {}
  const owner = (db.members || db.users || []).find((x) => x.id === e.ownerId)
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  return (
    <li className="track simple col">
      <div className="row wrap" style={{ margin: 0 }}>
        <div className="tmeta grow"><b>{e.title}</b><span>{evStateLabel(eventState(e))} · {eventTypes(db, e.id).length} type(s) de billets · {m.sold} vendu(s) · à verser {fcfa(m.due)}</span></div>
        <button className="btn small ghost" type="button" onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Gérer'}</button>
      </div>
      {open && (
        <div className="stack">
          <p className="muted small">Organisateur : {owner ? `${owner.name} (${owner.email})` : e.ownerId} · {fmtDate(e.start)} → {fmtDate(e.end)} · {evPlace(e)}<br />Billets : {eventTypes(db, e.id).map((t) => `${t.name} ${fcfa(t.price)} x ${t.quantity}`).join(' · ') || '—'}<br />Versement : {(PAYOUT_METHODS.find(([k]) => k === priv.payoutMethod) || [])[1] || '—'} {priv.payoutNumber || '(non renseigné)'}</p>
          <Link className="small" to={`/billets/${e.id}`}>Voir la page publique</Link>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row wrap">
            {e.status === 'pending' && <button className="btn buy small" type="button" onClick={run(() => approveEvent(admin, e.id))}>Valider et ouvrir la vente</button>}
            {e.status === 'pending' && <button className="btn ghost small danger" type="button" onClick={run(async () => { const r = window.prompt('Motif du refus (visible par l’organisateur) :'); if (r != null) await rejectEvent(admin, e.id, r) })}>Refuser</button>}
            {e.status === 'live' && <button className="btn ghost small danger" type="button" onClick={run(async () => { const r = window.prompt('Motif de la suspension (visible par l’organisateur) :'); if (r != null) await rejectEvent(admin, e.id, r) })}>Suspendre</button>}
            {e.status === 'live' && <button className="btn ghost small" type="button" onClick={run(() => window.confirm('Arrêter la vente maintenant ?') && closeEvent(admin, e.id))}>Clôturer</button>}
            {e.status === 'closed' && <button className="btn ghost small" type="button" onClick={run(() => approveEvent(admin, e.id))}>Rouvrir</button>}
            <button className="btn ghost small danger" type="button" onClick={() => window.confirm('Supprimer cet événement, ses billets et ses ventes ?') && run(() => deleteEvent(admin, e.id))()}>Supprimer</button>
          </div>
          <div className="stats">
            <div className="stat"><span>Encaissé</span><b>{fcfa(m.gross)}</b></div>
            <div className="stat"><span>Commission VibeStore</span><b>{fcfa(m.commission)}</b></div>
            <div className="stat"><span>Part organisateur</span><b>{fcfa(m.net)}</b></div>
            <div className="stat"><span>Déjà versé</span><b>{fcfa(m.paid)}</b></div>
            <div className="stat"><span>Entrés</span><b>{m.entered} / {m.sold}</b></div>
          </div>
          <div className="row wrap">
            <label className="field grow"><span>Commission de cet événement (% ; vide = {db.settings.ticketCommissionPct} %)</span><input id={'ec' + e.id} type="number" min="0" max="60" value={pct} onChange={(x) => setPct(x.target.value)} /></label>
            <button className="btn small ghost" type="button" onClick={run(() => setEventCommission(admin, e.id, pct))}>Appliquer</button>
          </div>
          <p className="muted small">La commission s’applique aux nouveaux billets ; les billets déjà vendus gardent le taux de leur achat. Actuellement : {eventCommission(db, e.id)} %.</p>
          <div className="row wrap">
            <label className="field grow"><span>Montant versé (FCFA)</span><input id={'ep' + e.id} type="number" min="1" value={pay.amount} onChange={(x) => setPay({ ...pay, amount: x.target.value })} /></label>
            <label className="field grow"><span>Moyen</span><select value={pay.method} onChange={(x) => setPay({ ...pay, method: x.target.value })}>{PAYOUT_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="field grow2"><span>Note (référence du transfert)</span><input value={pay.note} onChange={(x) => setPay({ ...pay, note: x.target.value })} /></label>
            <button className="btn buy small" type="button" onClick={run(async () => { await recordEventPayout(admin, e.id, pay); setPay({ amount: '', method: 'momo', note: '' }) })}>Enregistrer le versement</button>
          </div>
          {db.eventPayouts.filter((p) => p.eventId === e.id).map((p) => <p key={p.id} className="muted small">{fmtDate(p.at)} · {fcfa(p.amount)} · {p.note}</p>)}
        </div>
      )}
    </li>
  )
}

export default function AdminEvents({ admin }) {
  const db = useDb()
  const [vc, setVc] = useState(db.settings.ticketCommissionPct)
  const [err, setErr] = useState('')
  const pending = db.events.filter((e) => e.status === 'pending')
  const rest = db.events.filter((e) => e.status !== 'pending' && e.status !== 'draft')
  return (
    <>
      <section className="panel form">
        <h2>Réglages de la billetterie</h2>
        <p>État : <b>{ticketsOn(db) ? 'ouverte' : 'fermée'}</b></p>
        <div className="row wrap">
          <button className={'btn small ' + (ticketsOn(db) ? 'ghost' : 'buy')} type="button" onClick={() => updateSettings({ ticketsEnabled: !ticketsOn(db) }).catch((x) => setErr(x.message))}>{ticketsOn(db) ? 'Fermer la billetterie' : 'Ouvrir la billetterie'}</button>
          <label className="field grow"><span>Commission sur chaque billet (%)</span><input id="tcpct" type="number" min="0" max="60" value={vc} onChange={(x) => setVc(x.target.value)} /></label>
          <button className="btn small buy" type="button" onClick={() => updateSettings({ ticketCommissionPct: Number(vc) }).catch((x) => setErr(x.message))}>Enregistrer</button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
      </section>
      {pending.length > 0 && <section className="panel">
        <h2>Anciennes demandes à traiter ({pending.length})</h2>
        <ul className="tracks">{pending.map((e) => <Row key={e.id} admin={admin} e={e} />)}</ul>
      </section>}
      <section className="panel">
        <h2>Tous les événements</h2>
        {rest.length ? <ul className="tracks">{rest.map((e) => <Row key={e.id} admin={admin} e={e} />)}</ul> : <Empty>Aucun événement pour le moment.</Empty>}
      </section>
    </>
  )
}
