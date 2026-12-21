import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useUser, useDb, myArtist, myContests, contestApplications } from '../lib/store'
import { BE_URL } from './BlueEnergy'
import { useApp } from '../lib/AppContext'
import { useAssistant } from '../lib/assistant'
import Mascot from './Mascot'

// Interventions automatiques des mascottes : un conseil court, au bon moment, jamais envahissant.
// Garde-fous : 3 par visite au maximum, 90 s entre deux, jamais pendant la visite guidée / un paiement / une saisie, désactivables.
const OFF = 'vibestore.nudges'
const MAX_PER_SESSION = 3
const GAP_MS = 90000
const DAY = 864e5
const NOEL_END = new Date('2027-01-02T00:00:00').getTime() // offre de Noël Blue Energy : jusqu'au 1er janvier inclus
const num = (k) => { try { return Number(localStorage.getItem(k) || 0) } catch { return 0 } }
const put = (k, v) => { try { localStorage.setItem(k, String(v)) } catch { /* stockage refusé */ } }
const sget = (k) => { try { return Number(sessionStorage.getItem(k) || 0) } catch { return 0 } }
const sput = (k, v) => { try { sessionStorage.setItem(k, String(v)) } catch { /* stockage refusé */ } }
export const nudgesOn = () => { try { return localStorage.getItem(OFF) !== 'off' } catch { return true } }
export const setNudges = (on) => { put(OFF, on ? 'on' : 'off'); window.dispatchEvent(new Event('vibestore:nudges')) }

const CHAR = {
  fox: { name: 'VibeFox', variant: 'bust', fade: false },
  bot: { name: 'VibeBot', variant: 'bot-pose', fade: false },
  girl: { name: 'VibeGirl', variant: 'girl-up-top', fade: true },
  max: { name: 'VibeMax', variant: 'max-present-top', fade: true },
}

