import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../lib/AppContext'
import { autoPush, catalog, featuredFirst, owns, useDb, useUser, useUnread, signOut, openRequests, purchasesOn, contestsOn, ticketsOn, trialDaysLeft, mmss, PREVIEW_SECONDS, fcfa, artistLine, coverUrl } from '../lib/store'
import { AddButton, Cover } from './ui'
import InstallPrompt from './InstallPrompt'
import Tour, { openTour } from './Tour'
import Nudger, { nudgesOn, setNudges } from './Nudger'
import { PoweredBy } from './BlueEnergy'
import { Icon, Verified } from './Icon'
import { openCookieSettings } from './CookieBanner'
import { useTheme, THEMES } from '../lib/theme'
import { SITE } from '../lib/site'
import { useAssistant, ASSISTANTS } from '../lib/assistant'

export function NudgeSwitch() {
  const [on, setOn] = useState(nudgesOn)
  useEffect(() => { const f = () => setOn(nudgesOn()); window.addEventListener('vibestore:nudges', f); return () => window.removeEventListener('vibestore:nudges', f) }, [])
  return (
    <span className="themeseg" role="group" aria-label="Conseils des mascottes">
      <button type="button" aria-pressed={on} onClick={() => setNudges(true)}>Oui</button>
      <button type="button" aria-pressed={!on} onClick={() => setNudges(false)}>Non</button>
    </span>
  )
}

export function AssistantPick() {
  const [cur, setCur] = useAssistant()
  return (
    <div className="apick" role="radiogroup" aria-label="Assistant des organisateurs">
      {ASSISTANTS.map((a) => (
        <button key={a.id} type="button" role="radio" aria-checked={cur.id === a.id} className={cur.id === a.id ? 'on' : ''} onClick={() => setCur(a.id)}>
          <span className="avchip"><img src={`/mascot/${a.thumb === 'bust' ? 'fox-bust' : a.thumb}.webp`} alt="" width="52" height="52" loading="lazy" /></span>
          <span>{a.name}</span>
        </button>
      ))}
    </div>
  )
}

export function ThemeSwitch() {
  const [pref, setPref] = useTheme()
  return (
    <span className="themeseg" role="group" aria-label="Apparence">
      {THEMES.map(([k, l]) => <button key={k} type="button" aria-pressed={pref === k} onClick={() => setPref(k)}>{l}</button>)}
    </span>
  )
}


