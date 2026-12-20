import { useEffect, useRef, useState } from 'react'
import Mascot from './Mascot'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useApp } from '../lib/AppContext'
import { useDb, useUser, commentCount, myLikes, likeCount, toggleLike, owns, fcfa, mmss, coverUrl, purchasesOn, isClip, isFeatured, featsOf, clipPreviewUrl } from '../lib/store'
import { Icon, Verified } from './Icon'

/** Nom de l'artiste principal puis « feat. » et les artistes invités, chacun avec son lien. */
export function ArtistNames({ t }) {
  const f = featsOf(t)
  return (
    <>
      <Link to={`/artiste/${t.artist.id}`}>{t.artist.name}</Link>
      {f.length > 0 && <> feat. {f.map((a, i) => <span key={a.id}>{i > 0 && ', '}<Link to={`/artiste/${a.id}`}>{a.name}</Link></span>)}</>}
    </>
  )
}

export function Cover({ album, size }) {
  const c = album?.color || '#8B5CF6'
  const img = coverUrl(album?.coverPath)
  return (
    <div className="cover" style={{ '--c': c, ...(size ? { width: size, height: size } : {}) }} aria-hidden="true">
      {img ? <img src={img} alt={album?.title ? `Pochette de ${album.title}` : 'Pochette'} loading="lazy" decoding="async" /> : <span>{(album?.title || '?').charAt(0)}</span>}
    </div>
  )
}

export function AddButton({ type, id, price, compact }) {
  const db = useDb()
  const user = useUser()
  const { cart, addToCart, removeFromCart } = useApp()
  if (owns(db, user, { type, id })) return <span className="badge ok">Acheté</span>
  if (!purchasesOn(db)) return <span className="badge soon" title="Les achats ouvrent bientôt">Achat bientôt</span>
  const inCart = cart.some((x) => x.type === type && x.id === id)
  return inCart ? (
    <button className="btn small ghost" type="button" onClick={() => removeFromCart(type, id)}>Dans le panier</button>
  ) : (
    <button className="btn small buy" type="button" onClick={() => addToCart(type, id)}>
      {compact ? fcfa(price) : `Ajouter · ${fcfa(price)}`}
    </button>
  )
}

/** Partage natif (ou copie du lien) d'un titre ou d'une sortie. */
export async function shareLink(title, byline, path) {
  const url = window.location.origin + path
  const text = `Écoute « ${title} »${byline ? ' de ' + byline : ''} sur VibeStore`
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return 'Partagé' }
    await navigator.clipboard.writeText(`${text} ${url}`)
    return 'Lien copié'
  } catch { return '' }
}
/** J'aime (sans compte) + partager pour un titre. */
export function LikeShare({ t }) {
  const db = useDb()
  const user = useUser()
  const [msg, setMsg] = useState('')
  const liked = myLikes(db, user).includes(t.id)
  const say = (m) => { setMsg(m); if (m) setTimeout(() => setMsg(''), 1800) }
  return (
    <span className="likeshare">
      <button type="button" className={'lsbtn' + (liked ? ' on' : '')} aria-pressed={liked} aria-label={liked ? 'Retirer le j’aime' : 'J’aime'} onClick={async () => { try { await toggleLike(t.id) } catch (e) { say(e.message) } }}>
        <Icon name="heart" size={18} fill={liked} /><span>{likeCount(db, t.id)}</span>
      </button>
      <button type="button" className="lsbtn" aria-label={`Partager ${t.title}`} onClick={async () => say(await shareLink(t.title, t.artist.name, `/sortie/${t.album.id}`))}>
        <Icon name="share" size={18} />
      </button>
      {msg && <em className="lsmsg" role="status">{msg}</em>}
    </span>
  )
}

export function TrackRow({ t, showArtist = true }) {
  const { track, playing, play } = useApp()
  const on = track && track.id === t.id
  return (
    <li className={'track' + (on ? ' on' : '')}>
      <button className={'playbtn logo' + (on && playing ? ' live' : '')} type="button" onClick={() => play(t)} aria-label={(on && playing ? 'Pause ' : 'Écouter ') + t.title}>
        {on && playing ? <Icon name="pause" size={22} /> : <img src="/play-logo.png" alt="" width="46" height="46" draggable="false" />}
      </button>
      <div className="tmeta">
        <b>{t.title}{isClip(t) && <span className="badge clip" title="Titre disponible en clip vidéo">Clip</span>}</b>
        <span>
          {showArtist && <ArtistNames t={t} />}
          {showArtist && ' · '}
          <Link to={`/sortie/${t.album.id}`}>{t.album.title}</Link>
        </span>
      </div>
      <LikeShare t={t} />
      <span className="dur">{mmss(t.duration)}</span>
      <AddButton type="track" id={t.id} price={t.price} compact />
    </li>
  )
}

