// Aperçu de partage (WhatsApp, Facebook, X…) : renvoie la page de l'app avec le titre, la description
// et la pochette de la sortie ou de l'artiste. Les robots n'exécutent pas le JavaScript, donc on le fait ici.
import { SB_URL, SB_ANON } from './_gutouch.js'
import sitemap from './_sitemap.js'

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cover = (p) => (!p ? '' : /^https?:/.test(p) ? p : `${SB_URL}/storage/v1/object/public/covers/${p}`)
const UUID = /^[0-9a-f-]{32,40}$/i

async function one(table, id, select, status = 'eq.approved') {
  const r = await fetch(`${SB_URL}/rest/v1/${table}?select=${select}&id=eq.${id}&status=${status}&limit=1`, { headers: { apikey: SB_ANON } })
  const j = r.ok ? await r.json() : []
  return j[0] || null
}

export default async function handler(req, res) {
  if (req.query.type === 'sitemap') return sitemap(req, res)
  const host = req.headers['x-forwarded-host'] || req.headers.host
  const origin = process.env.PUBLIC_URL || `https://${host}`
  const { type, id } = req.query
  let html = ''
  try { html = await (await fetch(`https://${host}/index.html`)).text() } catch {}
  if (!html) { res.setHeader('Location', '/'); return res.status(302).end() }
  try {
    if (UUID.test(String(id)) && (type === 'sortie' || type === 'artiste' || type === 'concours' || type === 'billets' || type === 'candidat')) {
      let title, desc, img, pathUrl
      if (type === 'sortie') {
        const r = await one('releases', id, 'title,kind,price,cover_path,artists(name)')
        if (r) { title = `${r.title} · ${r.artists?.name || 'VibeStore'}`; desc = `Écoute ${r.title} de ${r.artists?.name || 'cet artiste'} sur VibeStore : 30 secondes gratuites, achat dès ${r.price} FCFA.`; img = cover(r.cover_path) }
      } else if (type === 'concours') {
        const c = await one('contests', id, 'title,description,vote_price,cover_path', 'in.(live,closed)')
        if (c) { title = c.title; desc = (c.description || `Vote pour ton candidat préféré dans « ${c.title} » sur VibeStore, dès ${c.vote_price} FCFA le vote. Sans créer de compte.`).slice(0, 180); img = cover(c.cover_path) }
      } else if (type === 'candidat') {
        const cid = String(req.query.cid || '')
        if (UUID.test(cid)) {
          const c = await one('contests', id, 'title,vote_price', 'in.(live,closed)')
          const r = await fetch(`${SB_URL}/rest/v1/contest_candidates?select=name,bio,photo_path,disqualified&id=eq.${cid}&contest_id=eq.${id}&limit=1`, { headers: { apikey: SB_ANON } })
          const k = r.ok ? (await r.json())[0] : null
          if (c && k && !k.disqualified) {
            title = `Vote pour ${k.name} · ${c.title}`
            desc = (k.bio ? k.bio + ' · ' : '') + `Soutiens ${k.name} au concours « ${c.title} » sur VibeStore, dès ${c.vote_price} FCFA le vote. Sans créer de compte.`
            desc = desc.slice(0, 190); img = cover(k.photo_path)
            pathUrl = `/concours/${id}/candidat/${cid}`
          }
        }
      } else if (type === 'billets') {
        const e = await one('events', id, 'title,description,venue,city,starts_at,cover_path', 'in.(live,closed)')
        if (e) {
          const when = new Date(e.starts_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Douala' })
          title = e.title; desc = `${when}${e.venue ? ' · ' + e.venue : ''}${e.city && !String(e.venue || '').toLowerCase().includes(e.city.toLowerCase()) ? ', ' + e.city : ''}. Achète ton billet par Mobile Money sur VibeStore.`; img = cover(e.cover_path)
        }
      } else {
        const a = await one('artists', id, 'name,genre,city,bio,photo_path')
        if (a) { title = `${a.name} sur VibeStore`; desc = (a.bio || `Écoute la musique de ${a.name}${a.genre ? ' (' + a.genre + ')' : ''} sur VibeStore.`).slice(0, 180); img = cover(a.photo_path) }
      }
      if (title) {
        const url = `${origin}${pathUrl || `/${type}/${id}`}`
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
