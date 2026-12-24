import { useState } from 'react'
import { useDb, organizerRows, contestState, eventState, fcfa } from '../lib/store'
import { Empty } from '../components/ui'
import OrganizerMail from '../components/OrganizerMail'
import { stateLabel, evStateLabel, fmtDate } from '../components/contest'
import { MemberActions } from './AdminMembers'
import { Row as ContestRow } from './AdminContests'
import { Row as EventRow } from './AdminEvents'

const FILTERS = [['all', 'Tous'], ['contest', 'Concours'], ['event', 'Billetterie'], ['due', 'À reverser'], ['live', 'En cours'], ['blocked', 'Suspendus / bannis']]

function Kpi({ label, value, hint, tone }) {
  return (
    <div className={'okpi' + (tone ? ' ' + tone : '')}>
      <span>{label}</span>
      <b>{value}</b>
      {hint && <small>{hint}</small>}
    </div>
  )
}

function OrganizerCard({ o, admin }) {
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')
  const shown = o.contests
  return (
    <li className={'org' + (o.blocked ? ' off' : '')}>
      <div className="orghead">
        <span className="mav r-artist" aria-hidden="true">{(o.name || '?').slice(0, 1).toUpperCase()}</span>
        <div className="mbody">
          <div className="mtop">
            <b>{o.name}</b>
            {o.banned ? <span className="mbadge stop">Banni</span> : o.blocked && <span className="mbadge stop">Suspendu</span>}
            {o.live > 0 && <span className="mbadge ok">{o.live} en cours</span>}
            {o.pendingWithdrawals > 0 && <span className="mbadge warn">Retrait à traiter</span>}
          </div>
          <div className="mmail">{o.email}</div>
          <div className="mmeta">{[o.city, `${o.contests.length} concours`, `${o.events.length} événement${o.events.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <div className="orgnums">
        <div><span>Encaissé</span><b>{fcfa(o.gross)}</b></div>
        <div><span>Commission</span><b>{fcfa(o.commission)}</b></div>
        <div><span>À reverser</span><b className={o.due > 0 ? 'due' : ''}>{fcfa(o.due)}</b></div>
      </div>
      <div className="orgacts">
        <button className="btn small ghost" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Gérer'}</button>
        <MemberActions m={{ id: o.id, name: o.name, role: o.role, blocked: o.blocked, banned: o.banned }} admin={admin} onError={setErr} />
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {o.blocked && o.blockedReason && <p className="muted small">Motif : {o.blockedReason}</p>}
      {open && (
        <div className="orgdetail">
          <h4>Concours ({shown.length})</h4>
          {shown.length ? <ul className="tracks">{shown.map((c) => <ContestRow key={c.id} admin={admin} c={c} />)}</ul> : <p className="muted small">Aucun concours.</p>}
          <h4>Billetterie ({o.events.length})</h4>
          {o.events.length ? <ul className="tracks">{o.events.map((e) => <EventRow key={e.id} admin={admin} e={e} />)}</ul> : <p className="muted small">Aucun événement.</p>}
        </div>
      )}
    </li>
  )
}

export default function AdminOrganizers({ admin, onGo }) {
  const db = useDb()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const rows = organizerRows(db)
  const liveContests = db.contests.filter((c) => c.status === 'live').length
  const liveEvents = db.events.filter((e) => e.status === 'live').length
  const gross = rows.reduce((t, o) => t + o.gross, 0)
  const commission = rows.reduce((t, o) => t + o.commission, 0)
  const due = rows.reduce((t, o) => t + o.due, 0)
  const pendingC = db.contests.filter((c) => c.status === 'pending')
  const pendingE = db.events.filter((e) => e.status === 'pending')
  const wd = (db.withdrawals || []).filter((w) => w.status === 'pending')
  const wdSum = wd.reduce((t, w) => t + w.amount, 0)
  const todo = pendingC.length + pendingE.length + wd.length

  const list = rows.filter((o) => {
    if (filter === 'contest' && !o.contests.length) return false
    if (filter === 'event' && !o.events.length) return false
    if (filter === 'due' && o.due <= 0) return false
    if (filter === 'live' && !o.live) return false
    if (filter === 'blocked' && !o.blocked) return false
    const t = q.trim().toLowerCase()
    return !t || `${o.name} ${o.email} ${o.city}`.toLowerCase().includes(t)
  })

  return (
    <>
      <section className="panel">
        <h2 className="h2">Tableau de bord des organisateurs</h2>
        <p className="muted small">Vue d’ensemble des concours et de la billetterie : activité, argent encaissé, commission et sommes à reverser.</p>
        <div className="okpis">
          <Kpi label="Organisateurs" value={rows.length} />
          <Kpi label="Concours en cours" value={liveContests} />
          <Kpi label="Événements en cours" value={liveEvents} />
          <Kpi label="Encaissé au total" value={fcfa(gross)} />
          <Kpi label="Commission VibeStore" value={fcfa(commission)} tone="good" />
          <Kpi label="À reverser" value={fcfa(due)} tone={due > 0 ? 'warn' : ''} hint={wd.length ? `${wd.length} retrait(s) demandé(s)` : ''} />
        </div>
      </section>

      <section className="panel">
        <h3>À traiter {todo > 0 && <span className="mcount">{todo}</span>}</h3>
        {todo === 0 ? <p className="muted small">Rien en attente : aucun retrait ni demande de validation.</p> : (
          <ul className="todo">
            {wd.length > 0 && <li><span><b>{wd.length} retrait{wd.length > 1 ? 's' : ''}</b> à envoyer · {fcfa(wdSum)}</span><button className="btn small buy" type="button" onClick={() => onGo('retraits')}>Traiter</button></li>}
            {pendingC.length > 0 && <li><span><b>{pendingC.length} concours</b> à valider</span><button className="btn small buy" type="button" onClick={() => onGo('concours')}>Voir</button></li>}
            {pendingE.length > 0 && <li><span><b>{pendingE.length} événement{pendingE.length > 1 ? 's' : ''}</b> à valider</span><button className="btn small buy" type="button" onClick={() => onGo('billetterie')}>Voir</button></li>}
          </ul>
        )}
        <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
          <button className="btn small ghost" type="button" onClick={() => onGo('concours')}>Réglages des concours</button>
          <button className="btn small ghost" type="button" onClick={() => onGo('billetterie')}>Réglages de la billetterie</button>
          <button className="btn small ghost" type="button" onClick={() => onGo('retraits')}>Retraits</button>
        </div>
      </section>

      <OrganizerMail admin={admin} />

      <section className="panel">
        <h3>Organisateurs ({list.length})</h3>
        <input className="msearch" type="search" aria-label="Rechercher un organisateur" placeholder="Nom, email ou ville" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="mfilters" role="group" aria-label="Filtrer les organisateurs">
          {FILTERS.map(([k, l]) => <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
        {list.length === 0 ? <Empty>Aucun organisateur pour cette recherche.</Empty> : (
          <ul className="orglist">{list.map((o) => <OrganizerCard key={o.id} o={o} admin={admin} />)}</ul>
        )}
      </section>
    </>
  )
}
