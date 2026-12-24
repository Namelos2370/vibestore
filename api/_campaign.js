// E-mails aux organisateurs (fichier interne, pas une route) : appelé par /api/notify?action=mail | mail-test | stop.
import { SB_URL, SB_ANON, env, serviceHeaders, userFromToken } from './_gutouch.js'
import { transport, smtp, esc, SITE, REPLY, FROM } from './_mail.js'

const UUID = /^[0-9a-f-]{36}$/i
const H = () => serviceHeaders(env().service)
const rest = (path, opt = {}) => fetch(`${SB_URL}/rest/v1/${path}`, { headers: H(), ...opt })

export function buildCampaign(c, who) {
  const promo = c.kind === 'promo'
  const url = !c.cta_url ? '' : c.cta_url.startsWith('/') ? SITE + c.cta_url : c.cta_url
  const stop = `${SITE}/desabonnement?t=${who.token || ''}`
  const why = promo ? 'Tu reçois cet e-mail parce que tu as accepté les offres et conseils de VibeStore.' : 'Tu reçois cette information parce que tu organises un concours ou un événement sur VibeStore.'
  const hello = `Bonjour ${String(who.name || '').replace(/\s+/g, ' ').trim()}`.trim() + ','
  const paras = String(c.body).split(/\n{2,}/).map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 14px;">${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('')
  const html = `<div style="background:#F7F5FC;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #D9D1EC;border-radius:16px;padding:28px 24px;color:#1B1530;">
    <div style="font-size:22px;font-weight:700;margin-bottom:20px;">VibeStore</div>
    <h2 style="font-size:20px;margin:0 0 14px;">${esc(c.subject)}</h2>
    <p style="font-size:15px;line-height:1.6;margin:0 0 14px;">${esc(hello)}</p>
    ${paras}
    ${url ? `<p style="margin:20px 0 6px;"><a href="${esc(url)}" style="display:inline-block;background:#6D3DF5;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:12px;">${esc(c.cta_label)}</a></p>` : ''}
  </div>
  <p style="max-width:520px;margin:14px auto 0;text-align:center;font-size:12px;line-height:1.5;color:#5A5376;">${esc(why)}${promo ? `<br><a href="${esc(stop)}" style="color:#5A5376;">Ne plus recevoir ces e-mails</a>` : ''}<br>ETS VibeStore - Powered by Blue Energy</p>
</div>`
  const text = [hello, c.body, url ? `${c.cta_label} : ${url}` : '', why, promo ? `Ne plus recevoir ces e-mails : ${stop}` : '', 'ETS VibeStore'].filter(Boolean).join('\n\n')
  const headers = promo && who.token ? { 'List-Unsubscribe': `<${SITE}/api/notify?action=stop&t=${who.token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {}
  return { from: FROM, replyTo: REPLY, to: who.email, subject: String(c.subject).replace(/[\r\n]+/g, ' '), html, text, headers }
}

/** Désinscription en un clic depuis la messagerie. */
export async function stop(req, res) {
  const t = String(req.query.t || '')
  if (!UUID.test(t)) return res.status(400).json({ error: 'Lien invalide.' })
  const r = await rest('rpc/stop_promo', { method: 'POST', body: JSON.stringify({ p_token: t }) })
  return res.status(r.ok ? 200 : 502).json({ ok: r.ok })
}

export async function mail(req, res) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  const chk = token && await fetch(`${SB_URL}/rest/v1/rpc/is_admin`, { method: 'POST', headers: { apikey: SB_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' })
  if (!chk || !chk.ok || (await chk.json()) !== true) return res.status(403).json({ error: 'Réservé à l’équipe VibeStore.' })
  const [user, pass] = smtp()
  if (!user || !pass || !env().service) return res.status(503).json({ error: 'L’envoi d’e-mails n’est pas configuré sur le serveur (SMTP_USER, SMTP_PASS).' })
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const tr = transport(user, pass)
  if (req.query.action === 'mail-test') {
    const me = await userFromToken(req)
    if (!me?.email) return res.status(400).json({ error: 'Ton compte n’a pas d’adresse e-mail.' })
    const c = { kind: b.kind === 'promo' ? 'promo' : 'update', subject: String(b.subject || '').slice(0, 120), body: String(b.body || '').slice(0, 4000), cta_label: String(b.ctaLabel || '').slice(0, 40), cta_url: String(b.ctaUrl || '').slice(0, 500) }
    try { await tr.sendMail({ ...buildCampaign(c, { name: me.user_metadata?.name || '', email: me.email }), subject: `[Test] ${c.subject}`.replace(/[\r\n]+/g, ' ') }) } catch (e) { return res.status(502).json({ error: 'Envoi refusé : ' + String(e.message || e).slice(0, 160) }) }
    return res.status(200).json({ to: me.email })
  }
  const id = String(b.id || '')
  if (!UUID.test(id)) return res.status(400).json({ error: 'Envoi introuvable.' })
  const c = (await (await rest(`email_campaigns?id=eq.${id}&select=*`)).json().catch(() => []))[0]
  if (!c) return res.status(404).json({ error: 'Envoi introuvable.' })
  const cl = await rest('rpc/claim_campaign', { method: 'POST', body: JSON.stringify({ p_id: id, p_n: 5 }) })
  if (!cl.ok) return res.status(502).json({ error: 'Liste des destinataires indisponible.' })
  const people = await cl.json()
  const mark = (uid, status) => rest(`email_sends?campaign_id=eq.${id}&user_id=eq.${uid}`, { method: 'PATCH', body: JSON.stringify({ status, at: new Date().toISOString() }) })
  let sent = 0, failed = 0, stopMsg = ''
  for (const p of people) {
    if (stopMsg) { await mark(p.user_id, 'pending'); continue }
    try { await tr.sendMail(buildCampaign(c, p)); sent++; await mark(p.user_id, 'sent') } catch (e) {
      const m = String((e && e.message) || e)
      // adresse refusée : on passe à la suivante ; panne ou limite du jour : on arrête et on garde le reste en attente
      if (e && e.code === 'EENVELOPE' && e.responseCode >= 550 && e.responseCode <= 553 && !/limit|quota|exceed|credit/i.test(m)) { failed++; await mark(p.user_id, 'failed') }
      else { stopMsg = m.slice(0, 160); await mark(p.user_id, 'pending') }
    }
  }
  if (stopMsg) console.error('[campaign]', stopMsg)
  return res.status(200).json({ sent, failed, done: people.length === 0, stopped: stopMsg })
}
