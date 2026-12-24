import { clearOffline, offlineUrl } from './offline'
// Accès aux données. Deux modes, mêmes fonctions pour les écrans :
//  - Supabase (par défaut) : comptes, catalogue et achats dans la base (voir supabase/schema.sql)
//  - démonstration locale (VITE_SUPABASE_DISABLED=1) : tout dans le navigateur (localStorage)
// Les écrans lisent un cache en mémoire (db) ; les actions qui modifient les données sont asynchrones.
import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { analyseAudio, resizeImage } from './audioTools'
import { demoAudioUrl } from './audio'

const REMOTE = !!supabase

const KEY = 'vibestore.db.v3'
const SESSION = 'vibestore.session'
const DAY = 86400000

export const MIN_PRICE = 500
export const PREVIEW_SECONDS = 30
export const TRIAL_DAYS = 30

const uid = (p) => p + Math.random().toString(36).slice(2, 9)

function seed() {
  const now = Date.now()
  // Catalogue vide : les artistes et leurs titres sont ajoutés par VibeStore depuis l'admin.
  // Compte équipe (démonstration, stocké dans le navigateur) : admin@vibestore.demo / admin123
  const users = [
    { id: 'u-admin', email: 'admin@vibestore.demo', password: 'admin123', name: 'Admin VibeStore', role: 'admin', artistStatus: 'none', createdAt: now, trialEndsAt: now + TRIAL_DAYS * DAY },
  ]
  const artists = []
  const albums = []
  const tracks = []
  return {
    users, artists, albums, tracks,
    purchases: [],
    settings: {
      commissionPct: 20,
      promoCommissionPct: 15,
      promoMonths: 6,
      contestsEnabled: true,
      voteCommissionPct: 10,
      ticketsEnabled: true,
      ticketCommissionPct: 10,
      payoutHoldHours: 0,
      minWithdrawal: 500,
      launchAt: now,
      minPrice: MIN_PRICE,
      paymentMethods: [
        { id: 'momo', label: 'MTN Mobile Money', enabled: true },
        { id: 'om', label: 'Orange Money', enabled: true },
        { id: 'card', label: 'Carte bancaire', enabled: false },
      ],
    },
  }
}

function emptyDb() {
  return {
    users: [], artists: [], albums: [], tracks: [], purchases: [], notifications: [], likes: [], likeCounts: {}, members: [], priv: {}, notes: {}, invites: {}, payouts: [], requests: [], promos: [], clipCampaigns: [], clipEarnings: [], boosts: [], contests: [], candidates: [], contestVotes: [], contestPrivate: {}, contestPayouts: [], tally: {}, applications: [], events: [], ticketTypes: [], tickets: [], eventPrivate: {}, eventPayouts: [], sold: {}, withdrawals: [], wallet: null,
    settings: {
      commissionPct: 20, promoCommissionPct: 15, promoMonths: 6, contestsEnabled: true, voteCommissionPct: 10, ticketsEnabled: true, ticketCommissionPct: 10, payoutHoldHours: 0, minWithdrawal: 500, launchAt: Date.now(), minPrice: MIN_PRICE,
      paymentMethods: [
        { id: 'momo', label: 'MTN Mobile Money', enabled: true },
        { id: 'om', label: 'Orange Money', enabled: true },
        { id: 'card', label: 'Carte bancaire', enabled: false },
      ],
    },
  }
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return seed()
}

let db = REMOTE ? emptyDb() : load()
if (!db.notifications) db.notifications = []
if (!db.likes) db.likes = []
if (!db.likeCounts) db.likeCounts = {}
if (!db.comments) db.comments = []
if (!db.priv) db.priv = {}
if (!db.notes) db.notes = {}
if (!db.invites) db.invites = {}
if (!db.payouts) db.payouts = []
if (!db.requests) db.requests = []
if (!db.promos) db.promos = []
if (!db.clipCampaigns) db.clipCampaigns = []
if (!db.clipEarnings) db.clipEarnings = []
if (!db.boosts) db.boosts = []
if (!db.contests) db.contests = []
if (!db.candidates) db.candidates = []
if (!db.contestVotes) db.contestVotes = []
if (!db.contestPrivate) db.contestPrivate = {}
if (!db.contestPayouts) db.contestPayouts = []
if (!db.tally) db.tally = {}
if (!db.applications) db.applications = []
if (!db.events) db.events = []
if (!db.ticketTypes) db.ticketTypes = []
if (!db.tickets) db.tickets = []
if (!db.eventPrivate) db.eventPrivate = {}
if (!db.eventPayouts) db.eventPayouts = []
if (!db.sold) db.sold = {}
if (!db.withdrawals) db.withdrawals = []
if (db.settings && db.settings.payoutHoldHours === undefined) { db.settings.payoutHoldHours = 0; db.settings.minWithdrawal = 500 }
if (db.settings && db.settings.ticketsEnabled === undefined) { db.settings.ticketsEnabled = true; db.settings.ticketCommissionPct = 10 }
if (db.settings && db.settings.contestsEnabled === undefined) { db.settings.contestsEnabled = true; db.settings.voteCommissionPct = 10 }
let me = null // utilisateur connecté (mode Supabase)
let version = 0
const listeners = new Set()

function save() {
  if (!REMOTE) { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch {} }
  version++
  listeners.forEach((l) => l())
}
function subscribe(l) { listeners.add(l); return () => listeners.delete(l) }

export function useDb() {
  useSyncExternalStore(subscribe, () => version)
  return db
}

export function resetDemo() {
  if (REMOTE) return
  db = seed()
  try { localStorage.removeItem(SESSION) } catch {}
  save()
}

/* ---------- Session ---------- */
function sessionId() { try { return localStorage.getItem(SESSION) } catch { return null } }
export function useUser() {
  useSyncExternalStore(subscribe, () => version)
  if (REMOTE) return me
  const id = sessionId()
  return db.users.find((u) => u.id === id) || null
}
// L'inscription libre crée toujours un compte auditeur. Les comptes artistes sont créés par VibeStore (createArtist).
export function signUp({ email, password, name, city, captcha }) {
  if (REMOTE) return remoteSignUp({ email, password, name, city, captcha })
  email = email.trim().toLowerCase()
  if (!email || !password || !name.trim()) throw new Error('Remplis tous les champs.')
  if (password.length < 6) throw new Error('Le mot de passe doit avoir au moins 6 caractères.')
  if (db.users.some((u) => u.email === email)) throw new Error('Un compte existe déjà avec cet email.')
  const now = Date.now()
  const user = {
    id: uid('u-'), email, password, name: name.trim(),
    role: 'listener', artistStatus: 'none', city: (city || '').trim(), blocked: false, blockedReason: '',
    createdAt: now, trialEndsAt: now + TRIAL_DAYS * DAY,
  }
  db.users.push(user)
  localStorage.setItem(SESSION, user.id)
  syncGuestLikesDemo(user.id)
  save()
  return user
}
export function signIn(email, password, captcha) {
  if (REMOTE) return remoteSignIn(email, password, captcha)
  const u = db.users.find((x) => x.email === email.trim().toLowerCase() && x.password === password)
  if (!u) throw new Error('Email ou mot de passe incorrect.')
  if (u.blocked) throw new Error(u.banned ? 'Ce compte a été banni de VibeStore.' : 'Ce compte est suspendu. Contacte l’équipe VibeStore.')
  if (u.role === 'artist') {
    const a = db.artists.find((x) => x.userId === u.id)
    if (a && a.account === 'invited') a.account = 'active' // première connexion : le compte devient actif
  }
  localStorage.setItem(SESSION, u.id)
  syncGuestLikesDemo(u.id)
  save()
  return u
}
export function signOut() {
  if (REMOTE) return remoteSignOut()
  localStorage.removeItem(SESSION); save()
}

/** Adresse publique de l'aperçu vidéo de 30 s d'un clip ('' s'il n'existe pas). */
export const clipPreviewUrl = (t) => (REMOTE && t && t.previewVideoPath ? supabase.storage.from('previews').getPublicUrl(t.previewVideoPath).data.publicUrl : '')
/** Demande au serveur de générer l'aperçu vidéo (30 s, 360p) d'un clip à partir du fichier complet. */
export async function makeClipPreview(admin, trackId) {
  requireAdmin(admin)
  if (!REMOTE) return
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi.')
  let r
  try { r = await fetch('/api/clip-preview', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ trackId }) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Aperçu vidéo impossible.')
  await refresh()
}
export let lastPreviewWarning = ''

/** Artistes en featuring : sans doublon et sans l'artiste principal. */
export const cleanFeats = (ids, mainId) => [...new Set((ids || []).filter((x) => x && x !== mainId))]

/** Artistes en featuring d'un titre déjà enrichi par catalog(). */
export const featsOf = (t) => ((t && t.feats) || []).filter((a) => a && a.id !== t.artistId)
/** « Gabriel feat. MG4, Ryuk kenzo » en texte simple (lecteur, partage, recherche). */
export const artistLine = (t) => (t.artist ? t.artist.name : '') + (featsOf(t).length ? ' feat. ' + featsOf(t).map((a) => a.name).join(', ') : '')

/* ---------- Lecture du catalogue ---------- */
export const approvedArtist = (a) => a && a.status === 'approved'
export function catalog(d) {
  const artistById = Object.fromEntries(d.artists.map((a) => [a.id, a]))
  const albums = d.albums
    .filter((al) => al.status === 'approved' && approvedArtist(artistById[al.artistId]))
    .map((al) => ({ ...al, artist: artistById[al.artistId] }))
  const albumById = Object.fromEntries(albums.map((a) => [a.id, a]))
  const tracks = d.tracks
    .filter((t) => t.status === 'approved' && albumById[t.albumId])
    .map((t) => ({ ...t, album: albumById[t.albumId], artist: artistById[t.artistId], feats: (t.featIds || []).map((id) => artistById[id]).filter(approvedArtist) }))
  const clips = tracks.filter(isClip)
  const sounds = tracks.filter((t) => !isClip(t))
  // une sortie est « de sons » si elle contient au moins un son, « de clips » si tous ses titres sont des clips
  const soundAlbums = albums.filter((al) => sounds.some((t) => t.albumId === al.id))
  const clipAlbums = albums.filter((al) => clips.some((t) => t.albumId === al.id))
  return { albums, tracks, sounds, clips, soundAlbums, clipAlbums, artists: d.artists.filter(approvedArtist) }
}

/* ---------- Droits d'écoute ---------- */
export function owns(d, user, item) {
  if (!user) return false
  if (user.role === 'admin') return true
  const ps = d.purchases.filter((p) => p.userId === user.id)
  if (item.type === 'album') return ps.some((p) => p.itemType === 'album' && p.itemId === item.id)
  const track = d.tracks.find((t) => t.id === item.id)
  return ps.some((p) => (p.itemType === 'track' && p.itemId === item.id) || (p.itemType === 'album' && track && p.itemId === track.albumId))
}
/** 'full' | 'preview' | 'signup' | 'expired' */
export function listenRight(d, user, track) {
  if (!user) return 'preview' // visiteur : extrait de 30 s sans compte
  if (owns(d, user, { type: 'track', id: track.id })) return 'full'
  if (user.role === 'artist' && d.artists.some((a) => a.userId === user.id && a.id === track.artistId)) return 'full'
  if (Date.now() <= user.trialEndsAt) return 'preview'
  return 'expired'
}
export function trialDaysLeft(user) {
  if (!user) return 0
  return Math.max(0, Math.ceil((user.trialEndsAt - Date.now()) / DAY))
}
export function countPlay(trackId) {
  if (REMOTE) return remoteCountPlay(trackId)
  const t = db.tracks.find((x) => x.id === trackId)
  if (t) { t.plays = (t.plays || 0) + 1; save() }
}

/* ---------- Achats ---------- */
export function currentCommission(d = db) {
  const s = d.settings
  const months = (Date.now() - s.launchAt) / (30 * DAY)
  return months < s.promoMonths ? s.promoCommissionPct : s.commissionPct
}
export function checkout(user, cartItems, methodId) {
  if (REMOTE) return remoteCheckout(user, cartItems, methodId)
  if (!user) throw new Error('Connecte-toi pour acheter.')
  if (user.blocked) throw new Error('Ce compte est suspendu.')
  if (!purchasesOn(db)) throw new Error('Les achats ne sont pas encore ouverts.')
  const method = db.settings.paymentMethods.find((m) => m.id === methodId && m.enabled)
  if (!method) throw new Error('Choisis un moyen de paiement disponible.')
  const pct = currentCommission()
  const created = []
  cartItems.forEach((it) => {
    if (owns(db, user, it)) return
    const src = it.type === 'album' ? db.albums.find((a) => a.id === it.id) : db.tracks.find((t) => t.id === it.id)
    if (!src) return
    const artistId = src.artistId
    const p = {
      id: uid('p-'), userId: user.id, itemType: it.type, itemId: it.id, artistId,
      amount: src.price, commissionPct: db.priv?.[artistId]?.commissionPct ?? pct, method: method.id, at: Date.now(),
    }
    db.purchases.push(p)
    created.push(p)
  })
  save()
  return created
}

/* ---------- Espace artiste (lecture seule : VibeStore gère le catalogue) ---------- */
export function myArtist(d, user) {
  return user ? d.artists.find((a) => a.userId === user.id) || null : null
}

/* ---------- Administration (VibeStore uniquement) ---------- */
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '')
function requireAdmin(user) {
  if (!user || user.role !== 'admin') throw new Error('Action réservée à l’équipe VibeStore.')
}

/** Crée le compte d'un artiste. En production : invitation par Supabase Auth (lien pour choisir un mot de passe). */
export function createArtist(admin, { name, contact, genre, bio }) {
  if (REMOTE) return remoteCreateArtist(admin, { name, contact, genre, bio })
  requireAdmin(admin)
  name = (name || '').trim()
  contact = (contact || '').trim()
  if (!name) throw new Error('Indique le nom de l’artiste.')
  if (db.artists.some((a) => a.name.toLowerCase() === name.toLowerCase())) throw new Error('Un artiste porte déjà ce nom.')
  let email = contact.includes('@') ? contact.toLowerCase() : `${slug(name) || 'artiste'}@artistes.vibestore-distr.store`
  if (!contact.includes('@')) for (let i = 2; db.users.some((u) => u.email === email); i++) email = `${slug(name) || 'artiste'}${i}@artistes.vibestore-distr.store`
  if (db.users.some((u) => u.email === email)) throw new Error('Un compte existe déjà avec ce contact.')
  const tempPassword = Math.random().toString(36).slice(2, 10)
  const now = Date.now()
  const user = { id: uid('u-'), email, password: tempPassword, name, role: 'artist', artistStatus: 'approved', contact, createdAt: now, trialEndsAt: now + TRIAL_DAYS * DAY }
  const artist = { id: uid('a-'), userId: user.id, name, genre: (genre || '').trim(), bio: (bio || '').trim(), status: 'approved', account: 'invited', createdAt: now }
  db.users.push(user)
  db.artists.push(artist)
  save()
  return { artist, email, tempPassword }
}

/** Prix d'un clip : vide ou 0 = gratuit ; sinon au moins le minimum. */
const clipPrice = (v) => { const n = Number(v); return !v || !n ? 0 : n }
const priceOk = (n, min, isClip) => (isClip && !Number(n)) || Number(n) >= min
/** Durée (secondes) d'une vidéo locale, lue dans ses métadonnées sans la décoder. */
function videoDuration(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video'), url = URL.createObjectURL(file)
    const done = (n) => { URL.revokeObjectURL(url); resolve(n) }
    v.preload = 'metadata'; v.onloadedmetadata = () => done(Math.round(v.duration) || 0); v.onerror = () => done(0)
    v.src = url
  })
}
/** Adresse d'un clip : lien YouTube/MP4 tel quel. */
const cleanLink = (s) => String(s || '').trim().slice(0, 400)

/** Ajoute une sortie (album ou single) et ses titres pour un artiste. Publiée tout de suite, sans validation. */
export function createRelease(admin, { artistId, title, kind, albumPrice, color, tracks, cover, videoUrl, videoFile, media = 'sound' }) {
  if (REMOTE) return remoteCreateRelease(admin, { artistId, title, kind, albumPrice, color, tracks, cover, videoUrl, videoFile, media })
  requireAdmin(admin)
  const artist = db.artists.find((a) => a.id === artistId)
  if (!artist) throw new Error('Choisis un artiste.')
  if (!title.trim()) throw new Error('Donne un titre à la sortie.')
  const list = tracks.filter((t) => t.title.trim())
  if (!list.length) throw new Error('Ajoute au moins un titre.')
  const min = db.settings.minPrice
  const isClipRel = media === 'clip'
  for (const t of list) if (!priceOk(t.price, min, isClipRel)) throw new Error(`Le prix minimum est de ${min} FCFA par titre (laisse vide pour un clip gratuit).`)
  if (kind === 'album' && !priceOk(albumPrice, min, isClipRel)) throw new Error(`Le prix minimum est de ${min} FCFA pour l’album.`)
  const alId = uid('al-')
  const final = kind === 'single' ? list.slice(0, 1) : list
  const price = kind === 'album' ? (isClipRel ? clipPrice(albumPrice) : Number(albumPrice)) : (isClipRel ? clipPrice(final[0].price) : Number(final[0].price))
  db.albums.push({ id: alId, artistId: artist.id, title: title.trim(), kind, color, price, videoUrl: (videoUrl || '').trim(), status: 'approved', createdAt: Date.now() })
  final.forEach((t, i) =>
    db.tracks.push({
      id: uid('t-'), albumId: alId, artistId: artist.id, title: t.title.trim(),
      duration: Number(t.duration) || 180, price: media === 'clip' ? clipPrice(t.price) : Number(t.price), seed: Math.floor(Math.random() * 90) + 10 + i,
      videoUrl: media === 'clip' ? (cleanLink(t.link) || (t.file ? URL.createObjectURL(t.file) : '')) : '', caption: media === 'clip' ? String(t.caption || '').trim().slice(0, 300) : '',
      audioName: t.audioName || (media === 'clip' ? 'clip.mp4' : ''), featIds: cleanFeats(t.featIds, artist.id), media: media === 'clip' ? 'clip' : 'sound', lyrics: media === 'clip' ? '' : t.lyrics || '', status: 'approved', plays: 0,
    })
  )
  addNotification({ title: `Nouvelle sortie : ${title.trim()}`, body: artist.name, url: `/sortie/${alId}` })
  save()
  return alId
}
export function updateSettings(patch) {
  if (REMOTE) return remoteUpdateSettings(patch)
  Object.assign(db.settings, patch)
  save()
}
/** Les achats sont-ils ouverts ? (interrupteur admin, en attendant les API de paiement) */
export const purchasesOn = (d) => d.settings.purchasesEnabled !== false
/** Paiement réel (Mobile Money) actif ? Sinon : simulation. */
export const livePayments = (d) => REMOTE && d.settings.demoPayments === false
/** Moyens proposés à l'acheteur. En paiement réel, seuls MTN et Orange sont branchés (pas la carte). */
export const payMethods = (d) => d.settings.paymentMethods.filter((m) => m.enabled && (!livePayments(d) || m.id === 'momo' || m.id === 'om'))
export function togglePayment(id) {
  if (REMOTE) return remoteTogglePayment(id)
  const m = db.settings.paymentMethods.find((x) => x.id === id)
  if (m) m.enabled = !m.enabled
  save()
}