// Chaque règle : où, après combien de temps, à quelle condition, quoi dire, et après combien de jours elle peut revenir.
const RULES = [
  { id: 'offline', who: 'bot', delay: 500, every: 0.003, when: (c) => !c.online, text: 'Tu es hors ligne. Les pages déjà vues restent lisibles ; reconnecte-toi pour acheter ou voter.' },
  { id: 'comeback', who: 'fox', delay: 4000, every: 3, when: (c) => c.away > 3 * DAY && c.path === '/', text: 'Content de te revoir ! Des nouveaux sons et clips sont arrivés. Viens jeter un œil.', cta: ['Explorer', '/explorer'] },
  { id: 'cart', who: 'bot', delay: 25000, every: 1, when: (c) => c.cart > 0 && c.path !== '/panier' && !c.path.startsWith('/compte'), text: (c) => `Ton panier t’attend : ${c.cart} article${c.cart > 1 ? 's' : ''}. Le paiement se fait en 1 minute par Mobile Money.`, cta: ['Voir mon panier', '/panier'] },
  { id: 'music', who: 'max', delay: 20000, every: 14, when: (c) => c.path === '/explorer', text: 'Appuie sur un titre pour écouter un extrait de 30 secondes. Si ça te plaît, achète-le dès 500 FCFA.' },
  { id: 'contest', who: 'girl', delay: 9000, every: 14, when: (c) => /^\/concours\/[^/]+$/.test(c.path), text: 'Tu peux voter sans créer de compte. Chaque vote compte pour ton candidat préféré, et le classement bouge en direct.' },
  { id: 'event', who: 'max', delay: 12000, every: 14, when: (c) => /^\/billets\/[^/]+$/.test(c.path), text: 'Choisis ton type de billet et paie par Mobile Money. Tu reçois un QR code à présenter à l’entrée.' },
  { id: 'signup', who: 'fox', delay: 45000, every: 7, when: (c) => !c.user && c.pages >= 3 && !c.path.startsWith('/compte'), text: 'Crée ton compte gratuit pour acheter de la musique et des billets, et garder tout au même endroit. Voter reste libre.', cta: ['Créer mon compte', '/compte'] },
  { id: 'artist-new', who: 'max', delay: 6000, every: 7, when: (c) => c.isArtist && c.path === '/studio' && c.artistTitles === 0, text: 'Ton studio est prêt. Publie ton premier titre ou clip : tu fixes ton prix dès 500 FCFA et tu suis tes ventes ici.' },
  { id: 'first-buy', who: 'fox', delay: 5000, every: 30, when: (c) => c.bought > 0 && c.path === '/bibliotheque', text: 'Tout ce que tu as acheté se retrouve ici, à écouter quand tu veux. Merci de soutenir les artistes !' },
  { id: 'be-noel', who: 'fox', sponsor: true, delay: 15000, every: 2, when: (c) => Date.now() < NOEL_END && !c.path.startsWith('/compte') && c.path !== '/panier', text: 'Offre spéciale Noël sur tous les articles Blue Energy. Profites-en avant la fin des fêtes !', cta: ['Voir l’offre', BE_URL, true] },
  { id: 'be-home', who: 'max', sponsor: true, delay: 60000, every: 10, when: (c) => c.path === '/', text: 'VibeStore est propulsé par Blue Energy, streetwear premium conçu au Cameroun. Elevate your standard.', cta: ['Découvrir Blue Energy', BE_URL, true] },
  { id: 'be-events', who: 'girl', sponsor: true, delay: 30000, every: 14, when: (c) => c.path.startsWith('/billets') || c.path === '/concours', text: 'Une sortie en vue ? Passe en Blue Energy, la marque camerounaise partenaire de VibeStore.', cta: ['Voir la collection', BE_URL, true] },
  { id: 'be-music', who: 'fox', sponsor: true, delay: 45000, every: 14, when: (c) => c.path === '/explorer' || c.path.startsWith('/sortie'), text: 'Le son, c’est le style aussi. Découvre Blue Energy, notre partenaire officiel.', cta: ['Découvrir', BE_URL, true] },
  { id: 'cand-pending', who: 'assist', delay: 8000, every: 0.25, when: (c) => c.pendingApps > 0 && !c.path.startsWith('/organisateur'), text: (c) => `${c.pendingApps} candidature${c.pendingApps > 1 ? 's' : ''} en attente pour ton concours. Accepte les bons profils pour qu’ils apparaissent sur la page de vote.`, cta: ['Traiter les candidatures', '/organisateur'] },
  { id: 'organizer', who: 'assist', delay: 40000, every: 21, when: (c) => !!c.user && c.path === '/' , text: 'Tu organises un concours ou un événement ? Crée-le gratuitement, partage le lien et reçois des paiements par Mobile Money.', cta: ['Commencer', '/organisateur'] },
]

function blocked() {
  if (document.querySelector('.splash,.sheetback,.cookies,.install')) return true
  if (document.body.classList.contains('touring')) return true
  const a = document.activeElement
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true
  return false
}

