// E-mail de confirmation après un achat payé (fichier interne, pas une route).
// Variables Vercel : SMTP_USER et SMTP_PASS (identifiants SMTP Brevo) ; facultatives : SMTP_HOST, SMTP_PORT, MAIL_FROM.
// Sans ces variables, rien n'est envoyé et le paiement fonctionne normalement.
import nodemailer from 'nodemailer'
import { SB_URL, env, serviceHeaders } from './_gutouch.js'

export const SITE = (process.env.PUBLIC_URL || 'https://www.vibestore-distr.store').replace(/\/$/, '')
export const FROM = process.env.MAIL_FROM || 'VibeStore <no-reply@vibestore-distr.store>'
export const REPLY = process.env.MAIL_REPLY_TO || 'contactvibstore237@gmail.com'
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const line = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim()
const fcfa = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FCFA'
const when = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Africa/Douala', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function layout({ title, intro, rows, total, cta, url, note, ref }) {
  return `<div style="background:#F7F5FC;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #D9D1EC;border-radius:16px;padding:28px 24px;color:#1B1530;">
    <div style="font-size:22px;font-weight:700;margin-bottom:20px;">VibeStore</div>
    <h2 style="font-size:20px;margin:0 0 12px;">${esc(title)}</h2>
    <p style="font-size:15px;line-height:1.55;margin:0 0 16px;">${esc(intro)}</p>
    <table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px;margin:0 0 20px;">
      ${rows.map(([a, b]) => `<tr><td style="padding:9px 8px 9px 0;border-bottom:1px solid #EEEAF7;">${esc(a)}</td><td style="padding:9px 0;border-bottom:1px solid #EEEAF7;text-align:right;white-space:nowrap;">${esc(b)}</td></tr>`).join('')}
      <tr><td style="padding:11px 8px 0 0;font-weight:700;">Total payé</td><td style="padding:11px 0 0;text-align:right;font-weight:700;white-space:nowrap;">${esc(fcfa(total))}</td></tr>
    </table>
    <p style="margin:0 0 20px;"><a href="${esc(url)}" style="display:inline-block;background:#6D3DF5;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:12px;">${esc(cta)}</a></p>
    <p style="font-size:13px;line-height:1.5;color:#5A5376;margin:0 0 12px;">${esc(note)}</p>
    <p style="font-size:12px;color:#5A5376;margin:0;">Référence du paiement : ${esc(ref)}</p>
  </div>
  <p style="text-align:center;font-size:11px;color:#5A5376;margin:14px 0 0;">ETS VibeStore - Powered by Blue Energy</p>
</div>`
}

/** Prépare l'e-mail d'une commande payée. Renvoie null s'il n'y a rien à envoyer (vote, compte sans vraie boîte mail…). */
export async function buildReceipt(ref) {
  const H = serviceHeaders(env().service)
  const get = async (path) => { const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: H }); return r.ok ? r.json() : [] }
  const [tickets, purchases] = await Promise.all([
    get(`tickets?provider_ref=eq.${ref}&status=in.(valid,used)&select=buyer_id,event_id,type_id,price`),
    get(`purchases?provider_ref=eq.${ref}&status=eq.paid&select=user_id,item_type,item_id,amount`),
  ])
  const uid = tickets[0]?.buyer_id || purchases[0]?.user_id
  if (!uid) return null
  const who = (await get(`profiles?id=eq.${uid}&select=name,email`))[0]
  if (!who?.email || /@artistes\./i.test(who.email)) return null
  const hello = `Bonjour ${line(who.name) || ''}`.trim()
  if (tickets.length) {
    const [ev] = await get(`events?id=eq.${tickets[0].event_id}&select=title,venue,city,starts_at`)
    const types = await get(`ticket_types?id=in.(${[...new Set(tickets.map((t) => t.type_id))].join(',')})&select=id,name`)
    if (!ev) return null
    const rows = types.map((ty) => { const l = tickets.filter((t) => t.type_id === ty.id); return [`${l.length} × ${ty.name}`, fcfa(l.reduce((n, t) => n + t.price, 0))] })
    const place = [ev.venue, ev.city].filter(Boolean).join(', ')
    return {
      to: who.email, subject: line(`${tickets.length > 1 ? 'Tes billets' : 'Ton billet'} pour ${ev.title}`),
      html: layout({ title: ev.title, intro: `${hello}, ton paiement est confirmé. Rendez-vous le ${when(ev.starts_at)}${place ? `, ${place}` : ''}.`, rows, total: tickets.reduce((n, t) => n + t.price, 0), cta: tickets.length > 1 ? 'Voir mes billets' : 'Voir mon billet', url: `${SITE}/mes-billets`, note: 'Présente le QR code de chaque billet à l’entrée. Chaque code ne sert qu’une seule fois : ne le partage pas. Pour toute question sur l’événement, contacte l’organisateur.', ref }),
    }
  }
  const ids = (k) => purchases.filter((p) => p.item_type === k).map((p) => p.item_id)
  const load = (table, l) => (l.length ? get(`${table}?id=in.(${l.join(',')})&select=id,title`) : [])
  const names = Object.fromEntries((await Promise.all([load('tracks', ids('track')), load('releases', ids('release'))])).flat().map((x) => [x.id, x.title]))
  return {
    to: who.email, subject: 'Ton achat sur VibeStore',
    html: layout({ title: 'Merci pour ton achat', intro: `${hello}, ton paiement est confirmé. Ta musique est prête à être écoutée en entier.`, rows: purchases.map((p) => [names[p.item_id] || 'Titre', fcfa(p.amount)]), total: purchases.reduce((n, p) => n + p.amount, 0), cta: 'Écouter ma musique', url: `${SITE}/bibliotheque`, note: 'Tu retrouves tous tes achats dans « Ma musique », avec le même compte. Un souci ? Réponds simplement à cet e-mail.', ref }),
  }
}

export function transport(user, pass) {
  const port = Number(process.env.SMTP_PORT || 587)
  return nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp-relay.brevo.com', port, secure: port === 465, requireTLS: port === 587, auth: { user, pass }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 })
}
export const smtp = () => [String(process.env.SMTP_USER || '').trim(), String(process.env.SMTP_PASS || '').trim()]

/** Prévient l'équipe d'une panne du serveur. Ne lève jamais d'erreur. */
export async function sendAlert(msg) {
  const [user, pass] = smtp()
  if (!user || !pass) return false
  try {
    await transport(user, pass).sendMail({ from: process.env.MAIL_FROM || 'VibeStore <no-reply@vibestore-distr.store>', to: process.env.ALERT_EMAIL || REPLY, subject: 'VibeStore : problème technique', text: `Le serveur VibeStore a rencontré un problème :\n\n${msg}\n\nDétail dans l'admin, vue d'ensemble : ${SITE}/admin\nTant que le problème se répète, tu ne reçois pas de nouvel e-mail pour la même erreur.` })
    return true
  } catch (e) { console.error('[mail] alerte non envoyée', String((e && e.message) || e).slice(0, 200)); return false }
}

/** Envoie la confirmation. Ne lève jamais d'erreur : un e-mail raté ne doit pas gêner un paiement. */
export async function sendReceipt(ref) {
  const [user, pass] = smtp()
  if (!user || !pass) return false
  try {
    const m = await buildReceipt(ref)
    if (!m) return false
    await transport(user, pass).sendMail({ from: process.env.MAIL_FROM || 'VibeStore <no-reply@vibestore-distr.store>', replyTo: REPLY, ...m })
    return true
  } catch (e) { console.error('[mail] confirmation non envoyée', ref, String((e && e.message) || e).slice(0, 200)); return false }
}
