import { Component } from 'react'
import { reportError } from '../lib/errors'

/** Si une page plante, on affiche un message clair au lieu d'un écran blanc, et l'équipe est prévenue. */
export default class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err, info) { reportError(err, info && info.componentStack) }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="wrap crash" role="alert">
        <h1 className="h1">Cette page a rencontré un problème</h1>
        <p className="muted">L’équipe VibeStore est prévenue. Recharge la page : si tu venais de payer, ton achat n’est pas perdu, il apparaîtra dans ton compte.</p>
        <div className="row wrap">
          <button className="btn buy" type="button" onClick={() => location.reload()}>Recharger la page</button>
          <a className="btn ghost" href="/">Retour à l’accueil</a>
        </div>
      </main>
    )
  }
}
