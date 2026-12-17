import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, contestsOn, publicContests, contestState, contestResults } from '../lib/store'
import { Empty } from '../components/ui'
import { Pic, stateLabel, timeLeft } from '../components/contest'

export default function Contests() {
  usePageMeta({ title: 'Concours et votes', description: 'Vote pour tes candidats préférés : concours, élections de miss, talents et événements. Chaque vote soutient le candidat et l’organisateur.' })
  const db = useDb()
  if (!contestsOn(db)) return <Empty>Les concours ouvrent bientôt.</Empty>
  const list = publicContests(db)
  return (
    <>
      <h1 className="h1">Concours</h1>
      <p className="muted">Choisis ton candidat, achète tes votes par Mobile Money et fais monter son classement. Tu organises un concours ou un événement ? <Link to="/organisateur">Crée ton concours gratuitement</Link>.</p>
      {list.length === 0 ? <Empty>Aucun concours en cours pour le moment.</Empty> : (
        <div className="cgrid">
          {list.map((c) => {
            const st = contestState(c)
            const r = contestResults(db, c)
            return (
              <Link key={c.id} to={`/concours/${c.id}`} className="ccard">
                <Pic path={c.coverPath} name={c.title} className="ccover" />
                <div className="cbody">
                  <span className={'cstate ' + st}>{stateLabel(c, st)}</span>
                  <b>{c.title}</b>
                  <span className="muted small">{st === 'closed' ? 'Résultats disponibles' : st === 'soon' ? 'Ouverture bientôt' : `Fin dans ${timeLeft(c.end)}`} · {r.list.length} candidats</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
