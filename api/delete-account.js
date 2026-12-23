// Suppression de son propre compte : données personnelles effacées, justificatifs comptables conservés sur un compte anonyme.
import { SB_URL, env, serviceHeaders, userFromToken } from './_gutouch.js'
import { logError } from './_log.js'

async function run(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST seulement' })
  const e = env()
  if (!e.service) return res.status(503).json({ error: 'Suppression indisponible pour le moment. Écris-nous.' })
  const user = await userFromToken(req)
  if (!user) return res.status(401).json({ error: 'Reconnecte-toi, puis réessaie.' })
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  if (String(body.confirm || '').trim().toLowerCase() !== String(user.email || '').toLowerCase()) return res.status(400).json({ error: 'L’adresse e-mail saisie ne correspond pas à ton compte.' })
  const H = serviceHeaders(e.service)
  const a = await fetch(`${SB_URL}/rest/v1/rpc/anonymize_account`, { method: 'POST', headers: H, body: JSON.stringify({ p_user: user.id }) })
  if (!a.ok) {
    const j = await a.json().catch(() => ({}))
    if (j.code === 'P0001') return res.status(409).json({ error: j.message })
    await logError('delete-account', j.message || `anonymize ${a.status}`)
    return res.status(502).json({ error: 'La suppression n’a pas pu se faire. Écris-nous et nous la ferons.' })
  }
  // l'identifiant de connexion est effacé (e-mail, mot de passe, sessions) ; la ligne technique reste pour les justificatifs
  const d = await fetch(`${SB_URL}/auth/v1/admin/users/${user.id}`, { method: 'DELETE', headers: H, body: JSON.stringify({ should_soft_delete: true }) })
  if (!d.ok) {
    await logError('delete-account', `connexion non effacée (${d.status}) pour le compte ${user.id}`)
    return res.status(502).json({ error: 'Tes données sont effacées, mais ta connexion n’a pas pu être fermée. L’équipe est prévenue et va terminer.' })
  }
  return res.status(200).json({ ok: true })
}

export default async function handler(req, res) {
  try { return await run(req, res) } catch (err) {
    await logError('delete-account', err)
    if (!res.headersSent) return res.status(500).json({ error: 'Erreur serveur. Réessaie ou écris-nous.' })
  }
}
