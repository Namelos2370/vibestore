import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import {
  useDb, useUser, contestsOn, ticketsOn, myContests, myEvents, contestState, eventState, contestMoney, eventMoney,
  contestApplications, contestCandidatesAll, eventTickets, walletOf, fcfa, registrationOpen,
} from '../lib/store'
import { stateLabel, evStateLabel, fmtDate } from '../components/contest'
import Mascot from '../components/Mascot'

const DAY = 86400000
const dayStart = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }

function Kpi({ label, value, hint, tone, to }) {
  const body = (
    <>
      <span>{label}</span>
      <b>{value}</b>
      {hint && <small>{hint}</small>}
    </>
  )
  return to ? <Link to={to} className={'okpi link' + (tone ? ' ' + tone : '')}>{body}</Link> : <div className={'okpi' + (tone ? ' ' + tone : '')}>{body}</div>
}

function Spark({ data }) {
  const max = Math.max(1, ...data.map((d) => d.v))
  return (
    <div className="bars" role="img" aria-label="Revenus des 14 derniers jours">
      {data.map((d, i) => (
        <div key={i} className="barcol" title={`${d.label} : ${fcfa(d.v)}`}>
          <i style={{ height: Math.max(d.v ? 6 : 2, (d.v / max) * 100) + '%' }} className={d.v ? 'on' : ''} />
          {(i === 0 || i === data.length - 1) && <small>{d.label}</small>}
        </div>
      ))}
    </div>
  )
}

