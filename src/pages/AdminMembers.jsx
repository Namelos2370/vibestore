import { useState } from 'react'
import { memberList, setMemberBlocked } from '../lib/store'

const ROLES = { listener: 'Auditeur', artist: 'Artiste', admin: 'Équipe' }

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
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const all = memberList(db)
  const list = all.filter((m) => {
    if (filter === 'listener' && m.role !== 'listener') return false
    if (filter === 'artist' && m.role !== 'artist') return false
    if (filter === 'blocked' && !m.blocked) return false
    const t = q.trim().toLowerCase()
    return !t || `${m.name} ${m.email} ${m.city}`.toLowerCase().includes(t)
  })

  async function toggle(m) {
    setErr('')
    let reason = ''
    if (!m.blocked) {
      reason = window.prompt(`Suspendre ${m.name} ? Motif (facultatif) :`, '')
      if (reason === null) return
    }
    setBusy(m.id)
    try { await setMemberBlocked(admin, m.id, !m.blocked, reason) } catch (x) { setErr(x.message) }
    setBusy('')
  }

  const count = (k) => all.filter((m) => (k === 'all' ? true : k === 'blocked' ? m.blocked : m.role === k)).length
  const initial = (m) => (m.name || m.email || '?').trim().slice(0, 1).toUpperCase()
  const FILTERS = [['all', 'Tous'], ['listener', 'Auditeurs'], ['artist', 'Artistes'], ['blocked', 'Suspendus']]

  return (
    <section className="panel">
      <div className="row between wrap" style={{ gap: 10 }}>
        <h2 className="h2">Inscrits <span className="mcount">{all.length}</span></h2>
        {all.length > 0 && <button className="btn small ghost" type="button" onClick={() => exportMembers(list)}>Exporter en CSV</button>}
      </div>
      <p className="muted small">Un compte suspendu ne peut plus se connecter ni acheter. Tu peux le rétablir à tout moment.</p>
      <input className="msearch" type="search" aria-label="Rechercher un inscrit" placeholder="Nom, email ou ville" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mfilters" role="group" aria-label="Filtrer les inscrits">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}<span>{count(k)}</span></button>
        ))}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {list.length === 0 && <p className="muted">Aucun inscrit pour cette recherche.</p>}
      <ul className="mlist">
        {list.map((m) => (
          <li className={'mem' + (m.blocked ? ' off' : '')} key={m.id}>
            <span className={'mav r-' + m.role} aria-hidden="true">{initial(m)}</span>
            <div className="mbody">
              <div className="mtop">
                <b>{m.name}</b>
                <span className={'mbadge r-' + m.role}>{ROLES[m.role] || m.role}</span>
                {m.blocked && <span className="mbadge stop">Suspendu</span>}
              </div>
              <div className="mmail">{m.email}</div>
              <div className="mmeta">{[m.city, m.createdAt ? `Inscrit le ${new Date(m.createdAt).toLocaleDateString('fr-FR')}` : ''].filter(Boolean).join(' · ')}</div>
              {m.blocked && m.blockedReason && <div className="mmeta">Motif : {m.blockedReason}</div>}
            </div>
            {m.role !== 'admin' && m.id !== admin.id && (
              <button className={'btn small mact ' + (m.blocked ? 'buy' : 'ghost')} type="button" disabled={busy === m.id} onClick={() => toggle(m)}>{m.blocked ? 'Rétablir' : 'Suspendre'}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
