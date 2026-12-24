// Envoi des notifications push (fonction serverless Vercel).
// Variables d'environnement à définir sur Vercel :
//   VAPID_PRIVATE_KEY         clé privée de signature (jamais dans le code)
//   SUPABASE_SERVICE_ROLE_KEY clé « service_role » de Supabase (jamais dans le code)
// Facultatives : VAPID_PUBLIC_KEY, VAPID_SUBJECT, SUPABASE_URL, SUPABASE_ANON_KEY
import { pushToAll } from './_push.js'
import { mail, stop } from './_campaign.js'

const SB_URL = String(process.env.SUPABASE_URL || '').trim().replace(/[\s./]+$/, '') || 'https://vijpixbrxmnslkaiumxm.supabase.co'
const SB_ANON = process.env.SUPABASE_ANON_KEY || 'sb_publishable_W_jvIbb_vRZxd44hZw3h9w_EolmVPJm'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST seulement' })
  const action = req.query?.action
  if (action === 'stop') return stop(req, res)
  if (action === 'mail' || action === 'mail-test') return mail(req, res)
  const priv = process.env.VAPID_PRIVATE_KEY
  const service = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!priv || !service) return res.status(503).json({ error: 'Notifications push non configurées sur le serveur.' })

  // 1) Seul un admin connecté peut déclencher un envoi.
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'Non connecté.' })
  const chk = await fetch(`${SB_URL}/rest/v1/rpc/is_admin`, {
    method: 'POST', headers: { apikey: SB_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}',
  })
  if (!chk.ok || (await chk.json()) !== true) return res.status(403).json({ error: 'Réservé à l’équipe VibeStore.' })

  // 2) Message
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const title = String(body.title || '').slice(0, 120)
  if (!title) return res.status(400).json({ error: 'Titre manquant.' })

  try { return res.status(200).json(await pushToAll({ title, body: body.body, url: body.url }, service, priv)) } catch (e) { return res.status(502).json({ error: String(e.message || e).slice(0, 160) }) }
}