/** Le fichier du titre est-il un clip vidéo (au lieu d'un MP3) ? */
export const isClip = (t) => !!t && (t.media === 'clip' || (t.media !== 'sound' && /\.(mp4|m4v|mov|webm)$/i.test(t.audioPath || t.audioName || '')))
/** Média d'un achat : 'clip' si le titre (ou tout l'album) est un clip, sinon 'sound'. */
export function purchaseMedia(d, p) {
  if (p.itemType === 'album') { const ts = d.tracks.filter((t) => t.albumId === p.itemId); return ts.length && ts.every(isClip) ? 'clip' : 'sound' }
  return isClip(d.tracks.find((t) => t.id === p.itemId)) ? 'clip' : 'sound'
}
export const fcfa = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FCFA'
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`


/* ======================= Mode Supabase ======================= */
const ms = (v) => (v ? new Date(v).getTime() : Date.now())
const frError = (m = '') => {
  if (/contest_candidates_bib_uq/i.test(m)) return 'Ce numéro de dossard est déjà attribué.'
  if (/already registered|already been registered/i.test(m)) return 'Un compte existe déjà avec cet email.'
  if (/captcha/i.test(m)) return 'La vérification anti-robot a échoué. Recharge la page, puis réessaie.'
  if (/invalid login/i.test(m)) return 'Email ou mot de passe incorrect.'
  if (/not confirmed/i.test(m)) return 'Confirme d’abord ton email avec le lien reçu par mail.'
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives. Réessaie dans quelques minutes.'
  if (/error sending (confirmation|recovery|magic|email|invite)/i.test(m)) return 'L’email de confirmation n’a pas pu être envoyé. Réessaie dans quelques minutes ; si ça continue, contacte VibeStore.'
  if (/email.*(invalid|not valid)|invalid.*email/i.test(m)) return 'Cette adresse email n’est pas valide.'
  if (/row-level security|permission denied/i.test(m)) return 'Action réservée à l’équipe VibeStore.'
  if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Le mot de passe doit avoir au moins 6 caractères.'
  return m
}
const must = ({ data, error }) => { if (error) throw new Error(frError(error.message)); return data }

const mapArtist = (a) => ({ photoPath: a.photo_path || '', city: a.city || '', links: a.links || {}, verified: !!a.verified, id: a.id, userId: a.user_id, name: a.name, genre: a.genre, bio: a.bio, status: a.status, account: a.account, createdAt: ms(a.created_at) })
const mapAlbum = (r) => ({ coverPath: r.cover_path, videoUrl: r.video_url || '', id: r.id, artistId: r.artist_id, title: r.title, kind: r.kind, color: r.color, price: r.price, status: r.status, createdAt: ms(r.created_at) })
const mapTrack = (t) => ({ media: t.media === 'clip' ? 'clip' : 'sound', lyrics: t.lyrics || '', id: t.id, albumId: t.release_id, artistId: t.artist_id, title: t.title, duration: t.duration, price: t.price, seed: t.seed, audioName: t.audio_name, audioPath: t.audio_path, previewPath: t.preview_path, status: t.status, plays: t.plays, featIds: Array.isArray(t.feat_ids) ? t.feat_ids : [], previewVideoPath: t.preview_video_path || '', videoUrl: t.video_url || '', caption: t.caption || '' })
const mapPurchase = (p) => ({ id: p.id, userId: p.user_id, itemType: p.item_type === 'release' ? 'album' : 'track', itemId: p.item_id, artistId: p.artist_id, amount: p.provider_ref ? p.amount : 0, commissionPct: Number(p.commission_pct), method: p.method, status: p.status || 'paid', at: ms(p.created_at) })
const mapSettings = (s) => ({
  commissionPct: Number(s.commission_pct), promoCommissionPct: Number(s.promo_commission_pct), promoMonths: s.promo_months,
  launchAt: ms(s.launch_at), minPrice: s.min_price, paymentMethods: s.payment_methods, purchasesEnabled: s.purchases_enabled !== false, demoPayments: s.demo_payments !== false,
  contestsEnabled: s.contests_enabled !== false, voteCommissionPct: s.vote_commission_pct == null ? 10 : Number(s.vote_commission_pct), ticketsEnabled: s.tickets_enabled !== false, ticketCommissionPct: s.ticket_commission_pct == null ? 10 : Number(s.ticket_commission_pct), payoutHoldHours: s.payout_hold_hours == null ? 0 : Number(s.payout_hold_hours), minWithdrawal: s.min_withdrawal == null ? 500 : Number(s.min_withdrawal),
})
const mapProfile = (p, email) => ({
  id: p.id, email: p.email || email, name: p.name, role: p.role, artistStatus: p.role === 'artist' ? 'approved' : 'none',
  createdAt: ms(p.created_at), trialEndsAt: ms(p.trial_ends_at), city: p.city || '', blocked: !!p.blocked, banned: !!p.banned, blockedReason: p.blocked_reason || '', promoOk: !!p.promo_ok, promoAsked: !('promo_ok' in p) || !!p.promo_at,
})

/* Copie locale (sans réseau) : permet d'ouvrir « Ma musique » et d'écouter les sons enregistrés hors ligne. */
const SNAP = 'vibestore.snapshot'
function saveSnapshot() {
  try {
    if (!me) { localStorage.removeItem(SNAP); return }
    const { artists, albums, tracks, purchases, settings } = db
    localStorage.setItem(SNAP, JSON.stringify({ me, artists, albums, settings, purchases, tracks: tracks.map((t) => ({ ...t, lyrics: '' })) }))
  } catch {}
}
function loadSnapshot() {
  try {
    const s = JSON.parse(localStorage.getItem(SNAP) || 'null')
    if (!s || !s.me) return
    me = s.me
    db = { ...emptyDb(), artists: s.artists || [], albums: s.albums || [], tracks: s.tracks || [], purchases: s.purchases || [], settings: s.settings || emptyDb().settings, users: [me] }
  } catch {}
}
let refreshing = null
/** Lit toutes les lignes d'une requête : Supabase n'en renvoie que 1 000 à la fois. `make` doit trier de façon stable (par id en dernier). */
const PAGE = 1000
async function allRows(make) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await make().range(from, from + PAGE - 1)
    if (error) { if (from === 0) return { data: null, error }; throw error }  // jamais de total calculé sur une liste coupée
    rows.push(...data)
    if (data.length < PAGE) return { data: rows, error: null }
  }
}
let suspendedNotice = false
function notify() { version++; listeners.forEach((l) => l()) }
export function refresh() {
  if (!REMOTE) return Promise.resolve()
  if (refreshing) return refreshing
  refreshing = (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const g = session ? guestLikes() : []
      if (g.length) {
        await supabase.from('likes').upsert(g.map((id) => ({ user_id: session.user.id, track_id: id })), { onConflict: 'user_id,track_id', ignoreDuplicates: true })
        setGuestLikes([])
      }
      const [st, ar, re, tr, pu, pr, no, lk, lc, ap, an, po, rq, iv, pm, cc, ce, bo, ct, cd, cv, cp, cy, tl, ca, ev, tt, tk, ep, ey, ts, wd, wl, cn, vs, vd] = await Promise.all([
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        allRows(() => supabase.from('artists').select('*').order('created_at').order('id')),
        allRows(() => supabase.from('releases').select('*').order('created_at').order('id')),
        allRows(() => supabase.from('tracks').select('*').order('created_at').order('id')),
        session ? allRows(() => supabase.from('purchases').select('*').eq('status', 'paid').order('created_at').order('id')) : Promise.resolve({ data: [] }),
        session ? supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
        session ? supabase.from('likes').select('track_id').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        supabase.rpc('track_like_counts'),
        session ? supabase.from('artist_private').select('*') : Promise.resolve({ data: [] }),
        session ? supabase.from('artist_notes').select('*') : Promise.resolve({ data: [] }),
        session ? supabase.from('payouts').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        session ? supabase.from('artist_requests').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        session ? supabase.from('artist_invites').select('*') : Promise.resolve({ data: [] }),
        supabase.from('promos').select('*').order('created_at', { ascending: false }),
        session ? supabase.from('clip_campaigns').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        session ? supabase.from('clip_earnings').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        supabase.from('clip_boosts').select('*').order('created_at', { ascending: false }),
        supabase.from('contests').select('*').order('created_at', { ascending: false }),
        allRows(() => supabase.from('contest_candidates').select('*').order('position').order('created_at').order('id')),
        session ? supabase.from('contest_votes').select('*').order('created_at', { ascending: false }).limit(1000) : Promise.resolve({ data: [] }),
        session ? supabase.from('contest_private').select('*') : Promise.resolve({ data: [] }),
        session ? supabase.from('contest_payouts').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        supabase.rpc('contest_tally'),
        session ? allRows(() => supabase.from('contest_applications').select('*').order('created_at', { ascending: false }).order('id')) : Promise.resolve({ data: [] }),
        supabase.from('events').select('*').order('starts_at'),
        supabase.from('ticket_types').select('*').order('position').order('created_at'),
        session ? allRows(() => supabase.from('tickets').select('*').neq('status', 'failed').order('created_at', { ascending: false }).order('id')) : Promise.resolve({ data: [] }),
        session ? supabase.from('event_private').select('*') : Promise.resolve({ data: [] }),
        session ? supabase.from('event_payouts').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
        supabase.rpc('ticket_sold'),
        session ? supabase.from('withdrawals').select('*').order('created_at', { ascending: false }).limit(500) : Promise.resolve({ data: [] }),
        session ? supabase.rpc('wallet_summary') : Promise.resolve({ data: null }),
        supabase.rpc('clip_comment_counts'),
        session ? supabase.rpc('vote_stats') : Promise.resolve({ data: null }),
        session ? supabase.rpc('vote_days') : Promise.resolve({ data: null }),
      ])
      if (tr.error && ar.error && re.error) throw new Error('Hors connexion')
      const next = emptyDb()
      if (st.data) next.settings = mapSettings(st.data)
      next.artists = (ar.data || []).map(mapArtist)
      next.albums = (re.data || []).map(mapAlbum)
      next.tracks = (tr.data || []).map(mapTrack)
      next.purchases = (pu.data || []).map(mapPurchase)
      next.notifications = (no.data || []).map((n) => ({ id: n.id, title: n.title, body: n.body, url: n.url, pending: !!n.pending, at: ms(n.created_at) }))
      next.priv = Object.fromEntries((ap.data || []).map((r) => [r.artist_id, { payoutMethod: r.payout_method, payoutNumber: r.payout_number, commissionPct: r.commission_pct == null ? null : Number(r.commission_pct), contractStart: r.contract_start || '', distribution: r.distribution || 'none', distributor: r.distributor || '' }]))
      next.notes = Object.fromEntries((an.data || []).map((r) => [r.artist_id, r.notes]))
      next.payouts = (po.data || []).map((r) => ({ id: r.id, artistId: r.artist_id, amount: r.amount, method: r.method, reference: r.reference, note: r.note, at: ms(r.created_at) }))
      next.requests = (rq.data || []).map((r) => ({ id: r.id, artistId: r.artist_id, kind: r.kind, message: r.message, status: r.status, reply: r.reply, at: ms(r.created_at) }))
      next.promos = (pm.data || []).map(mapPromo)
      next.boosts = (bo.data || []).map((r) => ({ id: r.id, trackId: r.track_id, artistId: r.artist_id, start: ms(r.starts_at), end: ms(r.ends_at), price: r.price, playsAtStart: r.plays_at_start, note: r.note }))
      next.clipCampaigns = (cc.data || []).map((r) => ({ id: r.id, label: r.label, amount: r.amount, note: r.note, at: ms(r.created_at) }))
      next.clipEarnings = (ce.data || []).map((r) => ({ id: r.id, campaignId: r.campaign_id, artistId: r.artist_id, trackId: r.track_id, title: r.title, views: r.views, viewsTotal: r.views_total, commissionPct: Number(r.commission_pct), gross: r.amount_gross, amount: r.amount_artist, at: ms(r.created_at) }))
      next.contests = (ct.data || []).map(mapContest)
      next.candidates = (cd.data || []).map((r) => ({ id: r.id, contestId: r.contest_id, name: r.name, bio: r.bio || '', photoPath: r.photo_path || '', position: r.position || 0, bib: r.bib || 0, disqualified: !!r.disqualified, photos: r.photos || [] }))
      // Paiement simulé = sans référence opérateur : il ne vaut pas d'argent, et disparaît une fois le paiement réel activé.
      const real = next.settings.demoPayments === false
      next.contestVotes = (cv.data || []).filter((r) => r.provider_ref || !real).map((r) => ({ id: r.id, contestId: r.contest_id, candidateId: r.candidate_id, userId: r.user_id, qty: r.qty, amount: r.provider_ref ? r.amount : 0, simulated: !r.provider_ref, commissionPct: Number(r.commission_pct), method: r.method, voterPhone: r.voter_phone || '', status: r.status, at: ms(r.created_at) }))
      next.contestPrivate = Object.fromEntries((cp.data || []).map((r) => [r.contest_id, { payoutMethod: r.payout_method, payoutNumber: r.payout_number, commissionPct: r.commission_pct == null ? null : Number(r.commission_pct) }]))
      next.contestPayouts = (cy.data || []).map((r) => ({ id: r.id, contestId: r.contest_id, amount: r.amount, method: r.method, note: r.note, at: ms(r.created_at) }))
      next.applications = (ca.data || []).map((r) => ({ id: r.id, contestId: r.contest_id, name: r.name, bio: r.bio || '', phone: r.phone, email: r.email || '', photoPath: r.photo_path || '', status: r.status, at: ms(r.created_at) }))
      next.events = (ev.data || []).map(mapEvent)
      next.ticketTypes = (tt.data || []).map((r) => ({ id: r.id, eventId: r.event_id, name: r.name, price: r.price, quantity: r.quantity, position: r.position || 0 }))
      next.tickets = (tk.data || []).map((r) => ({ id: r.id, eventId: r.event_id, typeId: r.type_id, buyerId: r.buyer_id, code: r.code, price: r.price, simulated: !r.provider_ref && r.price > 0, commissionPct: Number(r.commission_pct), method: r.method, status: r.status, usedAt: r.used_at ? ms(r.used_at) : 0, at: ms(r.created_at) }))
      next.eventPrivate = Object.fromEntries((ep.data || []).map((r) => [r.event_id, { payoutMethod: r.payout_method, payoutNumber: r.payout_number, commissionPct: r.commission_pct == null ? null : Number(r.commission_pct) }]))
      next.eventPayouts = (ey.data || []).map((r) => ({ id: r.id, eventId: r.event_id, amount: r.amount, method: r.method, note: r.note, at: ms(r.created_at) }))
      next.withdrawals = (wd.data || []).map((r) => ({ id: r.id, ownerId: r.owner_id, amount: r.amount, method: r.method, number: r.number, status: r.status, note: r.note || '', at: ms(r.created_at), doneAt: r.processed_at ? ms(r.processed_at) : 0 }))
      next.wallet = wl.data || null
      // Totaux des votes calculés par la base (null tant que la mise à jour v1.29 n'est pas installée : on compte alors les lignes reçues)
      next.voteStats = vs.data ? vs.data.map((r) => ({ contestId: r.contest_id, candidateId: r.candidate_id, votes: Number(r.votes), gross: Number(r.gross), net: Number(r.net) })) : null
      next.voteDays = vd.data ? Object.fromEntries(vd.data.map((r) => [r.day, Number(r.gross)])) : null
      next.commentCounts = Object.fromEntries((cn.data || []).map((r) => [r.track_id, Number(r.n)]))
      next.sold = Object.fromEntries((ts.data || []).map((r) => [r.type_id, Number(r.sold)]))
      next.tally = Object.fromEntries((tl.data || []).map((r) => [r.candidate_id, Number(r.votes)]))
      next.invites = Object.fromEntries((iv.data || []).map((r) => [r.artist_id, r.email]))
      next.likes = (lk.data || []).map((r) => ({ userId: session.user.id, trackId: r.track_id }))
      next.likeCounts = Object.fromEntries((lc.data || []).map((r) => [r.track_id, Number(r.n)]))
      me = pr.data ? mapProfile(pr.data, session.user.email) : null
      if (me && me.blocked) { suspendedNotice = me.banned ? 'banned' : true; supabase.auth.signOut(); me = null }
      if (me && me.role === 'admin') {
        const mb = await allRows(() => supabase.from('profiles').select('id,name,email,city,role,blocked,banned,blocked_reason,created_at').order('created_at', { ascending: false }).order('id'))
        next.members = (mb.data || []).map((m) => ({ id: m.id, name: m.name, email: m.email, city: m.city || '', role: m.role, blocked: !!m.blocked, banned: !!m.banned, blockedReason: m.blocked_reason || '', createdAt: ms(m.created_at) }))
      }
      next.users = me ? [me] : []
      db = next
      saveSnapshot()
    } catch (e) {
      console.error('Chargement Supabase impossible', e)
      if (!db.tracks.length) loadSnapshot()
    } finally {
      refreshing = null
      notify()
    }
  })()
  return refreshing
}
if (REMOTE) {
  loadSnapshot() // affichage immédiat (et hors ligne) avec les dernières données connues
  if (typeof window !== 'undefined') window.addEventListener('online', () => refresh())
  refresh()
  supabase.auth.onAuthStateChange((event) => { if (event !== 'TOKEN_REFRESHED') setTimeout(refresh, 0) })
}

async function remoteSignUp({ email, password, name, city, captcha }) {
  email = (email || '').trim().toLowerCase()
  if (!email || !password || !(name || '').trim()) throw new Error('Remplis tous les champs.')
  if (password.length < 6) throw new Error('Le mot de passe doit avoir au moins 6 caractères.')
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name: name.trim(), city: (city || '').trim() }, captchaToken: captcha } })
  if (error) throw new Error(frError(error.message))
  // Email déjà utilisé : Supabase renvoie un utilisateur sans identité, sans erreur.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('Un compte existe déjà avec cet email.')
  if (!data.session) return { pendingConfirmation: true, email }
  await refresh()
  return me
}
async function remoteSignIn(email, password, captcha) {
  const { error } = await supabase.auth.signInWithPassword({ email: (email || '').trim().toLowerCase(), password, options: { captchaToken: captcha } })
  if (error) throw new Error(frError(error.message))
  suspendedNotice = false
  await refresh()
  if (suspendedNotice) throw new Error(suspendedNotice === 'banned' ? 'Ce compte a été banni de VibeStore.' : 'Ce compte est suspendu. Contacte l’équipe VibeStore.')
  return me
}
async function remoteSignOut() {
  await supabase.auth.signOut()
  me = null
  try { localStorage.removeItem(SNAP) } catch {}
  await clearOffline()
  await refresh()
}
function remoteCountPlay(trackId) {
  const t = db.tracks.find((x) => x.id === trackId)
  if (t) t.plays = (t.plays || 0) + 1
  supabase.rpc('count_play', { p_track: trackId }).then(() => {}, () => {})
}
async function remoteCheckout(user, cartItems, methodId) {
  if (!user) throw new Error('Connecte-toi pour acheter.')
  if (!purchasesOn(db)) throw new Error('Les achats ne sont pas encore ouverts.')
  const rows = must(await supabase.rpc('simulate_checkout', { p_items: cartItems, p_method: methodId }))
  await refresh()
  return (rows || []).map(mapPurchase)
}
async function remoteCreateArtist(admin, { name, contact, genre, bio }) {
  requireAdmin(admin)
  name = (name || '').trim()
  const email = (contact || '').trim().toLowerCase()
  if (!name) throw new Error('Indique le nom de l’artiste.')
  if (!email) return remoteCreateArtistAuto(name, genre, bio)
  if (!email.includes('@')) throw new Error('Indique l’email de l’artiste, ou laisse le champ vide pour en générer un automatiquement.')
  if (db.artists.some((a) => a.name.toLowerCase() === name.toLowerCase())) throw new Error('Un artiste porte déjà ce nom.')
  const row = must(await supabase.from('artists').insert({ name, genre: (genre || '').trim(), bio: (bio || '').trim() }).select().single())
  const inv = await supabase.from('artist_invites').insert({ artist_id: row.id, email })
  if (inv.error) {
    await supabase.from('artists').delete().eq('id', row.id)
    throw new Error(/duplicate|unique/i.test(inv.error.message) ? 'Cet email est déjà utilisé par un autre artiste.' : frError(inv.error.message))
  }
  await refresh()
  return { artist: mapArtist(row), email, tempPassword: null }
}
/** Email et mot de passe générés par le serveur : le compte est créé et confirmé tout de suite. */
async function remoteCreateArtistAuto(name, genre, bio) {
  if (db.artists.some((a) => a.name.toLowerCase() === name.toLowerCase())) throw new Error('Un artiste porte déjà ce nom.')
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi.')
  let r
  try { r = await fetch('/api/create-artist', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ name, genre, bio }) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Création impossible.')
  await refresh()
  return { artist: mapArtist(j.artist), email: j.email, tempPassword: j.password }
}
async function remoteCreateRelease(admin, { artistId, title, kind, albumPrice, color, tracks, cover, videoUrl, videoFile, media = 'sound' }) {
  requireAdmin(admin)
  if (!db.artists.some((a) => a.id === artistId)) throw new Error('Choisis un artiste.')
  if (!title.trim()) throw new Error('Donne un titre à la sortie.')
  const list = tracks.filter((t) => t.title.trim())
  if (!list.length) throw new Error('Ajoute au moins un titre.')
  const min = db.settings.minPrice
  const isClipRel = media === 'clip'
  for (const t of list) if (!priceOk(t.price, min, isClipRel)) throw new Error(`Le prix minimum est de ${min} FCFA par titre (laisse vide pour un clip gratuit).`)
  if (kind === 'album' && !priceOk(albumPrice, min, isClipRel)) throw new Error(`Le prix minimum est de ${min} FCFA pour l’album.`)
  const final = kind === 'single' ? list.slice(0, 1) : list
  const price = kind === 'album' ? (isClipRel ? clipPrice(albumPrice) : Number(albumPrice)) : (isClipRel ? clipPrice(final[0].price) : Number(final[0].price))
  for (const t of final) {
    if (media === 'clip' && !t.file && !cleanLink(t.link)) throw new Error(`Ajoute la vidéo (fichier MP4 ou lien YouTube) du clip « ${t.title.trim()} ».`)
    if (t.file) {
      const vid = /^video\//.test(t.file.type) || /\.(mp4|m4v|mov|webm)$/i.test(t.file.name)
      if (media === 'clip' && !vid) throw new Error(`« ${t.file.name} » n’est pas une vidéo. Les clips demandent un fichier MP4.`)
      if (media !== 'clip' && vid) throw new Error(`« ${t.file.name} » est une vidéo : publie-la dans l’espace Clips.`)
    }
  }
  // 1) Fichiers audio : analyse (durée + extrait de 30 s) puis envoi, avant de créer la sortie.
  const prepared = []
  for (const t of final) {
    const id = crypto.randomUUID()
    const row = { id, media: media === 'clip' ? 'clip' : 'sound', title: t.title.trim(), price: Number(t.price), duration: Number(t.duration) || 180, audio_name: t.audioName || '', lyrics: media === 'clip' ? '' : t.lyrics || '', feat_ids: cleanFeats(t.featIds, artistId), audio_path: null, preview_path: null }
    if (media === 'clip') {
      // Clip du fil : vidéo publique (fichier envoyé dans le bucket videos, ou lien YouTube), légende, prix optionnel.
      let vurl = cleanLink(t.link), duration = Number(t.duration) || 0
      if (t.file) {
        if (t.file.size > 50 * 1024 * 1024) throw new Error('Clip trop lourd (50 Mo maximum). Compresse-le en 720p ou utilise un lien YouTube.')
        duration = (await videoDuration(t.file)) || duration
        const ext = (t.file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
        const vpath = `clips/${id}.${ext}`
        const upv = await supabase.storage.from('videos').upload(vpath, t.file, { contentType: t.file.type || 'video/mp4', upsert: true })
        if (upv.error) throw new Error(/exceeded|too large|size/i.test(upv.error.message) ? 'Clip trop lourd (50 Mo maximum). Compresse-le ou utilise un lien YouTube.' : 'Envoi du clip impossible : ' + frError(upv.error.message))
        vurl = supabase.storage.from('videos').getPublicUrl(vpath).data.publicUrl
      }
      Object.assign(row, { price: clipPrice(t.price), video_url: vurl, caption: String(t.caption || '').trim().slice(0, 300), duration: duration || 30, audio_name: t.file ? t.file.name : '' })
    } else if (t.file) {
      const { duration, preview } = await analyseAudio(t.file)
      const ext = (t.file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3'
      const previewPath = `${id}/preview.wav`
      const audioPath = `${id}/full.${ext}`
      const up1 = await supabase.storage.from('previews').upload(previewPath, preview, { contentType: 'audio/wav', upsert: true })
      if (up1.error) throw new Error('Envoi de l’extrait impossible : ' + frError(up1.error.message))
      const up2 = await supabase.storage.from('audio').upload(audioPath, t.file, { contentType: t.file.type || 'audio/mpeg', upsert: true })
      if (up2.error) throw new Error(/exceeded|too large|size/i.test(up2.error.message) ? 'Fichier trop lourd (50 Mo maximum).' : 'Envoi du fichier impossible : ' + frError(up2.error.message))
      Object.assign(row, { duration, audio_path: audioPath, preview_path: previewPath })
    }
    prepared.push(row)
  }
  // 2) Sortie et titres
  const relId = crypto.randomUUID()
  let coverPath = null
  if (cover) {
    const img = await resizeImage(cover)
    coverPath = `${relId}.jpg`
    const upc = await supabase.storage.from('covers').upload(coverPath, img, { contentType: 'image/jpeg', upsert: true })
    if (upc.error) throw new Error('Envoi de la pochette impossible : ' + frError(upc.error.message))
  }
  let video = (videoUrl || '').trim() || null
  if (videoFile) {
    const ext = (videoFile.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
    const upv = await supabase.storage.from('videos').upload(`${relId}.${ext}`, videoFile, { contentType: videoFile.type || 'video/mp4', upsert: true })
    if (upv.error) throw new Error(/exceeded|too large|size/i.test(upv.error.message) ? 'Clip trop lourd (50 Mo maximum). Utilise plutôt un lien YouTube.' : 'Envoi du clip impossible : ' + frError(upv.error.message))
    video = supabase.storage.from('videos').getPublicUrl(`${relId}.${ext}`).data.publicUrl
  }
  const rel = must(await supabase.from('releases').insert({ id: relId, artist_id: artistId, title: title.trim(), kind, color, price, cover_path: coverPath, video_url: video }).select().single())
  const ins = await supabase.from('tracks').insert(prepared.map((r, i) => ({
    ...r, release_id: rel.id, artist_id: artistId, seed: Math.floor(Math.random() * 90) + 10 + i,
  })))
  if (ins.error) {
    // Publication ratée : on ne laisse ni sortie vide ni fichier orphelin.
    await supabase.from('releases').delete().eq('id', rel.id)
    await removeFiles(prepared.map((r) => ({ audioPath: r.audio_path, previewPath: r.preview_path, videoUrl: r.video_url })), [{ coverPath, videoUrl: video }])
    throw new Error(frError(ins.error.message))
  }
  await refresh()
  lastPreviewWarning = ''
  if (media === 'clip') {
    for (const r of prepared) {
      if (!r.audio_path || r.video_url) continue
      try { await makeClipPreview(admin, r.id) } catch (x) { lastPreviewWarning = 'Le clip est publié, mais son aperçu vidéo n’a pas pu être créé (' + x.message + '). Réessaie avec « Aperçu vidéo » sur le clip.' }
    }
  }
  const art = db.artists.find((a) => a.id === artistId)
  announce(admin, { title: `Nouvelle sortie : ${title.trim()}`, body: art ? art.name : '', url: `/sortie/${rel.id}` }).catch(() => {})
  return rel.id
}
async function remoteUpdateSettings(patch) {
  const m = { commissionPct: 'commission_pct', promoCommissionPct: 'promo_commission_pct', promoMonths: 'promo_months', minPrice: 'min_price', purchasesEnabled: 'purchases_enabled', demoPayments: 'demo_payments', contestsEnabled: 'contests_enabled', voteCommissionPct: 'vote_commission_pct', ticketsEnabled: 'tickets_enabled', ticketCommissionPct: 'ticket_commission_pct', payoutHoldHours: 'payout_hold_hours', minWithdrawal: 'min_withdrawal' }
  const row = {}
  Object.entries(patch).forEach(([k, v]) => { if (m[k]) row[m[k]] = v })
  must(await supabase.from('settings').update(row).eq('id', 1).select())
  await refresh()
}
async function remoteTogglePayment(id) {
  const methods = db.settings.paymentMethods.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x))
  must(await supabase.from('settings').update({ payment_methods: methods }).eq('id', 1).select())
  await refresh()
}

/** Adresse du son d'un titre : extrait public (30 s), fichier complet signé (acheteurs) ou son de démonstration. */
export async function trackAudioUrl(t, mode, { download = false } = {}) {
  if (mode === 'full' && !download) {
    const local = await offlineUrl(t.id)
    if (local) return local
  }
  if (REMOTE && t.audioPath) {
    if (mode === 'full') {
      const { data, error } = await supabase.storage.from('audio').createSignedUrl(t.audioPath, 3600, download ? { download: `${t.artist?.name || 'VibeStore'} - ${t.title}.${t.audioPath.split('.').pop()}` } : undefined)
      if (error) throw new Error('Écoute impossible : ' + frError(error.message))
      return data.signedUrl
    }
    return supabase.storage.from('previews').getPublicUrl(t.previewPath).data.publicUrl
  }
  return demoAudioUrl(t.seed, download ? 60 : 60)
}

export function coverUrl(path) {
  return REMOTE && path ? supabase.storage.from('covers').getPublicUrl(path).data.publicUrl : null
}


/* ---------- Modifier, masquer, supprimer (admin) ---------- */
function hasSales(kind, id) {
  const ps = db.purchases.filter((p) => (p.status || 'paid') === 'paid')
  if (kind === 'artist') return ps.some((p) => p.artistId === id)
  if (kind === 'release') {
    const ids = db.tracks.filter((t) => t.albumId === id).map((t) => t.id)
    return ps.some((p) => (p.itemType === 'album' && p.itemId === id) || (p.itemType === 'track' && ids.includes(p.itemId)))
  }
  const t = db.tracks.find((x) => x.id === id)
  return ps.some((p) => (p.itemType === 'track' && p.itemId === id) || (p.itemType === 'album' && t && p.itemId === t.albumId))
}
const cleanStatus = (st) => (st === 'rejected' ? 'rejected' : 'approved')
function checkPrice(n, label) {
  if (!(Number(n) >= db.settings.minPrice)) throw new Error(`Le prix minimum est de ${db.settings.minPrice} FCFA ${label}.`)
}

export async function updateArtist(admin, id, { name, genre, bio, status }) {
  requireAdmin(admin)
  if (!(name || '').trim()) throw new Error('Le nom ne peut pas être vide.')
  if (db.artists.some((a) => a.id !== id && a.name.toLowerCase() === name.trim().toLowerCase())) throw new Error('Un artiste porte déjà ce nom.')
  const row = { name: name.trim(), genre: (genre || '').trim(), bio: (bio || '').trim(), status: ['approved', 'rejected', 'pending'].includes(status) ? status : 'approved' }
  if (REMOTE) { must(await supabase.from('artists').update(row).eq('id', id).select()); return refresh() }
  Object.assign(db.artists.find((a) => a.id === id), row); save()
}
/** Badge « artiste vérifié » : un geste depuis la liste des artistes. */
export async function setArtistVerified(admin, id, verified) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('artists').update({ verified: !!verified }).eq('id', id).select()); return refresh() }
  db.artists.find((a) => a.id === id).verified = !!verified; save()
}
export async function updateRelease(admin, id, { title, price, color, status, videoUrl, artistId }) {
  requireAdmin(admin)
  if (!(title || '').trim()) throw new Error('Le titre ne peut pas être vide.')
  checkPrice(price, 'pour une sortie')
  const row = { title: title.trim(), price: Number(price), color, status: cleanStatus(status), video_url: (videoUrl || '').trim() || null }
  const cur = db.albums.find((a) => a.id === id)
  const move = artistId && cur && artistId !== cur.artistId
  if (move) {
    if (!db.artists.some((a) => a.id === artistId)) throw new Error('Artiste introuvable.')
    if (hasSales('release', id)) throw new Error('Des ventes existent : cette sortie ne peut plus changer d’artiste.')
  }
  if (REMOTE) {
    if (move) row.artist_id = artistId
    must(await supabase.from('releases').update(row).eq('id', id).select())
    if (move) must(await supabase.from('tracks').update({ artist_id: artistId }).eq('release_id', id).select())
    return refresh()
  }
  Object.assign(cur, { ...row, videoUrl: row.video_url || '' }, move ? { artistId } : {})
  if (move) db.tracks.filter((t) => t.albumId === id).forEach((t) => { t.artistId = artistId })
  save()
}
export async function updateTrack(admin, id, { title, price, status, lyrics, featIds, caption, link }) {
  requireAdmin(admin)
  if (!(title || '').trim()) throw new Error('Le titre ne peut pas être vide.')
  const clipTrack = isClip(db.tracks.find((t) => t.id === id))
  if (clipTrack && !Number(price)) price = 0; else checkPrice(price, 'par titre')
  const row = { title: title.trim(), price: Number(price), status: cleanStatus(status), lyrics: lyrics || '' }
  if (caption !== undefined) row.caption = String(caption || '').trim().slice(0, 300)
  if (clipTrack && link !== undefined && cleanLink(link)) row.video_url = cleanLink(link)
  if (featIds !== undefined) { const cur = db.tracks.find((t) => t.id === id); row.feat_ids = cleanFeats(featIds, cur && cur.artistId) }
  if (REMOTE) { must(await supabase.from('tracks').update(row).eq('id', id).select()); return refresh() }
  const { feat_ids, video_url, ...local } = row
  Object.assign(db.tracks.find((t) => t.id === id), local, feat_ids ? { featIds: feat_ids } : {}, video_url ? { videoUrl: video_url } : {}); save()
}
const SOLD = 'Des ventes existent : masque-le plutôt que de le supprimer, pour que les acheteurs gardent leur musique.'
/** Chemin d'un fichier du stockage à partir de son adresse publique (null si c'est un lien externe, comme YouTube). */
function storagePathOf(url, bucket) {
  const m = String(url || '').match(new RegExp(`/storage/v1/object/public/${bucket}/([^?#]+)`))
  return m ? decodeURIComponent(m[1]) : null
}
async function removeFiles(tracks, releases = [], artists = []) {
  if (!REMOTE) return
  const audio = tracks.map((t) => t.audioPath).filter(Boolean)
  const prev = tracks.map((t) => t.previewPath).filter(Boolean)
  const covers = [...releases.map((r) => r.coverPath), ...artists.map((a) => a.photoPath)].filter((x) => x && !/^data:|^https?:/.test(x))
  const videos = [...releases, ...tracks].map((r) => storagePathOf(r.videoUrl, 'videos')).filter(Boolean)
  if (audio.length) await supabase.storage.from('audio').remove(audio)
  if (prev.length) await supabase.storage.from('previews').remove(prev)
  if (covers.length) await supabase.storage.from('covers').remove(covers)
  if (videos.length) await supabase.storage.from('videos').remove(videos)
}
/** Démonstration locale : retire les annonces qui renvoient vers un élément supprimé (la vraie base le fait toute seule). */
function dropNotifsFor(ids) { db.notifications = db.notifications.filter((n) => !ids.some((id) => String(n.url || '').includes(id))) }
export async function deleteTrack(admin, id) {
  requireAdmin(admin)
  if (hasSales('track', id)) throw new Error(SOLD)
  const t = db.tracks.find((x) => x.id === id)
  if (REMOTE) { must(await supabase.from('tracks').delete().eq('id', id).select()); await removeFiles([t]); return refresh() }
  db.tracks = db.tracks.filter((x) => x.id !== id); db.boosts = (db.boosts || []).filter((b) => b.trackId !== id); dropNotifsFor([id]); save()
}
export async function deleteRelease(admin, id) {
  requireAdmin(admin)
  if (hasSales('release', id)) throw new Error(SOLD)
  const ts = db.tracks.filter((t) => t.albumId === id)
  const r = db.albums.find((x) => x.id === id)
  if (REMOTE) { must(await supabase.from('releases').delete().eq('id', id).select()); await removeFiles(ts, [r]); return refresh() }
  db.tracks = db.tracks.filter((t) => t.albumId !== id); db.boosts = (db.boosts || []).filter((b) => !ts.some((t) => t.id === b.trackId)); db.albums = db.albums.filter((a) => a.id !== id); dropNotifsFor([id, ...ts.map((t) => t.id)]); save()
}
export async function deleteArtist(admin, id) {
  requireAdmin(admin)
  if (hasSales('artist', id)) throw new Error(SOLD)
  const rs = db.albums.filter((a) => a.artistId === id)
  const ts = db.tracks.filter((t) => t.artistId === id)
  if (REMOTE) { must(await supabase.from('artists').delete().eq('id', id).select()); await removeFiles(ts, rs, [db.artists.find((a) => a.id === id)].filter(Boolean)); return refresh() }
  db.tracks = db.tracks.filter((t) => t.artistId !== id); db.albums = db.albums.filter((a) => a.artistId !== id); db.artists = db.artists.filter((a) => a.id !== id); delete db.priv[id]; delete db.notes[id]; delete db.invites[id]; db.payouts = (db.payouts || []).filter((x) => x.artistId !== id); db.clipEarnings = (db.clipEarnings || []).filter((x) => x.artistId !== id); db.boosts = (db.boosts || []).filter((x) => x.artistId !== id); db.requests = (db.requests || []).filter((x) => x.artistId !== id); dropNotifsFor([id, ...rs.map((r) => r.id), ...ts.map((t) => t.id)]); save()
}

/* ---------- Mot de passe oublié ---------- */
let recovery = false
export function useRecovery() { useSyncExternalStore(subscribe, () => version); return recovery }
export async function sendPasswordReset(email, captcha) {
  if (!REMOTE) throw new Error('Disponible seulement avec la vraie base.')
  email = (email || '').trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Entre ton adresse email.')
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/compte`, captchaToken: captcha })
  if (error) throw new Error(frError(error.message))
}
export async function setNewPassword(password) {
  if (!password || password.length < 6) throw new Error('Le mot de passe doit avoir au moins 6 caractères.')
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(frError(error.message))
  recovery = false
  await refresh()
}
if (REMOTE) supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') { recovery = true; notify() } })


/** Supprime son propre compte (données personnelles effacées, justificatifs conservés sur un compte anonyme). */
export async function deleteMyAccount(user, confirm) {
  if (!user) throw new Error('Connecte-toi.')
  if ((confirm || '').trim().toLowerCase() !== (user.email || '').toLowerCase()) throw new Error('L’adresse e-mail saisie ne correspond pas à ton compte.')
  if (!REMOTE) throw new Error('Disponible avec la vraie base.')
  await callDeleteAccount({ confirm })
  await signOut()
}
async function callDeleteAccount(body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Reconnecte-toi, puis réessaie.')
  let res
  try { res = await fetch('/api/delete-account', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error || 'La suppression n’a pas pu se faire. Réessaie.')
}
/** L'équipe supprime un inscrit : mêmes règles que la suppression par la personne, justificatifs de paiement conservés sans nom. */
export async function deleteMember(admin, id) {
  requireAdmin(admin)
  if (id === admin.id) throw new Error('Tu ne peux pas supprimer ton propre compte.')
  const m = memberList(db).find((x) => x.id === id)
  if (!m) throw new Error('Compte introuvable.')
  if (m.role === 'admin') throw new Error('Un compte de l’équipe ne peut pas être supprimé ici.')
  if (REMOTE) { await callDeleteAccount({ userId: id }); return refresh() }
  if (db.artists.some((a) => a.userId === id)) throw new Error('Ce compte est lié à une fiche artiste. Supprime d’abord la fiche dans Artistes, puis le compte ici.')
  if (db.contests.some((c) => c.ownerId === id && ['live', 'pending'].includes(c.status))) throw new Error('Cette personne a un concours en cours. Termine ou supprime ce concours avant.')
  if (db.events.some((e) => e.ownerId === id && ['live', 'pending'].includes(e.status))) throw new Error('Cette personne a un événement en ligne. Termine ou supprime cet événement avant.')
  db.users = db.users.filter((u) => u.id !== id); save()
}
/* ---------- Sauvegarde (admin) ---------- */
/** Lit toutes les tables, page par page, et vérifie qu'aucune ligne ne manque. */
export async function makeBackup(admin, onStep = () => {}) {
  requireAdmin(admin)
  if (!REMOTE) return { rows: 0, data: { site: 'VibeStore', demo: true } }
  const call = async (fn, args) => {
    const { data, error } = await supabase.rpc(fn, args)
    if (error) throw new Error(/could not find|does not exist/i.test(error.message) ? 'Lance d’abord le fichier SQL v1.32 dans Supabase.' : /fetch|network/i.test(error.message) ? 'Connexion interrompue : la sauvegarde n’est pas complète. Recommence.' : frError(error.message))
    return data
  }
  const list = await call('admin_backup_tables')
  const tables = {}
  let rows = 0
  for (const [i, t] of list.entries()) {
    onStep(i + 1, list.length)
    const all = []
    for (;;) {
      const part = await call('admin_backup_rows', { p_table: t.name, p_offset: all.length, p_limit: 1000 })
      all.push(...part)
      if (part.length < 1000) break
    }
    // des lignes peuvent s'ajouter pendant la lecture, mais il ne doit pas en manquer
    if (all.length < Number(t.n)) throw new Error('La sauvegarde est incomplète (des données ont changé pendant la lecture). Recommence.')
    tables[t.name] = all; rows += all.length
  }
  return { rows, data: { site: 'VibeStore', format: 1, createdAt: new Date().toISOString(), counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), tables } }
}
/* ---------- Journal des erreurs (admin) ---------- */
export async function loadSiteErrors(admin) {
  requireAdmin(admin)
  if (!REMOTE) return []
  return must(await supabase.from('app_errors').select('*').eq('resolved', false).order('last_at', { ascending: false }).limit(30))
}
export async function resolveSiteError(admin, fingerprint) {
  requireAdmin(admin)
  if (REMOTE) must(await supabase.from('app_errors').update({ resolved: true }).eq('fingerprint', fingerprint).select())
}

/* ---------- E-mails aux organisateurs ---------- */
/** Accord de la personne pour recevoir les offres par e-mail (retirable à tout moment). */
export async function setMyPromo(user, ok) {
  if (!user) throw new Error('Connecte-toi.')
  if (REMOTE) { must(await supabase.rpc('set_my_promo', { p_ok: !!ok })); return refresh() }
  const u = db.users.find((x) => x.id === user.id)
  if (u) { u.promoOk = !!ok; u.promoAsked = true; save() }
}
export async function stopPromo(token) {
  if (!/^[0-9a-f-]{36}$/i.test(token || '')) throw new Error('Ce lien n’est pas valide.')
  if (REMOTE && !must(await supabase.rpc('stop_promo', { p_token: token }))) throw new Error('Ce lien n’est plus valide.')
}
/** Destinataires possibles : organisateurs actifs avec une vraie adresse ; pour une promotion, seulement ceux qui ont accepté. */
export async function mailAudience(admin) {
  requireAdmin(admin)
  const ok = new Set(REMOTE ? (await allRows(() => supabase.from('profiles').select('id').eq('promo_ok', true).order('id'))).data.map((x) => x.id) : db.users.filter((u) => u.promoOk).map((u) => u.id))
  return organizerRows(db).filter((o) => !o.blocked && /@/.test(o.email) && !/@artistes\./i.test(o.email)).map((o) => ({ id: o.id, contest: o.contests.length > 0, event: o.events.length > 0, promo: ok.has(o.id) }))
}
async function mailApi(action, body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi.')
  let r
  try { r = await fetch(`/api/notify?action=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Envoi impossible.')
  return j
}
export async function mailTest(admin, m) {
  requireAdmin(admin)
  return REMOTE ? mailApi('mail-test', m) : { to: admin.email }
}
export async function createCampaign(admin, m) {
  requireAdmin(admin)
  if (!REMOTE) return { id: 'demo', total: 0 }
  return must(await supabase.rpc('admin_create_campaign', { p_kind: m.kind, p_audience: m.audience, p_subject: m.subject, p_body: m.body, p_cta_label: m.ctaLabel || '', p_cta_url: m.ctaUrl || '' }))
}
/** Envoie par petits lots jusqu'à la fin, ou jusqu'à ce que le service d'e-mails s'arrête. */
export async function runCampaign(admin, id, onStep) {
  requireAdmin(admin)
  if (!REMOTE) return { sent: 0, failed: 0, stopped: '' }
  let sent = 0, failed = 0
  for (;;) {
    const j = await mailApi('mail', { id })
    sent += j.sent; failed += j.failed; onStep && onStep(sent)
    if (j.done || j.stopped) return { sent, failed, stopped: j.stopped }
  }
}
export async function loadCampaigns(admin) {
  requireAdmin(admin)
  return REMOTE ? must(await supabase.rpc('admin_campaigns')) : []
}
export async function retryCampaign(admin, id) {
  requireAdmin(admin)
  if (REMOTE) must(await supabase.rpc('admin_retry_campaign', { p_id: id }))
}

/* ---------- Notifications ---------- */
const SEEN = 'vibestore.seen'
const seenAt = () => { try { return Number(localStorage.getItem(SEEN)) || 0 } catch { return 0 } }
let seen = seenAt()
/* Une notification disparaît 24 h après avoir été ouverte ; on ne voit jamais celles d'avant son inscription. */
const OPENED = 'vibestore.notif.opened', SINCE = 'vibestore.notif.since'
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d } catch { return d } }
const sinceGuest = () => { let v = Number(localStorage.getItem(SINCE) || 0); if (!v) { v = Date.now(); try { localStorage.setItem(SINCE, String(v)) } catch { /* ignoré */ } } return v }
const ACTIONABLE = /^(app-|wd-|val-|evval-)/
export function visibleNotifications(d, user) {
  let since = 0
  try { since = user ? user.createdAt || 0 : sinceGuest() } catch { /* stockage indisponible */ }
  const opened = readJson(OPENED, {})
  const now = Date.now()
  return [...personalAlerts(d, user), ...(d.notifications || []).filter((n) => !n.pending)]
    .filter((n) => ACTIONABLE.test(String(n.id)) || n.at >= since)
    .filter((n) => ACTIONABLE.test(String(n.id)) || !opened[n.id] || now - opened[n.id] < 864e5)
    .sort((a, b) => b.at - a.at)
}
/** Note l'heure d'ouverture de chaque notification affichée (le délai de 24 h part de là). */
export function markOpened(ids) {
  const opened = readJson(OPENED, {})
  const now = Date.now(); let changed = false
  for (const id of ids) if (!opened[id]) { opened[id] = now; changed = true }
  for (const k of Object.keys(opened)) if (now - opened[k] > 7 * 864e5) { delete opened[k]; changed = true }
  if (changed) { try { localStorage.setItem(OPENED, JSON.stringify(opened)) } catch { /* ignoré */ } notify() }
}
function addNotification({ title, body, url }) {
  db.notifications.unshift({ id: uid('n-'), title, body: body || '', url: url || '/', at: Date.now() })
}
/** Alertes personnelles (organisateur / admin), calculées à partir des données déjà chargées. */
export function personalAlerts(d, user) {
  if (!user) return []
  const out = []
  const mine = (d.contests || []).filter((c) => c.ownerId === user.id)
  const day = Date.now() - 864e5
  for (const c of mine) {
    const url = `/organisateur?c=${c.id}`
    ;(d.applications || []).filter((a) => a.contestId === c.id && a.status === 'pending')
      .forEach((a) => out.push({ id: 'app-' + a.id, title: `Nouvelle inscription : ${a.name}`, body: `${c.title} · à accepter ou refuser`, url, at: a.at }))
    const recent = (d.contestVotes || []).filter((v) => v.contestId === c.id && v.status === 'paid' && v.at > day)
    if (recent.length) out.push({ id: 'votes-' + c.id, title: `${recent.reduce((n, v) => n + (v.qty || 0), 0)} votes payés en 24 h`, body: c.title, url, at: Math.max(...recent.map((v) => v.at)) })
    if (c.status === 'rejected') out.push({ id: 'rej-' + c.id, title: 'Concours refusé', body: `${c.title}${c.rejectReason ? ' : ' + c.rejectReason : ''}`, url, at: c.createdAt })
  }
  if (user.role === 'admin') (d.contests || []).filter((c) => c.status === 'pending')
    .forEach((c) => out.push({ id: 'val-' + c.id, title: 'Concours à valider', body: c.title, url: '/admin', at: c.createdAt }))
  if (user.role === 'admin') (d.events || []).filter((e) => e.status === 'pending')
    .forEach((e) => out.push({ id: 'evval-' + e.id, title: 'Événement à valider', body: e.title, url: '/admin', at: e.createdAt }))
  if (user.role === 'admin') (d.withdrawals || []).filter((w) => w.status === 'pending')
    .forEach((w) => out.push({ id: 'wd-' + w.id, title: 'Retrait à traiter', body: `${fcfa(w.amount)} · ${w.number}`, url: '/admin', at: w.at }))
  if (user.role === 'admin') pendingAnnouncements(d)
    .forEach((n) => out.push({ id: 'app-n-' + n.id, title: 'Notification à approuver', body: n.title, url: '/admin', at: n.at }))
  for (const w of (d.withdrawals || []).filter((x) => x.ownerId === user.id && (x.status === 'paid' || x.status === 'rejected') && x.doneAt > Date.now() - 3 * 864e5))
    out.push({ id: 'wdo-' + w.id, title: w.status === 'paid' ? 'Retrait envoyé' : 'Retrait refusé', body: `${fcfa(w.amount)}${w.note ? ' · ' + w.note : ''}`, url: '/portefeuille', at: w.doneAt })
  for (const e of (d.events || []).filter((x) => x.ownerId === user.id && x.status === 'rejected'))
    out.push({ id: 'evrej-' + e.id, title: 'Événement refusé', body: `${e.title}${e.rejectReason ? ' : ' + e.rejectReason : ''}`, url: '/organisateur/evenements', at: e.createdAt })
  return out.sort((a, b) => b.at - a.at)
}
export function useUnread() {
  useSyncExternalStore(subscribe, () => version)
  const a = useUser()
  return visibleNotifications(db, a).filter((n) => n.at > seen).length
}
export function markSeen() {
  seen = Date.now()
  try { localStorage.setItem(SEEN, String(seen)) } catch {}
  notify()
}
/** Annonce de l'équipe : visible dans l'app, et envoyée en notification aux appareils abonnés. */
export async function announce(admin, { title, body, url }) {
  requireAdmin(admin)
  if (!(title || '').trim()) throw new Error('Écris un titre pour l’annonce.')
  const n = { title: title.trim(), body: (body || '').trim(), url: (url || '/').trim() || '/' }
  if (!REMOTE) { addNotification(n); save(); return { sent: 0 } }
  must(await supabase.from('notifications').insert(n).select())
  await refresh()
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(n) })
    return r.ok ? await r.json() : { sent: 0, error: true }
  } catch { return { sent: 0, error: true } }
}
/** Relance une annonce : elle remonte en tête de la cloche et repart en notification sur les téléphones abonnés. */
export async function resendAnnouncement(admin, id) {
  requireAdmin(admin)
  const n = db.notifications.find((x) => x.id === id)
  if (!n) throw new Error('Annonce introuvable.')
  if (!REMOTE) { n.at = Date.now(); db.notifications.sort((a, b) => b.at - a.at); save(); return { sent: 0 } }
  must(await supabase.from('notifications').update({ created_at: new Date().toISOString() }).eq('id', id).select())
  await refresh()
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ title: n.title, body: n.body, url: n.url }) })
    return r.ok ? await r.json() : { sent: 0, error: true }
  } catch { return { sent: 0, error: true } }
}
/** Notifications d'organisateurs en attente de l'accord de l'équipe. */
export const pendingAnnouncements = (d) => (d.notifications || []).filter((n) => n.pending)
/** Accepte une notification d'organisateur : elle apparaît dans la cloche et part sur les téléphones abonnés. */
export async function approveAnnouncement(admin, id) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('notifications').update({ pending: false, created_at: new Date().toISOString() }).eq('id', id).eq('pending', true).select()); return refresh() }
  const n = db.notifications.find((x) => x.id === id)
  if (n) { n.pending = false; n.at = Date.now() }
  save()
}
/** Supprime une annonce de l'app (les notifications déjà reçues sur un téléphone ne peuvent plus être rappelées). */
export async function deleteNotification(admin, id) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('notifications').delete().eq('id', id).select()); return refresh() }
  db.notifications = db.notifications.filter((n) => n.id !== id); save()
}
export const VAPID_PUBLIC_KEY = 'BCmCrRonL3_YMbMa3KGQkahICOR1TuUMzGfTJYT498zgydEOznPfYMqWg0amsoqOn1S3msfLPM8rufxzCSWIMgQ'
const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)) }
export function pushSupport() {
  if (!REMOTE) return 'demo'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission // 'default' | 'granted' | 'denied'
}
export async function enablePush() {
  const st = pushSupport()
  if (st === 'demo') throw new Error('Disponible avec la vraie base.')
  if (st === 'unsupported') throw new Error('Sur iPhone, ajoute d’abord VibeStore à l’écran d’accueil (Partager > Sur l’écran d’accueil), puis rouvre l’app depuis l’icône.')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Notifications refusées. Tu peux les autoriser dans les réglages du navigateur.')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC_KEY) }))
  const j = sub.toJSON()
  const { data: { session } } = await supabase.auth.getSession()
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: session ? session.user.id : null },
    { onConflict: 'endpoint', ignoreDuplicates: true })
  if (error) throw new Error(frError(error.message))
  return true
}