/** Menu latéral (les 3 traits) : navigation, compte, aide. */
function Drawer({ open, onClose }) {
  const user = useUser()
  const db = useDb()
  const nav = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => { onClose() }, [pathname])
  useEffect(() => {
    if (!open) return
    const k = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [open])
  if (!open) return null
  const go = (to) => { onClose(); nav(to) }
  const Row = ({ to, children }) => <button type="button" className="drow" onClick={() => go(to)}>{children}</button>
  return (
    <div className="drawer-wrap">
      <button type="button" className="drawer-bg" aria-label="Fermer le menu" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Menu">
        <div className="dhead">
          {user ? (
            <div className="dwho"><span className="avatar sm" aria-hidden="true">{(user.name || '?').trim().charAt(0).toUpperCase()}</span><span><b>{user.name}</b><small>{user.email}</small></span></div>
          ) : (
            <button type="button" className="btn buy" onClick={() => go('/compte')}>Connexion / Inscription</button>
          )}
          <button type="button" className="dclose" aria-label="Fermer" onClick={onClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>

        <p className="dtitle">Navigation</p>
        <Row to="/">Accueil</Row>
        <Row to="/explorer">Musique</Row>
        {contestsOn(db) && <Row to="/concours">Concours</Row>}
        <Row to="/billets">Billets</Row>

        {user && (
          <>
            <p className="dtitle">Mon compte</p>
            <Row to="/compte?v=info">Mes informations</Row>
            <Row to="/compte?v=secu">Sécurité</Row>
            <Row to="/bibliotheque">Ma musique</Row>
            <Row to="/notifications">Notifications</Row>
            {ticketsOn(db) && <Row to="/mes-billets">Mes billets</Row>}
            {(contestsOn(db) || ticketsOn(db)) && <Row to="/tableau-de-bord">Tableau de bord</Row>}
            {contestsOn(db) && <Row to="/organisateur">Mes concours</Row>}
            {ticketsOn(db) && <Row to="/organisateur/evenements">Mes événements</Row>}
            {(db.contests.some((c) => c.ownerId === user.id) || db.events.some((e) => e.ownerId === user.id)) && <Row to="/portefeuille">Mon portefeuille</Row>}
            {user.role === 'artist' && <Row to="/studio">Mon studio</Row>}
            {user.role === 'admin' && <Row to="/admin">Administration</Row>}
          </>
        )}

        <p className="dtitle">Apparence</p>
        <div className="dtheme"><ThemeSwitch /></div>

        {user && (
          <>
            <p className="dtitle">Mon assistant (organisateur)</p>
            <div className="dtheme"><AssistantPick /><p className="muted small">Il te donne des conseils dans tes concours et événements. VibeGirl par défaut.</p></div>
          </>
        )}

        <p className="dtitle">Conseils des mascottes</p>
        <div className="dtheme"><NudgeSwitch /></div>

        <p className="dtitle">Aide et informations</p>
        <Row to="/confidentialite">Confidentialité</Row>
        <Row to="/conditions">Conditions d’utilisation</Row>
        <button type="button" className="drow" onClick={() => { onClose(); openCookieSettings() }}>Réglages des cookies</button>
        <a className="drow" href={`mailto:${SITE.contactEmail}?subject=${encodeURIComponent('Aide VibeStore')}`}>Contacter l’équipe</a>

        {user && <button type="button" className="drow out" onClick={() => { onClose(); signOut(); nav('/') }}>Se déconnecter</button>}
      </aside>
    </div>
  )
}

/** Clip en publicité : proposé après quelques morceaux (jamais pendant l'écoute), avec « Passer » et achat du clip. */
function ClipAd() {
  const db = useDb()
  const user = useUser()
  const { track, ended, notice, play } = useApp()
  const [ad, setAd] = useState(null)
  const [canSkip, setCanSkip] = useState(false)
  const count = useRef(0)
  const last = useRef(0)
  const seen = useRef(new Set())
  const trigger = (ended ? 1 : 0) + (notice && notice.type === 'previewEnd' ? 1 : 0)
  useEffect(() => {
    if (!trigger) return
    count.current += 1
    if (count.current % 3 !== 0 || Date.now() - last.current < 180000) return
    const { clips } = catalog(db)
    const pool = clips.filter((c) => !owns(db, user, { type: 'track', id: c.id }) && c.id !== (track && track.id) && !seen.current.has(c.id))
    const pick = featuredFirst(db, pool)[0]
    if (!pick) return
    seen.current.add(pick.id); last.current = Date.now(); setAd(pick); setCanSkip(false)
  }, [ended, notice && notice.type]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ad) return undefined
    const a = setTimeout(() => setCanSkip(true), 3000)
    const b = setTimeout(() => setAd(null), 25000)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [ad])
  if (!ad) return null
  return (
    <div className="clipad" role="complementary" aria-label="Publicité : clip">
      <Cover album={ad.album} size={52} />
      <div className="clipadtxt"><span className="promotag">Publicité · Clip</span><b>{ad.title}</b><span className="muted small">{ad.artist.name}</span></div>
      <div className="clipadbtn">
        <button className="btn small buy" type="button" onClick={() => { play(ad); setAd(null) }}>Écouter l’extrait</button>
        <AddButton type="track" id={ad.id} price={ad.price} compact />
        <button className="btn small ghost" type="button" disabled={!canSkip} onClick={() => setAd(null)}>{canSkip ? 'Passer' : 'Passer (3 s)'}</button>
      </div>
    </div>
  )
}