export default function Nudger() {
  const { pathname } = useLocation()
  const user = useUser()
  const { cart } = useApp()
  const db = useDb()
  const [assistant] = useAssistant()
  const [shown, setShown] = useState(null)
  const [on, setOn] = useState(nudgesOn)
  const [bottom, setBottom] = useState(84)
  const ctx = useRef({})
  const online = typeof navigator === 'undefined' ? true : navigator.onLine
  const [net, setNet] = useState(online)

  // Pages vues pendant la visite, dernière visite
  const away = useRef(0)
  if (!away.current) { const last = num('vibestore.lastvisit'); away.current = last ? Date.now() - last : 0 }
  useEffect(() => { sput('vibestore.pages', sget('vibestore.pages') + 1) }, [pathname])
  useEffect(() => { const t = setTimeout(() => put('vibestore.lastvisit', Date.now()), 20000); return () => clearTimeout(t) }, [])
  useEffect(() => {
    const f = () => setOn(nudgesOn()); const u = () => setNet(true); const d = () => setNet(false)
    window.addEventListener('vibestore:nudges', f); window.addEventListener('online', u); window.addEventListener('offline', d)
    return () => { window.removeEventListener('vibestore:nudges', f); window.removeEventListener('online', u); window.removeEventListener('offline', d) }
  }, [])
  const art = myArtist(db, user)
  ctx.current = { path: pathname, user, pendingApps: user ? myContests(db, user).filter((x) => x.status === 'live' && x.phase === 'registration').reduce((n, x) => n + contestApplications(db, x.id).filter((a) => a.status === 'pending').length, 0) : 0, isArtist: !!art, artistTitles: art ? db.tracks.filter((t) => t.artistId === art.id).length : 0, bought: user ? db.purchases.filter((x) => x.userId === user.id).length : 0, cart: cart.length, online: net, away: away.current, get pages() { return sget('vibestore.pages') } }

  const show = useCallback((rule) => {
    const bar = document.querySelector('.tabbar'), pl = document.querySelector('.player')
    const tops = [bar, pl].filter((x) => x && x.getBoundingClientRect().height > 0).map((x) => x.getBoundingClientRect().top)
    setBottom(tops.length ? Math.round(window.innerHeight - Math.min(...tops) + 12) : 20)
    put('vibestore.nudge.' + rule.id, Date.now()); sput('vibestore.nudges', sget('vibestore.nudges') + 1); sput('vibestore.nudgeat', Date.now())
    setShown(rule)
  }, [])

  useEffect(() => {
    if (!on) return undefined
    const timers = []
    RULES.forEach((r) => {
      const ready = () => Date.now() - num('vibestore.nudge.' + r.id) > r.every * DAY
      if (!ready()) return
      const attempt = (n) => {
        const c = ctx.current
        if (!r.when(c) || !ready() || !nudgesOn()) return
        const urgent = r.id === 'offline'
        if (!urgent && sget('vibestore.nudges') >= MAX_PER_SESSION) return
        const wait = GAP_MS - (Date.now() - sget('vibestore.nudgeat'))
        if (!urgent && wait > 0) { if (n < 4) timers.push(setTimeout(() => attempt(n + 1), wait + 500)); return }
        if (blocked() || document.hidden) { if (n < 4) timers.push(setTimeout(() => attempt(n + 1), 8000)); return }
        show(r)
      }
      timers.push(setTimeout(() => attempt(0), r.delay))
    })
    return () => timers.forEach(clearTimeout)
  }, [pathname, user, cart.length, net, on, show])

  // Disparaît tout seul (sauf si la souris est dessus), et quand on change de page
  const hover = useRef(false)
  useEffect(() => {
    if (!shown) return undefined
    const t = setTimeout(() => { if (!hover.current) setShown(null) }, 14000)
    return () => clearTimeout(t)
  }, [shown])
  useEffect(() => { setShown((s) => (s && s.id !== 'offline' ? null : s)) }, [pathname])
  useEffect(() => { if (shown?.id === 'offline' && net) setShown(null) }, [net, shown])

  if (!on || !shown) return null
  const ch = shown.who === 'assist' ? { name: assistant.name, variant: assistant.poses[0], fade: assistant.fade } : CHAR[shown.who]
  const text = typeof shown.text === 'function' ? shown.text(ctx.current) : shown.text
  return (
    <aside className="nudge" style={{ bottom }} role="status" aria-live="polite" onMouseEnter={() => { hover.current = true }} onMouseLeave={() => { hover.current = false }}>
      <Mascot variant={ch.variant} mood="cheer" size={72} fade={ch.fade} className="m-enter" />
      <div className="nudgebody">
        <b>{ch.name}{shown.sponsor && <span className="nudgetag"> · Partenaire Blue Energy</span>}</b>
        <p>{text}</p>
        <div className="nudgebtns">
          {shown.cta && (shown.cta[2]
            ? <a className="btn small buy" href={shown.cta[1]} target="_blank" rel="noopener noreferrer" onClick={() => setShown(null)}>{shown.cta[0]}</a>
            : <Link className="btn small buy" to={shown.cta[1]} onClick={() => setShown(null)}>{shown.cta[0]}</Link>)}
          <button type="button" className="linkbtn" onClick={() => { setNudges(false); setShown(null) }}>Ne plus afficher</button>
        </div>
      </div>
      <button type="button" className="assistx" onClick={() => setShown(null)} aria-label="Fermer">×</button>
    </aside>
  )
}