export function AlbumCard({ al }) {
  return (
    <Link to={`/sortie/${al.id}`} className="card albumcard">
      <Cover album={al} />
      <div className="cbody">
        <h3>{al.title}</h3>
        <span className="by">{al.artist.name}</span>
        <span className="kind">{al.kind === 'album' ? 'Album' : 'Single'} · {fcfa(al.price)}</span>
      </div>
    </Link>
  )
}

export function Empty({ children }) {
  return <div className="empty withfox"><Mascot variant="bot-pose" mood="peek" size={62} /><span>{children}</span></div>
}

export function youtubeId(u) {
  const m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/)
  return m ? m[1] : null
}
/** Clip vidéo : lien YouTube (intégré) ou fichier vidéo. */
export function Clip({ url }) {
  if (!url) return null
  const yt = youtubeId(url)
  return (
    <div className="clip">
      {yt ? (
        <iframe title="Clip" src={`https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1`} allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
      ) : (
        <video src={url} controls playsInline preload="metadata" />
      )}
    </div>
  )
}

/** Sous-menu de la section Musique : catalogue, découverte, sessions et achats. */
export function MusicTabs() {
  const user = useUser()
  return (
    <div className="mediaswitch" role="tablist" aria-label="Musique">
      <NavLink to="/explorer" role="tab">Catalogue</NavLink>
      <NavLink to="/decouvrir" role="tab">Clips</NavLink>
      <NavLink to="/sessions" role="tab">Sessions</NavLink>
      {user && <NavLink to="/bibliotheque" role="tab">Ma musique</NavLink>}
    </div>
  )
}
export const MediaSwitch = MusicTabs

/** Carte d'un clip : affiche de la sortie, extrait de 30 s à l'écoute, achat. */
/** J'aime, commentaires et partage d'un clip (même système que le fil Clips). */
export function ClipActions({ t }) {
  const db = useDb()
  const user = useUser()
  const nav = useNavigate()
  const [msg, setMsg] = useState('')
  const liked = myLikes(db, user).includes(t.id)
  const say = (m) => { setMsg(m); if (m) setTimeout(() => setMsg(''), 1800) }
  return (
    <div className="clipacts">
      <button type="button" className={'lsbtn' + (liked ? ' on' : '')} aria-pressed={liked} aria-label={liked ? 'Retirer le j’aime' : 'J’aime'} onClick={async () => { try { await toggleLike(t.id) } catch (e) { say(e.message) } }}>
        <Icon name="heart" size={20} fill={liked} /><span>{likeCount(db, t.id)}</span>
      </button>
      <span className="views" title="Vues"><Icon name="play" size={14} /> {new Intl.NumberFormat('fr-FR').format(t.plays || 0)} vue{(t.plays || 0) > 1 ? 's' : ''}</span>
      <button type="button" className="lsbtn" aria-label="Commentaires" onClick={() => nav('/decouvrir?c=' + t.id + '&com=1')}>
        <Icon name="comment" size={20} /><span>{commentCount(db, t.id)}</span>
      </button>
      <button type="button" className="lsbtn" aria-label={`Partager ${t.title}`} onClick={async () => say(await shareLink(t.title, t.artist.name, '/decouvrir?c=' + t.id))}>
        <Icon name="share" size={20} /><span>Partager</span>
      </button>
      {msg && <em className="lsmsg" role="status">{msg}</em>}
    </div>
  )
}

