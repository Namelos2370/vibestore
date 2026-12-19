import { usePageMeta } from '../lib/seo'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDb, useUser, catalog, activePromos, trackPromoView, myLikes, likeCount, toggleLike, featuredFirst, commentCount, loadComments, addComment, reportComment, deleteComment, countPlay, clipPreviewUrl, owns, fcfa, photoUrl } from '../lib/store'
import { ArtistNames, AddButton, Cover, Empty, PromoMedia, PromoTag, PromoCta, youtubeId } from '../components/ui'
import { Icon, Verified } from '../components/Icon'

const ago = (t) => { const s = Math.max(1, Math.round((Date.now() - t) / 1000)); if (s < 60) return 'à l’instant'; const m = Math.round(s / 60); if (m < 60) return `il y a ${m} min`; const h = Math.round(m / 60); if (h < 24) return `il y a ${h} h`; return `il y a ${Math.round(h / 24)} j` }

/** Vidéo d'un clip : fichier ou YouTube, lancée seulement sur l'écran affiché. */
function FeedVideo({ t, active, near, soundOn, onBlocked }) {
  const src = t.videoUrl || clipPreviewUrl(t)
  const yt = youtubeId(src || '')
  const ref = useRef(null)
  const bar = useRef(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (active) {
      v.muted = !soundOn
      const p = v.play()
      if (p && p.catch) p.catch(() => { if (!v.muted) { v.muted = true; onBlocked(); v.play().catch(() => {}) } })
    } else { v.pause(); try { v.currentTime = 0 } catch { /* ignoré */ } }
  }, [active, soundOn, src]) // eslint-disable-line
  if (!src || !near) return <div className="cfmedia"><Cover album={t.album} /></div>
  if (yt) {
    return (
      <div className="cfmedia">
        {active
          ? <iframe key={String(soundOn)} title={t.title} src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&mute=${soundOn ? 0 : 1}&controls=0&loop=1&playlist=${yt}&rel=0&playsinline=1&modestbranding=1`} allow="autoplay; encrypted-media; picture-in-picture" />
          : <Cover album={t.album} />}
      </div>
    )
  }
  return (
    <div className="cfmedia">
      <video ref={ref} src={src} muted loop playsInline preload={active ? 'auto' : 'metadata'}
        poster={undefined}
        onTimeUpdate={(e) => { const v = e.currentTarget; if (bar.current && v.duration) bar.current.style.width = (v.currentTime / v.duration) * 100 + '%' }} />
      <div className="cfbar" aria-hidden="true"><i ref={bar} /></div>
    </div>
  )
}

/** Panneau des commentaires d'un clip. */
function Comments({ t, user, isAdmin, onClose }) {
  const [list, setList] = useState(null)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => loadComments(t.id).then(setList).catch((e) => { setList([]); setErr(e.message) })
  useEffect(() => { load() }, [t.id]) // eslint-disable-line
  async function send(e) {
    e.preventDefault(); setErr('')
    if (!text.trim()) return
    setBusy(true)
    try { await addComment(t.id, text); setText(''); await load() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function act(fn, id, okMsg) { setErr(''); try { await fn(id); await load(); if (okMsg) setErr(okMsg) } catch (x) { setErr(x.message) } }
  return (
    <div className="cfsheet" role="dialog" aria-label={`Commentaires de ${t.title}`} onClick={(e) => e.stopPropagation()}>
      <header><b>Commentaires{list ? ` (${list.filter((c) => c.status === 'visible').length})` : ''}</b><button className="iconbtn" type="button" onClick={onClose} aria-label="Fermer les commentaires"><Icon name="close" size={18} /></button></header>
      <ul className="cflist">
        {list === null && <li className="muted small">Chargement…</li>}
        {list && list.length === 0 && <li className="muted small">Aucun commentaire. Sois le premier !</li>}
        {list && list.map((c) => (
          <li key={c.id} className={c.status === 'hidden' ? 'hid' : ''}>
            <div className="cfc"><b>{c.author}</b><span className="muted small"> · {ago(c.at)}{c.status === 'hidden' ? ' · masqué (signalé)' : ''}</span><p>{c.body}</p></div>
            <div className="cfca">
              {(c.mine || isAdmin) && <button className="linkbtn" type="button" onClick={() => act(deleteComment, c.id)}>Supprimer</button>}
              {!c.mine && user && <button className="linkbtn" type="button" onClick={() => act(reportComment, c.id, 'Merci, le commentaire a été signalé.')} aria-label="Signaler ce commentaire"><Icon name="flag" size={14} /></button>}
            </div>
          </li>
        ))}
      </ul>
      {err && <p className="err small" role="alert">{err}</p>}
      {user ? (
        <form className="cfform" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Ajouter un commentaire…" aria-label="Ton commentaire" />
          <button className="btn buy small" type="submit" disabled={busy || !text.trim()}>Envoyer</button>
        </form>
      ) : <p className="small cfform">Pour commenter, <Link to="/compte">connecte-toi ou crée ton compte gratuit</Link>.</p>}
    </div>
  )
}

// Fil de clips vertical façon « TikTok » : un clip par écran, il se lance au défilement.
export default function Discover() {
  usePageMeta({ title: 'Clips', description: 'Fais défiler les clips des artistes camerounais et africains : regarde, aime, commente et partage.' })
  const db = useDb()
  const user = useUser()
  const [qs] = useSearchParams()
  const favs = myLikes(db, user)
  const [toast, setToast] = useState('')
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2600) }
  const [soundOn, setSoundOn] = useState(false)
  const [hint, setHint] = useState(true)
  const [open, setOpen] = useState(null)
  const [more, setMore] = useState(null)
  const { clips } = catalog(db)
  const items = useMemo(() => featuredFirst(db, [...clips].sort((a, b) => (b.album.createdAt || 0) - (a.album.createdAt || 0))), [clips.length]) // eslint-disable-line
  const promos = activePromos(db)
  const slides = useMemo(() => {
    if (!promos.length) return items.map((t) => ({ t }))
    const out = []; let k = 0
    items.forEach((t, i) => { out.push({ t }); if ((i + 1) % 4 === 0 && i < items.length - 1) out.push({ promo: promos[k++ % promos.length] }) })
    return out
  }, [items, promos.map((p) => p.id).join(',')]) // eslint-disable-line
  const feedRef = useRef(null)
  useEffect(() => { document.body.classList.add('immersive'); return () => document.body.classList.remove('immersive') }, [])
  const [active, setActive] = useState(0)

  useEffect(() => {
    const root = feedRef.current
    if (!root || !slides.length) return
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(Number(e.target.dataset.i)) })
    }, { root, threshold: 0.7 })
    root.querySelectorAll('[data-i]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [slides.length])

  // Lien partagé : on ouvre directement le bon clip.
  const jumped = useRef(false)
  useEffect(() => {
    const id = qs.get('c')
    const root = feedRef.current
    if (jumped.current || !id || !root || !slides.length) return
    const i = slides.findIndex((s) => s.t && s.t.id === id)
    if (i >= 0) { jumped.current = true; if (qs.get('com')) setOpen(id); if (i > 0) requestAnimationFrame(() => root.scrollTo({ top: i * root.clientHeight })) }
  }, [slides.length]) // eslint-disable-line

  // Une lecture est comptée la première fois qu'un clip s'affiche.
  const seen = useRef(new Set())
  useEffect(() => {
    const cur = slides[active]
    if (!cur) return
    setOpen(null); setMore(null)
    if (cur.promo) { trackPromoView(cur.promo.id); return }
    if (!seen.current.has(cur.t.id)) { seen.current.add(cur.t.id); countPlay(cur.t.id) }
  }, [active, slides.length]) // eslint-disable-line

  async function like(t) {
    const was = favs.includes(t.id)
    try { await toggleLike(t.id); if (!user && !was) flash('Crée un compte pour retrouver tes coups de cœur.') } catch (e) { flash(e.message) }
  }
  async function share(t) {
    const url = `${window.location.origin}/decouvrir?c=${t.id}`
    const text = `Regarde « ${t.title} » de ${t.artist.name} sur VibeStore`
    try {
      if (navigator.share) { await navigator.share({ title: t.title, text, url }); return }
      await navigator.clipboard.writeText(`${text} ${url}`)
      flash('Lien copié')
    } catch { flash(`${text} ${url}`) }
  }
  const toggleSound = () => { setSoundOn((s) => !s); setHint(false) }

  if (!items.length) return <Empty>Les premiers clips arrivent bientôt.</Empty>

  return (
    <div className="feedwrap">
      <div className="feed cf" ref={feedRef} aria-label="Fil de clips">
        {slides.map((sl, i) => {
          if (sl.promo) {
            const p = sl.promo
            return (
              <section key={'p' + p.id + i} data-i={i} className="cfslide promoslide" aria-roledescription="publicité">
                <div className="promowrap">
                  <PromoTag p={p} />
                  {Math.abs(active - i) <= 1 && <PromoMedia url={p.videoUrl} onPlay={() => trackPromoView(p.id)} />}
                  <h2>{p.title}</h2>
                  <PromoCta p={p} />
                </div>
              </section>
            )
          }
          const t = sl.t
          const liked = favs.includes(t.id)
          const near = Math.abs(active - i) <= 1
          const a = active === i
          const price = Number(t.price) || 0
          const long = (t.caption || '').length > 90
          const ph = photoUrl(t.artist.photoPath)
          return (
            <section key={t.id} data-i={i} className="cfslide" aria-roledescription="clip">
              <FeedVideo t={t} active={a} near={near} soundOn={soundOn} onBlocked={() => setSoundOn(false)} />
              <button className="cftap" type="button" onClick={toggleSound} aria-label={soundOn ? 'Couper le son' : 'Activer le son'} />
              <div className="cfshade" aria-hidden="true" />
              {a && <span className="cfsound" aria-hidden="true"><Icon name={soundOn ? 'volume' : 'mute'} size={18} /></span>}
              {a && hint && !soundOn && <span className="cfhint">Touche l’écran pour le son</span>}
              <div className="cfrail">
                <Link className="cfavatar" to={`/artiste/${t.artist.id}`} aria-label={`Voir ${t.artist.name}`}>{ph ? <img src={ph} alt="" /> : <b>{t.artist.name.charAt(0).toUpperCase()}</b>}</Link>
                <button className={'cfbtn' + (liked ? ' on' : '')} type="button" onClick={() => like(t)} aria-pressed={liked} aria-label={liked ? 'Retirer le j’aime' : 'J’aime'}><span className="ic"><Icon name="heart" size={26} fill={liked} /></span>{likeCount(db, t.id)}</button>
                <button className="cfbtn" type="button" onClick={() => setOpen(open === t.id ? null : t.id)} aria-label="Commentaires"><span className="ic"><Icon name="comment" size={26} /></span>{commentCount(db, t.id)}</button>
                <button className="cfbtn" type="button" onClick={() => share(t)} aria-label="Partager"><span className="ic"><Icon name="share" size={26} /></span>Partager</button>
              </div>
              <div className="cfinfo">
                <b className="cfartist"><ArtistNames t={t} />{t.artist.verified && <Verified />}</b>
                {t.caption && <p className={'cfcap' + (more === t.id ? ' open' : '')} onClick={() => long && setMore(more === t.id ? null : t.id)}>{t.caption}{long && more !== t.id && <span className="cfmore"> … plus</span>}</p>}
                <span className="cftitle">{t.title} · {new Intl.NumberFormat('fr-FR').format(t.plays || 0)} vue{(t.plays || 0) > 1 ? 's' : ''}</span>
                {price > 0 && !owns(db, user, { type: 'track', id: t.id }) && <div className="cfbuy"><AddButton type="track" id={t.id} price={price} /><span className="small">{fcfa(price)}</span></div>}
              </div>
              {open === t.id && <Comments t={t} user={user} isAdmin={user && user.role === 'admin'} onClose={() => setOpen(null)} />}
              {i === 0 && items.length > 1 && !open && <span className="swipe" aria-hidden="true">Fais défiler</span>}
            </section>
          )
        })}
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
