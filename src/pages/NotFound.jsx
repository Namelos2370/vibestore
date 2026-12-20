import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import Mascot from '../components/Mascot'

export default function NotFound() {
  usePageMeta({ title: 'Page introuvable', description: 'Cette page n’existe pas ou a été déplacée.', noindex: true })
  return (
    <section className="notfound">
      <div className="nffox"><Mascot variant="bot-bag" mood="peek" size={170} /></div>
      <p className="eyebrow">Erreur 404</p>
      <h1>Cette page n’existe pas</h1>
      <p className="lead">Le lien est peut-être incorrect, ou le contenu a été retiré. Reviens à la musique.</p>
      <div className="row">
        <Link className="btn buy big" to="/">Retour à l’accueil</Link>
        <Link className="btn ghost big" to="/decouvrir">Regarder les clips</Link>
        <Link className="btn ghost big" to="/concours">Voir les concours</Link>
      </div>
    </section>
  )
}
