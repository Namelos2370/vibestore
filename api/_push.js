// Envoi d'une notification push à tous les appareils abonnés (fichier interne, pas une route).
import webpush from 'web-push'
import { SB_URL, serviceHeaders } from './_gutouch.js'

const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY || 'BCmCrRonL3_YMbMa3KGQkahICOR1TuUMzGfTJYT498zgydEOznPfYMqWg0amsoqOn1S3msfLPM8rufxzCSWIMgQ'

export async function pushToAll({ title, body, url }, service, priv) {
  const payload = JSON.stringify({ title: String(title || '').slice(0, 120), body: String(body || '').slice(0, 300), url: String(url || '/').slice(0, 300) })
  const H = serviceHeaders(service)
  const subsRes = await fetch(`${SB_URL}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth`, { headers: H })
  if (!subsRes.ok) throw new Error('Lecture des abonnés impossible.')
  const subs = await subsRes.json()
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:contact@vibestore.cm', VAPID_PUBLIC, priv)
  let sent = 0
  const dead = []
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 })
      sent++
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.id)
    }
  }))
  if (dead.length) await fetch(`${SB_URL}/rest/v1/push_subscriptions?id=in.(${dead.join(',')})`, { method: 'DELETE', headers: H }).catch(() => {})
  return { sent, total: subs.length, removed: dead.length }
}
