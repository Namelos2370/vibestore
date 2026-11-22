import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { analyticsConfigured, startAnalytics, trackPage } from '../lib/analytics'

const KEY = 'vibestore.consent'
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const write = (v) => { try { localStorage.setItem(KEY, v) } catch {} }

export const openCookieSettings = () => window.dispatchEvent(new Event('vibestore:cookies'))

export default function CookieBanner() {
  const [choice, setChoice] = useState(read)
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    const on = () => setOpen(true)
    window.addEventListener('vibestore:cookies', on)
    return () => window.removeEventListener('vibestore:cookies', on)
  }, [])
  useEffect(() => { if (choice === 'all') startAnalytics() }, [choice])
  useEffect(() => { if (choice === 'all') trackPage() }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  const decide = (v) => { write(v); setChoice(v); setOpen(false) }
  if (choice && !open) return null
  return (
    <div className="cookies" role="dialog" aria-modal="false" aria-labelledby="ck-t" aria-describedby="ck-d">
      <b id="ck-t">Cookies et vie privée</b>
      <p id="ck-d">
        VibeStore utilise des éléments indispensables (connexion, panier, favoris).
        {analyticsConfigured() ? ' Avec ton accord, nous mesurons aussi l’audience du site pour l’améliorer, sans te suivre ailleurs.' : ' Aucun cookie publicitaire.'}{' '}
        <Link to="/confidentialite">En savoir plus</Link>
      </p>
      <div className="row">
        <button className="btn buy" type="button" onClick={() => decide('all')}>Accepter</button>
        <button className="btn ghost" type="button" onClick={() => decide('essential')}>Refuser</button>
      </div>
    </div>
  )
}
