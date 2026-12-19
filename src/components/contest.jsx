import { photoUrl, fcfa } from '../lib/store'

export const toLocalInput = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16) }
export const fmtDate = (ms) => new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export function timeLeft(end, at = Date.now()) {
  const m = Math.max(0, end - at)
  const d = Math.floor(m / 86400000), h = Math.floor((m % 86400000) / 3600000), mi = Math.floor((m % 3600000) / 60000)
  if (d > 0) return `${d} j ${h} h`
  if (h > 0) return `${h} h ${mi} min`
  return `${mi} min`
}

export function Pic({ path, name, className = 'cpic' }) {
  const u = photoUrl(path)
  return u ? <img className={className} src={u} alt={name ? `Photo : ${name}` : ''} loading="lazy" /> : <span className={className + ' ph'} aria-hidden="true">{(name || '?').trim().charAt(0).toUpperCase()}</span>
}

export const stateLabel = (c, st) => (st === 'closed' ? 'Terminé' : st === 'registration' ? 'Inscriptions ouvertes' : st === 'results' ? 'Résultats' : st === 'soon' ? 'Bientôt' : st === 'live' ? 'Votes ouverts' : st === 'pending' ? 'En attente de validation' : st === 'rejected' ? 'Refusé' : 'Brouillon')

export function PriceTag({ c }) { return <span className="muted small">{fcfa(c.votePrice)} le vote</span> }

export const evStateLabel = (st) => (st === 'closed' ? 'Terminé' : st === 'live' ? 'Billets en vente' : st === 'pending' ? 'En attente de validation' : st === 'rejected' ? 'Refusé' : 'Brouillon')
export const fmtDay = (ms) => new Date(ms).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Lieu de l'événement : la ville n'est ajoutée que si elle n'est pas déjà dans le nom du lieu. */
export const evPlace = (e) => {
  const v = (e.venue || '').trim(), c = (e.city || '').trim()
  return !c || v.toLowerCase().includes(c.toLowerCase()) ? v || c : v ? `${v}, ${c}` : c
}
