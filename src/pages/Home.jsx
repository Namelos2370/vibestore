import { Link } from 'react-router-dom'
import { useDb, useUser, contestsOn, ticketsOn, featuredFirst, catalog, fcfa, trialDaysLeft, MIN_PRICE } from '../lib/store'
import { AlbumCard, TrackRow, Empty, ClipCard } from '../components/ui'
import { EntryTiles, ContestsShelf, EventsShelf } from '../components/HomeBlocks'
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
  const news = [...albums].sort((a, b) => b.createdAt - a.createdAt).slice(0, 10)
  const freshClips = [...clips].sort((a, b) => (b.album.createdAt || 0) - (a.album.createdAt || 0)).slice(0, 4)

  return (
    <>
      <section className="hero">
        <div className="herotext">
          <span className="eyebrow">Musique · Concours · Billets</span>
          <h1>Ta plateforme d’ici : <em>musique, concours et billets.</em></h1>
          <p className="lead">Écoute et achète la musique des artistes d’ici, vote pour tes candidats préférés et réserve tes billets d’événements. Tout se paie par Mobile Money, à partir de {fcfa(MIN_PRICE)}.</p>
          <div className="row">
            <Link className="btn buy big" to="/compte">Créer mon compte gratuit</Link>
            <Link className="btn ghost big" to="/decouvrir">Écouter maintenant</Link>
          </div>
          <PoweredBy />
        </div>
        <img className="herologo" src="/logo.jpg" alt="Logo VibeStore : casque audio et panier" width="420" height="420" />
      </section>

      <EntryTiles />
      <ContestsShelf />
      <EventsShelf />

      <section className="mrowsec">
        <div className="mrowhead"><h2>Nouveautés musique</h2><Link className="linkbtn" to="/explorer">Voir tout</Link></div>
        {news.length ? <div className="mscroll">{news.map((al) => <AlbumCard key={al.id} al={al} />)}</div> : <Empty>Les premières sorties arrivent bientôt.</Empty>}
      </section>

      {freshClips.length > 0 && (
        <section>
          <h2>Clips</h2>
          <div className="clipgrid">{freshClips.map((t) => <ClipCard key={t.id} t={t} />)}</div>
        </section>
      )}

      <section>
        <h2>Sons en tendance</h2>
        {trending.length ? <ul className="tracks">{trending.map((t) => <TrackRow key={t.id} t={t} />)}</ul> : <Empty>Les premiers titres arrivent bientôt.</Empty>}
      </section>

      <PartnerBand />

      <section className="band">
        <h2>Tu crées, VibeStore diffuse</h2>
        <div className="who">
          <div>
            <h3>Artiste</h3>
            <p className="muted small">Nous créons ton compte et mettons tes sons et clips en ligne. Tu fixes tes prix à partir de {fcfa(MIN_PRICE)} et tu suis tes ventes dans ton studio.</p>
            {contactHref()
              ? <a className="btn buy" href={contactHref()} rel="noopener">Distribuer ma musique</a>
              : <Link className="btn buy" to="/compte">Distribuer ma musique</Link>}
          </div>
          {contestsOn(db) && (
            <div>
              <h3>Organisateur de concours</h3>
              <p className="muted small">Miss, talents, élections : création gratuite, votes payés par Mobile Money, résultats en direct.</p>
              <Link className="btn buy" to="/organisateur">Organiser un concours</Link>
            </div>
          )}
          {ticketsOn(db) && (
            <div>
              <h3>Organisateur d’événements</h3>
              <p className="muted small">Vends tes billets en ligne avec QR code, suis les ventes et scanne les entrées avec ton téléphone.</p>
              <Link className="btn buy" to="/organisateur/evenements">Vendre des billets</Link>
            </div>
          )}
        </div>
      </section>

      <section className="cta">
        <h2>Prêt à commencer ?</h2>
        <p className="muted">Crée ton compte gratuit en une minute : écoute, vote et achète tes billets.</p>
        <div className="row"><Link className="btn buy big" to="/compte">Créer mon compte gratuit</Link><Link className="btn ghost big" to="/decouvrir">Découvrir</Link></div>
      </section>
    </>
  )
}
