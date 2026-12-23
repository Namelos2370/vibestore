import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, contestsOn, contestCandidates, contestState, votingOpen, registrationOpen, submitApplication, contestResults, rankingVisible, castVotes, payVotes, livePayments, fcfa, VOTE_PACKS, candBib } from '../lib/store'
import { Empty } from '../components/ui'
import Mascot, { PageHead } from '../components/Mascot'
import { Pic, stateLabel, fmtDate } from '../components/contest'

/** Pluie de paillettes (CSS seulement) ; désactivée si l'appareil demande moins d'animations. */
function Confetti() {
  const bits = useRef(Array.from({ length: 44 }, (_, i) => ({ i, x: Math.round(Math.random() * 100), dx: Math.round(Math.random() * 160 - 80), r: Math.round(Math.random() * 720 - 360), d: +(Math.random() * 0.5).toFixed(2), t: +(1.4 + Math.random() * 1.2).toFixed(2), c: ['#8B5CF6', '#F59E0B', '#22D3EE', '#F43F5E', '#34D399', '#FACC15'][i % 6], w: 6 + (i % 3) * 3 }))).current
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b) => <i key={b.i} style={{ left: b.x + '%', background: b.c, width: b.w, height: b.w * 1.6, animationDelay: b.d + 's', animationDuration: b.t + 's', '--dx': b.dx + 'px', '--r': b.r + 'deg' }} />)}
    </div>
  )
}

