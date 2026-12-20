import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useUser } from '../lib/store'
import Mascot from './Mascot'

const KEY = 'vibestore.tour'
const isDone = () => { try { return localStorage.getItem(KEY) === 'done' } catch { return false } }
const setDone = () => { try { localStorage.setItem(KEY, 'done') } catch {} }

export const openTour = () => window.dispatchEvent(new Event('vibestore:tour'))

// Chaque étape : un onglet à montrer (href), le personnage qui le présente et une courte description.
const STEPS = [
  { who: 'bust', mood: 'cheer', size: 112, title: 'Bienvenue sur VibeStore !', text: 'Je suis VibeFox. Je te montre le site, onglet par onglet, en moins d’une minute.' },
  { href: '/', who: 'bust', size: 96, title: 'Accueil', text: 'Les clips du moment, les concours en cours et les prochains événements, au même endroit.' },
  { href: '/explorer', who: 'max-point', size: 104, title: 'Musique', text: 'Écoute un extrait de 30 secondes, puis achète le titre dès 500 FCFA. Les clips sont ici aussi.' },
  { href: '/concours', who: 'girl-phone-top', size: 104, fade: true, title: 'Concours', text: 'Vote pour ton candidat préféré, sans compte, et paie par Mobile Money. Les votes se comptent en direct.' },
  { href: '/billets', who: 'max-present-top', size: 108, fade: true, title: 'Billets', text: 'Achète tes billets d’événements et reçois un QR code à montrer à l’entrée.' },
  { href: '/compte', who: 'bot-pose', size: 78, title: 'Compte', text: 'Crée ton compte gratuit pour acheter, garder ta bibliothèque et retrouver tes billets au même endroit.' },
  { who: 'bust', mood: 'cheer', size: 112, last: true, title: 'C’est parti !', text: 'Tu peux explorer librement. Un compte gratuit te prend 30 secondes.' },
]

function findTarget(href) {
  for (const sel of ['.tabbar a', 'header nav a']) {
    for (const el of document.querySelectorAll(`${sel}[href="${href}"]`)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return el
    }
  }
  return null
}

export default function Tour() {
  const user = useUser()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [i, setI] = useState(0)
  const [rect, setRect] = useState(null)
  const [vw, setVw] = useState(() => window.innerWidth)
  const forced = useRef(false)
  const step = STEPS[i]

  // Ouverture automatique : visiteur sans compte, première visite, sur l'accueil
  useEffect(() => {
    if (user || isDone() || pathname !== '/') return
    // attend la fin de l'écran de démarrage, puis un court instant
    let t2, tries = 0
    const t = setInterval(() => {
      tries++
      if (!document.querySelector('.splash') || tries > 60) { clearInterval(t); t2 = setTimeout(() => { setI(0); setOpen(true) }, 900) }
    }, 400)
    return () => { clearInterval(t); clearTimeout(t2) }
  }, [user, pathname])
  // Ouverture à la demande (lien « Visite guidée »)
  useEffect(() => {
    const on = () => { forced.current = true; setI(0); setOpen(true) }
    window.addEventListener('vibestore:tour', on)
    return () => window.removeEventListener('vibestore:tour', on)
  }, [])

  const measure = useCallback(() => {
    setVw(window.innerWidth)
    if (!step?.href) { setRect(null); return }
    const el = findTarget(step.href)
    if (!el) { setRect(null); return }
    const r = el.getBoundingClientRect()
    setRect({ x: r.left, y: r.top, w: r.width, h: r.height })
  }, [step])
  useLayoutEffect(() => { if (open) measure() }, [open, i, measure])
  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', measure)
    document.body.classList.add('touring')
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('keydown', key); document.body.classList.remove('touring'); document.body.style.overflow = prev }
  }, [open, measure]) // eslint-disable-line react-hooks/exhaustive-deps

  function close() { setDone(); setOpen(false) }
  function next() { if (i < STEPS.length - 1) setI(i + 1); else close() }
  function signup() { close(); nav('/compte') }

  if (!open) return null
  const bottomMode = rect ? rect.y > window.innerHeight / 2 : true
  const cx = rect ? rect.x + rect.w / 2 : vw / 2
  const msize = step.size
  const stackW = Math.min(vw - 24, 520)
  const stackLeft = (vw - stackW) / 2
  const mleft = Math.max(4, Math.min(stackW - msize - 4, cx - stackLeft - msize / 2))
  const dots = STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Visite guidée de VibeStore">
      {rect
        ? <div className="tourspot" style={{ left: rect.x - 6, top: rect.y - 4, width: rect.w + 12, height: rect.h + 8 }} />
        : <div className="tourdim" />}
      {rect && (
        <svg className={'tourarrow' + (bottomMode ? '' : ' up')} style={bottomMode ? { left: cx - 14, top: rect.y - 40 } : { left: cx - 14, top: rect.y + rect.h + 6 }} width="28" height="30" viewBox="0 0 28 30" aria-hidden="true">
          <path d={bottomMode ? 'M14 2v20M4 14l10 12 10-12' : 'M14 28V8M4 16L14 4l10 12'} fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <div className={'tourstack' + (bottomMode ? '' : ' tourtop')} style={bottomMode ? { width: stackW } : { width: stackW, top: rect.y + rect.h + 44 }}>
        <div className="tourmas" style={{ height: Math.round(msize * 1.45) }}>
          <div className="tourmasin" style={{ left: bottomMode ? mleft : Math.max(4, Math.min(stackW - msize - 4, cx - stackLeft - msize / 2)), width: msize }}>
            <Mascot key={i} variant={step.who} mood={step.mood || 'peek'} size={msize} fade={!!step.fade} className="m-enter" alt="" />
          </div>
        </div>
        <div className="tourcard">
          <div className="tourdots" aria-hidden="true">{dots}</div>
          <b className="tourtitle">{step.title}</b>
          <p>{step.text}</p>
          <div className="tourbtns">
            {step.last ? (
              <>
                <button type="button" className="btn ghost" onClick={close}>Explorer d’abord</button>
                <button type="button" className="btn buy" onClick={signup}>Créer mon compte</button>
              </>
            ) : (
              <>
                <button type="button" className="linkbtn" onClick={close}>Passer</button>
                <button type="button" className="btn buy tournext" onClick={next} autoFocus>Suivant</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