/* ---------- Coups de cœur (♥) ---------- */
// Sans compte, les ♥ restent sur l'appareil et rejoignent le compte à la connexion. Connecté : enregistrés dans la base.
const GKEY = 'vibestore.guestlikes'
const guestLikes = () => { try { return JSON.parse(localStorage.getItem(GKEY)) || [] } catch { return [] } }
const setGuestLikes = (a) => { try { localStorage.setItem(GKEY, JSON.stringify(a)) } catch {} }
/** Oublie les coups de cœur d'appareil qui pointent vers des titres supprimés. */
export function pruneGuestLikes(validIds) {
  const g = guestLikes(); const k = g.filter((id) => validIds.has(id))
  if (k.length !== g.length) setGuestLikes(k)
}
export function myLikes(d, user) { return user ? d.likes.filter((l) => l.userId === user.id).map((l) => l.trackId) : guestLikes() }
export function likeCount(d, trackId) { return d.likeCounts[trackId] || 0 }

/* ---------- Commentaires des clips ---------- */
export const commentCount = (d, trackId) => (REMOTE ? (d.commentCounts || {})[trackId] || 0 : (d.comments || []).filter((c) => c.trackId === trackId && c.status === 'visible').length)
const mapComment = (r, uid) => ({ id: r.id, trackId: r.track_id, userId: r.user_id, author: r.author, body: r.body, status: r.status, reports: r.reports || 0, at: ms(r.created_at), mine: !!uid && r.user_id === uid })
/** Commentaires d'un clip (les plus récents d'abord). Le public ne voit que les visibles ; l'auteur voit aussi les siens masqués. */
export async function loadComments(trackId) {
  if (REMOTE) {
    const { data, error } = await supabase.from('clip_comments').select('*').eq('track_id', trackId).order('created_at', { ascending: false }).limit(100)
    if (error) throw new Error(frError(error.message))
    return (data || []).map((r) => mapComment(r, me && me.id))
  }
  const u = db.users.find((x) => x.id === sessionId())
  return db.comments.filter((c) => c.trackId === trackId && (c.status === 'visible' || (u && c.userId === u.id))).sort((a, b) => b.at - a.at).map((c) => ({ ...c, mine: !!u && c.userId === u.id }))
}
export async function addComment(trackId, body) {
  const text = String(body || '').trim()
  if (REMOTE) {
    if (!me) throw new Error('Connecte-toi pour commenter.')
    const { error } = await supabase.rpc('add_clip_comment', { p_track: trackId, p_body: text })
    if (error) throw new Error(frError(error.message))
    return refresh()
  }
  const u = db.users.find((x) => x.id === sessionId())
  if (!u) throw new Error('Connecte-toi pour commenter.')
  if (!text) throw new Error('Écris ton commentaire.')
  if (text.length > 300) throw new Error('Commentaire trop long (300 caractères maximum).')
  if (db.comments.filter((c) => c.userId === u.id && Date.now() - c.at < 60000).length >= 3) throw new Error('Doucement : attends une minute avant de commenter à nouveau.')
  db.comments.push({ id: uid('cm-'), trackId, userId: u.id, author: (u.name || '').trim() || 'Membre', body: text, status: 'visible', reports: 0, reporters: [], at: Date.now() })
  save()
}
export async function reportComment(id) {
  if (REMOTE) {
    if (!me) throw new Error('Connecte-toi pour signaler.')
    const { error } = await supabase.rpc('report_clip_comment', { p_id: id })
    if (error) throw new Error(frError(error.message))
    return refresh()
  }
  const u = db.users.find((x) => x.id === sessionId())
  if (!u) throw new Error('Connecte-toi pour signaler.')
  const c = db.comments.find((x) => x.id === id)
  if (!c) return
  c.reporters = c.reporters || []
  if (c.reporters.includes(u.id)) return
  c.reporters.push(u.id); c.reports = c.reporters.length
  if (c.reports >= 3) c.status = 'hidden'
  save()
}
/** Suppression par l'auteur ou par l'équipe. */
export async function deleteComment(id) {
  if (REMOTE) { const { error } = await supabase.from('clip_comments').delete().eq('id', id); if (error) throw new Error(frError(error.message)); return refresh() }
  db.comments = db.comments.filter((c) => c.id !== id); save()
}
/** Modération : liste récente (signalés d'abord), pour l'équipe. */
export async function moderationComments(admin) {
  requireAdmin(admin)
  if (REMOTE) {
    const { data, error } = await supabase.from('clip_comments').select('*').order('created_at', { ascending: false }).limit(200)
    if (error) throw new Error(frError(error.message))
    return (data || []).map((r) => mapComment(r, null))
  }
  return [...db.comments].sort((a, b) => b.at - a.at)
}
export async function setCommentStatus(admin, id, status) {
  requireAdmin(admin)
  if (REMOTE) { const { error } = await supabase.from('clip_comments').update({ status, reports: status === 'visible' ? 0 : undefined }).eq('id', id); if (error) throw new Error(frError(error.message)); return refresh() }
  const c = db.comments.find((x) => x.id === id); if (c) { c.status = status; if (status === 'visible') { c.reports = 0; c.reporters = [] } } save()
}
function syncGuestLikesDemo(userId) {
  const g = guestLikes()
  if (!g.length) return
  g.forEach((id) => { if (!db.likes.some((l) => l.userId === userId && l.trackId === id)) { db.likes.push({ userId, trackId: id }) } })
  setGuestLikes([])
}
export async function toggleLike(trackId) {
  const user = REMOTE ? me : db.users.find((u) => u.id === sessionId())
  const n = db.likeCounts[trackId] || 0
  if (!user) {
    const g = guestLikes(); const had = g.includes(trackId)
    setGuestLikes(had ? g.filter((x) => x !== trackId) : [trackId, ...g])
    db.likeCounts = { ...db.likeCounts, [trackId]: Math.max(0, n + (had ? -1 : 1)) }
    save()
    return true
  }
  const had = db.likes.some((l) => l.userId === user.id && l.trackId === trackId)
  if (had) { db.likes = db.likes.filter((l) => !(l.userId === user.id && l.trackId === trackId)); db.likeCounts = { ...db.likeCounts, [trackId]: Math.max(0, n - 1) } }
  else { db.likes = [{ userId: user.id, trackId }, ...db.likes]; db.likeCounts = { ...db.likeCounts, [trackId]: n + 1 } }
  save()
  if (REMOTE) {
    const r = had
      ? await supabase.from('likes').delete().eq('user_id', user.id).eq('track_id', trackId)
      : await supabase.from('likes').insert({ user_id: user.id, track_id: trackId })
    if (r.error) { await refresh(); throw new Error(frError(r.error.message)) }
  }
  return true
}

