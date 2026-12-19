import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, contestsOn, publicContests } from '../lib/store'
import { Empty } from '../components/ui'
import { ContestCard } from '../components/HomeBlocks'

export default function Contests() {
  usePageMeta({ title: 'Concours et votes', description: 'Vote pour tes candidats préférés : concours, élections de miss, talents et événements. Chaque vote soutient le candidat et l’organisateur.' })
  const db = useDb()
  if (!contestsOn(db)) return <Empty>Les concours ouvrent bientôt.</Empty>
  const list = publicContests(db)
  return (
    <>
      <h1 className="h1">Concours</h1>
      {list.length === 0 ? <Empty>Aucun concours en cours pour le moment.</Empty> : (
        <div className="cgrid">
          {list.map((c) => <ContestCard key={c.id} c={c} db={db} />)}
        </div>
      )}
    </>
  )
}
