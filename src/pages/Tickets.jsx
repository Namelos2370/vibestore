import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'

export default function Tickets() {
  usePageMeta({ title: 'Billets d’événements', description: 'Achète tes billets de concerts et d’événements par Mobile Money, avec QR code, sur VibeStore.' })
  return (
    <>
      <h1 className="h1">Billets</h1>
      <span className="badge soon">Bientôt disponible</span>
      <p className="lead">Concerts, soirées, festivals : achète ton billet par Mobile Money et présente ton QR code à l’entrée.</p>
      <section className="panel">
        <h2>Tu organises un événement ?</h2>
        <p className="muted">La vente de billets arrive après les concours. Tu pourras créer ton événement gratuitement, fixer tes tarifs, suivre les ventes et contrôler les entrées au scanner. VibeStore prélève une commission sur chaque billet vendu.</p>
        <p>En attendant, tu peux déjà lancer un <Link to="/organisateur">concours avec votes payants</Link>.</p>
      </section>
    </>
  )
}