/** Activation par défaut : au premier geste de la personne (obligatoire sur mobile), on demande l'autorisation
 *  puis on enregistre l'appareil. Si c'est déjà accordé, on vérifie juste l'abonnement. */
export function autoPush() {
  const st = pushSupport()
  if (st !== 'default' && st !== 'granted') return
  let done = false
  const go = () => {
    if (done) return
    done = true
    window.removeEventListener('pointerdown', go)
    setTimeout(() => { enablePush().catch(() => {}) }, st === 'granted' ? 0 : 2500)
  }
  window.addEventListener('pointerdown', go, { once: true })
}


/* ---------- Gestion des artistes : fiche, contrat, versements, demandes ---------- */
export const LINK_KEYS = ['instagram', 'tiktok', 'youtube', 'whatsapp', 'spotify', 'apple', 'youtubemusic', 'deezer', 'boomplay', 'audiomack']
export const PLATFORMS = [['spotify', 'Spotify'], ['apple', 'Apple Music'], ['youtubemusic', 'YouTube Music'], ['deezer', 'Deezer'], ['boomplay', 'Boomplay'], ['audiomack', 'Audiomack']]
export const DISTRIBUTION = [['none', 'Pas de distribution'], ['requested', 'Demandée'], ['progress', 'En cours chez le distributeur'], ['active', 'En ligne sur les plateformes']]
export const PAYOUT_METHODS = [['momo', 'MTN Mobile Money'], ['om', 'Orange Money'], ['virement', 'Virement bancaire'], ['especes', 'Espèces']]
export const REQUEST_KINDS = [['track', 'Ajouter un titre ou une sortie'], ['edit', 'Modifier une information'], ['payout', 'Question sur un versement'], ['distribution', 'Distribution sur les autres plateformes'], ['other', 'Autre demande']]
export function photoUrl(path) {
  if (!path) return null
  if (path.startsWith('data:')) return path
  return REMOTE ? supabase.storage.from('covers').getPublicUrl(path).data.publicUrl : null
}
const fileToDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob) })

