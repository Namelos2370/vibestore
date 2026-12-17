import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, ticketsOn, eventState, eventTypes, typeLeft, ticketsOpen, livePayments, buyTickets, payTickets, MAX_TICKETS_PER_ORDER, fcfa } from '../lib/store'
import { Empty } from '../components/ui'
import { Pic, evStateLabel, fmtDay, fmtDate } from '../components/contest'

function BuyPanel({ e, t, onClose }) {
  const db = useDb()
  const user = useUser()
  const methods = db.settings.paymentMethods.filter((m) => m.enabled)
  const left = typeLeft(db, t)
  const [qty, setQty] = useState(1)
  const [method, setMethod] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [done, setDone] = useState(false)
  const chosen = method || methods[0]?.id || ''
  const needsPhone = chosen === 'momo' || chosen === 'om'
  const n = Math.max(0, Math.round(Number(qty)) || 0)
  const max = Math.min(MAX_TICKETS_PER_ORDER, left)
  async function pay() {
    setErr('')
    if (!(n >= 1 && n <= max)) { setErr(max <= 1 ? 'Il ne reste qu’un billet de ce type : choisis 1.' : `Choisis entre 1 et ${max} billets.`); return }
    if (livePayments(db) && needsPhone && !/^(\+?237)?\s?6\d{8}$/.test(phone.replace(/\s/g, ''))) { setErr('Entre un numéro camerounais valide, par exemple 6 70 00 00 00.'); return }
    setBusy(true)
    try {
      if (livePayments(db)) { setInfo('Valide le paiement sur ton téléphone (message ou code USSD de l’opérateur)…'); await payTickets(user, t.id, n, chosen, phone) }
      else { await new Promise((r) => setTimeout(r, 1000)); await buyTickets(user, t.id, n, chosen) }
      setDone(true); setInfo('')
    } catch (x) { setErr(x.message); setInfo('') } finally { setBusy(false) }
  }
  if (done) return (
    <section className="panel votepanel">
      <p className="ok" role="status">Merci ! {n} billet{n > 1 ? 's' : ''} « {t.name} » acheté{n > 1 ? 's' : ''}. Ton QR code est prêt.</p>
      <Link className="btn buy" to="/mes-billets">Voir mes billets</Link>
    </section>
  )
  return (
    <section className="panel votepanel" aria-label={`Acheter ${t.name}`}>
      <h2>{t.name} · {fcfa(t.price)}</h2>
      {!user ? <><p className="muted">Connecte-toi pour acheter : tes billets (avec leur QR code) sont rangés dans ton compte.</p><Link className="btn buy" to="/compte">Connexion / Inscription</Link></> : (
        <>
          <label className="field"><span>Nombre de billets (max {max})</span><input id="tqty" type="number" inputMode="numeric" min="1" max={max} value={qty} onChange={(x) => setQty(x.target.value)} /></label>
          <div className="total"><span>Total à payer</span><b>{fcfa(n * t.price)}</b></div>
          <div className="radios" role="radiogroup" aria-label="Moyen de paiement">
            {methods.map((m) => <label key={m.id} className={'radio' + (chosen === m.id ? ' on' : '')}><input type="radio" name="tpay" checked={chosen === m.id} onChange={() => setMethod(m.id)} />{m.label}</label>)}
          </div>
          {livePayments(db) && needsPhone && <label className="field"><span>Numéro Mobile Money</span><input id="tphone" inputMode="tel" value={phone} onChange={(x) => setPhone(x.target.value)} placeholder="6 70 00 00 00" /></label>}
          {err && <p className="err" role="alert">{err}</p>}
          {info && <p className="ok" role="status">{info}</p>}
          <button className="btn buy wide" type="button" disabled={busy || !methods.length || !n} onClick={pay}>{busy ? 'Validation en cours…' : `Payer ${fcfa(n * t.price)}`}</button>
          <p className="muted small">{livePayments(db) ? 'Paiement sécurisé par Mobile Money. Les billets ne sont ni remboursables ni échangeables par VibeStore. En cas d’annulation, seul l’organisateur peut rembourser.' : 'Démonstration : le paiement est simulé, rien n’est débité.'}</p>
        </>
      )}
      <button className="btn ghost small" type="button" onClick={onClose}>Fermer</button>
    </section>
  )
}

export default function EventPage() {
  const { id } = useParams()
  const db = useDb()
  const e = db.events.find((x) => x.id === id)
  usePageMeta({ title: e ? e.title : 'Événement', description: e ? (e.description || `Billets pour ${e.title}.`).slice(0, 150) : 'Événement', noindex: !e })
  const [pick, setPick] = useState(null)
  const [copied, setCopied] = useState(false)
  if (!ticketsOn(db)) return <Empty>La billetterie ouvre bientôt.</Empty>
  if (!e) return <Empty>Événement introuvable. <Link to="/billets">Voir les événements</Link></Empty>
  const st = eventState(e)
  const types = eventTypes(db, e.id)
  const open = ticketsOpen(e)
  const t = types.find((x) => x.id === pick)
  const url = typeof location !== 'undefined' ? `${location.origin}/billets/${e.id}` : ''
  async function share() {
    try { if (navigator.share) await navigator.share({ title: e.title, url }); else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } } catch { /* annulé */ }
  }
  return (
    <>
      <Link to="/billets" className="muted small">← Tous les événements</Link>
      <Pic path={e.coverPath} name={e.title} className="cbanner" />
      <span className={'cstate ' + st}>{evStateLabel(st)}</span>
      <h1 className="h1">{e.title}</h1>
      {e.status !== 'live' && e.status !== 'closed' && <p className="err">Cet événement n’est pas public : {evStateLabel(e.status).toLowerCase()}.</p>}
      <p className="muted">{fmtDay(e.start)}{e.end > e.start ? ` · fin prévue ${fmtDate(e.end)}` : ''}<br />{e.venue}{e.city ? `, ${e.city}` : ''}</p>
      {e.description && <p className="pre">{e.description}</p>}
      <div className="row wrap"><button className="btn ghost small" type="button" onClick={share}>{copied ? 'Lien copié' : 'Partager cet événement'}</button></div>

      {t && open && <BuyPanel key={t.id} e={e} t={t} onClose={() => setPick(null)} />}

      <h2>Billets</h2>
      {types.length === 0 ? <Empty>Aucun billet disponible.</Empty> : (
        <ul className="clist">
          {types.map((x) => {
            const left = typeLeft(db, x)
            return (
              <li key={x.id} className="citem">
                <div className="cinfo"><b>{x.name}</b><span className="muted small">{left > 0 ? (left <= 10 ? `Plus que ${left} billet(s)` : 'Disponible') : 'Épuisé'}</span></div>
                <b>{fcfa(x.price)}</b>
                <button className="btn buy small" type="button" disabled={!open || left <= 0} onClick={() => setPick(x.id)}>{left <= 0 ? 'Épuisé' : 'Acheter'}</button>
              </li>
            )
          })}
        </ul>
      )}
      {!open && <p className="muted small">La vente de billets est terminée pour cet événement.</p>}
    </>
  )
}
