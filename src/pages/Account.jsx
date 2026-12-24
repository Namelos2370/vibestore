import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { PasswordInput } from '../components/ui'
import { openCookieSettings } from '../components/CookieBanner'
import { SITE } from '../lib/site'
import Captcha from '../components/Captcha'
import { ThemeSwitch } from '../components/Layout'
import { useDb, useUser, signOut, updateMyProfile, changeMyPassword, myActivity, walletOf, enablePush, pushSupport, fcfa, signIn, signUp, trialDaysLeft, useRecovery, sendPasswordReset, setNewPassword, deleteMyAccount, myTickets, setMyPromo } from '../lib/store'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// Anti-spam : champ piège, délai minimum de remplissage, limite de tentatives
function useGuard() {
  const t0 = useRef(Date.now())
  const tries = useRef([])
  const hp = useRef('')
  return {
    hp,
    check() {
      const now = Date.now()
      tries.current = tries.current.filter((x) => now - x < 60000)
      if (hp.current) return 'Envoi refusé.'
      if (now - t0.current < 1500) return 'Un instant, puis réessaie.'
      if (tries.current.length >= 5) return 'Trop de tentatives. Réessaie dans une minute.'
      tries.current.push(now)
      return ''
    },
  }
}


const MENU = [
  ['info', 'Mes informations', 'Nom, ville, e-mail'],
  ['secu', 'Sécurité', 'Mot de passe'],
  ['look', 'Apparence', 'Clair, sombre ou automatique'],
  ['notif', 'Notifications', 'Alertes sur cet appareil'],
  ['help', 'Confidentialité et aide', 'Cookies, conditions, suppression du compte'],
]
const TITLES = Object.fromEntries(MENU.map((m) => [m[0], m[1]]))
const ROLE = { admin: 'Administrateur', artist: 'Artiste', listener: 'Auditeur' }

function Section({ title, children }) { return <section className="panel acct"><h2>{title}</h2>{children}</section> }

function DeleteAccount({ user, db, mail, nav }) {
  const [open, setOpen] = useState(false)
  const [txt, setTxt] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (user.role === 'admin') return null
  if (user.role === 'artist') return (
    <section className="panel acct">
      <h2>Supprimer mon compte</h2>
      <p className="muted small">Ton compte artiste est lié à un contrat et à des titres en vente. <a href={mail('Fermeture de mon compte artiste VibeStore')}>Écris à l’équipe</a> pour le fermer.</p>
    </section>
  )
  const upcoming = myTickets(db, user).filter((t) => t.status === 'valid' && (db.events.find((e) => e.id === t.eventId)?.end || 0) > Date.now()).length
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await deleteMyAccount(user, txt); nav('/') } catch (x) { setErr(x.message); setBusy(false) }
  }
  return (
    <section className="panel acct">
      <h2>Supprimer mon compte</h2>
      {!open ? <button className="btn ghost small danger" type="button" onClick={() => setOpen(true)}>Supprimer mon compte</button> : (
        <form onSubmit={go}>
          <p><b>C’est définitif.</b> Tu perds l’accès à ta musique achetée et à tes billets, sans remboursement.</p>
          {upcoming > 0 && <p className="err">Tu as {upcoming} billet{upcoming > 1 ? 's' : ''} pour un événement à venir. Tu ne pourras plus {upcoming > 1 ? 'les' : 'le'} présenter à l’entrée.</p>}
          <p className="muted small">Ton nom, ton e-mail, ta ville, tes coups de cœur et tes commentaires sont effacés. Les justificatifs de paiement sont conservés sans ton nom, comme la loi le demande.</p>
          <label className="field"><span>Écris ton adresse e-mail pour confirmer</span><input id="delmail" type="email" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={user.email} autoComplete="off" autoCapitalize="none" /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row wrap">
            <button className="btn ghost danger" type="submit" disabled={busy || txt.trim().toLowerCase() !== (user.email || '').toLowerCase()}>{busy ? 'Suppression…' : 'Supprimer définitivement'}</button>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => { setOpen(false); setTxt(''); setErr('') }}>Garder mon compte</button>
          </div>
        </form>
      )}
    </section>
  )
}