/** Montants d'un artiste : ventes brutes, part de l'artiste (après commission), déjà versé, reste dû. */
export function artistBalance(d, artistId) {
  const sales = d.purchases.filter((p) => p.artistId === artistId)
  const gross = sales.reduce((t, p) => t + p.amount, 0)
  const net = Math.round(sales.reduce((t, p) => t + p.amount * (1 - p.commissionPct / 100), 0))
  const clipNet = (d.clipEarnings || []).filter((x) => x.artistId === artistId).reduce((t, x) => t + x.amount, 0)
  const paid = d.payouts.filter((x) => x.artistId === artistId).reduce((t, x) => t + x.amount, 0)
  return { sales: sales.length, gross, net: net + clipNet, salesNet: net, clipNet, paid, due: net + clipNet - paid }
}
export function artistCommission(d, artistId) {
  const v = d.priv?.[artistId]?.commissionPct
  return v == null ? currentCommission(d) : v
}
export const openRequests = (d) => d.requests.filter((r) => r.status === 'open').length

export async function updateArtistProfile(admin, id, f) {
  requireAdmin(admin)
  const name = (f.name || '').trim()
  if (!name) throw new Error('Le nom ne peut pas être vide.')
  if (db.artists.some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) throw new Error('Un artiste porte déjà ce nom.')
  const status = ['approved', 'rejected', 'pending'].includes(f.status) ? f.status : 'approved'
  const links = {}
  ;LINK_KEYS.forEach((k) => { const v = (f.links?.[k] || '').trim(); if (v) links[k] = v })
  const row = { name, genre: (f.genre || '').trim(), bio: (f.bio || '').trim(), city: (f.city || '').trim(), links, verified: !!f.verified, status }
  let photoPath
  if (f.photo) {
    const blob = await resizeImage(f.photo)
    if (REMOTE) {
      photoPath = `artists/${id}-${Date.now()}.jpg`
      const up = await supabase.storage.from('covers').upload(photoPath, blob, { contentType: 'image/jpeg', upsert: true })
      if (up.error) throw new Error('Photo non envoyée : ' + frError(up.error.message))
    } else photoPath = await fileToDataUrl(blob)
    row.photo_path = photoPath
  }
  if (REMOTE) { must(await supabase.from('artists').update(row).eq('id', id).select()); return refresh() }
  const a = db.artists.find((x) => x.id === id)
  const { photo_path, ...rest } = row
  Object.assign(a, rest, photo_path ? { photoPath: photo_path } : {}); save()
}
export async function removeArtistPhoto(admin, id) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('artists').update({ photo_path: null }).eq('id', id).select()); return refresh() }
  db.artists.find((x) => x.id === id).photoPath = ''; save()
}
export async function updateArtistPrivate(admin, id, f) {
  requireAdmin(admin)
  const c = f.commissionPct === '' || f.commissionPct == null ? null : Number(f.commissionPct)
  if (c != null && !(c >= 0 && c <= 60)) throw new Error('La commission doit être comprise entre 0 et 60 %.')
  const row = { payoutMethod: f.payoutMethod || 'momo', payoutNumber: (f.payoutNumber || '').trim(), commissionPct: c, contractStart: f.contractStart || '', distribution: DISTRIBUTION.some(([k]) => k === f.distribution) ? f.distribution : 'none', distributor: (f.distributor || '').trim() }
  if (REMOTE) {
    must(await supabase.from('artist_private').upsert({ artist_id: id, payout_method: row.payoutMethod, payout_number: row.payoutNumber, commission_pct: c, contract_start: row.contractStart || null, distribution: row.distribution, distributor: row.distributor }, { onConflict: 'artist_id' }).select())
    return refresh()
  }
  db.priv[id] = row; save()
}
export async function saveArtistNotes(admin, id, notes) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('artist_notes').upsert({ artist_id: id, notes: notes || '' }, { onConflict: 'artist_id' }).select()); return refresh() }
  db.notes[id] = notes || ''; save()
}
export async function addPayout(admin, { artistId, amount, method, reference, note }) {
  requireAdmin(admin)
  const n = Math.round(Number(amount))
  if (!(n > 0)) throw new Error('Indique un montant positif.')
  const bal = artistBalance(db, artistId)
  if (n > bal.due && !window.confirm(`Ce versement (${n} FCFA) dépasse le solde dû (${bal.due} FCFA). Continuer ?`)) return
  const row = { artist_id: artistId, amount: n, method: method || 'momo', reference: (reference || '').trim(), note: (note || '').trim() }
  if (REMOTE) { must(await supabase.from('payouts').insert(row).select()); return refresh() }
  db.payouts.unshift({ id: uid('po-'), artistId, amount: n, method: row.method, reference: row.reference, note: row.note, at: Date.now() }); save()
}
export async function deletePayout(admin, id) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('payouts').delete().eq('id', id).select()); return refresh() }
  db.payouts = db.payouts.filter((x) => x.id !== id); save()
}
/** Recette de clips (sponsoring, publicité) répartie entre les clips selon les vues gagnées depuis la recette précédente. */
export async function recordClipRevenue(admin, { label, amount, note }) {
  requireAdmin(admin)
  const n = Math.round(Number(amount))
  if (!(n > 0)) throw new Error('Indique un montant positif.')
  if (!(label || '').trim()) throw new Error('Donne un nom à cette recette (ex. Sponsor Blue Energy, décembre).')
  if (REMOTE) { must(await supabase.rpc('record_clip_campaign', { p_label: label.trim(), p_amount: n, p_note: (note || '').trim() })); return refresh() }
  const clips = db.tracks.filter((t) => isClip(t) && t.status === 'approved')
  const rows = clips.map((t) => ({ t, delta: (t.plays || 0) - Math.max(0, ...db.clipEarnings.filter((e) => e.trackId === t.id).map((e) => e.viewsTotal)) })).filter((r) => r.delta > 0)
  const total = rows.reduce((x, r) => x + r.delta, 0)
  if (!total) throw new Error('Aucune nouvelle vue de clip à répartir depuis la dernière recette.')
  const c = { id: uid('cc-'), label: label.trim(), amount: n, note: (note || '').trim(), at: Date.now() }
  db.clipCampaigns.unshift(c)
  rows.forEach(({ t, delta }) => {
    const pct = artistCommission(db, t.artistId)
    const gross = Math.round(n * delta / total)
    db.clipEarnings.unshift({ id: uid('ce-'), campaignId: c.id, artistId: t.artistId, trackId: t.id, title: t.title, views: delta, viewsTotal: t.plays || 0, commissionPct: pct, gross, amount: Math.round(gross * (1 - pct / 100)), at: c.at })
  })
  save()
}
export async function deleteClipRevenue(admin, id) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('clip_campaigns').delete().eq('id', id).select()); return refresh() }
  db.clipCampaigns = db.clipCampaigns.filter((x) => x.id !== id)
  db.clipEarnings = db.clipEarnings.filter((x) => x.campaignId !== id); save()
}
/* ---------- Clips à l'affiche (mise en avant) ---------- */
export const BOOST_TRIAL_DAYS = 4
export const activeBoosts = (d, at = Date.now()) => (d.boosts || []).filter((b) => b.start <= at && b.end > at)
export const isFeatured = (d, trackId) => activeBoosts(d).some((b) => b.trackId === trackId)
/** Clips en tête : ceux à l'affiche d'abord, puis le reste dans l'ordre donné. */
export const featuredFirst = (d, list) => { const f = new Set(activeBoosts(d).map((b) => b.trackId)); return [...list.filter((t) => f.has(t.id)), ...list.filter((t) => !f.has(t.id))] }
export async function boostClip(admin, { trackId, days, price, note }) {
  requireAdmin(admin)
  const t = db.tracks.find((x) => x.id === trackId)
  if (!t || !isClip(t)) throw new Error('Choisis un clip.')
  const n = Math.round(Number(days))
  if (!(n >= 1 && n <= 90)) throw new Error('Durée : de 1 à 90 jours.')
  if (isFeatured(db, trackId)) throw new Error('Ce clip est déjà à l’affiche.')
  const p = Math.max(0, Math.round(Number(price) || 0))
  const start = Date.now(), end = start + n * DAY
  if (REMOTE) { must(await supabase.from('clip_boosts').insert({ track_id: trackId, artist_id: t.artistId, starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), price: p, plays_at_start: t.plays || 0, note: (note || '').trim() }).select()); return refresh() }
  db.boosts.unshift({ id: uid('bo-'), trackId, artistId: t.artistId, start, end, price: p, playsAtStart: t.plays || 0, note: (note || '').trim() }); save()
}
export async function endBoost(admin, id) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('clip_boosts').update({ ends_at: new Date().toISOString() }).eq('id', id).select()); return refresh() }
  const b = db.boosts.find((x) => x.id === id); if (b) b.end = Date.now(); save()
}
export async function sendRequest(user, { kind, message }) {
  const a = myArtist(db, user)
  if (!a) throw new Error('Réservé aux artistes.')
  const text = (message || '').trim()
  if (text.length < 3) throw new Error('Écris ta demande.')
  const k = REQUEST_KINDS.some(([x]) => x === kind) ? kind : 'other'
  if (REMOTE) { must(await supabase.from('artist_requests').insert({ artist_id: a.id, kind: k, message: text }).select()); return refresh() }
  db.requests.unshift({ id: uid('rq-'), artistId: a.id, kind: k, message: text, status: 'open', reply: '', at: Date.now() }); save()
}
export async function resolveRequest(admin, id, { reply, status }) {
  requireAdmin(admin)
  const st = status === 'open' ? 'open' : 'done'
  if (REMOTE) { must(await supabase.from('artist_requests').update({ status: st, reply: (reply || '').trim() }).eq('id', id).select()); return refresh() }
  Object.assign(db.requests.find((r) => r.id === id), { status: st, reply: (reply || '').trim() }); save()
}
/** Modifier l'email d'invitation d'un artiste qui n'a pas encore créé son compte. */
export async function updateInviteEmail(admin, artistId, email) {
  requireAdmin(admin)
  const e = (email || '').trim().toLowerCase()
  if (!e.includes('@')) throw new Error('Entre un email valide.')
  if (!REMOTE) throw new Error('Disponible avec la vraie base.')
  const r = await supabase.from('artist_invites').upsert({ artist_id: artistId, email: e }, { onConflict: 'artist_id' }).select()
  if (r.error) throw new Error(/duplicate|unique/i.test(r.error.message) ? 'Cet email est déjà utilisé par un autre artiste.' : frError(r.error.message))
  return refresh()
}
export async function cancelInvite(admin, artistId) {
  requireAdmin(admin)
  if (!REMOTE) throw new Error('Disponible avec la vraie base.')
  must(await supabase.from('artist_invites').delete().eq('artist_id', artistId).select())
  return refresh()
}
export function inviteMessage(artist, email) {
  const url = typeof window !== 'undefined' ? window.location.origin : 'https://vibestore-distr.store'
  return `Bonjour ${artist.name},\nVibeStore a préparé ta fiche d’artiste. Pour activer ton studio :\n1. Ouvre ${url}/compte\n2. Clique sur « Pas encore de compte ? Inscris-toi »\n3. Utilise exactement cet email : ${email}\n4. Confirme ton email, puis connecte-toi.\nTu y suivras tes écoutes, tes ♥ et tes ventes. À très vite !`
}

