import { Link } from 'react-router-dom'
import { useDb, useUser, contestsOn, featuredFirst, catalog, fcfa, trialDaysLeft, MIN_PRICE } from '../lib/store'
import { AlbumCard, TrackRow, Empty, ClipCard } from '../components/ui'
import { PoweredBy, PartnerBand } from '../components/BlueEnergy'
import Dashboard from './Dashboard'
import { contactHref } from '../lib/site'
import { usePageMeta } from '../lib/seo'

export default function Home() {
  usePageMeta()
  const db = useDb()
  const user = useUser()
  const { soundAlbums: albums, sounds: tracks, clips } = catalog(db)
  if (user) return <Dashboard user={user} />
  const trending = [...tracks].sort((a, b) => b.plays - a.plays).slice(0, 5)
  const news = [...albums].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6)

  return (
    <>
      <section className="hero">
        <div className="herotext">
          <span className="eyebrow">Streaming et vente de musique</span>
          <h1>La musique d’ici, <em>écoutée et achetée</em> directement.</h1>
          <p className="lead">30 secondes gratuites sur chaque titre pendant 1 mois, puis tu achètes ce que tu aimes à partir de {fcfa(MIN_PRICE)}. Les artistes gardent l’essentiel.</p>
          <div className="row">
            <Link className="btn buy big" to="/decouvrir">Écouter maintenant</Link>
            <Link className="btn ghost big" to="/compte">Créer mon compte gratuit</Link>
          </div>
          <PoweredBy />
        </div>
        <img className="herologo" src="/logo.jpg" alt="Logo VibeStore : casque audio et panier" width="420" height="420" />
      </section>

      <section>
        <h2>Sons en tendance</h2>
        {trending.length ? <ul className="tracks">{trending.map((t) => <TrackRow key={t.id} t={t} />)}</ul> : <Empty>Les premiers titres arrivent bientôt.</Empty>}
      </section>

      {clips.length > 0 && (
        <section>
          <h2>Clips</h2>
          <div className="clipgrid">{featuredFirst(db, [...clips].sort((a, b) => (b.plays || 0) - (a.plays || 0))).slice(0, 3).map((t) => <ClipCard key={t.id} t={t} />)}</div>
          <p className="muted small"><Link to="/clips">Tous les clips</Link></p>
        </section>
      )}

      <section>
        <h2>Nouveautés</h2>
        {news.length ? <div className="grid">{news.map((al) => <AlbumCard key={al.id} al={al} />)}</div> : <Empty>Les premières sorties arrivent bientôt.</Empty>}
      </section>

      <PartnerBand />

      <section className="band">
        <h2>Tu es artiste ?</h2>
        <ul className="plain">
          <li>VibeStore distribue ta musique : nous créons ton compte et mettons tes titres en ligne.</li>
          <li>Tu fixes tes prix en FCFA, à partir de {fcfa(MIN_PRICE)}.</li>
          <li>Tu suis tes écoutes et tes ventes dans ton studio.</li>
        </ul>
        {contactHref()
          ? <p><a className="btn buy big" href={contactHref()} rel="noopener">Distribuer ma musique</a></p>
          : <p><Link className="btn buy big" to="/compte">Distribuer ma musique</Link></p>}
      </section>
      {contestsOn(db) && (
        <section className="band">
          <h2>Concours et votes</h2>
          <p className="muted">Vote pour ton candidat préféré, ou organise ton propre concours (miss, talents, élections) : création gratuite, votes payés par Mobile Money.</p>
          <div className="row"><Link className="btn buy big" to="/concours">Voir les concours</Link><Link className="btn ghost big" to="/organisateur">Organiser un concours</Link></div>
        </section>
      )}
      <section className="cta">
        <h2>Prêt à écouter ?</h2>
        <p className="muted">30 secondes gratuites sur chaque titre. Crée ton compte en une minute.</p>
        <div className="row"><Link className="btn buy big" to="/compte">Créer mon compte gratuit</Link><Link className="btn ghost big" to="/decouvrir">Écouter les sons</Link></div>
      </section>
    </>
  )
}
