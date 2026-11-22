// Aperçu de partage (WhatsApp, Facebook, X…) : renvoie la page de l'app avec le titre, la description
// et la pochette de la sortie ou de l'artiste. Les robots n'exécutent pas le JavaScript, donc on le fait ici.
import { SB_URL, SB_ANON } from './_gutouch.js'

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cover = (p) => (!p ? '' : /^https?:/.test(p) ? p : `${SB_URL}/storage/v1/object/public/covers/${p}`)
const UUID = /^[0-9a-f-]{32,40}$/i

async function one(table, id, select) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}?select=${select}&id=eq.${id}&status=eq.approved&limit=1`, { headers: { apikey: SB_ANON } })
  const j = r.ok ? await r.json() : []
  return j[0] || null
}

export default async function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host
  const origin = process.env.PUBLIC_URL || `https://${host}`
  const { type, id } = req.query
  let html = ''
  try { html = await (await fetch(`https://${host}/index.html`)).text() } catch {}
  if (!html) { res.setHeader('Location', '/'); return res.status(302).end() }
  try {
    if (UUID.test(String(id)) && (type === 'sortie' || type === 'artiste')) {
      let title, desc, img
      if (type === 'sortie') {
        const r = await one('releases', id, 'title,kind,price,cover_path,artists(name)')
        if (r) { title = `${r.title} · ${r.artists?.name || 'VibeStore'}`; desc = `Écoute ${r.title} de ${r.artists?.name || 'cet artiste'} sur VibeStore : 30 secondes gratuites, achat dès ${r.price} FCFA.`; img = cover(r.cover_path) }
      } else {
        const a = await one('artists', id, 'name,genre,city,bio,photo_path')
        if (a) { title = `${a.name} sur VibeStore`; desc = (a.bio || `Écoute la musique de ${a.name}${a.genre ? ' (' + a.genre + ')' : ''} sur VibeStore.`).slice(0, 180); img = cover(a.photo_path) }
      }
      if (title) {
        const url = `${origin}/${type}/${id}`
        const full = `${title} · VibeStore`
        html = html
          .replace(/<title>[^<]*<\/title>/, `<title>${esc(full)}</title>`)
          .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`)
          .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(full)}"`)
          .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`)
          .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${esc(url)}"`)
          .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${esc(url)}"`)
          .replace(/(<meta name="twitter:title" content=")[^"]*"/, `$1${esc(full)}"`)
          .replace(/(<meta name="twitter:description" content=")[^"]*"/, `$1${esc(desc)}"`)
        if (img) html = html.replace(/(<meta property="og:image" content=")[^"]*"/, `$1${esc(img)}"`).replace(/(<meta name="twitter:image" content=")[^"]*"/, `$1${esc(img)}"`)
      }
    }
  } catch {}
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400')
  res.status(200).send(html)
}
