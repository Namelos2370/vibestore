import { Link } from 'react-router-dom'
import { useDb, contestsOn, ticketsOn, publicContests, contestState, contestResults, publicEvents, eventState, eventTypes, typeLeft, fcfa } from '../lib/store'
import { Pic, stateLabel, timeLeft, evStateLabel, fmtDate, evPlace } from './contest'

/** Carte d'un concours (page Concours et accueil). */
export function ContestCard({ c, db }) {
  const st = contestState(c)
  const r = contestResults(db, c)
  return (
    <Link to={`/concours/${c.id}`} className="ccard">
      <Pic path={c.coverPath} name={c.title} className="ccover" />
      <div className="cbody">
        <span className={'cstate ' + st}>{stateLabel(c, st)}</span>
        <b>{c.title}</b>
        <span className="muted small">{st === 'closed' || st === 'results' ? 'Résultats disponibles' : st === 'registration' ? 'Inscriptions ouvertes' : 'Votes en cours'} · {r.list.length} candidats</span>
      </div>
    </Link>
  )
}

/** Carte d'un événement (page Billets et accueil). */
export function EventCard({ e, db }) {
  const st = eventState(e)
  const types = eventTypes(db, e.id)
  const from = types.length ? Math.min(...types.map((t) => t.price)) : 0
  const left = types.reduce((n, t) => n + typeLeft(db, t), 0)
  return (
    <Link to={`/billets/${e.id}`} className="ccard">
      <Pic path={e.coverPath} name={e.title} className="ccover" />
      <div className="cbody">
        <span className={'cstate ' + st}>{st === 'live' && left === 0 ? 'Complet' : evStateLabel(st)}</span>
        <b>{e.title}</b>
        <span className="muted small">{fmtDate(e.start)}{evPlace(e) ? ` · ${evPlace(e)}` : ''}</span>
        {st === 'live' && from > 0 && <span className="small">À partir de {fcfa(from)}</span>}
      </div>
    </Link>
  )
}

/** Les trois univers de VibeStore en un coup d'œil : Musique, Concours, Billets. */
export function EntryTiles() {
  const db = useDb()
  const tiles = [
    { to: '/decouvrir', t: 'Clips', d: 'Regarde, aime, partage', c: 'k' },
    { to: '/explorer', t: 'Musique', d: 'Écoute et achète', c: 'm' },
    contestsOn(db) && { to: '/concours', t: 'Concours', d: 'Vote pour ton candidat préféré', c: 'c' },
    ticketsOn(db) && { to: '/billets', t: 'Billets', d: 'Réserve ta place, QR code', c: 'b' },
  ].filter(Boolean)
  return (
    <nav className="tiles" aria-label="Que veux-tu faire ?">
      {tiles.map((x) => <Link key={x.to} to={x.to} className={'tile ' + x.c}><b>{x.t}</b><span>{x.d}</span></Link>)}
    </nav>
  )
}

/** Rangée de concours en cours (accueil). Rien si aucun. */
export function ContestsShelf() {
  const db = useDb()
  if (!contestsOn(db)) return null
  const list = publicContests(db).filter((c) => contestState(c) !== 'closed').slice(0, 8)
  if (!list.length) return null
  return (
    <section className="mrowsec">
      <div className="mrowhead"><h2>Concours en cours</h2><Link className="linkbtn" to="/concours">Voir tout</Link></div>
      <div className="mscroll wide">{list.map((c) => <ContestCard key={c.id} c={c} db={db} />)}</div>
    </section>
  )
}

/** Rangée d'événements à venir (accueil). Rien si aucun. */
export function EventsShelf() {
  const db = useDb()
  if (!ticketsOn(db)) return null
  const list = publicEvents(db).filter((e) => eventState(e) !== 'closed').slice(0, 8)
  if (!list.length) return null
  return (
    <section className="mrowsec">
      <div className="mrowhead"><h2>Événements à venir</h2><Link className="linkbtn" to="/billets">Voir tout</Link></div>
      <div className="mscroll wide">{list.map((e) => <EventCard key={e.id} e={e} db={db} />)}</div>
    </section>
  )
}