export default function OrganizerDashboard() {
  usePageMeta({ title: 'Tableau de bord', description: 'Concours, billetterie et revenus au même endroit.', noindex: true })
  const db = useDb()
  const user = useUser()
  const cOn = contestsOn(db), eOn = ticketsOn(db)
  if (!user) return (
    <>
      <h1 className="h1">Tableau de bord</h1>
      <p>Connecte-toi pour gérer tes concours et tes événements.</p>
      <Link className="btn buy" to="/compte">Connexion / Inscription</Link>
    </>
  )
  const contests = myContests(db, user)
  const events = myEvents(db, user)
  const w = walletOf(db, user) || { available: 0, pending: 0, earned: 0, paid: 0 }
  const minW = db.settings.minWithdrawal || 500

  const cm = contests.map((c) => ({ c, st: contestState(c), m: contestMoney(db, c.id), cands: contestCandidatesAll(db, c.id).length, apps: contestApplications(db, c.id).filter((a) => a.status === 'pending').length }))
  const em = events.map((e) => ({ e, st: eventState(e), m: eventMoney(db, e.id) }))
  const gross = cm.reduce((t, x) => t + x.m.gross, 0) + em.reduce((t, x) => t + x.m.gross, 0)
  const net = cm.reduce((t, x) => t + x.m.net, 0) + em.reduce((t, x) => t + x.m.net, 0)
  const votes = cm.reduce((t, x) => t + x.m.votes, 0)
  const sold = em.reduce((t, x) => t + x.m.sold, 0)
  const active = cm.filter((x) => x.c.status === 'live' && x.st !== 'closed').length + em.filter((x) => x.e.status === 'live' && x.st !== 'closed').length

  // À faire
  const todo = []
  for (const x of cm) {
    const url = `/organisateur?c=${x.c.id}`
    if (x.c.status === 'rejected') todo.push({ k: 'bad', t: `Concours refusé : ${x.c.title}`, d: x.c.rejectReason || 'Contacte VibeStore pour en savoir plus.', url })
    if (registrationOpen(x.c) && x.apps > 0) todo.push({ k: 'act', t: `${x.apps} candidature${x.apps > 1 ? 's' : ''} à traiter`, d: x.c.title, url })
    if (registrationOpen(x.c) && x.cands < 2) todo.push({ k: 'act', t: 'Ajoute au moins 2 candidats', d: `${x.c.title} : nécessaire pour ouvrir les votes`, url })
    else if (registrationOpen(x.c) && x.cands >= 2 && x.apps === 0) todo.push({ k: 'info', t: 'Prêt à ouvrir les votes ?', d: `${x.c.title} : ${x.cands} candidats inscrits`, url })
  }
  for (const x of em) {
    const url = `/organisateur/evenements?e=${x.e.id}`
    if (x.e.status === 'rejected') todo.push({ k: 'bad', t: `Événement refusé : ${x.e.title}`, d: x.e.rejectReason || 'Contacte VibeStore pour en savoir plus.', url })
    if (x.e.status === 'draft') todo.push({ k: 'act', t: 'Publie ton événement', d: `${x.e.title} : encore en brouillon, personne ne peut acheter de billet.`, url })
    if (x.e.status === 'live' && x.st === 'live') {
      const left = x.e.start - Date.now()
      if (left > 0 && left < 3 * DAY) todo.push({ k: 'info', t: left < DAY ? 'Ton événement a lieu bientôt' : `Ton événement a lieu dans ${Math.ceil(left / DAY)} jours`, d: `${x.e.title} : ${x.m.sold} billet(s) vendu(s). Prépare le scanner.`, url })
      else if (x.m.sold === 0 && Date.now() - x.e.createdAt > 2 * DAY) todo.push({ k: 'info', t: 'Aucun billet vendu pour l’instant', d: `${x.e.title} : partage le lien sur WhatsApp et les réseaux.`, url })
    }
  }
  if (w.available >= minW) todo.push({ k: 'info', t: `Tu peux retirer ${fcfa(w.available)}`, d: 'Retrait gratuit, traité sous 24 à 48 h.', url: '/portefeuille' })

  // Revenus des 14 derniers jours
  const today = dayStart(Date.now())
  const mineC = new Set(contests.map((c) => c.id)), mineE = new Set(events.map((e) => e.id))
  const series = Array.from({ length: 14 }, (_, i) => {
    const st = today - (13 - i) * DAY
    const d = new Date(st)
    const v = (db.contestVotes || []).filter((x) => mineC.has(x.contestId) && x.status === 'paid' && x.at >= st && x.at < st + DAY).reduce((t, x) => t + x.amount, 0)
      + [...mineE].flatMap((id) => eventTickets(db, id)).filter((x) => x.at >= st && x.at < st + DAY).reduce((t, x) => t + x.price, 0)
    return { label: d.getDate() + '/' + (d.getMonth() + 1), v }
  })
  const last14 = series.reduce((t, x) => t + x.v, 0)

  // Activité récente
  const cTitle = (id) => contests.find((c) => c.id === id)?.title || ''
  const eTitle = (id) => events.find((e) => e.id === id)?.title || ''
  const recent = [
    ...(db.contestVotes || []).filter((x) => mineC.has(x.contestId) && x.status === 'paid').map((x) => ({ id: 'v' + x.id, at: x.at, t: `${x.qty} vote${x.qty > 1 ? 's' : ''}`, d: cTitle(x.contestId), amount: x.amount })),
    ...[...mineE].flatMap((id) => eventTickets(db, id)).map((x) => ({ id: 't' + x.id, at: x.at, t: x.price ? 'Billet vendu' : 'Billet gratuit réservé', d: eTitle(x.eventId), amount: x.price })),
  ].sort((a, b) => b.at - a.at).slice(0, 8)

  const nothing = contests.length === 0 && events.length === 0

  return (
    <>
      <h1 className="h1">Tableau de bord</h1>
      <p className="muted">Concours, billetterie et revenus au même endroit.</p>

      <div className="dashactions">
        {cOn && <Link className="btn buy" to="/organisateur">Créer un concours</Link>}
        {eOn && <Link className="btn buy" to="/organisateur/evenements">Créer un événement</Link>}
        <Link className="btn ghost" to="/portefeuille">Mon portefeuille</Link>
      </div>

      {nothing && (
        <section className="panel dashwelcome">
          <Mascot variant="girl-bust" mood="idle" size={96} alt="" />
          <div>
            <h2>Bienvenue dans ton espace organisateur</h2>
            <p className="muted">Crée ton premier concours à votes payants ou ton premier événement avec billets QR. Tout est gratuit à créer et publié tout de suite.</p>
          </div>
        </section>
      )}

      <div className="okpis">
        <Kpi label="Disponible à retirer" value={fcfa(w.available)} tone={w.available >= minW ? 'good' : ''} hint={w.pending ? `${fcfa(w.pending)} en cours de retrait` : `Minimum ${fcfa(minW)}`} to="/portefeuille" />
        <Kpi label="Total encaissé" value={fcfa(gross)} hint={`Ta part : ${fcfa(net)}`} />
        <Kpi label="Votes reçus" value={votes.toLocaleString('fr-FR')} />
        <Kpi label="Billets vendus" value={sold.toLocaleString('fr-FR')} />
        <Kpi label="En cours" value={active} hint={`${contests.length} concours · ${events.length} événement${events.length > 1 ? 's' : ''}`} />
        <Kpi label="14 derniers jours" value={fcfa(last14)} />
      </div>

      <section className="panel">
        <h2>À faire {todo.length > 0 && <span className="mcount">{todo.length}</span>}</h2>
        {todo.length === 0 ? <p className="muted small">Tout est à jour. Rien ne demande ton attention.</p> : (
          <ul className="todo2">
            {todo.slice(0, 8).map((x, i) => (
              <li key={i} className={x.k}>
                <div><b>{x.t}</b><span>{x.d}</span></div>
                <Link className="btn small ghost" to={x.url}>Ouvrir</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Revenus des 14 derniers jours</h2>
        <Spark data={series} />
      </section>

      {cOn && (
        <section className="panel">
          <div className="row between wrap"><h2>Mes concours ({contests.length})</h2><Link className="btn small ghost" to="/organisateur">Tout gérer</Link></div>
          {cm.length === 0 ? <p className="muted small">Aucun concours pour l’instant.</p> : (
            <ul className="dlist">{cm.map((x) => (
              <li key={x.c.id}>
                <div className="dmain">
                  <b>{x.c.title}</b>
                  <span className="muted small">{stateLabel(x.c, x.st)} · {x.cands} candidat{x.cands > 1 ? 's' : ''}{x.apps ? ` · ${x.apps} à traiter` : ''}</span>
                  <span className="dnums"><i>{x.m.votes} vote{x.m.votes > 1 ? 's' : ''}</i><i>{fcfa(x.m.gross)} encaissés</i><i className="due">{fcfa(x.m.due)} à recevoir</i></span>
                </div>
                <Link className="btn small buy" to={`/organisateur?c=${x.c.id}`}>Gérer</Link>
              </li>
            ))}</ul>
          )}
        </section>
      )}

      {eOn && (
        <section className="panel">
          <div className="row between wrap"><h2>Mes événements ({events.length})</h2><Link className="btn small ghost" to="/organisateur/evenements">Tout gérer</Link></div>
          {em.length === 0 ? <p className="muted small">Aucun événement pour l’instant.</p> : (
            <ul className="dlist">{em.map((x) => (
              <li key={x.e.id}>
                <div className="dmain">
                  <b>{x.e.title}</b>
                  <span className="muted small">{evStateLabel(x.st)} · {fmtDate(x.e.start)}</span>
                  <span className="dnums"><i>{x.m.sold} vendu{x.m.sold > 1 ? 's' : ''}</i><i>{x.m.entered} entrée{x.m.entered > 1 ? 's' : ''}</i><i>{fcfa(x.m.gross)} encaissés</i><i className="due">{fcfa(x.m.due)} à recevoir</i></span>
                </div>
                <Link className="btn small buy" to={`/organisateur/evenements?e=${x.e.id}`}>Gérer</Link>
              </li>
            ))}</ul>
          )}
        </section>
      )}

      {recent.length > 0 && (
        <section className="panel">
          <h2>Activité récente</h2>
          <ul className="activity">{recent.map((x) => (
            <li key={x.id}><div><b>{x.t}</b><span className="muted small">{x.d}</span></div><div className="aright"><b>{x.amount ? '+ ' + fcfa(x.amount) : 'Gratuit'}</b><span className="muted small">{fmtDate(x.at)}</span></div></li>
          ))}</ul>
        </section>
      )}
    </>
  )
}