/* ---------- Inscrits : liste et moderation (admin) ---------- */
export function memberList(d) {
  const src = d.members?.length ? d.members : d.users
  return src.map((m) => ({ id: m.id, name: m.name || '—', email: m.email || '', city: m.city || '', role: m.role, blocked: !!m.blocked, banned: !!m.banned, blockedReason: m.blockedReason || '', createdAt: m.createdAt }))
}
export async function setMemberBlocked(admin, id, blocked, reason = '') {
  requireAdmin(admin)
  if (id === admin.id) throw new Error('Tu ne peux pas suspendre ton propre compte.')
  const target = memberList(db).find((m) => m.id === id)
  if (!target) throw new Error('Compte introuvable.')
  if (target.role === 'admin') throw new Error('Un compte équipe ne peut pas être suspendu.')
  reason = (reason || '').trim().slice(0, 200)
  if (REMOTE) {
    if (!blocked && target.banned) { must(await supabase.rpc('admin_ban_member', { p_user: id, p_banned: false, p_reason: '' })); await refresh(); return }
    must(await supabase.from('profiles').update({ blocked: !!blocked, blocked_reason: blocked ? reason : '' }).eq('id', id).select())
    await refresh()
    return
  }
  const u = db.users.find((x) => x.id === id)
  if (u) { u.blocked = !!blocked; u.blockedReason = blocked ? reason : ''; if (!blocked) u.banned = false }
  save()
}
/** Bannissement définitif : le compte est suspendu et ses concours / événements sont retirés. */
export async function banMember(admin, id, reason) {
  requireAdmin(admin)
  if (id === admin.id) throw new Error('Tu ne peux pas bannir ton propre compte.')
  const target = memberList(db).find((m) => m.id === id)
  if (!target) throw new Error('Compte introuvable.')
  if (target.role === 'admin') throw new Error('Un compte équipe ne peut pas être banni.')
  reason = (reason || '').trim().slice(0, 200)
  if (!reason) throw new Error('Indique le motif du bannissement.')
  if (REMOTE) { must(await supabase.rpc('admin_ban_member', { p_user: id, p_banned: true, p_reason: reason })); await refresh(); return }
  const u = db.users.find((x) => x.id === id)
  if (u) { u.blocked = true; u.banned = true; u.blockedReason = reason }
  for (const c of db.contests) if (c.ownerId === id && (c.status === 'live' || c.status === 'pending')) { c.status = 'rejected'; c.rejectReason = 'Compte banni : ' + reason }
  for (const e of db.events) if (e.ownerId === id && (e.status === 'live' || e.status === 'pending')) { e.status = 'rejected'; e.rejectReason = 'Compte banni : ' + reason }
  save()
}
/** Tableau de bord des organisateurs : concours, billetterie, argent encaissé et à reverser, par organisateur. */
export function organizerRows(d) {
  const by = new Map()
  const get = (id) => { if (!by.has(id)) by.set(id, { id, contests: [], events: [], gross: 0, commission: 0, net: 0, paid: 0, due: 0, votes: 0, sold: 0 }); return by.get(id) }
  for (const c of d.contests || []) { if (c.status === 'draft' && !c.ownerId) continue; const o = get(c.ownerId); const m = contestMoney(d, c.id); o.contests.push(c); o.gross += m.gross; o.commission += m.commission; o.net += m.net; o.paid += m.paid; o.due += m.due; o.votes += m.votes }
  for (const e of d.events || []) { const o = get(e.ownerId); const m = eventMoney(d, e.id); o.events.push(e); o.gross += m.gross; o.commission += m.commission; o.net += m.net; o.paid += m.paid; o.due += m.due; o.sold += m.sold }
  const people = memberList(d)
  return [...by.values()].map((o) => {
    const p = people.find((m) => m.id === o.id) || {}
    const wd = (d.withdrawals || []).filter((w) => w.ownerId === o.id && w.status === 'pending')
    return { ...o, name: p.name || '—', email: p.email || '', city: p.city || '', blocked: !!p.blocked, banned: !!p.banned, blockedReason: p.blockedReason || '', role: p.role || 'listener', createdAt: p.createdAt || 0, pendingWithdrawals: wd.length, pendingWithdrawalsAmount: wd.reduce((t, w) => t + w.amount, 0), live: o.contests.filter((c) => c.status === 'live').length + o.events.filter((e) => e.status === 'live').length }
  }).sort((a, b) => b.gross - a.gross || b.live - a.live)
}

/** Changer l'email d'un artiste : invitation (avant inscription) ou compte actif (via le serveur). */
/** Nouveau mot de passe provisoire pour un artiste (les comptes artistes n'ont pas de boîte mail réelle). */
export async function resetArtistPassword(admin, artistId) {
  requireAdmin(admin)
  const a = db.artists.find((x) => x.id === artistId)
  if (!a) throw new Error('Artiste introuvable.')
  if (!REMOTE) {
    const alpha = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
    const u = db.users.find((x) => x.id === a.userId)
    return { email: u?.email || '', password: Array.from({ length: 10 }, () => alpha[Math.floor(Math.random() * alpha.length)]).join('') }
  }
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi.')
  let r
  try { r = await fetch('/api/create-artist?action=reset', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ artistId }) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Réinitialisation impossible.')
  return { email: j.email, password: j.password }
}
export async function changeArtistEmail(admin, artistId, email) {
  requireAdmin(admin)
  const e = (email || '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Entre un email valide.')
  const a = db.artists.find((x) => x.id === artistId)
  if (!a) throw new Error('Artiste introuvable.')
  if (!REMOTE) {
    if (db.users.some((u) => u.email === e && u.id !== a.userId)) throw new Error('Cet email est déjà utilisé.')
    const u = db.users.find((x) => x.id === a.userId)
    if (u) u.email = e
    save()
    return
  }
  if (a.account !== 'active') return updateInviteEmail(admin, artistId, e)
  const r = await supabase.rpc('admin_set_artist_email', { p_artist: artistId, p_email: e })
  if (r.error) throw new Error(/duplicate|unique/i.test(r.error.message) ? 'Cet email est déjà utilisé par un autre compte.' : frError(r.error.message))
  await refresh()
}