export function ClipCard({ t }) {
  const { track, playing, play, toggle, clipView } = useApp()
  const feat = isFeatured(useDb(), t.id)
  const on = track && track.id === t.id
  // Aperçu vidéo : se lance tout seul (sans le son) dès que la carte est bien visible ; un appui ouvre le clip avec le son.
  const nav = useNavigate()
  const ytClip = !!t.videoUrl && !!youtubeId(t.videoUrl)
  const src = ytClip ? '' : t.videoUrl || clipPreviewUrl(t)
  const vref = useRef(null)
  const [sound, setSound] = useState(false)
  // Un appui sur la vidéo active ou coupe le son, sans ouvrir de fenêtre. Un seul clip a le son à la fois.
  const toggleSound = () => {
    const v = vref.current
    if (!v) return
    const next = !sound
    if (next) {
      if (playing) toggle()
      window.dispatchEvent(new CustomEvent('vs-clip-sound', { detail: t.id }))
      v.muted = false; v.play().catch(() => { v.muted = true; setSound(false) })
    } else v.muted = true
    setSound(next)
  }
  useEffect(() => {
    const off = (e) => { if (e.detail !== t.id && vref.current) { vref.current.muted = true; setSound(false) } }
    window.addEventListener('vs-clip-sound', off)
    return () => window.removeEventListener('vs-clip-sound', off)
  }, [t.id])
  useEffect(() => {
    const v = vref.current
    if (!v || !src) return
    if (clipView) { v.pause(); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && e.intersectionRatio >= 0.6) v.play().catch(() => {}); else v.pause() }, { threshold: [0, 0.6] })
    io.observe(v)
    return () => io.disconnect()
  }, [src, clipView])
  return (
    <article className={'clipcard' + (on ? ' on' : '')}>
      <button className={'clipart' + (src ? ' hasvid' : '')} type="button" onClick={() => (src ? toggleSound() : ytClip ? nav('/decouvrir?c=' + t.id) : play(t))} aria-label={(src ? (sound ? 'Couper le son du clip ' : 'Activer le son du clip ') : on && playing ? 'Pause ' : 'Écouter l’extrait de ') + t.title}>
        <Cover album={t.album} />
        {src && <video ref={vref} className="clipvid" src={src} muted loop playsInline preload="metadata" poster={coverUrl(t.album?.coverPath) || undefined} />}
        <span className="clipplay"><Icon name={src ? (sound ? 'volume' : 'mute') : on && playing ? 'pause' : 'play'} size={src ? 20 : 22} /></span>
        <span className="cliptag">{feat ? 'À l’affiche · ' : 'Clip · '}{mmss(t.duration)}</span>
      </button>
      <div className="clipbody">
        <b>{t.title}</b>
        <span className="clipby"><ArtistNames t={t} /></span>
        <ClipActions t={t} />
        {Number(t.price) > 0 && <AddButton type="track" id={t.id} price={t.price} />}
      </div>
    </article>
  )
}

/** Vidéo promotionnelle : lecture automatique sans son (YouTube ou MP4), l'utilisateur peut activer le son. */
export function PromoMedia({ url, onPlay }) {
  const yt = youtubeId(url || '')
  return (
    <div className="clip promomedia">
      {yt ? (
        <iframe title="Publicité" src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&mute=1&loop=1&playlist=${yt}&rel=0&playsinline=1&controls=1`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" onLoad={onPlay} />
      ) : (
        <video src={url} autoPlay muted loop controls playsInline preload="metadata" onPlay={onPlay} />
      )}
    </div>
  )
}
/** Libellé légal et lien d'une promo. */
export function PromoTag({ p }) {
  return <span className="promotag">Publicité · {p.brand}</span>
}
export function PromoCta({ p }) {
  if (!p.ctaUrl) return null
  return <a className="btn small ghost" href={p.ctaUrl} target="_blank" rel="noopener noreferrer sponsored">{p.ctaLabel || 'En savoir plus'}</a>
}
/** Carte promo dans la grille des clips (non vendue, sans prix). */
export function PromoCard({ p, onView }) {
  return (
    <article className="clipcard promocard">
      <PromoMedia url={p.videoUrl} onPlay={() => onView && onView(p.id)} />
      <div className="clipbody"><PromoTag p={p} /><b>{p.title}</b><PromoCta p={p} /></div>
    </article>
  )
}

/** Champ mot de passe avec bouton œil pour voir ce qu'on tape. */
export function PasswordInput({ id, value, onChange, autoComplete }) {
  const [show, setShow] = useState(false)
  return (
    <span className="pwwrap">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} />
      <button type="button" className="pweye" aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={show} onClick={() => setShow(!show)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  )
}
