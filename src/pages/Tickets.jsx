import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, ticketsOn, publicEvents, eventState, eventTypes, typeLeft, myTickets, fcfa } from '../lib/store'
import { Empty } from '../components/ui'
import { Pic, evStateLabel, fmtDate } from '../components/contest'

export default function Tickets() {
  usePageMeta({ title: 'Billets d’événements', description: 'Achète tes billets de concerts et d’événements par Mobile Money, avec QR code, sur VibeStore.' })
  const db = useDb()
  const user = useUser()
  if (!ticketsOn(db)) return <><h1 className="h1">Billets</h1><Empty>La billetterie ouvre bientôt.</Empty></>
  const list = publicEvents(db)
  const mine = myTickets(db, user).length
  return (
    <>
      <h1 className="h1">Billets</h1>
      <p className="muted">Concerts, soirées, festivals : achète ton billet par Mobile Money et présente ton QR code à l’entrée.</p>
      <div className="row wrap">
        {user && <Link className="btn ghost small" to="/mes-billets">Mes billets{mine ? ` (${mine})` : ''}</Link>}
        <Link className="btn ghost small" to="/organisateur/evenements">Organiser un événement</Link>
      </div>
      {list.length === 0 ? <Empty>Aucun événement en vente pour le moment.</Empty> : (
        <div className="cgrid">
          {list.map((e) => {
            const st = eventState(e)
            const types = eventTypes(db, e.id)
            const from = types.length ? Math.min(...types.map((t) => t.price)) : 0
            const left = types.reduce((n, t) => n + typeLeft(db, t), 0)
            return (
              <Link key={e.id} to={`/billets/${e.id}`} className="ccard">
                <Pic path={e.coverPath} name={e.title} className="ccover" />
                <div className="cbody">
                  <span className={'cstate ' + st}>{st === 'live' && left === 0 ? 'Complet' : evStateLabel(st)}</span>
                  <b>{e.title}</b>
                  <span className="muted small">{fmtDate(e.start)}{e.venue ? ` · ${e.venue}` : ''}{e.city ? `, ${e.city}` : ''}</span>
                  {st === 'live' && from > 0 && <span className="small">À partir de {fcfa(from)}</span>}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
