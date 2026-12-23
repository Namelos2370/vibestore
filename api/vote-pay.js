// Démarre le paiement Mobile Money d'un lot de votes : vote « en attente » puis demande de paiement au votant.
// La confirmation passe par les mêmes /api/pay-callback et /api/pay-status que les achats (finalize_order conclut aussi les votes).
import crypto from 'node:crypto'
import { SB_URL, env, configured, serviceHeaders, userFromToken, startTransaction, finalize } from './_gutouch.js'
import { logError } from './_log.js'

async function run(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST seulement' })
  const e = env()
  if (!configured(e)) return res.status(503).json({ error: 'Le paiement n’est pas encore configuré sur le serveur.' })
  const user = await userFromToken(req) // compte facultatif : on peut voter sans compte
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const method = body.method === 'om' ? 'om' : body.method === 'momo' ? 'momo' : ''
  const phone = String(body.phone || '').replace(/[\s+]/g, '').replace(/^237/, '')
  const qty = Math.round(Number(body.qty))
  const cand = String(body.candidate || '')
  if (!method) return res.status(400).json({ error: 'Choisis MTN Mobile Money ou Orange Money.' })
  if (!/^6\d{8}$/.test(phone)) return res.status(400).json({ error: 'Numéro Mobile Money invalide (9 chiffres, par exemple 670000000).' })
  if (!(qty >= 1 && qty <= 1000)) return res.status(400).json({ error: 'Choisis entre 1 et 1000 votes.' })
  if (!/^[0-9a-f-]{36}$/i.test(cand)) return res.status(400).json({ error: 'Candidat invalide.' })

  const ref = crypto.randomUUID()
  // le prix vient de la base, jamais du navigateur
  const rpc = await fetch(`${SB_URL}/rest/v1/rpc/create_pending_vote`, { method: 'POST', headers: serviceHeaders(e.service), body: JSON.stringify({ p_user: user ? user.id : null, p_phone: phone, p_candidate: cand, p_qty: qty, p_method: method, p_ref: ref }) })
  const row = await rpc.json().catch(() => null)
  if (!rpc.ok) {
    const m = (row && row.message) || ''
    if (/permission denied/i.test(m)) return res.status(500).json({ error: 'Configuration serveur : clé SUPABASE_SERVICE_ROLE_KEY incorrecte ou schéma v1.9 non exécuté.' })
    return res.status(400).json({ error: m || 'Vote impossible.' })
  }
  const total = row && row.amount
  if (!(total > 0)) return res.status(400).json({ error: 'Montant invalide.' })

  const prof = user ? await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${user.id}&select=name`, { headers: serviceHeaders(e.service) }).then((r) => r.json()).catch(() => []) : []
  const origin = process.env.PUBLIC_URL || `https://${req.headers['x-forwarded-host'] || req.headers.host}`
  let tx
  try {
    tx = await startTransaction({ ref, amount: total, phone, method, email: user ? user.email : '', name: prof?.[0]?.name, callback: `${origin}/api/pay-callback` })
  } catch (err) {
    await logError('vote-pay', err)
    await finalize(ref, false)
    return res.status(502).json({ error: 'L’opérateur de paiement est injoignable pour le moment. Réessaie dans un instant.' })
  }
  if (!tx.ok || tx.status === 'failed') {
    await finalize(ref, false)
    return res.status(502).json({ error: (tx.json && (tx.json.message || tx.json.detail)) || 'Le paiement a été refusé par l’opérateur.' })
  }
  if (tx.status === 'paid') await finalize(ref, true)
  return res.status(200).json({ ref, status: tx.status, total })
}

export default async function handler(req, res) {
  try { return await run(req, res) } catch (err) {
    await logError('vote-pay', err)
    if (!res.headersSent) return res.status(500).json({ error: 'Erreur serveur paiement : ' + String((err && err.message) || err).slice(0, 200) })
  }
}
