import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { ThemeSwitch } from '../components/Layout'
import { useUser, signOut, signIn, signUp, trialDaysLeft, useRecovery, sendPasswordReset, setNewPassword } from '../lib/store'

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

export default function Account() {
  usePageMeta({ title: 'Connexion et inscription', description: 'Crée ton compte VibeStore gratuit pour écouter 30 secondes de chaque titre et acheter la musique que tu aimes.', noindex: true })
  const guard = useGuard()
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
    try { await sendPasswordReset(f.email); setInfo('Si un compte existe avec cet email, un lien pour choisir un nouveau mot de passe vient d’être envoyé.') } catch (x) { setErr(x.message) }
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
          <label className="field"><span>Nouveau mot de passe</span><input id="newpw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
          {err && <p className="err" role="alert">{err}</p>}
          {info && <p className="ok" role="status">{info}</p>}
          <button className="btn buy wide" type="submit">Enregistrer</button>
        </form>
      </>
    )
  }

  if (user) {
    return (
      <>
        <h1 className="h1">Mon compte</h1>
        <div className="panel">
          <p><b>{user.name}</b><br /><span className="muted">{user.email}</span></p>
          <p>Statut : {user.role === 'admin' ? 'Administrateur' : user.role === 'artist' ? 'Artiste (compte créé par VibeStore)' : 'Auditeur'}</p>
          <p>Essai gratuit des aperçus de 30 s : <b>{trialDaysLeft(user)} jour(s) restant(s)</b></p>
          <div className="row wrap">
            <button className="btn buy" type="button" onClick={() => nav('/explorer')}>Écouter de la musique</button>
            <Link className="btn ghost" to="/bibliotheque">Ma musique</Link>
            <Link className="btn ghost" to="/organisateur">Mes concours</Link>
            {user.role === 'artist' && <Link className="btn ghost" to="/studio">Mon studio</Link>}
            {user.role === 'admin' && <Link className="btn ghost" to="/admin">Administration</Link>}
          </div>
        </div>
        <div className="panel">
          <h2>Paramètres du compte</h2>
          <h3>Apparence</h3>
          <p className="muted small">Auto suit le réglage de ton téléphone (clair le jour, sombre la nuit selon ses réglages).</p>
          <ThemeSwitch />
        </div>
        <button className="btn ghost" type="button" onClick={() => { signOut(); nav('/') }}>Se déconnecter</button>
      </>
    )
  }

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
      const u = mode === 'in' ? await signIn(email, f.password) : await signUp({ ...f, email, name: f.name.trim() })
      if (u && u.pendingConfirmation) { setInfo(`Un email de confirmation a été envoyé à ${u.email}. Clique sur le lien, puis connecte-toi.`); setMode('in'); return }
      nav(u.role === 'admin' ? '/admin' : u.role === 'artist' ? '/studio' : '/decouvrir')
    } catch (x) { setErr(x.message) }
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
          <button className="btn buy wide" type="submit">Envoyer le lien</button>
          <button className="linkbtn" type="button" onClick={() => { setMode('in'); setErr(''); setInfo('') }}>Retour à la connexion</button>
        </form>
      ) : (
      <form className="panel form" onSubmit={submit} noValidate>
        <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" onChange={(e) => { guard.hp.current = e.target.value }} />
        {mode === 'up' && <label className="field"><span>Nom</span><input id="name" value={f.name} onChange={set('name')} autoComplete="name" /></label>}
        {mode === 'up' && <label className="field"><span>Ville <small className="muted">(facultatif)</small></span><input id="city" value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>}
        <label className="field"><span>Email</span><input id="email" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <label className="field"><span>Mot de passe</span><input id="password" type="password" value={f.password} onChange={set('password')} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'up' ? 8 : undefined} />{mode === 'up' && <small className="muted">8 caractères minimum</small>}</label>
        {mode === 'up' && <label className="check"><input id="agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>J’accepte les <Link to="/conditions">conditions d’utilisation</Link> et la <Link to="/confidentialite">politique de confidentialité</Link>.</span></label>}
        {err && <p className="err" role="alert">{err}</p>}
        {info && <p className="ok" role="status">{info}</p>}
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
