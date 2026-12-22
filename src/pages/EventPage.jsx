import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Mascot from '../components/Mascot'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, ticketsOn, eventState, eventTypes, typeLeft, ticketsOpen, livePayments, buyTickets, payTickets, claimFreeTickets, freeTaken, MAX_FREE_PER_PERSON, MAX_TICKETS_PER_ORDER, fcfa } from '../lib/store'
import { Empty } from '../components/ui'
import { Pic, evStateLabel, fmtDay, fmtDate, evPlace } from '../components/contest'

const n2 = (v) => new Intl.NumberFormat('fr-FR').format(v)

/** Compte à rebours jusqu'à l'événement. */
function Countdown({ at }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  const ms = at - now
  if (ms <= 0) return <span className="evcount live">En cours</span>
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4)
  return <span className="evcount">{d > 0 ? `Dans ${d} j ${h} h` : h > 0 ? `Dans ${h} h ${m} min` : `Dans ${m} min`}</span>
}

/** Fenêtre de paiement qui monte du bas de l'écran ; le billet apparaît dès que c'est payé. */
function PaySheet({ e, t, n, onClose }) {
  const db = useDb()
  const user = useUser()
  const methods = db.settings.paymentMethods.filter((m) => m.enabled)
  const [method, setMethod] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [done, setDone] = useState(false)
  const free = t.price === 0
  const chosen = method || methods[0]?.id || ''
  const needsPhone = chosen === 'momo' || chosen === 'om'
  async function pay() {
    setErr('')
    if (!free && livePayments(db) && needsPhone && !/^(\+?237)?\s?6\d{8}$/.test(phone.replace(/\s/g, ''))) { setErr('Entre un numéro camerounais valide, par exemple 6 70 00 00 00.'); return }
    setBusy(true)
    try {
      if (free) await claimFreeTickets(user, t.id, n)
      else if (livePayments(db)) { setInfo('Valide le paiement sur ton téléphone (message ou code USSD de l’opérateur)…'); await payTickets(user, t.id, n, chosen, phone) }
      else { await new Promise((r) => setTimeout(r, 1000)); await buyTickets(user, t.id, n, chosen) }
      setDone(true); setInfo('')
    } catch (x) { setErr(x.message); setInfo('') } finally { setBusy(false) }
  }
  return (
    <div className="sheetback" role="presentation" onClick={(ev) => { if (ev.target === ev.currentTarget && !busy) onClose() }}>
      <section className="paysheet" role="dialog" aria-modal="true" aria-label={`Acheter ${t.name}`}>
        {done ? (
          <div className="tkdone">
            <Mascot variant="max-thumb-top" mood="cheer" size={108} fade className="m-enter" />
            <div className="tkcheck" aria-hidden="true"><svg viewBox="0 0 52 52" width="64" height="64"><circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M15 27l8 8 15-17" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
            <h2>{free ? 'C’est réservé !' : 'C’est payé !'}</h2>
            <p className="ok" role="status">{n} billet{n > 1 ? 's' : ''} « {t.name} » pour {e.title}. Ton QR code est prêt.</p>
            <Link className="btn buy wide" to="/mes-billets">Voir mes billets</Link>
            <button className="btn ghost small" type="button" onClick={onClose}>Fermer</button>
          </div>
        ) : (
          <>
            <header className="sheethead"><h2>{free ? 'Réservation' : 'Paiement'}</h2><button className="btn ghost small" type="button" onClick={onClose} disabled={busy}>Fermer</button></header>
            <div className="tkrecap"><div><b>{n} × {t.name}</b><span className="muted small">{e.title}</span></div><b>{free ? 'Gratuit' : fcfa(n * t.price)}</b></div>
            {!free && <div className="radios" role="radiogroup" aria-label="Moyen de paiement">
              {methods.map((m) => <label key={m.id} className={'radio' + (chosen === m.id ? ' on' : '')}><input type="radio" name="tpay" checked={chosen === m.id} onChange={() => setMethod(m.id)} />{m.label}</label>)}
            </div>}
            {!free && livePayments(db) && needsPhone && <label className="field"><span>Numéro Mobile Money</span><input id="tphone" inputMode="tel" value={phone} onChange={(x) => setPhone(x.target.value)} placeholder="6 70 00 00 00" /></label>}
            {err && <p className="err" role="alert">{err}</p>}
            {info && <p className="ok" role="status">{info}</p>}
            <button className="btn buy wide" type="button" disabled={busy || (!free && !methods.length)} onClick={pay}>{busy ? 'Validation en cours…' : free ? 'Réserver gratuitement' : `Payer ${fcfa(n * t.price)}`}</button>
            {!free && !livePayments(db) && <p className="muted small">Démonstration : le paiement est simulé, rien n’est débité.</p>}
          </>
        )}
      </section>
    </div>
  )
}

