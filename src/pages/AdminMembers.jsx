import { useState } from 'react'
import { memberList, setMemberBlocked, banMember, deleteMember, organizerRows } from '../lib/store'

const ROLES = { listener: 'Auditeur', artist: 'Artiste', admin: 'Équipe' }

/** Boutons Suspendre / Bannir / Rétablir d'un compte (réutilisés dans le tableau de bord des organisateurs). */
export function MemberActions({ m, admin, onError }) {
  const [busy, setBusy] = useState(false)
  if (m.role === 'admin' || m.id === admin.id) return null
  const go = async (fn) => { onError?.(''); setBusy(true); try { await fn() } catch (x) { onError?.(x.message) } setBusy(false) }
  const suspend = () => { const r = window.prompt(`Suspendre ${m.name} ? Motif (facultatif) :`, ''); if (r !== null) go(() => setMemberBlocked(admin, m.id, true, r)) }
  const ban = () => {
    const r = window.prompt(`Bannir ${m.name} définitivement ? Ses concours et événements en cours seront retirés. Motif (obligatoire) :`, '')
    if (r === null) return
    if (!r.trim()) { onError?.('Indique le motif du bannissement.'); return }
    go(() => banMember(admin, m.id, r))
  }
  const restore = () => window.confirm(m.banned ? `Lever le bannissement de ${m.name} ? Ses concours et événements retirés ne reviennent pas automatiquement.` : `Rétablir ${m.name} ?`) && go(() => setMemberBlocked(admin, m.id, false))
  const remove = () => {
    const r = window.prompt(`Supprimer définitivement ${m.name} (${m.email}) ? La personne perd l’accès à sa musique et à ses billets.${m.blocked ? ' Attention : elle pourra se réinscrire avec le même e-mail.' : ''} Écris SUPPRIMER pour confirmer :`, '')
    if (r === null) return
    if (r.trim().toUpperCase() !== 'SUPPRIMER') { onError?.('Suppression annulée : il faut écrire SUPPRIMER.'); return }
    go(() => deleteMember(admin, m.id))
  }
  const del = <button className="btn small ghost danger mact" type="button" disabled={busy} onClick={remove}>{busy ? 'Un instant…' : 'Supprimer'}</button>
  if (m.blocked) return <span className="mactions"><button className="btn small buy mact" type="button" disabled={busy} onClick={restore}>{m.banned ? 'Lever le ban' : 'Rétablir'}</button>{del}</span>
  return (
    <span className="mactions">
      <button className="btn small ghost mact" type="button" disabled={busy} onClick={suspend}>Suspendre</button>
      <button className="btn small ghost danger mact" type="button" disabled={busy} onClick={ban}>Bannir</button>
      {del}
    </span>
  )
}

function exportMembers(list) {
  const q = (x) => '"' + String(x ?? '').replace(/"/g, '""') + '"'
  const rows = [['Nom', 'Email', 'Ville', 'Type', 'Inscrit le', 'Statut']]
  list.forEach((m) => rows.push([m.name, m.email, m.city, ROLES[m.role] || m.role, m.createdAt ? new Date(m.createdAt).toLocaleDateString('fr-FR') : '', m.blocked ? 'Suspendu' : 'Actif']))
  const blob = new Blob(['﻿' + rows.map((r) => r.map(q).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'inscrits-vibestore.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export default function MembersTab({ db, admin }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [errs, setErrs] = useState({ id: '', text: '' })
    const all = memberList(db).filter((m) => m.email || m.name !== 'Compte supprimé')
  const orgIds = new Set(organizerRows(db).map((o) => o.id))
  const list = all.filter((m) => {
    if (filter === 'listener' && m.role !== 'listener') return false
    if (filter === 'artist' && m.role !== 'artist') return false
    if (filter === 'blocked' && !(m.blocked && !m.banned)) return false
    if (filter === 'banned' && !m.banned) return false
    if (filter === 'organizer' && !orgIds.has(m.id)) return false
    const t = q.trim().toLowerCase()
    return !t || `${m.name} ${m.email} ${m.city}`.toLowerCase().includes(t)
  })

  const count = (k) => all.filter((m) => (k === 'all' ? true : k === 'blocked' ? m.blocked && !m.banned : k === 'banned' ? m.banned : k === 'organizer' ? orgIds.has(m.id) : m.role === k)).length
  const initial = (m) => (m.name || m.email || '?').trim().slice(0, 1).toUpperCase()
  const FILTERS = [['all', 'Tous'], ['listener', 'Auditeurs'], ['artist', 'Artistes'], ['organizer', 'Organisateurs'], ['blocked', 'Suspendus'], ['banned', 'Bannis']]

  return (
    <section className="panel">
      <div className="row between wrap" style={{ gap: 10 }}>
        <h2 className="h2">Inscrits <span className="mcount">{all.length}</span></h2>
        {all.length > 0 && <button className="btn small ghost" type="button" onClick={() => exportMembers(list)}>Exporter en CSV</button>}
      </div>
      <p className="muted small">Suspendre bloque la connexion et les achats, et se rétablit à tout moment. Bannir est définitif : le compte est suspendu et ses concours et événements sont retirés. Supprimer efface le compte ; pour empêcher quelqu’un de revenir, bannis-le plutôt.</p>
      <input className="msearch" type="search" aria-label="Rechercher un inscrit" placeholder="Nom, email ou ville" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mfilters" role="group" aria-label="Filtrer les inscrits">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}<span>{count(k)}</span></button>
        ))}
      </div>
      {list.length === 0 && <p className="muted">Aucun inscrit pour cette recherche.</p>}
      <ul className="mlist">
        {list.map((m) => (
          <li className={'mem' + (m.blocked ? ' off' : '')} key={m.id}>
            <span className={'mav r-' + m.role} aria-hidden="true">{initial(m)}</span>
            <div className="mbody">
              <div className="mtop">
                <b>{m.name}</b>
                <span className={'mbadge r-' + m.role}>{ROLES[m.role] || m.role}</span>
                {orgIds.has(m.id) && <span className="mbadge borg">Organisateur</span>}
                {m.banned ? <span className="mbadge stop">Banni</span> : m.blocked && <span className="mbadge stop">Suspendu</span>}
              </div>
              <div className="mmail">{m.email}</div>
              <div className="mmeta">{[m.city, m.createdAt ? `Inscrit le ${new Date(m.createdAt).toLocaleDateString('fr-FR')}` : ''].filter(Boolean).join(' · ')}</div>
              {m.blocked && m.blockedReason && <div className="mmeta">Motif : {m.blockedReason}</div>}
            </div>
            <MemberActions m={m} admin={admin} onError={(text) => setErrs({ id: m.id, text })} />
            {errs.text && errs.id === m.id && <p className="err merr" role="alert">{errs.text}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
