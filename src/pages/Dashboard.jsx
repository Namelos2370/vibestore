import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDb, contestApplications, myContests, contestState, contestMoney, contestResults, featuredFirst, catalog, fcfa, trialDaysLeft, myLikes, myArtist, likeCount, owns, myTickets, ticketsOn, contestsOn } from '../lib/store'
import { PartnerBand } from '../components/BlueEnergy'
import { ContestsShelf, EventsShelf } from '../components/HomeBlocks'
import { AlbumCard, TrackRow, Empty, ClipCard } from '../components/ui'
import { Pic, stateLabel, timeLeft, fmtDate } from '../components/contest'


/** Tableau de bord organisateur : apparaît dès qu'un premier concours a été validé. */
function OrganizerBoard({ user }) {
  const db = useDb()
  const list = myContests(db, user)
  const [copied, setCopied] = useState('')
  async function share(c) {
    const url = `${location.origin}/concours/${c.id}`
    try { if (navigator.share) await navigator.share({ title: c.title, url }); else { await navigator.clipboard.writeText(url); setCopied(c.id); setTimeout(() => setCopied(''), 2000) } } catch { /* annulé */ }
  }
  const total = list.reduce((t, c) => { const m = contestMoney(db, c.id); return { votes: t.votes + m.votes, due: t.due + m.due, net: t.net + m.net } }, { votes: 0, due: 0, net: 0 })
  return (
    <section className="panel orgboard">
      <span className="eyebrow">Espace organisateur</span>
      <div className="stats">
        <div className="stat"><span>Votes reçus</span><b>{total.votes.toLocaleString('fr-FR')}</b></div>
        <div className="stat"><span>Tes revenus</span><b>{fcfa(total.net)}</b></div>
        <div className="stat"><span>Reste à recevoir</span><b>{fcfa(total.due)}</b></div>
      </div>
      <ul className="clist">
        {list.map((c) => {
          const st = contestState(c), r = contestResults(db, c), m = contestMoney(db, c.id)
          return (
            <li key={c.id} className="citem">
              <Pic path={c.coverPath} name={c.title} />
              <div className="cinfo">
                <b>{c.title}</b>
                <span className="muted small">{contestApplications(db, c.id).filter((a) => a.status === 'pending').length > 0 ? `${contestApplications(db, c.id).filter((a) => a.status === 'pending').length} candidature(s) à traiter · ` : ''}{stateLabel(c, st)}{st === 'live' ? ` · fin dans ${timeLeft(c.end)}` : ''} · {r.list.length} candidats · {m.votes} vote(s)</span>
                {r.list[0] && m.votes > 0 && <span className="small">En tête : {r.list[0].name} ({r.list[0].pct} %)</span>}
              </div>
              <div className="row wrap">
                <Link className="btn buy small" to={`/organisateur?c=${c.id}`}>Gérer</Link>
                {(c.status === 'live' || c.status === 'closed') && <button className="btn ghost small" type="button" onClick={() => share(c)}>{copied === c.id ? 'Lien copié' : 'Partager'}</button>}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="row wrap">
        <Link className="btn ghost small" to="/organisateur">Créer un autre concours</Link>
        <Link className="btn ghost small" to="/billets">Billetterie (bientôt)</Link>
      </div>
    </section>
  )
}

// Accueil des personnes connectées (la page publique reste pour les visiteurs).
export default function Dashboard({ user }) {
  const db = useDb()
  const { soundAlbums: albums, sounds: tracks, clips, tracks: allTracks } = catalog(db)
  const first = (user.name || '').trim().split(/\s+/)[0] || 'toi'
  const news = [...albums].sort((a, b) => b.createdAt - a.createdAt).slice(0, 10)
  const trending = [...tracks].sort((a, b) => b.plays - a.plays).slice(0, 5)
  const liked = myLikes(db, user).map((id) => allTracks.find((t) => t.id === id)).filter(Boolean).slice(0, 4)
  const mine = tracks.filter((t) => owns(db, user, { type: 'track', id: t.id })).slice(0, 4)
  const myClips = clips.filter((t) => owns(db, user, { type: 'track', id: t.id })).slice(0, 3)
  const tk = myTickets(db, user)
  const upcoming = [...new Map(tk.map((t) => [t.eventId, t])).keys()]
    .map((id) => (db.events || []).find((e) => e.id === id)).filter((e) => e && (e.end || e.start) > Date.now())
    .map((e) => ({ e, n: tk.filter((t) => t.eventId === e.id && t.status === 'valid').length })).filter((x) => x.n > 0)
  const isOrganizer = myContests(db, user).some((c) => c.status === 'live' || c.status === 'closed')
  const days = trialDaysLeft(user)
  const artist = user.role === 'artist' ? myArtist(db, user) : null
  const artistTracks = artist ? allTracks.filter((t) => t.artistId === artist.id) : []
  const artistClips = artistTracks.filter((t) => clips.includes(t)).length
  const artistLikes = artistTracks.reduce((s, t) => s + likeCount(db, t.id), 0)
  const artistPlays = artistTracks.reduce((s, t) => s + (t.plays || 0), 0)

  return (
    <>
      <span className="eyebrow">{user.role === 'admin' ? 'Équipe VibeStore' : user.role === 'artist' ? 'Espace artiste' : 'Pour toi'}</span>
      <h1 className="h1">Salut {first}</h1>
      <div className="row">
        <Link className="btn buy" to="/decouvrir">Musique</Link>
        {contestsOn(db) && <Link className="btn ghost" to="/concours">Concours</Link>}
        {ticketsOn(db) && <Link className="btn ghost" to="/billets">Billets</Link>}
        {user.role === 'artist' && <Link className="btn ghost" to="/studio">Mon studio</Link>}
        {user.role === 'admin' && <Link className="btn ghost" to="/admin">Tableau de bord</Link>}
        {user.role === 'listener' && days > 0 && <span className="badge">Essai gratuit : {days} jour(s) restant(s)</span>}
        {user.role === 'listener' && days <= 0 && <span className="badge">Essai terminé : achète pour écouter en entier</span>}
      </div>
      {isOrganizer && <OrganizerBoard user={user} />}

      {upcoming.length > 0 && (
        <section className="panel">
          <h2>Mes prochains événements</h2>
          <ul className="plain">
            {upcoming.map(({ e, n }) => <li key={e.id}><Link to="/mes-billets"><b>{e.title}</b></Link> · {fmtDate(e.start)} · {n} billet{n > 1 ? 's' : ''}</li>)}
          </ul>
          <p className="muted small"><Link to="/mes-billets">Voir mes billets et QR codes</Link></p>
        </section>
      )}

      {artist && (
        <div className="stats">
          <div className="stat"><span>Écoutes</span><b>{artistPlays}</b></div>
          <div className="stat"><span>J’aime</span><b>{artistLikes}</b></div>
          <div className="stat"><span>Sons en ligne</span><b>{artistTracks.length - artistClips}</b></div>
          <div className="stat"><span>Clips en ligne</span><b>{artistClips}</b></div>
        </div>
      )}

      {mine.length > 0 && (
        <section>
          <h2>Ma musique</h2>
          <ul className="tracks">{mine.map((t) => <TrackRow key={t.id} t={t} />)}</ul>
          <p className="muted small"><Link to="/bibliotheque">Voir toute ma musique</Link></p>
        </section>
      )}

      {liked.length > 0 && (
        <section>
          <h2>{user.role === 'artist' ? 'Titres appréciés' : 'Mes coups de cœur'}</h2>
          <ul className="tracks">{liked.map((t) => <TrackRow key={t.id} t={t} />)}</ul>
        </section>
      )}

      {myClips.length > 0 && (
        <section>
          <h2>Mes clips</h2>
          <div className="clipgrid">{myClips.map((t) => <ClipCard key={t.id} t={t} />)}</div>
        </section>
      )}

      <ContestsShelf />
      <EventsShelf />

      <section className="mrowsec">
        <div className="mrowhead"><h2>Nouveautés musique</h2><Link className="linkbtn" to="/explorer">Voir tout</Link></div>
        {news.length ? <div className="mscroll">{news.map((al) => <AlbumCard key={al.id} al={al} />)}</div> : <Empty>Les premières sorties arrivent bientôt.</Empty>}
      </section>

      <section>
        <h2>Sons en tendance</h2>
        {trending.length ? <ul className="tracks">{trending.map((t) => <TrackRow key={t.id} t={t} />)}</ul> : <Empty>Les premiers titres arrivent bientôt.</Empty>}
      </section>

      <PartnerBand />
    </>
  )
}