function MyAccount({ user, nav }) {
  const db = useDb()
  const act = myActivity(db, user)
  const isOwner = !!user && ((db.contests || []).some((c) => c.ownerId === user.id) || (db.events || []).some((e) => e.ownerId === user.id))
  const wallet = isOwner ? walletOf(db, user) : null
  const [name, setName] = useState(user.name || '')
  const [city, setCity] = useState(user.city || '')
  const [pw, setPw] = useState('')
  const [sp, setSp] = useSearchParams()
  const view = TITLES[sp.get('v')] ? sp.get('v') : 'home'
  const setView = (k) => setSp(k === 'home' ? {} : { v: k })
  const [msg, setMsg] = useState({})
  const [push, setPush] = useState(pushSupport())
  const say = (k, ok, text) => setMsg((m) => ({ ...m, [k]: { ok, text } }))
  const Msg = ({ k }) => (msg[k] ? <p className={msg[k].ok ? 'ok' : 'err'} role={msg[k].ok ? 'status' : 'alert'}>{msg[k].text}</p> : null)
  async function saveProfile(e) { e.preventDefault(); try { await updateMyProfile(user, { name, city }); say('p', true, 'Profil enregistré.') } catch (x) { say('p', false, x.message) } }
  async function savePw(e) { e.preventDefault(); try { await changeMyPassword(pw); setPw(''); say('w', true, 'Mot de passe modifié.') } catch (x) { say('w', false, x.message) } }
  async function notif() { try { await enablePush(); setPush('granted'); say('n', true, 'Notifications activées sur cet appareil.') } catch (x) { say('n', false, x.message) } }
  async function promo(ok) { try { await setMyPromo(user, ok); say('m', true, ok ? 'Tu recevras nos offres par e-mail.' : 'Tu ne recevras plus d’offres par e-mail.') } catch (x) { say('m', false, x.message) } }
  const mail = (subject) => `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Compte : ${user.email}\n\n`)}`
  return (
    <>
      <h1 className="h1">{view === 'home' ? 'Mon compte' : TITLES[view]}</h1>
      {view !== 'home' && <button className="btn ghost small backbtn" type="button" onClick={() => setView('home')}>← Mon compte</button>}

      {view === 'home' && (
        <>
          <section className="panel acct profilehead">
            <span className="avatar" aria-hidden="true">{(user.name || '?').trim().charAt(0).toUpperCase()}</span>
            <div><b>{user.name}</b><br /><span className="muted">{user.email}</span><br /><span className="cstate live">{ROLE[user.role] || 'Auditeur'}</span></div>
          </section>
          {user.role === 'listener' && <p className="muted small">Essai gratuit des aperçus de 30 s : <b>{trialDaysLeft(user)} jour(s) restant(s)</b></p>}

          <div className="stats">
            <div className="stat"><span>Achats</span><b>{act.buys}</b></div>
            <div className="stat"><span>Dépensé</span><b>{fcfa(act.spent)}</b></div>
            <div className="stat"><span>Favoris</span><b>{act.liked}</b></div>
            <div className="stat"><span>Votes donnés</span><b>{act.votes}</b></div>
            {act.contests > 0 && <div className="stat"><span>Concours</span><b>{act.contests}</b></div>}
          </div>

          {isOwner && (
            <section className="panel acct walletbox">
              <div className="row between wrap">
                <div><span className="muted small">Mon portefeuille</span><br /><b className="walletnum">{fcfa(wallet.available)}</b><span className="muted small"> disponibles</span></div>
                <Link className="btn buy" to="/portefeuille">Retirer mes fonds</Link>
              </div>
              {(wallet.pending > 0 || wallet.paid > 0) && <p className="muted small">{wallet.pending > 0 ? `${fcfa(wallet.pending)} en cours de retrait` : ''}{wallet.pending > 0 && wallet.paid > 0 ? ' · ' : ''}{wallet.paid > 0 ? `${fcfa(wallet.paid)} déjà retirés` : ''}</p>}
            </section>
          )}

          <div className="row wrap" style={{ margin: '14px 0' }}>
            <Link className="btn buy" to="/explorer">Écouter de la musique</Link>
            <Link className="btn ghost" to="/bibliotheque">Ma musique</Link>
            <Link className="btn ghost" to="/organisateur">{act.contests > 0 ? 'Mes concours' : 'Organiser un concours'}</Link>
            {user.role === 'artist' && <Link className="btn ghost" to="/studio">Mon studio</Link>}
            {user.role === 'admin' && <Link className="btn ghost" to="/admin">Administration</Link>}
          </div>

        </>
      )}

      {view === 'info' && (
        <section className="panel acct">
          <form onSubmit={saveProfile}>
            <label className="field"><span>Nom</span><input id="pname" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
            <label className="field"><span>Ville</span><input id="pcity" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" placeholder="Ex. Yaoundé" /></label>
            <label className="field"><span>Adresse e-mail</span><input value={user.email} readOnly aria-readonly="true" /></label>
            <Msg k="p" />
            <button className="btn buy" type="submit">Enregistrer</button>
          </form>
        </section>
      )}

      {view === 'secu' && (
        <section className="panel acct">
          <form onSubmit={savePw}>
            <label className="field"><span>Nouveau mot de passe (8 caractères minimum)</span><PasswordInput id="mypw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
            <Msg k="w" />
            <button className="btn ghost" type="submit" disabled={!pw}>Changer mon mot de passe</button>
          </form>
        </section>
      )}

      {view === 'look' && (
        <section className="panel acct">
          <p className="muted small">Auto suit le réglage de ton téléphone (clair le jour, sombre la nuit selon ses réglages).</p>
          <ThemeSwitch />
        </section>
      )}

      {view === 'notif' && (
        <section className="panel acct">
          {push === 'granted' ? <p className="ok">Activées sur cet appareil.</p> : push === 'denied' ? <p className="muted small">Bloquées : autorise-les dans les réglages de ton navigateur.</p> : <button className="btn ghost" type="button" onClick={notif}>Activer les notifications</button>}
          <Msg k="n" />
          <p className="muted small"><Link to="/notifications">Voir mes notifications</Link></p>
          <label className="row" style={{ gap: 10, alignItems: 'flex-start', marginTop: 16, flexWrap: 'nowrap' }}><input id="promo" type="checkbox" checked={!!user.promoOk} onChange={(e) => promo(e.target.checked)} style={{ marginTop: 4, flex: 'none' }} /><span>Recevoir les offres et conseils de VibeStore par e-mail</span></label>
          <Msg k="m" />
        </section>
      )}

      {view === 'help' && (
        <section className="panel acct">
          <div className="row wrap">
            <button className="btn ghost small" type="button" onClick={openCookieSettings}>Réglages des cookies</button>
            <Link className="btn ghost small" to="/confidentialite">Confidentialité</Link>
            <Link className="btn ghost small" to="/conditions">Conditions</Link>
            <a className="btn ghost small" href={mail('Aide VibeStore')}>Contacter l’équipe</a>
          </div>
        </section>
      )}
      {view === 'help' && <DeleteAccount user={user} db={db} mail={mail} nav={nav} />}

    </>
  )
}

export default function Account() {
  usePageMeta({ title: 'Connexion et inscription', description: 'Crée ton compte VibeStore gratuit pour écouter 30 secondes de chaque titre et acheter la musique que tu aimes.', noindex: true })
  const guard = useGuard()
  const captcha = useRef(null)
  const [agree, setAgree] = useState(false)
  const user = useUser()
  const recovery = useRecovery()
  const nav = useNavigate()
  const [pw, setPw] = useState('')
  const [mode, setMode] = useState('in')
  const [f, setF] = useState({ name: '', city: '', email: '', password: '' })
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function reset(e) {
    e.preventDefault(); setErr(''); setInfo('')
    const g = guard.check(); if (g) return setErr(g)
    if (!EMAIL.test(f.email.trim())) return setErr('Entre une adresse email valide.')
    try { await sendPasswordReset(f.email, captcha.current?.token()); setInfo('Si un compte existe avec cet email, un lien pour choisir un nouveau mot de passe vient d’être envoyé.') } catch (x) { setErr(x.message) } finally { captcha.current?.reset() }
  }
  async function saveNew(e) {
    e.preventDefault(); setErr(''); setInfo('')
    if (pw.length < 8) return setErr('Le mot de passe doit contenir au moins 8 caractères.')
    try { await setNewPassword(pw); setPw(''); setInfo('Mot de passe modifié.') } catch (x) { setErr(x.message) }
  }

  if (user && recovery) {
    return (
      <>
        <h1 className="h1">Nouveau mot de passe</h1>
        <form className="panel form" onSubmit={saveNew}>
          <label className="field"><span>Nouveau mot de passe</span><PasswordInput id="newpw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
          {err && <p className="err" role="alert">{err}</p>}
          {info && <p className="ok" role="status">{info}</p>}
          <button className="btn buy wide" type="submit">Enregistrer</button>
        </form>
      </>
    )
  }

  if (user) return <MyAccount user={user} nav={nav} />

  async function submit(e) {
    e.preventDefault()
    setErr(''); setInfo('')
    const g = guard.check(); if (g) return setErr(g)
    const email = f.email.trim()
    if (!EMAIL.test(email)) return setErr('Entre une adresse email valide.')
    if (mode === 'up') {
      if (f.name.trim().length < 2) return setErr('Entre ton nom (2 caractères minimum).')
      if (f.password.length < 8) return setErr('Le mot de passe doit contenir au moins 8 caractères.')
      if (!agree) return setErr('Accepte les conditions d’utilisation pour créer ton compte.')
    } else if (!f.password) return setErr('Entre ton mot de passe.')
    try {
      const tok = captcha.current?.token()
      const u = mode === 'in' ? await signIn(email, f.password, tok) : await signUp({ ...f, email, name: f.name.trim(), captcha: tok })
      if (u && u.pendingConfirmation) { setInfo(`Un email de confirmation a été envoyé à ${u.email}. Clique sur le lien, puis connecte-toi.`); setMode('in'); return }
      nav(u.role === 'admin' ? '/admin' : u.role === 'artist' ? '/studio' : '/')
    } catch (x) { setErr(x.message) } finally { captcha.current?.reset() }
  }

  return (
    <>
      <h1 className="h1">{mode === 'in' ? 'Connexion' : mode === 'forgot' ? 'Mot de passe oublié' : 'Créer un compte'}</h1>
      {mode === 'forgot' ? (
        <form className="panel form" onSubmit={reset} noValidate>
          <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" onChange={(e) => { guard.hp.current = e.target.value }} />
          <label className="field"><span>Email de ton compte</span><input id="email" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
          {err && <p className="err" role="alert">{err}</p>}
          {info && <p className="ok" role="status">{info}</p>}
          <Captcha ref={captcha} />
          <button className="btn buy wide" type="submit">Envoyer le lien</button>
          <button className="linkbtn" type="button" onClick={() => { setMode('in'); setErr(''); setInfo('') }}>Retour à la connexion</button>
        </form>
      ) : (
      <form className="panel form" onSubmit={submit} noValidate>
        <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" onChange={(e) => { guard.hp.current = e.target.value }} />
        {mode === 'up' && <label className="field"><span>Nom</span><input id="name" value={f.name} onChange={set('name')} autoComplete="name" /></label>}
        {mode === 'up' && <label className="field"><span>Ville <small className="muted">(facultatif)</small></span><input id="city" value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>}
        <label className="field"><span>Email</span><input id="email" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <label className="field"><span>Mot de passe</span><PasswordInput id="password" value={f.password} onChange={set('password')} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />{mode === 'up' && <small className="muted">8 caractères minimum</small>}</label>
        {mode === 'up' && <label className="check"><input id="agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>J’accepte les <Link to="/conditions">conditions d’utilisation</Link> et la <Link to="/confidentialite">politique de confidentialité</Link>.</span></label>}
        {err && <p className="err" role="alert">{err}</p>}
        {info && <p className="ok" role="status">{info}</p>}
        <Captcha ref={captcha} />
        <button className="btn buy wide" type="submit">{mode === 'in' ? 'Se connecter' : 'Créer mon compte'}</button>
        <button className="linkbtn" type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr('') }}>
          {mode === 'in' ? 'Pas encore de compte ? Inscris-toi' : 'J’ai déjà un compte'}
        </button>
        {mode === 'in' && <button className="linkbtn" type="button" onClick={() => { setMode('forgot'); setErr(''); setInfo('') }}>Mot de passe oublié ?</button>}
      </form>
      )}

      <div className="panel">
        <h2>Apparence</h2>
        <ThemeSwitch />
      </div>
      <p className="muted small">Équipe VibeStore : connecte-toi avec le compte administrateur pour ouvrir le tableau de bord.</p>
    </>
  )
}
