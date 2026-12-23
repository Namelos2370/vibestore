// Suppression de son propre compte, ou d'un inscrit par l'équipe ({ userId }) : données personnelles effacées, justificatifs comptables conservés sur un compte anonyme.
import { SB_URL, env, serviceHeaders, userFromToken } from './_gutouch.js'
import { logError } from './_log.js'

async function run(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST seulement' })
  const e = env()
  if (!e.service) return res.status(503).json({ error: 'Suppression indisponible pour le moment. Écris-nous.' })
  const user = await userFromToken(req)
  if (!user) return res.status(401).json({ error: 'Reconnecte-toi, puis réessaie.' })
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const target = body.userId ? String(body.userId) : user.id
  const byAdmin = target !== user.id
  const H = serviceHeaders(e.service)
  if (byAdmin) {
    if (!/^[0-9a-f-]{36}$/i.test(target)) return res.status(400).json({ error: 'Compte invalide.' })
    const p = await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${user.id}&select=role`, { headers: H }).then((r) => r.json()).catch(() => [])
    if (p?.[0]?.role !== 'admin') return res.status(403).json({ error: 'Action réservée à l’équipe VibeStore.' })
  } else if (String(body.confirm || '').trim().toLowerCase() !== String(user.email || '').toLowerCase()) return res.status(400).json({ error: 'L’adresse e-mail saisie ne correspond pas à ton compte.' })
  const a = await fetch(`${SB_URL}/rest/v1/rpc/${byAdmin ? 'admin_anonymize_account' : 'anonymize_account'}`, { method: 'POST', headers: H, body: JSON.stringify({ p_user: target }) })
  if (!a.ok) {
    const j = await a.json().catch(() => ({}))
    if (j.code === 'P0001') return res.status(409).json({ error: j.message })
    if (j.code === 'PGRST202') return res.status(503).json({ error: 'Lance d’abord le fichier SQL v1.31 dans Supabase.' })
    await logError('delete-account', j.message || `anonymize ${a.status}`)
    return res.status(502).json({ error: 'La suppression n’a pas pu se faire. Écris-nous et nous la ferons.' })
  }
  // l'identifiant de connexion est effacé (e-mail, mot de passe, sessions) ; la ligne technique reste pour les justificatifs
  const d = await fetch(`${SB_URL}/auth/v1/admin/users/${target}`, { method: 'DELETE', headers: H, body: JSON.stringify({ should_soft_delete: true }) })
  if (!d.ok) {
    await logError('delete-account', `connexion non effacée (${d.status}) pour le compte ${target}`)
    return res.status(502).json({ error: byAdmin ? 'Les données sont effacées, mais la connexion n’a pas pu être supprimée. Supprime ce compte dans Supabase, Authentication, Users.' : 'Tes données sont effacées, mais ta connexion n’a pas pu être fermée. L’équipe est prévenue et va terminer.' })
  }
  return res.status(200).json({ ok: true })
}

export default async function handler(req, res) {
  try { return await run(req, res) } catch (err) {
    await logError('delete-account', err)
    if (!res.headersSent) return res.status(500).json({ error: 'Erreur serveur. Réessaie ou écris-nous.' })
  }
}
