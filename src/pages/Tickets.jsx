import { Link } from 'react-router-dom'
import { PageHead } from '../components/Mascot'
import { usePageMeta } from '../lib/seo'
import { useDb, ticketsOn, publicEvents } from '../lib/store'
import { Empty } from '../components/ui'
import { EventCard } from '../components/HomeBlocks'

export default function Tickets() {
  usePageMeta({ title: 'Billets d’événements', description: 'Achète tes billets de concerts et d’événements par Mobile Money, avec QR code, sur VibeStore.' })
  const db = useDb()
  if (!ticketsOn(db)) return <><h1 className="h1">Billets</h1><Empty>La billetterie ouvre bientôt.</Empty></>
  const list = publicEvents(db)
  return (
    <>
      <PageHead title="Billets" variant="max-present-top" size={96} fade left />
      {list.length === 0 ? <Empty>Aucun événement en vente pour le moment.</Empty> : (
        <div className="cgrid">
          {list.map((e) => <EventCard key={e.id} e={e} db={db} />)}
        </div>
      )}
    </>
  )
}
