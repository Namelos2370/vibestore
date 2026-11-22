// Mesure d'audience, chargée uniquement après le consentement.
//  - VITE_PLAUSIBLE_DOMAIN : ex. vibestore-distr.store (Plausible, sans cookie, respectueux de la vie privée)
//  - VITE_GA_ID : ex. G-XXXXXXXXXX (Google Analytics 4)
const env = import.meta.env
const PLAUSIBLE = env.VITE_PLAUSIBLE_DOMAIN
const GA = env.VITE_GA_ID
let started = false

export const analyticsConfigured = () => !!(PLAUSIBLE || GA)

function addScript(src, attrs = {}) {
  const s = document.createElement('script')
  s.src = src; s.async = true; s.defer = true
  Object.entries(attrs).forEach(([k, v]) => s.setAttribute(k, v))
  document.head.appendChild(s)
}

export function startAnalytics() {
  if (started || typeof document === 'undefined') return
  started = true
  if (PLAUSIBLE) {
    window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments) }
    addScript('https://plausible.io/js/script.manual.js', { 'data-domain': PLAUSIBLE })
  }
  if (GA) {
    window.dataLayer = window.dataLayer || []
    window.gtag = function () { window.dataLayer.push(arguments) }
    window.gtag('js', new Date())
    window.gtag('config', GA, { send_page_view: false, anonymize_ip: true })
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA)}`)
  }
  trackPage()
}

export function trackPage() {
  if (!started) return
  try {
    if (window.plausible) window.plausible('pageview')
    if (window.gtag && GA) window.gtag('event', 'page_view', { page_path: location.pathname, page_title: document.title })
  } catch {}
}

export function trackEvent(name, props) {
  if (!started) return
  try {
    if (window.plausible) window.plausible(name, { props })
    if (window.gtag && GA) window.gtag('event', name, props)
  } catch {}
}
