// Création d'un compte artiste par l'équipe : fiche + email généré + mot de passe provisoire, compte déjà confirmé.
// Réservé aux administrateurs (jeton Supabase du navigateur). Le compte est relié à la fiche par le déclencheur handle_new_user().
import crypto from 'node:crypto'
import { SB_URL, env, serviceHeaders, userFromToken } from './_gutouch.js'
import resetPassword from './_reset-artist-password.js'

const DOMAIN = 'artistes.vibestore-distr.store'
const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 30) || 'artiste'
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
  const name = String(body.name || '').trim().slice(0, 80)
  if (!name) return res.status(400).json({ error: 'Indique le nom de l’artiste.' })
  const genre = String(body.genre || '').trim().slice(0, 60), bio = String(body.bio || '').trim().slice(0, 500)

  const dup = await fetch(`${SB_URL}/rest/v1/artists?select=id&name=ilike.${encodeURIComponent(name.replace(/[%_]/g, ''))}&limit=1`, { headers: H }).then((r) => r.json()).catch(() => [])
  if (dup?.length) return res.status(400).json({ error: 'Un artiste porte déjà ce nom.' })

  const base = slug(name)
  let email = `${base}@${DOMAIN}`
  for (let i = 2; i < 50; i++) {
    const t = await fetch(`${SB_URL}/rest/v1/profiles?select=id&email=eq.${encodeURIComponent(email)}&limit=1`, { headers: H }).then((r) => r.json()).catch(() => [])
    if (!t?.length) break
    email = `${base}${i}@${DOMAIN}`
  }

  const ins = await fetch(`${SB_URL}/rest/v1/artists`, { method: 'POST', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ name, genre, bio }) })
  const rows = await ins.json().catch(() => null)
  if (!ins.ok || !rows?.[0]) return res.status(400).json({ error: (rows && rows.message) || 'Création de la fiche impossible.' })
  const artist = rows[0]
  const undo = async () => {
    await fetch(`${SB_URL}/rest/v1/artist_invites?artist_id=eq.${artist.id}`, { method: 'DELETE', headers: H }).catch(() => {})
    await fetch(`${SB_URL}/rest/v1/artists?id=eq.${artist.id}`, { method: 'DELETE', headers: H }).catch(() => {})
  }
  const inv = await fetch(`${SB_URL}/rest/v1/artist_invites`, { method: 'POST', headers: H, body: JSON.stringify({ artist_id: artist.id, email }) })
  if (!inv.ok) { await undo(); return res.status(400).json({ error: 'Invitation impossible (email déjà utilisé ?).' }) }

  const pwd = password()
  const au = await fetch(`${SB_URL}/auth/v1/admin/users`, { method: 'POST', headers: H, body: JSON.stringify({ email, password: pwd, email_confirm: true, user_metadata: { name } }) })
  if (!au.ok) {
    await undo()
    const j = await au.json().catch(() => ({}))
    return res.status(502).json({ error: 'Création du compte impossible : ' + String(j.msg || j.message || j.error_description || au.status).slice(0, 160) })
  }
  return res.status(200).json({ artist, email, password: pwd })
}

export default async function handler(req, res) {
  if (req.query?.action === 'reset') return resetPassword(req, res)
  try { return await run(req, res) } catch (err) {
    console.error('[create-artist] erreur', err)
    if (!res.headersSent) return res.status(500).json({ error: 'Erreur serveur : ' + String((err && err.message) || err).slice(0, 200) })
  }
}
