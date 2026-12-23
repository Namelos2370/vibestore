import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

// Anti-robot Cloudflare Turnstile. Actif seulement si VITE_TURNSTILE_SITE_KEY est renseignée dans Vercel.
const KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim()
export const captchaOn = !!KEY
let loading = null
function load() {
  if (window.turnstile) return Promise.resolve()
  if (!loading) loading = new Promise((ok, ko) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true; s.onload = () => ok()
    s.onerror = () => { loading = null; s.remove(); ko(new Error('captcha')) }
    document.head.appendChild(s)
  })
  return loading
}

/** ref.current.token() renvoie le jeton (ou lève une erreur lisible) ; ref.current.reset() après chaque envoi, car un jeton ne sert qu'une fois. */
export default forwardRef(function Captcha(_, ref) {
  const box = useRef(null), id = useRef(null), token = useRef('')
  const [err, setErr] = useState(false)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!KEY) return
    let off = false
    setErr(false)
    load().then(() => {
      if (off || !box.current) return
      id.current = window.turnstile.render(box.current, {
        sitekey: KEY, language: 'fr', size: 'flexible', theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        callback: (t) => { token.current = t; setErr(false) },
        'expired-callback': () => { token.current = '' },
        'error-callback': () => { token.current = ''; setErr(true); return true },
      })
    }).catch(() => { if (!off) setErr(true) })
    return () => { off = true; token.current = ''; if (id.current != null && window.turnstile) { try { window.turnstile.remove(id.current) } catch { /* déjà retiré */ } id.current = null } }
  }, [n])
  useImperativeHandle(ref, () => ({
    token() {
      if (!KEY) return undefined
      if (!token.current) throw new Error('La vérification anti-robot n’est pas terminée. Attends quelques secondes, puis réessaie.')
      return token.current
    },
    reset() { token.current = ''; if (KEY && id.current != null && window.turnstile) window.turnstile.reset(id.current) },
  }), [])
  if (!KEY) return null
  return (
    <div className="captcha">
      <div ref={box} />
      {err && <p className="muted small">La vérification anti-robot ne se charge pas. <button className="linkbtn" type="button" onClick={() => setN(n + 1)}>Réessayer</button></p>}
    </div>
  )
})
