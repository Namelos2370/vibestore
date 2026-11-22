import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { SITE } from './site'

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el) }
  el.setAttribute('content', content)
}

/** Titre, description et aperçu de partage de la page courante. */
export function usePageMeta({ title, description, image, noindex } = {}) {
  const { pathname } = useLocation()
  useEffect(() => {
    const full = title ? `${title} · ${SITE.name}` : `${SITE.name} · Écoute et achète la musique d’ici`
    const desc = description || SITE.description
    const img = image ? (image.startsWith('http') ? image : SITE.url + image) : SITE.url + SITE.ogImage
    const url = SITE.url + (pathname === '/' ? '' : pathname)
    document.title = full
    setMeta('name', 'description', desc)
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow')
    setMeta('property', 'og:title', full)
    setMeta('property', 'og:description', desc)
    setMeta('property', 'og:image', img)
    setMeta('property', 'og:url', url)
    setMeta('name', 'twitter:title', full)
    setMeta('name', 'twitter:description', desc)
    setMeta('name', 'twitter:image', img)
    let link = document.head.querySelector('link[rel="canonical"]')
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link) }
    link.href = url
  }, [title, description, image, noindex, pathname])
}
