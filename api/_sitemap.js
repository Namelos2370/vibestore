// Plan du site : pages publiques + sorties et artistes publiés (lu dans la base, mis en cache 1 h).
import { SB_URL, SB_ANON } from './_gutouch.js'

const STATIC = ['', 'decouvrir', 'explorer', 'concours', 'billets', 'sessions', 'conditions', 'confidentialite']
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

async function rows(table, select) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${table}?select=${select}&status=eq.approved&order=created_at.desc&limit=2000`, { headers: { apikey: SB_ANON } })
    return r.ok ? await r.json() : []
  } catch { return [] }
}

export default async function handler(req, res) {
  const origin = process.env.PUBLIC_URL || `https://${req.headers['x-forwarded-host'] || req.headers.host}`
  const [rel, art] = await Promise.all([rows('releases', 'id,created_at'), rows('artists', 'id,created_at')])
  const urls = [
    ...STATIC.map((p) => ({ loc: `${origin}/${p}`, pri: p === '' ? '1.0' : '0.7' })),
    ...rel.map((r) => ({ loc: `${origin}/sortie/${r.id}`, pri: '0.6', at: r.created_at })),
    ...art.map((a) => ({ loc: `${origin}/artiste/${a.id}`, pri: '0.6', at: a.created_at })),
  ]
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.at ? `<lastmod>${String(u.at).slice(0, 10)}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>\n`
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  res.status(200).send(xml)
}