export default function EventPage() {
  const { id } = useParams()
  const db = useDb()
  const e = db.events.find((x) => x.id === id)
  usePageMeta({ title: e ? e.title : 'Événement', description: e ? (e.description || `Billets pour ${e.title}.`).slice(0, 150) : 'Événement', noindex: !e })
  const [pick, setPick] = useState(null)
  const [qty, setQty] = useState(1)
  const [paying, setPaying] = useState(false)
  const user = useUser()
  const barRef = useRef(null)
  const [copied, setCopied] = useState(false)
  if (!ticketsOn(db)) return <Empty>La billetterie ouvre bientôt.</Empty>
  if (!e) return <Empty>Événement introuvable. <Link to="/billets">Voir les événements</Link></Empty>
  const st = eventState(e)
  const types = eventTypes(db, e.id)
  const open = ticketsOpen(e)
  const auto = types.length === 1 && open ? types[0].id : null
  const t = types.find((x) => x.id === (pick || auto))
  const choose = (id) => { setPick(id); setQty(1) }
  const left = t ? typeLeft(db, t) : 0
  const max = t ? Math.min(t.price === 0 ? Math.max(0, MAX_FREE_PER_PERSON - freeTaken(db, user, t.id)) : MAX_TICKETS_PER_ORDER, left) : 1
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
      <p className="muted">{open && <Countdown at={e.start} />} {fmtDay(e.start)}{e.end > e.start ? ` · fin prévue ${fmtDate(e.end)}` : ''}<br />{evPlace(e)}</p>
      {e.description && <p className="pre">{e.description}</p>}
      <div className="row wrap"><button className="btn ghost small" type="button" onClick={share}>{copied ? 'Lien copié' : 'Partager cet événement'}</button></div>

      <h2>Billets</h2>
      {types.length === 0 ? <Empty>Aucun billet disponible.</Empty> : (
        <ul className="tkgrid" role="radiogroup" aria-label="Type de billet">
          {types.map((x) => {
            const l = typeLeft(db, x)
            const sold = Math.max(0, x.quantity - l)
            const pct = x.quantity ? Math.min(100, Math.round((sold / x.quantity) * 100)) : 0
            const on = t && t.id === x.id
            return (
              <li key={x.id}>
                <button type="button" role="radio" aria-checked={on} className={'tkcard' + (on ? ' on' : '') + (l <= 0 ? ' out' : '')} disabled={!open || l <= 0} onClick={() => choose(x.id)}>
                  <span className="tkname">{x.name}</span>
                  <span className="tkprice">{x.price ? fcfa(x.price) : 'Gratuit'}</span>
                  <span className="tkbar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                  <span className={'tkleft' + (l > 0 && l <= 10 ? ' hot' : '')}>{l <= 0 ? 'Épuisé' : l <= 10 ? `Plus que ${l} !` : pct >= 50 ? `${pct} % vendus` : 'Disponible'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {!open && <p className="muted small">La vente de billets est terminée pour cet événement.</p>}

      {open && t && <div aria-hidden="true" style={{ height: 90 }} />}
      {open && t && (
        <div className="tkbar2" ref={barRef} role="region" aria-label="Ton billet">
          <div className="tkqty" role="group" aria-label="Nombre de billets">
            <button type="button" aria-label="Un billet de moins" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
            <output aria-live="polite">{qty}</output>
            <button type="button" aria-label="Un billet de plus" disabled={qty >= max} onClick={() => setQty((q) => Math.min(max, q + 1))}>+</button>
          </div>
          <div className="tktotal"><span className="muted small">{t.name}{t.price === 0 ? ` · ${MAX_FREE_PER_PERSON} max par personne` : ''}{t.price !== 0 && qty >= max && max < MAX_TICKETS_PER_ORDER ? ' · dernier(s) billets' : ''}</span><b key={qty * t.price}>{t.price ? fcfa(qty * t.price) : 'Gratuit'}</b></div>
          {user
            ? <button className="btn buy" type="button" onClick={() => setPaying(true)} disabled={max < 1}>{max < 1 ? 'Déjà réservé' : t.price === 0 ? 'Réserver' : 'Acheter'}</button>
            : <Link className="btn buy" to="/compte">Se connecter</Link>}
        </div>
      )}
      {paying && t && <PaySheet e={e} t={t} n={qty} onClose={() => setPaying(false)} />}
    </>
  )
}
