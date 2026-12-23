// Le navigateur demande l'état d'une commande (et on revérifie auprès de GuTouch si elle est encore en attente).
import { SB_URL, env, configured, serviceHeaders, userFromToken, checkStatus, finalize } from './_gutouch.js'

export default async function handler(req, res) {
  const e = env()
  if (!configured(e)) return res.status(503).json({ error: 'Paiement non configuré.' })
  const user = await userFromToken(req) // peut être absent : on peut voter sans compte
  const ref = String((req.query && req.query.ref) || '')
  if (!/^[0-9a-f-]{36}$/i.test(ref)) return res.status(400).json({ error: 'Référence invalide.' })
  const one = (table, col = 'user_id') => fetch(`${SB_URL}/rest/v1/${table}?provider_ref=eq.${ref}&${col}=${user ? 'eq.' + user.id : 'is.null'}&select=status`, { headers: serviceHeaders(e.service) }).then((r) => r.json()).then((x) => (Array.isArray(x) ? x : [])).catch(() => [])
  // une référence est soit un achat de musique, soit un lot de votes, soit une commande de billets
  // sans compte, seuls les votes sans compte sont consultables (la référence est un identifiant aléatoire)
  const get = async () => [...(user ? await one('purchases') : []), ...(user ? await one('tickets', 'buyer_id') : []), ...(await one('contest_votes'))]
  let rows = await get()
  if (!rows.length) return res.status(404).json({ error: 'Commande introuvable.' })
  if (rows.some((r) => r.status === 'pending')) {
    const st = await checkStatus(ref)
    if (st !== 'pending') { await finalize(ref, st === 'paid'); rows = await get() }
  }
  // un billet payé a le statut « valid » (puis « used » une fois scanné)
  const isPaid = (r) => ['paid', 'valid', 'used'].includes(r.status)
  const status = rows.every(isPaid) ? 'paid' : rows.some((r) => r.status === 'pending') ? 'pending' : 'failed'
  return res.status(200).json({ status })
}
