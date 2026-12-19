import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, walletOf, myWithdrawals, myEvents, eventMoney, contestMoney, requestWithdrawal, cancelWithdrawal, fcfa, PAYOUT_METHODS, WITHDRAW_STATUS } from '../lib/store'
import { Empty } from '../components/ui'
import { fmtDate } from '../components/contest'

export default function Wallet() {
  usePageMeta({ title: 'Mon portefeuille', description: 'Ton solde, tes ventes et tes retraits.', noindex: true })
  const db = useDb()
  const user = useUser()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('momo')
  const [number, setNumber] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)
  if (!user) return <><h1 className="h1">Mon portefeuille</h1><p>Connecte-toi pour voir ton portefeuille.</p><Link className="btn buy" to="/compte">Connexion / Inscription</Link></>
  const w = walletOf(db, user)
  const list = myWithdrawals(db, user)
  const min = db.settings.minWithdrawal || 500
  const hold = db.settings.payoutHoldHours ?? 48
  const evs = myEvents(db, user).filter((e) => e.status === 'live' || e.status === 'closed')
  const cos = db.contests.filter((c) => c.ownerId === user.id && (c.status === 'live' || c.status === 'closed'))
  const lines = [
    ...evs.map((e) => ({ id: 'e' + e.id, title: e.title, kind: 'Billets', net: eventMoney(db, e.id).net, unlock: e.end + hold * 36e5 })),
    ...cos.map((c) => ({ id: 'c' + c.id, title: c.title, kind: 'Votes', net: contestMoney(db, c.id).net, unlock: c.end + hold * 36e5 })),
  ].filter((l) => l.net > 0)
  async function submit(x) {
    x.preventDefault(); setErr(''); setOk(''); setBusy(true)
    try { await requestWithdrawal(user, amount, method, number); setOk('Demande envoyée. Elle sera traitée sous 24 à 48 h.'); setAmount('') } catch (y) { setErr(y.message) } finally { setBusy(false) }
  }
  return (
    <>
      <h1 className="h1">Mon portefeuille</h1>
      <div className="stats">
        <div className="stat"><span>Disponible</span><b>{fcfa(w.available)}</b></div>
        <div className="stat"><span>Retraits en cours</span><b>{fcfa(w.pending)}</b></div>
        <div className="stat"><span>Déjà retiré</span><b>{fcfa(w.paid)}</b></div>
        <div className="stat"><span>Total gagné</span><b>{fcfa(w.earned)}</b></div>
      </div>
      <p className="muted small">Ton solde est la part qui te revient (ventes de billets et votes payés, commission VibeStore déjà retirée). Chaque gain est disponible {hold} h après la fin de l’événement ou du concours.{w.nextUnlock ? ` Prochain déblocage : ${fmtDate(w.nextUnlock)}.` : ''}</p>

      <form className="panel form" onSubmit={submit} noValidate>
        <h2>Retirer mon argent</h2>
        <label className="field"><span>Montant (minimum {fcfa(min)})</span><input id="wamount" type="number" inputMode="numeric" min={min} value={amount} onChange={(x) => setAmount(x.target.value)} />
          {w.available >= min && <button type="button" className="linkbtn" onClick={() => setAmount(String(w.available))}>Tout retirer ({fcfa(w.available)})</button>}</label>
        <div className="row wrap">
          <label className="field grow"><span>Moyen</span><select id="wmethod" value={method} onChange={(x) => setMethod(x.target.value)}>{PAYOUT_METHODS.filter(([k]) => k === 'momo' || k === 'om').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="field grow2"><span>Numéro qui reçoit</span><input id="wnumber" inputMode="tel" value={number} onChange={(x) => setNumber(x.target.value)} placeholder="6 70 00 00 00" /></label>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}
        <button className="btn buy" type="submit" disabled={busy || w.available < min}>{w.available < min ? 'Solde insuffisant pour un retrait' : 'Demander le retrait'}</button>
        <p className="muted small">Les retraits sont traités sous 24 à 48 h. Vérifie bien le numéro : un envoi vers un mauvais numéro ne peut pas être annulé.</p>
      </form>

      <section className="panel">
        <h2>Mes retraits</h2>
        {list.length === 0 ? <Empty>Aucun retrait pour le moment.</Empty> : (
          <ul className="tracks">{list.map((x) => (
            <li key={x.id} className="track simple">
              <div className="tmeta grow"><b>{fcfa(x.amount)}</b><span>{(PAYOUT_METHODS.find(([k]) => k === x.method) || [])[1] || x.method} · {x.number} · {fmtDate(x.at)}</span><span className={'cstate ' + (x.status === 'paid' ? 'live' : x.status === 'pending' ? 'pending' : 'rejected')}>{WITHDRAW_STATUS[x.status]}</span>{x.note && <span className="muted small">{x.note}</span>}</div>
              {x.status === 'pending' && <button className="btn small ghost" type="button" onClick={() => cancelWithdrawal(user, x.id).catch((y) => setErr(y.message))}>Annuler</button>}
            </li>
          ))}</ul>
        )}
      </section>

      <section className="panel">
        <h2>D’où vient mon argent</h2>
        {lines.length === 0 ? <Empty>Rien pour le moment. Tes gains apparaissent dès les premiers billets ou votes payés.</Empty> : (
          <ul className="tracks">{lines.map((l) => (
            <li key={l.id} className="track simple"><div className="tmeta grow"><b>{l.title}</b><span>{l.kind} · {l.unlock <= Date.now() ? 'disponible' : `disponible le ${fmtDate(l.unlock)}`}</span></div><b>{fcfa(l.net)}</b></li>
          ))}</ul>
        )}
      </section>
    </>
  )
}
