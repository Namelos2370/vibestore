// Envoi push AUTOMATIQUE : appelé par la base de données (Supabase) quand une annonce automatique est créée
// (concours publié, votes ouverts, résultats, événement publié). Protégé par un secret partagé.
// Variables Vercel : PUSH_HOOK_SECRET (le même que dans la base), VAPID_PRIVATE_KEY, SUPABASE_SERVICE_ROLE_KEY
import crypto from 'node:crypto'
import { pushToAll } from './_push.js'

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y) }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST seulement' })
  const secret = String(process.env.PUSH_HOOK_SECRET || '').trim()
  const priv = process.env.VAPID_PRIVATE_KEY
  const service = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!secret || !priv || !service) return res.status(503).json({ error: 'Push automatique non configuré.' })
  if (!same(req.headers['x-hook-secret'] || '', secret)) return res.status(401).json({ error: 'Refusé.' })
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  if (!String(body.title || '').trim()) return res.status(400).json({ error: 'Titre manquant.' })
  try { return res.status(200).json(await pushToAll(body, service, priv)) } catch (e) { return res.status(502).json({ error: String(e.message || e).slice(0, 160) }) }
}
