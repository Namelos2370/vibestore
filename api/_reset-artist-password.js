// Réinitialisation du mot de passe d'un artiste par l'équipe : génère un nouveau mot de passe provisoire.
// (Les comptes artistes ont un email technique sans boîte de réception : l'envoi d'un lien par email n'est pas possible.)
import crypto from 'node:crypto'
import { SB_URL, env, serviceHeaders, userFromToken } from './_gutouch.js'

const ALPHA = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
const password = () => Array.from(crypto.randomBytes(10), (b) => ALPHA[b % ALPHA.length]).join('')

async function run(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST seulement' })
  const e = env()
  if (!e.service) return res.status(503).json({ error: 'Clé SUPABASE_SERVICE_ROLE_KEY manquante sur le serveur (Vercel).' })
  const H = serviceHeaders(e.service)
  const user = await userFromToken(req)
  if (!user) return res.status(401).json({ error: 'Connecte-toi.' })
  const prof = await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${user.id}&select=role`, { headers: H }).then((r) => r.json()).catch(() => [])
  if (prof?.[0]?.role !== 'admin') return res.status(403).json({ error: 'Action réservée à l’équipe VibeStore.' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const artistId = String(body.artistId || '')
  if (!/^[0-9a-f-]{36}$/i.test(artistId)) return res.status(400).json({ error: 'Artiste invalide.' })
  const rows = await fetch(`${SB_URL}/rest/v1/artists?id=eq.${artistId}&select=user_id`, { headers: H }).then((r) => r.json()).catch(() => [])
  const uid = rows?.[0]?.user_id
  if (!uid) return res.status(404).json({ error: 'Cet artiste n’a pas encore de compte actif.' })
  const pwd = password()
  const r = await fetch(`${SB_URL}/auth/v1/admin/users/${uid}`, { method: 'PUT', headers: H, body: JSON.stringify({ password: pwd }) })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    return res.status(502).json({ error: 'Réinitialisation impossible : ' + String(j.msg || j.message || r.status).slice(0, 160) })
  }
  const em = await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${uid}&select=email`, { headers: H }).then((x) => x.json()).catch(() => [])
  return res.status(200).json({ email: em?.[0]?.email || '', password: pwd })
}

export default async function handler(req, res) {
  try { return await run(req, res) } catch (err) {
    console.error('[reset-artist-password] erreur', err)
    if (!res.headersSent) return res.status(500).json({ error: 'Erreur serveur : ' + String((err && err.message) || err).slice(0, 200) })
  }
}
