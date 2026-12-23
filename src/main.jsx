import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/plus-jakarta-sans/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-700.css'
import '@fontsource/nunito-sans/latin-400.css'
import '@fontsource/nunito-sans/latin-500.css'
import '@fontsource/nunito-sans/latin-600.css'
import '@fontsource/nunito-sans/latin-700.css'
import './styles.css'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { watchErrors } from './lib/errors'

watchErrors()

// Force HTTPS en production (hors développement local)
if (import.meta.env.PROD && location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
  location.replace('https://' + location.host + location.pathname + location.search + location.hash)
}

// Après une mise à jour du site, un onglet resté ouvert peut chercher une page (fichier) qui n'existe plus : on recharge une fois pour récupérer la nouvelle version.
window.addEventListener('vite:preloadError', (ev) => {
  ev.preventDefault()
  try {
    const last = Number(sessionStorage.getItem('vibestore.reload') || 0)
    if (Date.now() - last > 15000) { sessionStorage.setItem('vibestore.reload', String(Date.now())); location.reload() }
  } catch { location.reload() }
})

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
