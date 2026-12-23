// Signale les plantages du site à l'équipe (Admin, vue d'ensemble). Aucune donnée personnelle : message, page et type d'appareil.
import { supabase } from './supabase'

// Bruit sans intérêt : réseau coupé, extensions du navigateur, page mise à jour pendant la visite…
const IGNORE = /ResizeObserver|^Script error|Failed to fetch|Load failed|NetworkError|network error|AbortError|aborted|NotAllowedError|not allowed by the user agent|play\(\) request|Importing a module script failed|dynamically imported module|Unable to preload|chrome-extension|moz-extension|safari-extension/i
const sent = new Set()
const clean = (s) => String(s || '').replace(/(access_token|refresh_token|token|apikey)=[^&\s"']+/gi, '$1=…').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d ]{7,}\d/g, '[numéro]')

export function reportError(err, extra = '') {
  try {
    const message = clean((err && err.message) || err).slice(0, 300)
    if (!supabase || !import.meta.env.PROD || !message || IGNORE.test(message) || sent.has(message) || sent.size >= 5) return
    sent.add(message)
    supabase.rpc('log_app_error', { p_message: message, p_detail: clean(`${(err && err.stack) || ''}\n${extra}`).slice(0, 1500), p_page: location.pathname, p_device: navigator.userAgent.slice(0, 200) }).then(() => {}, () => {})
  } catch { /* ne jamais aggraver une erreur */ }
}
export function watchErrors() {
  window.addEventListener('error', (e) => { if (e.error || e.message) reportError(e.error || e.message) })
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason))
}
