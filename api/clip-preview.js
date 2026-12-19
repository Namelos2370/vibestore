// Aperçu vidéo public d'un clip : les 30 premières secondes, en 360p léger, générées à partir du fichier complet (privé).
// Réservé aux administrateurs. Le résultat est stocké dans le bucket public « previews » (previews/<id>/preview.mp4).
import { createWriteStream } from 'node:fs'
import { readFile, unlink, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { spawn } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { SB_URL, env, serviceHeaders, userFromToken } from './_gutouch.js'

export const config = { maxDuration: 60 }

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr.on('data', (d) => { err = (err + d).slice(-800) })
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg : ' + err.split('\n').filter(Boolean).pop()))))
  })
}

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
  const id = String(body.trackId || '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Titre invalide.' })
  const rows = await fetch(`${SB_URL}/rest/v1/tracks?id=eq.${id}&select=id,media,audio_path`, { headers: H }).then((r) => r.json()).catch(() => [])
  const t = rows?.[0]
  if (!t) return res.status(404).json({ error: 'Titre introuvable.' })
  if (!t.audio_path) return res.status(400).json({ error: 'Ce clip n’a pas de fichier vidéo envoyé.' })

  const src = `/tmp/${id}-full`, out = `/tmp/${id}-prev.mp4`
  try {
    const dl = await fetch(`${SB_URL}/storage/v1/object/authenticated/audio/${t.audio_path.split('/').map(encodeURIComponent).join('/')}`, { headers: H })
    if (!dl.ok || !dl.body) return res.status(502).json({ error: 'Lecture du fichier impossible (' + dl.status + ').' })
    await pipeline(Readable.fromWeb(dl.body), createWriteStream(src))
    await ffmpeg(['-v', 'error', '-y', '-t', '30', '-i', src, '-vf', 'scale=-2:360,fps=24', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '29', '-maxrate', '900k', '-bufsize', '1800k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', out])
    const size = (await stat(out)).size
    if (size < 1000) return res.status(500).json({ error: 'Aperçu vide : le fichier n’est peut-être pas une vidéo.' })
    const path = `${id}/preview.mp4`
    const up = await fetch(`${SB_URL}/storage/v1/object/previews/${path}`, { method: 'POST', headers: { ...H, 'Content-Type': 'video/mp4', 'x-upsert': 'true' }, body: await readFile(out) })
    if (!up.ok) return res.status(502).json({ error: 'Envoi de l’aperçu impossible (' + up.status + ').' })
    const upd = await fetch(`${SB_URL}/rest/v1/tracks?id=eq.${id}`, { method: 'PATCH', headers: H, body: JSON.stringify({ preview_video_path: path }) })
    if (!upd.ok) return res.status(500).json({ error: 'Colonne preview_video_path absente : exécute le schéma v1.17 dans Supabase.' })
    return res.status(200).json({ path, bytes: size })
  } finally {
    await unlink(src).catch(() => {}); await unlink(out).catch(() => {})
  }
}

export default async function handler(req, res) {
  try { return await run(req, res) } catch (err) {
    console.error('[clip-preview] erreur', err)
    if (!res.headersSent) return res.status(500).json({ error: 'Erreur serveur : ' + String((err && err.message) || err).slice(0, 200) })
  }
}
