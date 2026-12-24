import { useState } from 'react'
import { setMyPromo } from '../lib/store'

/** Question posée une seule fois à l'organisateur : accepte-t-il les offres par e-mail ? Rien n'est coché d'avance. */
export default function PromoConsent({ user }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!user || user.promoAsked) return null
  const answer = async (ok) => { setBusy(true); setErr(''); try { await setMyPromo(user, ok) } catch (e) { setErr(e.message); setBusy(false) } }
  return (
    <section className="panel acct">
      <h2>Recevoir nos offres par e-mail ?</h2>
      <p className="muted small">Promotions et conseils pour les organisateurs, envoyés à {user.email}. Tu peux arrêter à tout moment.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row wrap">
        <button className="btn buy small" type="button" disabled={busy} onClick={() => answer(true)}>Oui, je veux bien</button>
        <button className="btn ghost small" type="button" disabled={busy} onClick={() => answer(false)}>Non merci</button>
      </div>
    </section>
  )
}