function VotePanel({ c, cand, onClose }) {
  const db = useDb()
  const user = useUser()
  const methods = db.settings.paymentMethods.filter((m) => m.enabled)
  const [qty, setQty] = useState(5)
  const [method, setMethod] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [done, setDone] = useState(false)
  const chosen = method || methods[0]?.id || ''
  const needsPhone = chosen === 'momo' || chosen === 'om'
  const n = Math.max(0, Math.round(Number(qty)) || 0)
  const total = n * c.votePrice
  const others = contestCandidates(db, c.id).filter((o) => o.id !== cand.id).slice(0, 4)
  async function pay() {
    setErr('')
    if (!(n >= 1 && n <= 1000)) { setErr('Choisis entre 1 et 1000 votes.'); return }
    if (livePayments(db) && needsPhone && !/^(\+?237)?\s?6\d{8}$/.test(phone.replace(/\s/g, ''))) { setErr('Entre un numéro camerounais valide, par exemple 6 70 00 00 00.'); return }
    setBusy(true)
    try {
      if (livePayments(db)) { setInfo('Valide le paiement sur ton téléphone (message ou code USSD de l’opérateur)…'); await payVotes(user, cand.id, n, chosen, phone) }
      else { await new Promise((r) => setTimeout(r, 1000)); await castVotes(user, cand.id, n, chosen, phone) }
      setDone(true); setInfo('')
    } catch (e) { setErr(e.message); setInfo('') } finally { setBusy(false) }
  }
  return (
    <section className="panel votepanel" aria-label={`Voter pour ${cand.name}`}>
      <div className="vphead"><Pic path={cand.photoPath} name={cand.name} className="cpic" /><div><h2>Voter pour {cand.name}</h2><span className="muted small">Dossard N° {candBib(cand)} · {fcfa(c.votePrice)} le vote</span></div></div>
      {done ? (
        <div className="votedone">
          <Confetti />
          <div className="votefox"><Mascot variant="girl-cheer" mood="cheer" size={128} className="m-enter" /></div>
          <h2 className="vdtitle">Félicitations, merci d’avoir voté !</h2>
          <p className="ok" role="status">{n} vote{n > 1 ? 's' : ''} ajouté{n > 1 ? 's' : ''} pour {cand.name}.</p>
          <div className="vdbtns">
            <button className="btn buy wide vdpulse" type="button" onClick={() => { setDone(false); setQty(5) }}>Voter encore pour {cand.name}</button>
            <Link className="btn ghost wide" to={`/concours/${c.id}`} onClick={onClose}>Voter pour un autre candidat</Link>
          </div>
          {others.length > 0 && (
            <div className="vdothers" aria-label="Autres candidats">
              {others.map((o) => (
                <Link key={o.id} to={`/concours/${c.id}/candidat/${o.id}`} className="vdchip" onClick={onClose}><Pic path={o.photoPath} name={o.name} className="cpic" /><span>{o.name}</span></Link>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="packs" role="radiogroup" aria-label="Nombre de votes">
            {VOTE_PACKS.map((p) => <button key={p} type="button" role="radio" aria-checked={n === p} className={'chip' + (n === p ? ' on' : '')} onClick={() => setQty(p)}>{p} vote{p > 1 ? 's' : ''}</button>)}
          </div>
          <label className="field"><span>Ou un autre nombre de votes</span><input id="vqty" type="number" inputMode="numeric" min="1" max="1000" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
          <div className="total"><span>Total à payer</span><b>{fcfa(total)}</b></div>
          <div className="radios" role="radiogroup" aria-label="Moyen de paiement">
            {methods.map((m) => <label key={m.id} className={'radio' + (chosen === m.id ? ' on' : '')}><input type="radio" name="vpay" checked={chosen === m.id} onChange={() => setMethod(m.id)} />{m.label}</label>)}
          </div>
          {livePayments(db) && needsPhone && <label className="field"><span>Numéro Mobile Money</span><input id="vphone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="6 70 00 00 00" /></label>}
          {err && <p className="err" role="alert">{err}</p>}
          {info && <p className="ok" role="status">{info}</p>}
          <button className="btn buy wide" type="button" disabled={busy || !methods.length || !n} onClick={pay}>{busy ? 'Validation en cours…' : `Payer ${fcfa(total)}`}</button>
          {!livePayments(db) && <p className="muted small">Démonstration : le paiement est simulé, rien n’est débité.</p>}
        </>
      )}
    </section>
  )
}


export function ApplyPanel({ c, startOpen = false }) {
  const [open, setOpen] = useState(startOpen)
  const [f, setF] = useState({ name: '', bio: '', phone: '', email: '', photo: null })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function send(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await submitApplication(c.id, f); setDone(true) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  if (done) return <section className="panel"><h2>Candidature envoyée</h2><p className="ok" role="status">Merci ! L’organisateur étudie ta candidature et te contactera au numéro indiqué.</p></section>
  return (
    <section className="panel">
      <h2>Participer au concours</h2>
      <p className="muted">Les inscriptions sont ouvertes{c.regEnds ? ` jusqu’au ${fmtDate(c.regEnds)}` : ''}. Pas besoin de compte : l’organisateur valide les candidatures.</p>
      {!open ? <button className="btn buy" type="button" onClick={() => setOpen(true)}>Je m’inscris comme candidat</button> : (
        <form onSubmit={send}>
          <label className="field"><span>Nom du candidat</span><input id="apname" value={f.name} onChange={set('name')} autoComplete="name" /></label>
          <label className="field"><span>Numéro WhatsApp ou téléphone (pour te joindre)</span><input id="apphone" inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="6 70 00 00 00" autoComplete="tel" /></label>
          <label className="field"><span>Courte présentation (facultatif)</span><textarea id="apbio" rows="3" value={f.bio} onChange={set('bio')} /></label>
          <label className="field"><span>E-mail (facultatif)</span><input id="apmail" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
          <label className="field"><span>Photo (facultatif)</span><input id="apphoto" type="file" accept="image/*" onChange={(e) => setF({ ...f, photo: e.target.files?.[0] || null })} /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn buy" type="submit" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer ma candidature'}</button>
        </form>
      )}
    </section>
  )
}

export default function ContestPage() {
  const { id } = useParams()
  const db = useDb()
  const user = useUser()
  const c = db.contests.find((x) => x.id === id)
  usePageMeta({ title: c ? c.title : 'Concours', description: c ? (c.description || `Vote pour ton candidat : ${c.title}.`).slice(0, 150) : 'Concours', noindex: !c })
  const [pick, setPick] = useState(null)
  const [copied, setCopied] = useState(false)
  const [q, setQ] = useState('')
  if (!contestsOn(db)) return <Empty>Les concours ouvrent bientôt.</Empty>
  if (!c) return <Empty>Concours introuvable. <Link to="/concours">Voir les concours</Link></Empty>
  const st = contestState(c)
  const r = contestResults(db, c)
  const show = rankingVisible(db, c, user)
  const open = votingOpen(c)
  const cand = r.list.find((x) => x.id === pick)
  const url = typeof location !== 'undefined' ? `${location.origin}/concours/${c.id}` : ''
  async function share() {
    try { if (navigator.share) await navigator.share({ title: c.title, url }); else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } } catch { /* annulé */ }
  }
  const sorted = show ? r.list : [...r.list].sort((a, b) => a.position - b.position)
  const qq = q.trim().toLowerCase().replace(/^n[°o]?\s*/, '')
  const order = qq ? sorted.filter((x) => x.name.toLowerCase().includes(qq) || String(candBib(x)) === qq) : sorted
  return (
    <>
      <Link to="/concours" className="muted small">← Tous les concours</Link>
      <Pic path={c.coverPath} name={c.title} className="cbanner" />
      <span className={'cstate ' + st}>{stateLabel(c, st)}</span>
      <h1 className="h1">{c.title}</h1>
      {c.status !== 'live' && c.status !== 'closed' && <p className="err">Ce concours n’est pas public : {stateLabel(c, c.status).toLowerCase()}.</p>}
      <p className="muted">{open ? 'Les votes sont ouverts.' : st === 'registration' ? 'Les inscriptions des candidats sont ouvertes ; les votes ouvriront ensuite.' : st === 'results' || st === 'closed' ? 'Les votes sont terminés.' : ''} {fcfa(c.votePrice)} le vote.</p>
      {c.description && <p className="pre">{c.description}</p>}
      <div className="row wrap"><button className="btn ghost small" type="button" onClick={share}>{copied ? 'Lien copié' : 'Partager ce concours'}</button></div>

      {registrationOpen(c) && <ApplyPanel c={c} />}

      {cand && open && <VotePanel key={cand.id} c={c} cand={cand} onClose={() => setPick(null)} />}

      <h2>{st === 'closed' || st === 'results' ? 'Résultats' : show ? 'Classement' : 'Candidats'}</h2>
      {!show && st !== 'closed' && <p className="muted small">Le classement est caché par l’organisateur jusqu’à la fin des votes.</p>}
      {r.list.length > 5 && <label className="field"><span>Chercher un candidat ou un dossard</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou numéro" /></label>}
      {qq && order.length === 0 && <p className="muted small">Aucun candidat ne correspond.</p>}
      <ul className="clist">
        {order.map((x) => (
          <li key={x.id} className="citem">
            <span className="crank" aria-hidden="true">{show ? x.rank : ''}</span>
            <Link to={`/concours/${c.id}/candidat/${x.id}`} aria-label={`Voir la présentation de ${x.name}`}><Pic path={x.photoPath} name={x.name} /></Link>
            <div className="cinfo">
              <b><span className="cnum">N° {candBib(x)}</span> <Link to={`/concours/${c.id}/candidat/${x.id}`}>{x.name}</Link>{(st === 'closed' || st === 'results') && x.rank === 1 && r.total > 0 ? ' · Gagnant' : ''}</b>
              {x.bio && <span className="muted small">{x.bio}</span>}
              {show && <div className="bar" role="img" aria-label={`${x.votes} votes, ${x.pct} %`}><i style={{ width: `${x.pct}%` }} /></div>}
              {show && <span className="small">{x.votes.toLocaleString('fr-FR')} vote{x.votes > 1 ? 's' : ''} · {x.pct} %</span>}
            </div>
            {open && <button className="btn buy small" type="button" onClick={() => { setPick(x.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Voter</button>}
          </li>
        ))}
      </ul>
      {show && r.total > 0 && <p className="muted small">Total : {r.total.toLocaleString('fr-FR')} votes.</p>}
      {c.rules && <section className="panel"><h2>Règlement</h2><p className="pre">{c.rules}</p></section>}
    </>
  )
}

/** Page du lien d'inscription : le candidat s'inscrit ici, sa demande arrive chez l'organisateur. */
export function ContestApply() {
  const { id } = useParams()
  const db = useDb()
  const c = db.contests.find((x) => x.id === id)
  usePageMeta({ title: c ? `Inscription · ${c.title}` : 'Inscription', description: c ? `Inscris-toi comme candidat au concours ${c.title}.` : 'Inscription au concours', noindex: false })
  if (!contestsOn(db)) return <Empty>Les concours ouvrent bientôt.</Empty>
  if (!c || (c.status !== 'live' && c.status !== 'closed')) return <Empty>Concours introuvable. <Link to="/concours">Voir les concours</Link></Empty>
  return (
    <>
      <Link to={`/concours/${c.id}`} className="muted small">← Voir le concours et le classement</Link>
      <Pic path={c.coverPath} name={c.title} className="cbanner" />
      <PageHead title={c.title} variant="girl-up-top" size={92} fade><span className="eyebrow">Inscription des candidats</span></PageHead>
      {c.description && <p className="pre muted">{c.description}</p>}
      {c.rules && <details className="panel"><summary>Règlement</summary><p className="pre">{c.rules}</p></details>}
      {registrationOpen(c)
        ? <ApplyPanel c={c} startOpen />
        : <p className="err" role="status">Les inscriptions sont fermées pour ce concours. <Link to={`/concours/${c.id}`}>Voir le concours</Link></p>}
    </>
  )
}

/** Page d'un candidat : sa présentation complète, puis le choix de voter ou de revenir au concours. */
export function CandidatePage() {
  const { id, cid } = useParams()
  const db = useDb()
  const user = useUser()
  const c = db.contests.find((x) => x.id === id)
  const [voting, setVoting] = useState(false)
  const r = c ? contestResults(db, c) : { list: [], total: 0 }
  const x = r.list.find((y) => y.id === cid)
  usePageMeta({ title: x && c ? `${x.name} · ${c.title}` : 'Candidat', description: x ? (x.bio || `Vote pour ${x.name} au concours ${c.title}.`).slice(0, 150) : 'Candidat', noindex: !x })
  if (!contestsOn(db)) return <Empty>Les concours ouvrent bientôt.</Empty>
  if (!c || !x || (c.status !== 'live' && c.status !== 'closed')) return <Empty>Candidat introuvable. <Link to="/concours">Voir les concours</Link></Empty>
  const st = contestState(c)
  const show = rankingVisible(db, c, user)
  const open = votingOpen(c)
  const done = st === 'closed' || st === 'results'
  return (
    <>
      <Link to={`/concours/${c.id}`} className="muted small">← Retour au concours {c.title}</Link>
      <div className="candhead">
        <Pic path={x.photoPath} name={x.name} className="candpic" />
      {(x.photos || []).length > 0 && <div className="photostrip gallery">{x.photos.map((p) => <Pic key={p} path={p} name={x.name} className="cthumb" />)}</div>}
        <div>
          <span className={'cstate ' + st}>{stateLabel(c, st)}</span>
          <h1 className="h1">{x.name}</h1>
          <p className="muted small">Dossard N° {candBib(x)}</p>
          {done && x.rank === 1 && r.total > 0 && <p className="ok">Gagnant du concours</p>}
          {show && <p className="muted">{x.votes.toLocaleString('fr-FR')} vote{x.votes > 1 ? 's' : ''} · {x.pct} % · {x.rank}{x.rank === 1 ? 'er' : 'e'} sur {r.list.length}</p>}
        </div>
      </div>
      {x.bio ? <p className="pre">{x.bio}</p> : <p className="muted">Ce candidat n’a pas encore de présentation.</p>}
      {open && !voting && (
        <div className="row wrap">
          <button className="btn buy" type="button" onClick={() => setVoting(true)}>Voter pour {x.name}</button>
          <Link className="btn ghost" to={`/concours/${c.id}`}>Voir les autres candidats</Link>
        </div>
      )}
      {open && voting && <VotePanel key={x.id} c={c} cand={x} onClose={() => setVoting(false)} />}
      {!open && <p className="muted">{st === 'registration' ? 'Les votes ne sont pas encore ouverts.' : 'Les votes sont terminés.'} <Link to={`/concours/${c.id}`}>Retour au concours</Link></p>}
    </>
  )
}