/** Lecture vidéo d'un clip : aperçu de 30 s avant achat, clip complet pour l'acheteur. */
function ClipViewer() {
  const { clipView, closeClip } = useApp()
  useEffect(() => {
    if (!clipView) return
    const k = (e) => { if (e.key === 'Escape') closeClip() }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [clipView]) // eslint-disable-line
  if (!clipView) return null
  const { t, url, full } = clipView
  return (
    <div className="clipmodal" role="dialog" aria-label={`Clip : ${t.title}`} onClick={closeClip}>
      <div className="cbox" onClick={(e) => e.stopPropagation()}>
        <video src={url} controls autoPlay playsInline poster={coverUrl(t.album?.coverPath) || undefined} />
        <p className="muted small">{t.title} · {artistLine(t)}{full ? '' : ' · Aperçu gratuit de 30 s'}</p>
        {!full && <AddButton type="track" id={t.id} price={t.price} />}
        <button className="btn ghost" type="button" onClick={closeClip}>Fermer</button>
      </div>
    </div>
  )
}

function Player() {
  const { track, playing, pos, mode, notice, setNotice, toggle, seek, addToCart, audioDuration } = useApp()
  const user = useUser()
  const nav = useNavigate()
  const total = track ? (mode === 'preview' ? PREVIEW_SECONDS : audioDuration()) : 0
  const pct = total ? Math.min(100, (pos / total) * 100) : 0
  useEffect(() => { document.body.classList.toggle('hasplayer', !!track); return () => document.body.classList.remove('hasplayer') }, [track])
  if (!track) return null

  return (
    <div className="player" role="region" aria-label="Lecteur">
      <ClipAd />
      {notice && (
        <div className="notice">
          {notice.type === 'signup' && (<><span>Crée un compte pour écouter 30 secondes gratuites de chaque musique.</span><button className="btn small buy" type="button" onClick={() => { setNotice(null); nav('/compte') }}>Créer un compte</button></>)}
          {notice.type === 'error' && (<><span>{notice.message}</span><button className="btn small ghost" type="button" onClick={() => setNotice(null)}>Fermer</button></>)}
          {notice.type === 'expired' && (<><span>Ton mois d’essai est terminé. Achète ce titre pour l’écouter en entier.</span><button className="btn small ghost" type="button" onClick={() => setNotice(null)}>Fermer</button></>)}
          {notice.type === 'previewEnd' && track && (<><span>Fin de l’aperçu de 30 s.{!user && ' Crée un compte gratuit pour 1 mois d’écoute en extraits.'}</span>{!user && <button className="btn small ghost" type="button" onClick={() => { setNotice(null); nav('/compte') }}>Créer un compte</button>}{purchasesOn(db) && <button className="btn small buy" type="button" onClick={() => { addToCart('track', track.id); setNotice(null); nav('/panier') }}>Acheter · {fcfa(track.price)}</button>}<button className="btn small ghost" type="button" onClick={() => setNotice(null)}>Fermer</button></>)}
        </div>
      )}
      <div className="prow">
        {track ? <Cover album={track.album} size={44} /> : <div className="cover mini" />}
        <div className="pinfo">
          <b>{track ? track.title : 'Choisis un titre'}</b>
          <span>{track ? `${artistLine(track)} · ${mode === 'preview' ? 'Aperçu 30 s' : 'Écoute complète'}` : user ? `Essai gratuit : ${trialDaysLeft(user)} jour(s) restant(s)` : 'Extrait gratuit de 30 s sur chaque titre'}</span>
          <input
            type="range" min="0" max={total || 1} step="0.1" value={Math.min(pos, total || 1)} disabled={!track}
            onChange={(e) => seek(Number(e.target.value))} aria-label="Position de lecture"
            style={{ '--p': pct + '%' }}
          />
        </div>
        <span className="dur">{mmss(pos)}</span>
        <button className="pp" type="button" onClick={toggle} disabled={!track} aria-label={playing ? 'Pause' : 'Lecture'}><Icon name={playing ? 'pause' : 'play'} size={22} /></button>
      </div>
    </div>
  )
}

export default function Layout() {
  useEffect(() => { autoPush() }, [])
  const user = useUser()
  const db = useDb()
  const { cart } = useApp()
  const nav = useNavigate()
  const unread = useUnread()
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  const musicActive = ['/explorer', '/decouvrir', '/sessions', '/bibliotheque', '/sortie', '/artiste'].some((p) => pathname.startsWith(p))

  return (
    <>
      <header className="top">
        <div className="wrap topin">
          <Link to="/" className="brand"><img src="/favicon.png" alt="" width="34" height="34" /><span>Vibe<b>Store</b></span></Link>
          <nav aria-label="Navigation principale">
            <NavLink to="/" end className="mhide">Accueil</NavLink>
            <NavLink to="/explorer" className={'mhide' + (musicActive ? ' active' : '')}>Musique</NavLink>
            {contestsOn(db) && <NavLink to="/concours" className="mhide">Concours</NavLink>}
            <NavLink to="/billets" className="mhide">Billets</NavLink>
            {user && user.role === 'artist' && <NavLink to="/studio" className="mhide">Studio</NavLink>}
            {user && user.role === 'admin' && <NavLink to="/admin">Admin{openRequests(db) > 0 && <b className="dot inl">{openRequests(db)}</b>}</NavLink>}
            <NavLink to="/notifications" className="bell" aria-label={`Notifications${unread ? ` (${unread} nouvelles)` : ''}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17V11a6 6 0 1112 0v6l1.5 2h-15L6 17zM10 21h4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {unread > 0 && <b className="dot">{unread > 9 ? '9+' : unread}</b>}
            </NavLink>
            {purchasesOn(db) && (
              <NavLink to="/panier" className="bell" aria-label={`Panier (${cart.length})`}>
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.5l2 11h10l2-8H7M9 20h.01M17 20h.01" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {cart.length > 0 && <b className="dot">{cart.length}</b>}
              </NavLink>
            )}
            {user ? (
              <NavLink to="/compte" className="mhide">Compte</NavLink>
            ) : (
              <NavLink to="/compte" className="signin">Connexion</NavLink>
            )}
            <button type="button" className="burger" aria-label="Ouvrir le menu" aria-expanded={menu} onClick={() => setMenu(true)}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </button>
          </nav>
        </div>
      </header>
      <Drawer open={menu} onClose={() => setMenu(false)} />
      <main className="wrap page"><Outlet /></main>
      <footer className="wrap foot">
        <span>© ETS VibeStore · Yaoundé, Cameroun</span>
        <span className="footlinks">
          {contestsOn(db) && <Link to="/organisateur">Organiser un concours</Link>}
          {ticketsOn(db) && <Link to="/organisateur/evenements">Vendre des billets</Link>}
          <Link to="/conditions">Conditions</Link>
          <Link to="/confidentialite">Confidentialité</Link>
          <button type="button" className="linkbtn" onClick={openCookieSettings}>Cookies</button>
          <button type="button" className="linkbtn" onClick={openTour}>Visite guidée</button>
        </span>
        <PoweredBy />
      </footer>
      <ClipViewer />
      <Player />
      <InstallPrompt />
      <Tour />
      <Nudger />
      <nav className="tabbar" aria-label="Navigation mobile">
        {[
          ['/', 'Accueil', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', true],
          ['/explorer', 'Musique', 'M9 18V6l10-2v12M6.5 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5zm10-2a2.5 2.5 0 100-5 2.5 2.5 0 000 5z'],
          ['/concours', 'Concours', 'M7 4h10v4a5 5 0 01-10 0V4zM5 5H3v2a3 3 0 003 3M19 5h2v2a3 3 0 01-3 3M12 13v4M8 20h8'],
          ['/billets', 'Billets', 'M3 8a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4V8zM14 6v12'],
          ['/compte', 'Compte', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c0-4 4-6 8-6s8 2 8 6'],
        ].filter(([to]) => to !== '/concours' || contestsOn(db)).map(([to, label, d, end]) => (
          <NavLink key={label} to={to} end={!!end} className={label === 'Musique' && musicActive ? 'active' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}