/** Paiement réel : lance la demande sur le téléphone du client puis attend la validation (jusqu'à ~3 min). */
export async function payLive(user, cartItems, methodId, phone, onStatus = () => {}) {
  if (!user) throw new Error('Connecte-toi pour acheter.')
  const { data: { session } } = await supabase.auth.getSession()
  const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
  let r
  try { r = await fetch('/api/pay', { method: 'POST', headers: H, body: JSON.stringify({ items: cartItems, method: methodId, phone }) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const raw = await r.text().catch(() => '')
  let j = {}
  try { j = JSON.parse(raw) } catch {}
  if (!r.ok) throw new Error(j.error || `Le paiement n’a pas pu démarrer (erreur ${r.status}${raw && !j.error ? ' : ' + raw.replace(/<[^>]+>/g, ' ').trim().slice(0, 120) : ''}).`)
  onStatus('pending', j.total)
  let status = j.status
  for (let i = 0; i < 60 && status === 'pending'; i++) {
    await new Promise((res) => setTimeout(res, 3000))
    try {
      const s = await fetch(`/api/pay-status?ref=${encodeURIComponent(j.ref)}`, { headers: H })
      if (s.ok) status = (await s.json()).status
    } catch { /* on réessaie */ }
  }
  if (status === 'paid') { await refresh(); return true }
  if (status === 'failed') throw new Error('Paiement refusé ou annulé. Aucun montant n’a été débité.')
  throw new Error('Pas de validation reçue. Si ton compte a été débité, écris-nous : la commande sera vérifiée.')
}


/* ---------- Promos (publicités de marque, ex. Blue Energy) : rien à vendre ---------- */
const mapContest = (r) => ({ id: r.id, ownerId: r.owner_id, title: r.title, description: r.description || '', rules: r.rules || '', coverPath: r.cover_path || '', votePrice: r.vote_price, start: ms(r.starts_at), end: ms(r.ends_at), status: r.status, phase: r.phase || 'registration', showRanking: r.show_ranking !== false, regOpen: !!r.reg_open, regEnds: r.reg_ends_at ? ms(r.reg_ends_at) : 0, rejectReason: r.reject_reason || '', createdAt: ms(r.created_at) })
const mapPromo = (r) => ({ id: r.id, title: r.title, brand: r.brand || 'Blue Energy', videoUrl: r.video_url, ctaLabel: r.cta_label || '', ctaUrl: r.cta_url || '', active: !!r.active, views: Number(r.views) || 0, createdAt: ms(r.created_at) })
export const activePromos = (d) => (d.promos || []).filter((p) => p.active)
const seenPromo = new Set()
/** Compte une vue par promo et par visite (anonyme). */
export function trackPromoView(id) {
  if (!id || seenPromo.has(id)) return
  seenPromo.add(id)
  if (REMOTE) { supabase.rpc('promo_view', { p_id: id }).then(() => {}, () => {}); return }
  const p = db.promos.find((x) => x.id === id); if (p) { p.views = (p.views || 0) + 1; save() }
}
export async function createPromo(admin, { title, brand, videoUrl, videoFile, ctaLabel, ctaUrl }) {
  requireAdmin(admin)
  if (!title || !title.trim()) throw new Error('Donne un titre à la publicité.')
  let video = (videoUrl || '').trim()
  const id = uid('pr-')
  if (REMOTE && videoFile) {
    const ext = (videoFile.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
    const up = await supabase.storage.from('videos').upload(`promo-${id}.${ext}`, videoFile, { contentType: videoFile.type || 'video/mp4', upsert: true })
    if (up.error) throw new Error(/exceeded|too large|size/i.test(up.error.message) ? 'Vidéo trop lourde (50 Mo maximum). Utilise plutôt un lien YouTube.' : 'Envoi de la vidéo impossible : ' + frError(up.error.message))
    video = supabase.storage.from('videos').getPublicUrl(`promo-${id}.${ext}`).data.publicUrl
  } else if (videoFile) video = URL.createObjectURL(videoFile)
  if (!video) throw new Error('Ajoute une vidéo : lien YouTube ou fichier MP4.')
  const row = { title: title.trim(), brand: (brand || 'Blue Energy').trim(), video_url: video, cta_label: (ctaLabel || '').trim() || null, cta_url: (ctaUrl || '').trim() || null, active: true }
  if (REMOTE) { must(await supabase.from('promos').insert(row).select()); return refresh() }
  db.promos.unshift(mapPromo({ id, ...row, views: 0, created_at: new Date().toISOString() })); save()
}
export async function setPromoActive(admin, id, active) {
  requireAdmin(admin)
  if (REMOTE) { must(await supabase.from('promos').update({ active }).eq('id', id).select()); return refresh() }
  Object.assign(db.promos.find((x) => x.id === id), { active }); save()
}
export async function deletePromo(admin, id) {
  requireAdmin(admin)
  const pr = db.promos.find((x) => x.id === id)
  if (REMOTE) {
    must(await supabase.from('promos').delete().eq('id', id).select())
    const f = pr && storagePathOf(pr.videoUrl, 'videos')
    if (f) await supabase.storage.from('videos').remove([f])
    return refresh()
  }
  db.promos = db.promos.filter((x) => x.id !== id); save()
}


/* ---------- Concours et votes payants ---------- */
export const VOTE_PACKS = [1, 5, 10, 50, 100]
export const MIN_VOTE_PRICE = 50
export const contestsOn = (d) => d.settings.contestsEnabled !== false
export const CONTEST_STATUS = { draft: 'Brouillon', pending: 'En attente de validation', live: 'En cours', closed: 'Terminé', rejected: 'Refusé' }
export const CONTEST_PHASES = [['registration', 'Inscriptions'], ['voting', 'Votes'], ['results', 'Résultats'], ['ended', 'Fin du concours']]
/** État affiché : inscriptions, votes en cours (« live »), résultats, ou terminé (« closed »). */
export const contestState = (c) => (c.status === 'closed' || c.phase === 'ended' ? 'closed' : c.status !== 'live' ? c.status : c.phase === 'voting' ? 'live' : c.phase === 'results' ? 'results' : 'registration')
export const votingOpen = (c) => c.status === 'live' && c.phase === 'voting'
export const publicContests = (d) => (d.contests || []).filter((c) => c.status === 'live' || c.status === 'closed').sort((a, b) => (contestState(a) === 'closed') - (contestState(b) === 'closed') || (b.createdAt || 0) - (a.createdAt || 0))
export const myContests = (d, user) => (user ? (d.contests || []).filter((c) => c.ownerId === user.id) : [])
const byPos = (a, b) => (a.position || 0) - (b.position || 0)
/** Dossard affiché : celui choisi par l'organisateur, sinon l'ordre d'arrivée. */
export const candBib = (x) => x.bib || (x.position || 0) + 1
export const nextBib = (d, contestId) => Math.max(0, ...contestCandidatesAll(d, contestId).map(candBib)) + 1
/** Candidats en lice (les disqualifiés n'apparaissent plus ni sur la page de vote ni au classement). */
export const contestCandidates = (d, id) => (d.candidates || []).filter((x) => x.contestId === id && !x.disqualified).sort(byPos)
/** Tous les candidats, disqualifiés compris (vue de l'organisateur). */
export const contestCandidatesAll = (d, id) => (d.candidates || []).filter((x) => x.contestId === id).sort(byPos)
/** Argent d'un candidat : votes payés, brut et part de l'organisateur après commission. */
export function candidateMoney(d, candidateId) {
  if (d.voteStats) { const x = d.voteStats.find((r) => r.candidateId === candidateId); return { gross: x ? x.gross : 0, net: x ? Math.round(x.net) : 0 } }
  const v = (d.contestVotes || []).filter((x) => x.candidateId === candidateId && x.status === 'paid')
  return { gross: v.reduce((t, x) => t + x.amount, 0), net: Math.round(v.reduce((t, x) => t + x.amount * (1 - x.commissionPct / 100), 0)) }
}
/** L'organisateur peut corriger la fiche d'un candidat tant que le concours n'est pas terminé. */
export const candidateEditableInfo = (c) => (c.status === 'draft' || c.status === 'rejected') || (c.status === 'live' && c.phase !== 'ended')
/** Historique des votes d'un candidat (du plus récent au plus ancien) avec le total avant et après chaque achat. */
export function candidateVoteLog(d, candidateId) {
  const asc = (d.contestVotes || []).filter((v) => v.candidateId === candidateId && v.status === 'paid').sort((a, b) => a.at - b.at)
  let run = 0
  return asc.map((v) => { const before = run; run += v.qty; return { id: v.id, at: v.at, qty: v.qty, amount: v.amount, before, after: run, phone: v.voterPhone || '', method: v.method, simulated: !!v.simulated } }).reverse()
}
/** Une page du détail des votes : { rows, total } (la vraie base calcule avant / après sur la totalité des votes). */
export async function loadVoteLog(candidateId, offset = 0, limit = 50) {
  if (REMOTE) {
    const { data, error } = await supabase.rpc('candidate_vote_log', { p_candidate: candidateId, p_offset: offset, p_limit: limit })
    if (!error) return { rows: data.map((r) => ({ id: r.id, at: ms(r.at), qty: r.qty, amount: r.amount, simulated: r.simulated, phone: r.phone, before: Number(r.after) - r.qty, after: Number(r.after) })), total: data.length ? Number(data[0].payments) : offset }
    if (!/does not exist|could not find/i.test(error.message || '')) throw new Error(frError(error.message))
  }
  const all = candidateVoteLog(db, candidateId)
  return { rows: all.slice(offset, offset + limit), total: all.length }
}
/** Recettes des votes de l'organisateur pour un jour donné (minuit local). */
export function votesGrossOn(d, start, contestIds) {
  if (d.voteDays) { const x = new Date(start); return d.voteDays[`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`] || 0 }
  return (d.contestVotes || []).filter((x) => contestIds.has(x.contestId) && x.status === 'paid' && x.at >= start && x.at < start + 864e5).reduce((t, x) => t + x.amount, 0)
}
export const candidateVotes = (d, candidateId) => (REMOTE ? d.tally?.[candidateId] || 0 : (d.contestVotes || []).filter((v) => v.candidateId === candidateId && v.status === 'paid').reduce((t, v) => t + v.qty, 0))
/** Classement visible ? (l'organisateur et l'équipe le voient toujours) */
export const rankingVisible = (d, c, user) => !!c && (c.showRanking || contestState(c) === 'closed' || contestState(c) === 'results' || (user && (user.role === 'admin' || user.id === c.ownerId)))
export function contestResults(d, c) {
  const list = contestCandidates(d, c.id).map((x) => ({ ...x, votes: candidateVotes(d, x.id) }))
  const total = list.reduce((t, x) => t + x.votes, 0)
  return { total, list: list.sort((a, b) => b.votes - a.votes || a.position - b.position).map((x, i) => ({ ...x, rank: i + 1, pct: total ? Math.round((x.votes / total) * 100) : 0 })) }
}
export const contestCommission = (d, id) => d.contestPrivate?.[id]?.commissionPct ?? d.settings.voteCommissionPct
/** Argent d'un concours : votes payés, brut, part de l'organisateur (après commission), déjà versé, reste dû. */
export function contestMoney(d, id) {
  const v = d.voteStats ? d.voteStats.filter((x) => x.contestId === id)
    : (d.contestVotes || []).filter((x) => x.contestId === id && x.status === 'paid').map((x) => ({ votes: x.qty, gross: x.amount, net: x.amount * (1 - x.commissionPct / 100) }))
  const votes = v.reduce((t, x) => t + x.votes, 0)
  const gross = v.reduce((t, x) => t + x.gross, 0)
  const net = Math.round(v.reduce((t, x) => t + x.net, 0))
  const paid = (d.contestPayouts || []).filter((x) => x.contestId === id).reduce((t, x) => t + x.amount, 0)
  return { votes, gross, net, commission: gross - net, paid, due: Math.max(0, net - paid) }
}
async function uploadContestImage(file, id) {
  const blob = await resizeImage(file)
  if (!REMOTE) return fileToDataUrl(blob)
  const path = `contest-${id}-${Date.now()}.jpg`
  const up = await supabase.storage.from('covers').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (up.error) throw new Error('Image non envoyée : ' + frError(up.error.message))
  return path
}
function checkContestForm(f) {
  const title = (f.title || '').trim()
  if (title.length < 3) throw new Error('Donne un titre au concours (3 caractères minimum).')
  const price = Math.round(Number(f.votePrice))
  if (!(price >= MIN_VOTE_PRICE)) throw new Error(`Le prix d’un vote est de ${MIN_VOTE_PRICE} FCFA minimum.`)
  return { title, price }
}
const ownContest = (user, id) => {
  const c = db.contests.find((x) => x.id === id)
  if (!c || (!user || (c.ownerId !== user.id && user.role !== 'admin'))) throw new Error('Concours introuvable.')
  return c
}
export async function createContest(user, f) {
  if (!user) throw new Error('Connecte-toi pour créer un concours.')
  if (!contestsOn(db)) throw new Error('Les concours ne sont pas ouverts pour le moment.')
  const { title, price } = checkContestForm(f)
  const id = REMOTE ? crypto.randomUUID() : uid('ct-')
  const cover = f.cover ? await uploadContestImage(f.cover, id) : ''
  // Publié tout de suite, en phase « inscriptions » ; les phases suivantes se pilotent depuis le tableau de bord.
  const row = { id, owner_id: user.id, title, description: (f.description || '').trim(), rules: (f.rules || '').trim(), cover_path: cover || null, vote_price: price, starts_at: new Date().toISOString(), ends_at: null, show_ranking: f.showRanking !== false, status: 'live', phase: 'registration' }
  if (REMOTE) { must(await supabase.from('contests').insert(row).select()); must(await supabase.from('contest_private').insert({ contest_id: id }).select()); await refresh(); return id }
  db.contests.unshift(mapContest({ ...row, created_at: new Date().toISOString(), reject_reason: '' }))
  db.contestPrivate[id] = { payoutMethod: 'momo', payoutNumber: '', commissionPct: null }
  save(); return id
}
export async function updateContest(user, id, f) {
  const c = ownContest(user, id)
  if (!(c.status === 'live' && c.phase === 'registration') && !['draft', 'rejected', 'pending'].includes(c.status) && user.role !== 'admin') throw new Error('Le concours ne peut plus être modifié une fois les votes ouverts.')
  const { title, price } = checkContestForm(f)
  const row = { title, description: (f.description || '').trim(), rules: (f.rules || '').trim(), vote_price: price, show_ranking: f.showRanking !== false }
  if (f.cover) row.cover_path = await uploadContestImage(f.cover, id)
  if (REMOTE) { must(await supabase.from('contests').update(row).eq('id', id).select()); return refresh() }
  Object.assign(c, { title, description: row.description, rules: row.rules, votePrice: price, showRanking: row.show_ranking }, row.cover_path ? { coverPath: row.cover_path } : {})
  save()
}
/** Passe le concours à la phase suivante : inscriptions -> votes -> résultats -> fin. */
export async function setContestPhase(user, id, phase) {
  const c = ownContest(user, id)
  const order = CONTEST_PHASES.map(([k]) => k)
  if (!order.includes(phase)) throw new Error('Phase inconnue.')
  if (order.indexOf(phase) <= order.indexOf(c.phase) && user.role !== 'admin') throw new Error('On ne peut pas revenir à une phase précédente.')
  if (phase === 'voting' && contestCandidates(db, id).length < 2) throw new Error('Ajoute au moins 2 candidats avant d’ouvrir les votes.')
  if (REMOTE) { must(await supabase.rpc('set_contest_phase', { p_contest: id, p_phase: phase })); return refresh() }
  c.phase = phase; c.status = phase === 'ended' ? 'closed' : 'live'
  if (phase === 'voting') c.start = Date.now()
  save()
}
export async function submitContest(user, id) { ownContest(user, id) }
export async function withdrawContest(user, id) { ownContest(user, id); return setContestStatus(id, 'draft') }
export async function deleteContest(user, id) {
  const c = ownContest(user, id)
  if (user.role !== 'admin' && !['draft', 'rejected'].includes(c.status)) throw new Error('Un concours publié ne peut pas être supprimé.')
  if (REMOTE) { must(await supabase.from('contests').delete().eq('id', id).select()); return refresh() }
  db.contests = db.contests.filter((x) => x.id !== id); db.candidates = db.candidates.filter((x) => x.contestId !== id)
  db.contestVotes = db.contestVotes.filter((x) => x.contestId !== id); db.contestPayouts = db.contestPayouts.filter((x) => x.contestId !== id); delete db.contestPrivate[id]
  save()
}
/** Candidats modifiables : brouillon/refusé, ou en cours tant qu'aucun vote n'a été enregistré. */
export const candidatesEditable = (d, c) => c.status === 'draft' || c.status === 'rejected' || (c.status === 'live' && c.phase === 'registration')
export const MAX_CAND_PHOTOS = 4
export async function saveCandidate(user, contestId, f) {
  const c = ownContest(user, contestId)
  const editOnly = !!f.id && !candidatesEditable(db, c) && candidateEditableInfo(c)
  if (user.role !== 'admin' && !candidatesEditable(db, c) && !editOnly) throw new Error('Les inscriptions sont terminées : la liste des candidats ne peut plus changer.')
  const name = (f.name || '').trim()
  if (name.length < 2) throw new Error('Donne le nom du candidat.')
  const id = f.id || (REMOTE ? crypto.randomUUID() : uid('cd-'))
  const row = { id, contest_id: contestId, name, bio: (f.bio || '').trim() }
  const rawBib = String(f.bib ?? '').trim()
  let bib = null
  if (rawBib) {
    bib = Number(rawBib)
    if (!Number.isInteger(bib) || bib < 1 || bib > 9999) throw new Error('Le dossard doit être un nombre entre 1 et 9999.')
    if (contestCandidatesAll(db, contestId).some((x) => x.id !== id && candBib(x) === bib)) throw new Error('Ce numéro de dossard est déjà attribué.')
  }
  if (bib && candidatesEditable(db, c)) row.bib = bib
  if (f.photo) row.photo_path = await uploadContestImage(f.photo, id)
  // Photos supplémentaires : celles qu'on garde + les nouvelles (4 au maximum)
  const photos = Array.isArray(f.photos) ? [...f.photos] : (db.candidates.find((x) => x.id === id)?.photos || [])
  for (const file of (f.morePhotos || [])) photos.push(await uploadContestImage(file, id + '-' + photos.length))
  if (photos.length > MAX_CAND_PHOTOS) throw new Error(`${MAX_CAND_PHOTOS} photos supplémentaires au maximum.`)
  row.photos = photos
  if (REMOTE && editOnly) {
    must(await supabase.rpc('organizer_set_candidate_photos', { p_id: id, p_photos: photos }))
    must(await supabase.rpc('organizer_edit_candidate', { p_id: id, p_name: name, p_bio: row.bio, p_photo: row.photo_path || null, p_bib: null }))
    return refresh()
  }
  if (REMOTE) {
    if (f.id) { const { id: _i, contest_id: _c, ...rest } = row; must(await supabase.from('contest_candidates').update(rest).eq('id', id).select()) }
    else must(await supabase.from('contest_candidates').insert({ ...row, ...(row.bib ? {} : { bib: nextBib(db, contestId) }), position: contestCandidatesAll(db, contestId).length }).select())
    return refresh()
  }
  const ex = db.candidates.find((x) => x.id === id)
  if (ex) Object.assign(ex, { name, bio: row.bio, photos }, row.photo_path ? { photoPath: row.photo_path } : {}, row.bib ? { bib: row.bib } : {})
  else db.candidates.push({ id, contestId, name, bio: row.bio, photoPath: row.photo_path || '', photos, position: contestCandidatesAll(db, contestId).length, bib: row.bib || nextBib(db, contestId) })
  save()
}
/** De l'argent réel a été reçu pour ce candidat : ses votes sont des justificatifs, on ne le supprime plus. */
export const hasPaidVotes = (d, id) => candidateMoney(d, id).gross > 0
export async function deleteCandidate(user, id) {
  const cd = db.candidates.find((x) => x.id === id); if (!cd) return
  const c = ownContest(user, cd.contestId)
  if (user.role !== 'admin' && (c.status === 'closed' || ['results', 'ended'].includes(c.phase))) throw new Error('Le concours est terminé : seule l’équipe VibeStore peut supprimer un candidat.')
  if (hasPaidVotes(db, id)) throw new Error('Ce candidat a reçu des votes payés : disqualifie-le au lieu de le supprimer.')
  if (REMOTE) {
    const { error } = await supabase.rpc('delete_candidate', { p_id: id })
    if (error) throw new Error(/could not find|does not exist/i.test(error.message) ? 'Lance d’abord le fichier SQL v1.31 dans Supabase.' : frError(error.message))
    return refresh()
  }
  db.candidates = db.candidates.filter((x) => x.id !== id); db.contestVotes = db.contestVotes.filter((x) => x.candidateId !== id); save()
}
/** Disqualifier (ou réintégrer) un candidat : il disparaît de la page de vote et du classement, les votes déjà payés restent comptés dans les recettes. */
export async function setCandidateDisqualified(user, id, value) {
  const cd = db.candidates.find((x) => x.id === id); if (!cd) return
  const c = ownContest(user, cd.contestId)
  if (c.status !== 'live' || c.phase === 'ended') throw new Error('Le concours est terminé : on ne peut plus disqualifier.')
  if (REMOTE) { must(await supabase.rpc('set_candidate_disqualified', { p_id: id, p_value: !!value })); return refresh() }
  cd.disqualified = !!value; save()
}
/** Monter (-1) ou descendre (+1) un candidat : possible tant que les inscriptions sont ouvertes (les numéros se figent avec les votes). */
export async function moveCandidate(user, id, dir) {
  const cd = db.candidates.find((x) => x.id === id); if (!cd) return
  const c = ownContest(user, cd.contestId)
  if (user.role !== 'admin' && !candidatesEditable(db, c)) throw new Error('Les numéros sont figés une fois les votes ouverts.')
  const list = contestCandidatesAll(db, cd.contestId)
  const i = list.findIndex((x) => x.id === id), j = i + dir
  if (j < 0 || j >= list.length) return
  list.splice(j, 0, list.splice(i, 1)[0])
  if (REMOTE) {
    for (let k = 0; k < list.length; k++) if (list[k].position !== k) must(await supabase.from('contest_candidates').update({ position: k }).eq('id', list[k].id).select())
    return refresh()
  }
  list.forEach((x, k) => { x.position = k }); save()
}
/* Équipe VibeStore */
export async function approveContest(admin, id) { requireAdmin(admin); return setContestStatus(id, 'live', { reject_reason: '' }) }
export async function rejectContest(admin, id, reason) {
  requireAdmin(admin)
  const r = (reason || '').trim()
  if (r.length < 3) throw new Error('Explique en une phrase pourquoi le concours est refusé.')
  return setContestStatus(id, 'rejected', { reject_reason: r })
}
export async function closeContest(admin, id) { requireAdmin(admin); return setContestStatus(id, 'closed') }
export async function setContestCommission(admin, id, pct) {
  requireAdmin(admin)
  const v = pct === '' || pct == null ? null : Number(pct)
  if (v != null && !(v >= 0 && v <= 60)) throw new Error('Commission : de 0 à 60 %.')
  if (REMOTE) { must(await supabase.from('contest_private').update({ commission_pct: v }).eq('contest_id', id).select()); return refresh() }
  db.contestPrivate[id] = { ...(db.contestPrivate[id] || {}), commissionPct: v }; save()
}
export async function recordContestPayout(admin, id, { amount, method, note }) {
  requireAdmin(admin)
  const a = Math.round(Number(amount))
  if (!(a > 0)) throw new Error('Indique le montant versé.')
  const m = contestMoney(db, id)
  if (a > m.due) throw new Error(`Le reste dû à l’organisateur est de ${fcfa(m.due)} : tu ne peux pas verser plus.`)
  if (REMOTE) { must(await supabase.from('contest_payouts').insert({ contest_id: id, amount: a, method: method || 'momo', note: (note || '').trim() }).select()); return refresh() }
  db.contestPayouts.unshift({ id: uid('cy-'), contestId: id, amount: a, method: method || 'momo', note: (note || '').trim(), at: Date.now() }); save()
}
/* Votes */
function voteChecks(user, candidateId, qty) {
  // le compte est facultatif : on peut voter sans compte
  const n = Math.round(Number(qty))
  if (!(n >= 1 && n <= 1000)) throw new Error('Choisis entre 1 et 1000 votes.')
  const cd = db.candidates.find((x) => x.id === candidateId)
  const c = cd && db.contests.find((x) => x.id === cd.contestId)
  if (!c) throw new Error('Candidat introuvable.')
  if (cd.disqualified) throw new Error('Ce candidat a été disqualifié : on ne peut plus voter pour lui.')
  if (!contestsOn(db)) throw new Error('Les concours ne sont pas ouverts pour le moment.')
  if (c.status !== 'live') throw new Error('Ce concours n’est pas ouvert aux votes.')
  if (c.phase !== 'voting') throw new Error('Les votes ne sont pas ouverts pour ce concours.')
  return { n, c }
}
export const livePaymentsVotes = livePayments
/** Vote simulé (démonstration). */
export async function castVotes(user, candidateId, qty, method, phone = '') {
  const { n, c } = voteChecks(user, candidateId, qty)
  if (REMOTE) { must(await supabase.rpc('simulate_vote', { p_candidate: candidateId, p_qty: n, p_method: method || 'demo' })); return refresh() }
  db.contestVotes.unshift({ id: uid('cv-'), contestId: c.id, candidateId, userId: user ? user.id : null, qty: n, amount: n * c.votePrice, commissionPct: contestCommission(db, c.id), method: method || 'demo', voterPhone: String(phone || '').replace(/[\s+]/g, '').replace(/^237/, ''), status: 'paid', at: Date.now() }); save()
}
/** Vote avec paiement Mobile Money réel. */
export async function payVotes(user, candidateId, qty, methodId, phone, onStatus = () => {}) {
  const { data: { session } } = await supabase.auth.getSession()
  const H = { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) }
  let r
  try { r = await fetch('/api/vote-pay', { method: 'POST', headers: H, body: JSON.stringify({ candidate: candidateId, qty, method: methodId, phone }) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const raw = await r.text().catch(() => '')
  let j = {}
  try { j = JSON.parse(raw) } catch {}
  if (!r.ok) throw new Error(j.error || `Le paiement n’a pas pu démarrer (erreur ${r.status}).`)
  onStatus('pending', j.total)
  let status = j.status
  for (let i = 0; i < 60 && status === 'pending'; i++) {
    await new Promise((res) => setTimeout(res, 3000))
    try { const s = await fetch(`/api/pay-status?ref=${encodeURIComponent(j.ref)}`, { headers: H }); if (s.ok) status = (await s.json()).status } catch { /* on réessaie */ }
  }
  if (status === 'paid') { await refresh(); return true }
  if (status === 'failed') throw new Error('Paiement refusé ou annulé. Aucun montant n’a été débité.')
  throw new Error('Pas de validation reçue. Si ton compte a été débité, écris-nous : le vote sera vérifié.')
}

/* ---------- Mon compte ---------- */
export async function updateMyProfile(user, { name, city }) {
  if (!user) throw new Error('Connecte-toi.')
  const n = (name || '').trim()
  if (n.length < 2) throw new Error('Entre ton nom (2 caractères minimum).')
  if (REMOTE) { must(await supabase.rpc('update_my_profile', { p_name: n, p_city: city || '' })); return refresh() }
  const u = db.users.find((x) => x.id === user.id)
  if (u) { u.name = n.slice(0, 80); u.city = (city || '').trim().slice(0, 80); save() }
}
/** Mot de passe : change celui du compte connecté (vraie base seulement). */
export async function changeMyPassword(password) {
  if (!REMOTE) throw new Error('Disponible avec la vraie base.')
  if (!password || password.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.')
  return setNewPassword(password)
}
/** Résumé d'activité d'un utilisateur : achats, votes, concours organisés. */
export function myActivity(d, user) {
  if (!user) return { buys: 0, spent: 0, votes: 0, voted: 0, contests: 0, liked: 0 }
  const pu = (d.purchases || []).filter((p) => p.userId === user.id && (!p.status || p.status === 'paid'))
  const cv = (d.contestVotes || []).filter((v) => v.userId === user.id && v.status === 'paid')
  return {
    buys: pu.length, spent: pu.reduce((t, p) => t + (p.amount || 0), 0),
    votes: cv.reduce((t, v) => t + v.qty, 0), voted: cv.reduce((t, v) => t + v.amount, 0),
    contests: (d.contests || []).filter((c) => c.ownerId === user.id).length,
    liked: myLikes(d, user).length,
  }
}

/* ---------- Inscriptions des candidats ---------- */
export const registrationOpen = (c) => c.status === 'live' && c.phase === 'registration'
export const contestApplications = (d, id) => (d.applications || []).filter((a) => a.contestId === id)
export async function setRegistration(user, id, open, endsAt) {
  ownContest(user, id)
  const ends = endsAt ? new Date(endsAt).getTime() : 0
  if (open && ends && ends <= Date.now()) throw new Error('La date limite des inscriptions est déjà passée.')
  if (REMOTE) { must(await supabase.rpc('set_registration', { p_contest: id, p_open: !!open, p_ends: ends ? new Date(ends).toISOString() : null })); return refresh() }
  const c = db.contests.find((x) => x.id === id); c.regOpen = !!open; c.regEnds = ends; save()
}
/** Candidature déposée par un candidat, sans compte. */
export async function submitApplication(contestId, f) {
  const name = (f.name || '').trim()
  if (name.length < 2) throw new Error('Entre ton nom.')
  const phone = (f.phone || '').replace(/\D/g, '').replace(/^237/, '')
  if (!/^6\d{8}$/.test(phone)) throw new Error('Entre un numéro camerounais valide (9 chiffres).')
  const c = db.contests.find((x) => x.id === contestId)
  if (!c || !registrationOpen(c)) throw new Error('Les inscriptions sont fermées.')
  let photo = ''
  if (f.photo) {
    const blob = await resizeImage(f.photo)
    if (!REMOTE) photo = await fileToDataUrl(blob)
    else {
      photo = `contest-app-${crypto.randomUUID()}.jpg`
      const up = await supabase.storage.from('covers').upload(photo, blob, { contentType: 'image/jpeg' })
      if (up.error) throw new Error('Photo non envoyée : ' + frError(up.error.message))
    }
  }
  if (REMOTE) { must(await supabase.rpc('submit_application', { p_contest: contestId, p_name: name, p_bio: f.bio || '', p_phone: phone, p_email: f.email || '', p_photo: photo })); return }
  if (db.applications.some((a) => a.contestId === contestId && a.phone === phone && a.status === 'pending')) throw new Error('Tu as déjà une demande en attente pour ce concours.')
  db.applications.unshift({ id: uid('ap-'), contestId, name, bio: (f.bio || '').trim(), phone, email: (f.email || '').trim(), photoPath: photo, status: 'pending', at: Date.now() }); save()
}
export async function reviewApplication(user, id, accept) {
  const a = db.applications.find((x) => x.id === id); if (!a) return
  const c = ownContest(user, a.contestId)
  if (accept && !candidatesEditable(db, c) && user.role !== 'admin') throw new Error('Les inscriptions sont terminées : on ne peut plus ajouter de candidat.')
  if (REMOTE) { must(await supabase.rpc('review_application', { p_app: id, p_accept: !!accept })); return refresh() }
  a.status = accept ? 'accepted' : 'rejected'
  if (accept) db.candidates.push({ id: uid('cd-'), contestId: a.contestId, name: a.name, bio: a.bio, photoPath: a.photoPath, position: contestCandidatesAll(db, a.contestId).length, bib: nextBib(db, a.contestId) })
  save()
}


/* ---------- Billetterie ---------- */
export const MIN_TICKET_PRICE = 500
/** Un billet coûte 0 (gratuit) ou au moins 500 FCFA. */
export const validTicketPrice = (v) => String(v ?? '').trim() !== '' && (Number(v) === 0 || Number(v) >= MIN_TICKET_PRICE)
/** Billets gratuits : 2 par personne et par type, pour éviter qu'une seule personne vide la salle. */
export const MAX_FREE_PER_PERSON = 2
export const MAX_TICKETS_PER_ORDER = 10
export const ticketsOn = (d) => d.settings.ticketsEnabled !== false
export const EVENT_STATUS = { draft: 'Brouillon', pending: 'En attente de validation', live: 'Billets en vente', closed: 'Terminé', rejected: 'Refusé' }
const mapEvent = (r) => ({ id: r.id, ownerId: r.owner_id, title: r.title, description: r.description || '', venue: r.venue || '', city: r.city || '', coverPath: r.cover_path || '', start: ms(r.starts_at), end: ms(r.ends_at), status: r.status, rejectReason: r.reject_reason || '', createdAt: ms(r.created_at) })
export const eventState = (e, at = Date.now()) => (e.status === 'live' && at >= e.end ? 'closed' : e.status)
export const publicEvents = (d) => (d.events || []).filter((e) => e.status === 'live' || e.status === 'closed').sort((a, b) => (eventState(a) === 'closed') - (eventState(b) === 'closed') || a.start - b.start)
export const myEvents = (d, user) => (user ? (d.events || []).filter((e) => e.ownerId === user.id) : [])
export const eventTypes = (d, id) => (d.ticketTypes || []).filter((t) => t.eventId === id).sort((a, b) => a.position - b.position || a.price - b.price)
/** Billets vendus (ou en cours de paiement) pour un type. */
export const typeSold = (d, typeId) => (REMOTE ? d.sold?.[typeId] || 0 : (d.tickets || []).filter((t) => t.typeId === typeId && (t.status === 'valid' || t.status === 'used')).length)
export const typeLeft = (d, t) => Math.max(0, t.quantity - typeSold(d, t.id))
export const ticketsOpen = (e, at = Date.now()) => e.status === 'live' && at < e.end
export const eventCommission = (d, id) => d.eventPrivate?.[id]?.commissionPct ?? d.settings.ticketCommissionPct
export const myTickets = (d, user) => (user ? (d.tickets || []).filter((t) => t.buyerId === user.id && (t.status === 'valid' || t.status === 'used')).sort((a, b) => b.at - a.at) : [])
export const eventTickets = (d, id) => (d.tickets || []).filter((t) => t.eventId === id && (t.status === 'valid' || t.status === 'used'))
export function eventMoney(d, id) {
  const v = eventTickets(d, id)
  const gross = v.reduce((t, x) => t + (x.simulated ? 0 : x.price), 0)
  const net = Math.round(v.reduce((t, x) => t + (x.simulated ? 0 : x.price) * (1 - x.commissionPct / 100), 0))
  const paid = (d.eventPayouts || []).filter((x) => x.eventId === id).reduce((t, x) => t + x.amount, 0)
  return { sold: v.length, entered: v.filter((x) => x.status === 'used').length, gross, net, commission: gross - net, paid, due: Math.max(0, net - paid) }
}
async function uploadEventImage(file, id) {
  const blob = await resizeImage(file)
  if (!REMOTE) return fileToDataUrl(blob)
  const path = `event-${id}-${Date.now()}.jpg`
  const up = await supabase.storage.from('covers').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (up.error) throw new Error('Image non envoyée : ' + frError(up.error.message))
  return path
}
function checkEventForm(f) {
  const title = (f.title || '').trim()
  if (title.length < 3) throw new Error('Donne un titre à l’événement (3 caractères minimum).')
  const start = new Date(f.startsAt).getTime(), end = new Date(f.endsAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Indique le début et la fin de l’événement.')
  if (end <= start) throw new Error('La fin doit être après le début.')
  if (!(f.venue || '').trim()) throw new Error('Indique le lieu de l’événement.')
  return { title, start, end }
}
const ownEvent = (user, id) => {
  const e = db.events.find((x) => x.id === id)
  if (!e || !user || (e.ownerId !== user.id && user.role !== 'admin')) throw new Error('Événement introuvable.')
  return e
}
export async function createEvent(user, f) {
  if (!user) throw new Error('Connecte-toi pour créer un événement.')
  if (!ticketsOn(db)) throw new Error('La billetterie n’est pas ouverte pour le moment.')
  const { title, start, end } = checkEventForm(f)
  const id = REMOTE ? crypto.randomUUID() : uid('ev-')
  const cover = f.cover ? await uploadEventImage(f.cover, id) : ''
  const row = { id, owner_id: user.id, title, description: (f.description || '').trim(), venue: f.venue.trim(), city: (f.city || '').trim(), cover_path: cover || null, starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), status: 'draft' }
  const priv = { event_id: id, payout_method: f.payoutMethod || 'momo', payout_number: (f.payoutNumber || '').trim() }
  if (REMOTE) { must(await supabase.from('events').insert(row).select()); must(await supabase.from('event_private').insert(priv).select()); await refresh(); return id }
  db.events.unshift(mapEvent({ ...row, created_at: new Date().toISOString(), reject_reason: '' }))
  db.eventPrivate[id] = { payoutMethod: priv.payout_method, payoutNumber: priv.payout_number, commissionPct: null }
  save(); return id
}
export async function updateEvent(user, id, f) {
  const e = ownEvent(user, id)
  if (!['draft', 'rejected', 'pending'].includes(e.status) && user.role !== 'admin') throw new Error('Un événement publié ne peut plus être modifié : écris à l’équipe VibeStore.')
  const { title, start, end } = checkEventForm(f)
  const row = { title, description: (f.description || '').trim(), venue: f.venue.trim(), city: (f.city || '').trim(), starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() }
  if (f.cover) row.cover_path = await uploadEventImage(f.cover, id)
  const priv = { payout_method: f.payoutMethod || 'momo', payout_number: (f.payoutNumber || '').trim() }
  if (REMOTE) {
    must(await supabase.from('events').update(row).eq('id', id).select())
    must(await supabase.from('event_private').upsert({ event_id: id, ...priv }).select())
    return refresh()
  }
  Object.assign(e, { title, description: row.description, venue: row.venue, city: row.city, start, end }, row.cover_path ? { coverPath: row.cover_path } : {})
  db.eventPrivate[id] = { ...(db.eventPrivate[id] || { commissionPct: null }), payoutMethod: priv.payout_method, payoutNumber: priv.payout_number }
  save()
}
async function setEventStatus(id, status, extra = {}) {
  if (REMOTE) { must(await supabase.from('events').update({ status, ...extra }).eq('id', id).select()); return refresh() }
  const e = db.events.find((x) => x.id === id); if (!e) return
  e.status = status; if ('reject_reason' in extra) e.rejectReason = extra.reject_reason
  save()
}
export async function submitEvent(user, id) {
  const e = ownEvent(user, id)
  if (!eventTypes(db, id).length) throw new Error('Ajoute au moins un type de billet avant de publier l’événement.')
  if (e.end <= Date.now()) throw new Error('La fin de l’événement est déjà passée : modifie la date.')
  return setEventStatus(id, 'live', { reject_reason: '' })
}
export async function withdrawEvent(user, id) { ownEvent(user, id); return setEventStatus(id, 'draft') }
export async function deleteEvent(user, id) {
  const e = ownEvent(user, id)
  if (user.role !== 'admin' && !['draft', 'rejected'].includes(e.status)) throw new Error('Un événement publié ne peut pas être supprimé.')
  if (REMOTE) { must(await supabase.from('events').delete().eq('id', id).select()); return refresh() }
  db.events = db.events.filter((x) => x.id !== id); db.ticketTypes = db.ticketTypes.filter((x) => x.eventId !== id)
  db.tickets = db.tickets.filter((x) => x.eventId !== id); db.eventPayouts = db.eventPayouts.filter((x) => x.eventId !== id); delete db.eventPrivate[id]
  save()
}
export const eventEditable = (e, user) => e.status === 'draft' || e.status === 'rejected' || (user && user.role === 'admin')
export async function saveTicketType(user, eventId, f) {
  const e = ownEvent(user, eventId)
  if (!eventEditable(e, user)) throw new Error('L’événement est publié : les billets ne peuvent plus changer.')
  const name = (f.name || '').trim()
  if (name.length < 2) throw new Error('Donne un nom au billet (ex. Standard, VIP).')
  const price = Math.round(Number(f.price)), quantity = Math.round(Number(f.quantity))
  if (!validTicketPrice(f.price)) throw new Error(`Le prix d’un billet est de ${MIN_TICKET_PRICE} FCFA minimum, ou 0 pour un billet gratuit.`)
  if (!(quantity >= 1 && quantity <= 100000)) throw new Error('Indique le nombre de billets disponibles.')
  const id = f.id || (REMOTE ? crypto.randomUUID() : uid('tt-'))
  if (REMOTE) {
    if (f.id) must(await supabase.from('ticket_types').update({ name, price, quantity }).eq('id', id).select())
    else must(await supabase.from('ticket_types').insert({ id, event_id: eventId, name, price, quantity, position: eventTypes(db, eventId).length }).select())
    return refresh()
  }
  const ex = db.ticketTypes.find((x) => x.id === id)
  if (ex) Object.assign(ex, { name, price, quantity }); else db.ticketTypes.push({ id, eventId, name, price, quantity, position: eventTypes(db, eventId).length })
  save()
}
export async function deleteTicketType(user, id) {
  const t = db.ticketTypes.find((x) => x.id === id); if (!t) return
  const e = ownEvent(user, t.eventId)
  if (!eventEditable(e, user)) throw new Error('Les billets ne peuvent plus changer.')
  if (REMOTE) { must(await supabase.from('ticket_types').delete().eq('id', id).select()); return refresh() }
  db.ticketTypes = db.ticketTypes.filter((x) => x.id !== id); save()
}
/* Équipe VibeStore */
export async function approveEvent(admin, id) { requireAdmin(admin); return setEventStatus(id, 'live', { reject_reason: '' }) }
export async function rejectEvent(admin, id, reason) {
  requireAdmin(admin)
  const r = (reason || '').trim()
  if (r.length < 3) throw new Error('Explique en une phrase pourquoi l’événement est refusé.')
  return setEventStatus(id, 'rejected', { reject_reason: r })
}
/** L'organisateur termine lui-même son événement : plus aucune vente, les billets déjà vendus restent valables à l'entrée. */
export async function finishEvent(user, id) {
  const e = ownEvent(user, id)
  if (e.status !== 'live') throw new Error('Seul un événement publié peut être terminé.')
  if (REMOTE) { must(await supabase.rpc('finish_event', { p_event: id })); return refresh() }
  e.status = 'closed'; save()
}
export async function closeEvent(admin, id) { requireAdmin(admin); return setEventStatus(id, 'closed') }
export async function setEventCommission(admin, id, pct) {
  requireAdmin(admin)
  const v = pct === '' || pct == null ? null : Number(pct)
  if (v != null && !(v >= 0 && v <= 60)) throw new Error('Commission : de 0 à 60 %.')
  if (REMOTE) { must(await supabase.from('event_private').update({ commission_pct: v }).eq('event_id', id).select()); return refresh() }
  db.eventPrivate[id] = { ...(db.eventPrivate[id] || {}), commissionPct: v }; save()
}
export async function recordEventPayout(admin, id, { amount, method, note }) {
  requireAdmin(admin)
  const a = Math.round(Number(amount))
  if (!(a > 0)) throw new Error('Indique le montant versé.')
  const m = eventMoney(db, id)
  if (a > m.due) throw new Error(`Le reste dû à l’organisateur est de ${fcfa(m.due)} : tu ne peux pas verser plus.`)
  if (REMOTE) { must(await supabase.from('event_payouts').insert({ event_id: id, amount: a, method: method || 'momo', note: (note || '').trim() }).select()); return refresh() }
  db.eventPayouts.unshift({ id: uid('ey-'), eventId: id, amount: a, method: method || 'momo', note: (note || '').trim(), at: Date.now() }); save()
}
/* Achat */
function ticketChecks(user, typeId, qty) {
  if (!user) throw new Error('Connecte-toi pour acheter un billet.')
  const n = Math.round(Number(qty))
  if (!(n >= 1 && n <= MAX_TICKETS_PER_ORDER)) throw new Error(`Choisis entre 1 et ${MAX_TICKETS_PER_ORDER} billets.`)
  const t = db.ticketTypes.find((x) => x.id === typeId)
  const e = t && db.events.find((x) => x.id === t.eventId)
  if (!e) throw new Error('Billet introuvable.')
  if (!ticketsOn(db)) throw new Error('La billetterie n’est pas ouverte pour le moment.')
  if (!ticketsOpen(e)) throw new Error('La vente de billets n’est pas ouverte pour cet événement.')
  const left = typeLeft(db, t)
  if (left <= 0) throw new Error('Ce billet est épuisé.')
  if (n > left) throw new Error(`Il ne reste que ${left} billet(s) de ce type.`)
  return { n, t, e }
}
export const livePaymentsTickets = livePayments
/** Billets gratuits déjà pris par une personne pour un type de billet. */
export const freeTaken = (d, user, typeId) => (user ? (d.tickets || []).filter((x) => x.typeId === typeId && x.buyerId === user.id && x.status !== 'failed').length : 0)
/** Réserver des billets gratuits (aucun paiement). */
export async function claimFreeTickets(user, typeId, qty) {
  const { n, t, e } = ticketChecks(user, typeId, qty)
  if (t.price !== 0) throw new Error('Ce billet n’est pas gratuit.')
  if (freeTaken(db, user, typeId) + n > MAX_FREE_PER_PERSON) throw new Error(`Les billets gratuits sont limités à ${MAX_FREE_PER_PERSON} par personne.`)
  if (REMOTE) { must(await supabase.rpc('claim_free_tickets', { p_type: typeId, p_qty: n })); return refresh() }
  for (let i = 0; i < n; i++) db.tickets.unshift({ id: uid('tk-'), eventId: e.id, typeId, buyerId: user.id, code: (uid('') + uid('')).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), price: 0, commissionPct: 0, method: 'gratuit', status: 'valid', usedAt: 0, at: Date.now() })
  save()
}
/** Achat simulé (démonstration). */
export async function buyTickets(user, typeId, qty, method) {
  const { n, t, e } = ticketChecks(user, typeId, qty)
  if (REMOTE) { must(await supabase.rpc('simulate_ticket_order', { p_type: typeId, p_qty: n, p_method: method || 'demo' })); return refresh() }
  for (let i = 0; i < n; i++) db.tickets.unshift({ id: uid('tk-'), eventId: e.id, typeId, buyerId: user.id, code: (uid('') + uid('')).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), price: t.price, commissionPct: eventCommission(db, e.id), method: method || 'demo', status: 'valid', usedAt: 0, at: Date.now() })
  save()
}
/** Achat avec paiement Mobile Money réel. */
export async function payTickets(user, typeId, qty, methodId, phone, onStatus = () => {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi pour acheter un billet.')
  const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
  let r
  try { r = await fetch('/api/ticket-pay', { method: 'POST', headers: H, body: JSON.stringify({ type: typeId, qty, method: methodId, phone }) }) } catch { throw new Error('Connexion impossible. Vérifie ton réseau.') }
  const raw = await r.text().catch(() => '')
  let j = {}
  try { j = JSON.parse(raw) } catch {}
  if (!r.ok) throw new Error(j.error || `Le paiement n’a pas pu démarrer (erreur ${r.status}).`)
  onStatus('pending', j.total)
  let status = j.status
  for (let i = 0; i < 60 && status === 'pending'; i++) {
    await new Promise((res) => setTimeout(res, 3000))
    try { const s = await fetch(`/api/pay-status?ref=${encodeURIComponent(j.ref)}`, { headers: H }); if (s.ok) status = (await s.json()).status } catch { /* on réessaie */ }
  }
  if (status === 'paid') { await refresh(); return true }
  if (status === 'failed') throw new Error('Paiement refusé ou annulé. Aucun montant n’a été débité.')
  throw new Error('Pas de validation reçue. Si ton compte a été débité, écris-nous : tes billets seront vérifiés.')
}
/** Contrôle à l'entrée : renvoie { result: 'ok' | 'used' | 'invalid' | 'other_event', type, usedAt }. */
export async function checkinTicket(user, eventId, code) {
  ownEvent(user, eventId)
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (c.length < 6) return { result: 'invalid' }
  if (REMOTE) {
    const r = must(await supabase.rpc('checkin_ticket', { p_event: eventId, p_code: c }))
    await refresh()
    return { result: r.result, type: r.type, usedAt: r.used_at ? ms(r.used_at) : 0 }
  }
  const t = db.tickets.find((x) => x.code === c && (x.status === 'valid' || x.status === 'used'))
  if (!t) return { result: 'invalid' }
  if (t.eventId !== eventId) return { result: 'other_event' }
  const type = (db.ticketTypes.find((x) => x.id === t.typeId) || {}).name
  if (t.status === 'used') return { result: 'used', type, usedAt: t.usedAt }
  t.status = 'used'; t.usedAt = Date.now(); save()
  return { result: 'ok', type }
}


/* ---------- Portefeuille et retraits ---------- */
export const WITHDRAW_STATUS = { pending: 'En cours de traitement', paid: 'Envoyé', rejected: 'Refusé', cancelled: 'Annulé' }
/** Calcul du portefeuille (même règle que le serveur : parts nettes débloquées après le délai, moins les retraits). */
export function walletOf(d, user) {
  if (!user) return null
  if (REMOTE) return d.wallet ? { earned: d.wallet.earned, unlocked: d.wallet.unlocked, paid: d.wallet.paid, pending: d.wallet.pending, available: d.wallet.available, nextUnlock: d.wallet.next_unlock ? ms(d.wallet.next_unlock) : 0 } : { earned: 0, unlocked: 0, paid: 0, pending: 0, available: 0, nextUnlock: 0 }
  let earned = 0, manual = 0, nextUnlock = 0
  const add = (net) => { earned += net }
  for (const e of (d.events || []).filter((x) => x.ownerId === user.id && (x.status === 'live' || x.status === 'closed'))) {
    add(eventMoney(d, e.id).net, e.end)
    manual += (d.eventPayouts || []).filter((p) => p.eventId === e.id).reduce((t, p) => t + p.amount, 0)
  }
  for (const c of (d.contests || []).filter((x) => x.ownerId === user.id && (x.status === 'live' || x.status === 'closed'))) {
    add(contestMoney(d, c.id).net, c.end)
    manual += (d.contestPayouts || []).filter((p) => p.contestId === c.id).reduce((t, p) => t + p.amount, 0)
  }
  const mine = (d.withdrawals || []).filter((w) => w.ownerId === user.id)
  const paid = mine.filter((w) => w.status === 'paid').reduce((t, w) => t + w.amount, 0) + manual
  const pending = mine.filter((w) => w.status === 'pending').reduce((t, w) => t + w.amount, 0)
  return { earned, unlocked: earned, paid, pending, available: Math.max(0, earned - paid - pending), nextUnlock }
}
export const myWithdrawals = (d, user) => (user ? (d.withdrawals || []).filter((w) => w.ownerId === user.id) : [])
export async function requestWithdrawal(user, amount, method, number) {
  const a = Math.round(Number(amount))
  const w = walletOf(db, user)
  const min = db.settings.minWithdrawal || 500
  if (!(a >= min)) throw new Error(`Le retrait minimum est de ${min} FCFA.`)
  if (a > w.available) throw new Error(`Ton solde disponible est de ${fcfa(w.available)}.`)
  const num = String(number || '').replace(/[\s+]/g, '').replace(/^237/, '')
  if ((method === 'momo' || method === 'om') && !/^6\d{8}$/.test(num)) throw new Error('Numéro Mobile Money invalide (9 chiffres, par exemple 670000000).')
  if (num.length < 4) throw new Error('Indique le numéro ou le compte de réception.')
  if (myWithdrawals(db, user).filter((x) => x.status === 'pending').length >= 3) throw new Error('Tu as déjà 3 retraits en attente de traitement.')
  if (REMOTE) { must(await supabase.rpc('request_withdrawal', { p_amount: a, p_method: method, p_number: number })); return refresh() }
  db.withdrawals.unshift({ id: uid('wd-'), ownerId: user.id, amount: a, method, number: num, status: 'pending', note: '', at: Date.now(), doneAt: 0 }); save()
}
export async function cancelWithdrawal(user, id) {
  if (REMOTE) { must(await supabase.rpc('cancel_withdrawal', { p_id: id })); return refresh() }
  const w = db.withdrawals.find((x) => x.id === id && x.ownerId === user.id && x.status === 'pending')
  if (!w) throw new Error('Ce retrait ne peut plus être annulé.')
  w.status = 'cancelled'; w.doneAt = Date.now(); save()
}
export async function processWithdrawal(admin, id, paid, note) {
  requireAdmin(admin)
  if (!paid && String(note || '').trim().length < 3) throw new Error('Explique en une phrase pourquoi le retrait est refusé.')
  if (REMOTE) { must(await supabase.rpc('process_withdrawal', { p_id: id, p_paid: !!paid, p_note: note || '' })); return refresh() }
  const w = db.withdrawals.find((x) => x.id === id && x.status === 'pending')
  if (!w) throw new Error('Ce retrait est déjà traité.')
  w.status = paid ? 'paid' : 'rejected'; w.note = String(note || '').trim(); w.doneAt = Date.now(); save()
}
