import Assistant from '../components/Assistant'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, contestsOn, myContests, contestState, contestCandidates, contestApplications, candidatesEditable, registrationOpen, reviewApplication, contestResults, contestMoney, createContest, updateContest, setContestPhase, deleteContest, saveCandidate, deleteCandidate, fcfa, MIN_VOTE_PRICE, CONTEST_PHASES, candidateVotes, contestCandidatesAll, MAX_CAND_PHOTOS, candidateMoney, candidateEditableInfo, setCandidateDisqualified, moveCandidate, hasPaidVotes, candBib, nextBib, loadVoteLog } from '../lib/store'
import { Empty } from '../components/ui'
import { Pic, stateLabel } from '../components/contest'


const fmtPhone = (p) => (p ? p.replace(/^(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5') : 'Non communiqué')
const dFull = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const tFull = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Historique complet des votes d'un candidat : quantité, total avant / après, date, heure et numéro utilisé. */
function VoteLog({ x }) {
  const [log, setLog] = useState(null)
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function more(offset) {
    setBusy(true); setErr('')
    try {
      const r = await loadVoteLog(x.id, offset)
      setTotal(r.total)
      // un vote arrivé entre deux pages décale la liste : on écarte les doublons
      setLog((l) => (offset ? [...l, ...r.rows.filter((v) => !l.some((o) => o.id === v.id))] : r.rows))
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  useEffect(() => { more(0) }, [x.id])
  return (
    <div className="votelog">
      <h4>Détail des votes de {x.name}</h4>
      {err && <p className="err" role="alert">{err}</p>}
      {!log ? !err && <p className="muted small">Chargement…</p> : log.length === 0 ? <p className="muted small">Aucun vote payé pour l’instant.</p> : (
        <>
          <p className="muted small">{total} paiement{total > 1 ? 's' : ''} · {log[0].after} vote{log[0].after > 1 ? 's' : ''} au total. Les numéros ne sont visibles que par toi et l’équipe VibeStore.</p>
          <ul className="vlist">
            {log.map((v) => (
              <li key={v.id}>
                <div className="vtop"><b>+ {v.qty} vote{v.qty > 1 ? 's' : ''}</b><b>{v.simulated ? 'Vote d’essai' : fcfa(v.amount)}</b></div>
                <div className="vrow"><span>Avant</span><b>{v.before}</b><span className="varrow" aria-hidden="true">→</span><span>Après</span><b>{v.after}</b></div>
                <div className="vmeta"><span>{dFull(v.at)} à {tFull(v.at)}</span><span>Numéro : <b>{fmtPhone(v.phone)}</b></span></div>
              </li>
            ))}
          </ul>
          {log.length < total && <button className="btn small ghost" type="button" style={{ marginTop: 10 }} disabled={busy} onClick={() => more(log.length)}>{busy ? 'Chargement…' : 'Voir plus de votes'}</button>}
        </>
      )}
    </div>
  )
}

export function Candidates({ c, locked }) {
  const db = useDb()
  const user = useUser()
  const list = contestCandidatesAll(db, c.id)
  const inLice = list.filter((x) => !x.disqualified).length
  const canEditInfo = candidateEditableInfo(c)
  const EMPTY = { id: '', name: '', bio: '', bib: '', photo: null, photos: [], morePhotos: [] }
  const [f, setF] = useState(EMPTY)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState('')
  const showMoney = c.phase !== 'registration'
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  async function add(e) {
    e.preventDefault(); setErr('')
    try { await saveCandidate(user, c.id, f); setF(EMPTY); e.target.reset() } catch (x) { setErr(x.message) }
  }
  const link = (x) => `${location.origin}/concours/${c.id}/candidat/${x.id}`
  const copy = async (x) => { try { await navigator.clipboard.writeText(link(x)); setCopied(x.id); setTimeout(() => setCopied(''), 2000) } catch { /* copie refusée */ } }
  const wa = (x) => `https://wa.me/?text=${encodeURIComponent(`Vote pour ${x.name} au concours « ${c.title} » sur VibeStore : ${link(x)}`)}`
  const editing = !!f.id
  const [logFor, setLogFor] = useState('')
  return (
    <section className="panel">
      <h2>Candidats ({inLice}{list.length !== inLice ? ` en lice sur ${list.length}` : ''})</h2>
      {err && <p className="err" role="alert">{err}</p>}
      {list.length ? (
        <ul className="clist">{list.map((x, i) => {
          const mon = candidateMoney(db, x.id)
          return (
            <li key={x.id} className={'citem cmanage' + (x.disqualified ? ' off' : '')}>
              <span className="cnum" aria-label={`Dossard ${candBib(x)}`}>N° {candBib(x)}</span>
              <Pic path={x.photoPath} name={x.name} />
              <div className="cinfo">
                <b>{x.name}{x.disqualified && <span className="cstate"> Disqualifié</span>}</b>
                {x.bio && <span className="muted small">{x.bio}</span>}
                {showMoney && <span className="small">{candidateVotes(db, x.id)} vote{candidateVotes(db, x.id) > 1 ? 's' : ''} · {fcfa(mon.gross)} récoltés · {fcfa(mon.net)} pour {c.ownerId === user?.id ? 'toi' : 'l’organisateur'}</span>}
              </div>
              <div className="cacts">
                {!locked && i > 0 && <button className="btn small ghost" type="button" aria-label={`Monter ${x.name}`} onClick={run(() => moveCandidate(user, x.id, -1))}>Monter</button>}
                {!locked && i < list.length - 1 && <button className="btn small ghost" type="button" aria-label={`Descendre ${x.name}`} onClick={run(() => moveCandidate(user, x.id, 1))}>Descendre</button>}
                {canEditInfo && <button className="btn small ghost" type="button" onClick={() => { setF({ id: x.id, name: x.name, bio: x.bio, bib: String(candBib(x)), photo: null, photos: x.photos || [], morePhotos: [] }); document.getElementById('cname')?.scrollIntoView({ block: 'center' }) }}>Modifier</button>}
                {(user?.role === 'admin' || (c.status !== 'closed' && !['results', 'ended'].includes(c.phase))) && !hasPaidVotes(db, x.id) && <button className="btn small ghost danger" type="button" onClick={() => window.confirm(`Supprimer ${x.name} de ce concours ? Sa fiche, ses photos${showMoney ? ' et ses votes d’essai' : ''} disparaissent définitivement.`) && run(() => deleteCandidate(user, x.id))()}>Supprimer</button>}
                {locked && canEditInfo && c.phase !== 'ended' && (x.disqualified
                  ? <button className="btn small ghost" type="button" onClick={run(() => setCandidateDisqualified(user, x.id, false))}>Réintégrer</button>
                  : <button className="btn small ghost danger" type="button" onClick={() => window.confirm(`Disqualifier ${x.name} ? Il disparaît de la page de vote et du classement. Les votes déjà payés ne sont pas remboursés.`) && run(() => setCandidateDisqualified(user, x.id, true))()}>Disqualifier</button>)}
                {showMoney && <button className="btn small ghost" type="button" aria-expanded={logFor === x.id} onClick={() => setLogFor(logFor === x.id ? '' : x.id)}>{logFor === x.id ? 'Masquer les votes' : 'Détail des votes'}</button>}
                {c.status === 'live' && !x.disqualified && <>
                  <button className="btn small ghost" type="button" onClick={() => copy(x)}>{copied === x.id ? 'Lien copié' : 'Copier le lien'}</button>
                  <a className="btn small buy" href={wa(x)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                </>}
              </div>
              {logFor === x.id && <VoteLog x={x} />}
            </li>
          )
        })}</ul>
      ) : <Empty>Aucun candidat. Ajoute au moins 2 candidats.</Empty>}
      {locked && !editing && <p className="muted small">Les inscriptions sont terminées : la liste et les dossards sont figés. Tu peux encore corriger la fiche d’un candidat ou le disqualifier en cas de triche.</p>}
      {(!locked || editing) && (
        <form onSubmit={add}>
          <h3>{editing ? 'Modifier le candidat' : 'Ajouter un candidat'}</h3>
          <div className="row wrap">
            <label className="field grow"><span>Nom</span><input id="cname" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            {!locked && <label className="field"><span>Dossard (N°)</span><input id="cbib" type="number" inputMode="numeric" min="1" max="9999" style={{ maxWidth: 110 }} value={f.bib} placeholder={`Auto : ${nextBib(db, c.id)}`} onChange={(e) => setF({ ...f, bib: e.target.value })} /></label>}
            <label className="field grow2"><span>Courte présentation (facultatif)</span><input id="cbio" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
          </div>
          <label className="field"><span>Photo (facultatif)</span><input id="cphoto" type="file" accept="image/*" onChange={(e) => setF({ ...f, photo: e.target.files?.[0] || null })} /></label>
          <label className="field"><span>Photos supplémentaires (facultatif, {MAX_CAND_PHOTOS} max.)</span><input id="cphotos" type="file" accept="image/*" multiple onChange={(e) => setF({ ...f, morePhotos: [...e.target.files].slice(0, Math.max(0, MAX_CAND_PHOTOS - f.photos.length)) })} /></label>
          {f.photos.length > 0 && (
            <div className="photostrip">{f.photos.map((p) => (
              <span key={p} className="pstrip"><Pic path={p} name={f.name} className="cthumb" /><button type="button" aria-label="Retirer cette photo" onClick={() => setF({ ...f, photos: f.photos.filter((y) => y !== p) })}>×</button></span>
            ))}</div>
          )}
          <button className="btn buy small" type="submit">{editing ? 'Enregistrer' : 'Ajouter'}</button>
          {editing && <button className="btn ghost small" type="button" onClick={() => setF(EMPTY)}>Annuler</button>}
        </form>
      )}
    </section>
  )
}


function Registrations({ c }) {
  const db = useDb()
  const user = useUser()
  const apps = contestApplications(db, c.id)
  const pending = apps.filter((a) => a.status === 'pending')
  const rejected = apps.filter((a) => a.status === 'rejected')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  const url = `${location.origin}/concours/${c.id}/inscription`
  const waText = encodeURIComponent(`Inscris-toi comme candidat au concours « ${c.title} » sur VibeStore : ${url}`)
  const open = registrationOpen(c)
  return (
    <section className="panel">
      <h2>Inscriptions des candidats {pending.length > 0 && <span className="cstate live">{pending.length} à traiter</span>}</h2>
      {open ? (
        <>
          <p className="muted">Partage ce lien : les candidats s’inscrivent eux-mêmes (sans compte) et leur demande arrive ici. Une fois acceptés, ils apparaissent sur la page de vote.</p>
          <div className="row wrap">
            <input readOnly aria-label="Lien d’inscription des candidats" value={url} onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 180 }} />
            <button className="btn ghost small" type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* copie refusée */ } }}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
            <a className="btn buy small" href={`https://wa.me/?text=${waText}`} target="_blank" rel="noopener noreferrer">Partager sur WhatsApp</a>
          </div>
        </>
      ) : <p className="muted">Les inscriptions sont terminées.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {open && (pending.length === 0 ? <p className="muted small">Aucune candidature en attente.</p> : (
        <ul className="clist">{pending.map((a) => (
          <li key={a.id} className="citem">
            <Pic path={a.photoPath} name={a.name} />
            <div className="cinfo"><b>{a.name}</b>{a.bio && <span className="muted small">{a.bio}</span>}<a className="small" href={`https://wa.me/237${a.phone}`} target="_blank" rel="noopener noreferrer">Contacter : {a.phone}</a>{a.email && <span className="muted small">{a.email}</span>}</div>
            <button className="btn buy small" type="button" onClick={run(() => reviewApplication(user, a.id, true))}>Accepter</button>
            <button className="btn ghost small danger" type="button" onClick={run(() => reviewApplication(user, a.id, false))}>Refuser</button>
          </li>
        ))}</ul>
      ))}
      {apps.length - pending.length > 0 && <p className="muted small">{apps.filter((a) => a.status === 'accepted').length} acceptée(s), {apps.filter((a) => a.status === 'rejected').length} refusée(s).</p>}
      {open && rejected.length > 0 && (
        <details>
          <summary className="small">Candidatures refusées ({rejected.length}) : revenir sur ma décision</summary>
          <ul className="clist">{rejected.map((a) => (
            <li key={a.id} className="citem">
              <Pic path={a.photoPath} name={a.name} />
              <div className="cinfo"><b>{a.name}</b>{a.bio && <span className="muted small">{a.bio}</span>}<a className="small" href={`https://wa.me/237${a.phone}`} target="_blank" rel="noopener noreferrer">Contacter : {a.phone}</a></div>
              <button className="btn ghost small" type="button" onClick={run(() => reviewApplication(user, a.id, true))}>Accepter finalement</button>
            </li>
          ))}</ul>
        </details>
      )}
    </section>
  )
}

function Stats({ c }) {
  const db = useDb()
  const m = contestMoney(db, c.id)
  const r = contestResults(db, c)
  function csv() {
    const rows = [['Candidat', 'Votes', 'Part (%)'], ...r.list.map((x) => [x.name, x.votes, x.pct])]
    const text = rows.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })); a.download = `resultats-${c.title.replace(/\W+/g, '-').toLowerCase()}.csv`; a.click()
  }
  return (
    <section className="panel">
      <h2>Votes et revenus</h2>
      <div className="stats">
        <div className="stat"><span>Votes payés</span><b>{m.votes.toLocaleString('fr-FR')}</b></div>
        <div className="stat"><span>Encaissé par les votants</span><b>{fcfa(m.gross)}</b></div>
        <div className="stat"><span>Commission VibeStore</span><b>{fcfa(m.commission)}</b></div>
        <div className="stat"><span>Ta part</span><b>{fcfa(m.net)}</b></div>
        <div className="stat"><span>Déjà versé</span><b>{fcfa(m.paid)}</b></div>
        <div className="stat"><span>Reste à recevoir</span><b>{fcfa(m.due)}</b></div>
      </div>
      <ul className="clist">{r.list.map((x) => <li key={x.id} className="citem"><span className="crank">{x.rank}</span><Pic path={x.photoPath} name={x.name} /><div className="cinfo"><b>{x.name}</b><div className="bar"><i style={{ width: `${x.pct}%` }} /></div></div><span className="small">{x.votes.toLocaleString('fr-FR')} · {x.pct} %</span></li>)}</ul>
      <button className="btn ghost small" type="button" onClick={csv}>Exporter les résultats (CSV)</button>
      <p className="muted small">Les versements te sont faits par l’équipe VibeStore sur le numéro indiqué, après vérification. Les votes en attente de paiement ne comptent pas.</p>
    </section>
  )
}

function Editor({ c, onDone }) {
  const user = useUser()
  const [f, setF] = useState(c ? { title: c.title, description: c.description, rules: c.rules, votePrice: c.votePrice, showRanking: c.showRanking, cover: null } : { title: '', description: '', rules: '', votePrice: 100, showRanking: true, cover: null })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { const id = c ? (await updateContest(user, c.id, f), c.id) : await createContest(user, f); onDone(id) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <form className="panel form" onSubmit={submit}>
      <h2>{c ? 'Modifier le concours' : 'Nouveau concours'}</h2>
      <label className="field"><span>Titre du concours</span><input id="ctitle" value={f.title} onChange={set('title')} placeholder="Ex. Miss Étoile 2027" /></label>
      <label className="field"><span>Présentation</span><textarea id="cdesc" rows="3" value={f.description} onChange={set('description')} /></label>
      <label className="field"><span>Règlement (critères, jury, prix à gagner…)</span><textarea id="crules" rows="3" value={f.rules} onChange={set('rules')} /></label>
      <label className="field"><span>Affiche ou image du concours (facultatif)</span><input id="ccover" type="file" accept="image/*" onChange={(e) => setF({ ...f, cover: e.target.files?.[0] || null })} /></label>
      <label className="field"><span>Prix d’un vote (FCFA, {MIN_VOTE_PRICE} minimum)</span><input id="cprice" type="number" min={MIN_VOTE_PRICE} step="50" value={f.votePrice} onChange={set('votePrice')} /></label>
      <label className="radio"><input type="checkbox" checked={f.showRanking} onChange={(e) => setF({ ...f, showRanking: e.target.checked })} /> Afficher le classement pendant les votes (sinon il apparaît avec les résultats)</label>
      <p className="muted small">Pas de dates à fixer : tu pilotes le concours depuis ton tableau de bord, phase par phase (inscriptions, votes, résultats, fin). Tes retraits se font depuis ton portefeuille.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn buy" type="submit" disabled={busy}>{c ? 'Enregistrer' : 'Créer le concours'}</button>
      {c && <button className="btn ghost" type="button" onClick={() => onDone(c.id)}>Annuler</button>}
    </form>
  )
}

const NEXT = {
  registration: ['voting', 'Ouvrir les votes', 'Les inscriptions seront fermées et la liste des candidats figée. Les votes commencent tout de suite. Continuer ?'],
  voting: ['results', 'Clôturer les votes et publier les résultats', 'Les votes s’arrêtent et le classement final devient public. Continuer ?'],
  results: ['ended', 'Terminer le concours', 'Le concours sera marqué comme terminé. Continuer ?'],
}

function Phases({ c }) {
  const user = useUser()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const idx = CONTEST_PHASES.findIndex(([k]) => k === c.phase)
  const next = NEXT[c.phase]
  const db = useDb()
  async function go() {
    let msg = next[2]
    if (c.phase === 'registration') {
      const waiting = contestApplications(db, c.id).filter((a) => a.status === 'pending').length
      const n = contestCandidates(db, c.id).length
      if (n < 2) msg = `Attention : tu n’as que ${n} candidat${n > 1 ? 's' : ''}. Il en faut au moins 2 pour un vrai vote.\n\n` + msg
      if (waiting > 0) msg = `Attention : ${waiting} candidature${waiting > 1 ? 's' : ''} en attente ne ser${waiting > 1 ? 'ont' : 'a'} jamais traitée${waiting > 1 ? 's' : ''} une fois les inscriptions fermées.\n\n` + msg
    }
    if (!window.confirm(msg)) return
    setErr(''); setBusy(true)
    try { await setContestPhase(user, c.id, next[0]) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <section className="panel">
      <h2>Phase du concours</h2>
      <ol className="phases" aria-label="Phases du concours">
        {CONTEST_PHASES.map(([k, l], i) => <li key={k} className={i < idx ? 'done' : i === idx ? 'now' : ''} aria-current={i === idx ? 'step' : undefined}><span>{i + 1}</span>{l}</li>)}
      </ol>
      {next ? <button className="btn buy" type="button" disabled={busy} onClick={go}>{next[1]}</button> : <p className="muted">Le concours est terminé.</p>}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  )
}

function Detail({ c }) {
  const db = useDb()
  const user = useUser()
  const [edit, setEdit] = useState(false)
  const [err, setErr] = useState('')
  const st = contestState(c)
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  if (edit) return <Editor c={c} onDone={() => setEdit(false)} />
  const reg = c.phase === 'registration'
  return (
    <>
      <div className="row wrap"><Pic path={c.coverPath} name={c.title} className="cpic" /><div><h2>{c.title}</h2><span className={'cstate ' + st}>{stateLabel(c, st)}</span></div></div>
      <p className="muted">{fcfa(c.votePrice)} le vote</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row wrap">
        {reg && <button className="btn ghost small" type="button" onClick={() => setEdit(true)}>Modifier</button>}
        <Link className="btn buy small" to={`/concours/${c.id}`}>Voir la page publique</Link>
        {reg && !(db.contestVotes || []).some((v) => v.contestId === c.id) && <button className="btn ghost small danger" type="button" onClick={() => window.confirm('Supprimer ce concours ?') && run(() => deleteContest(user, c.id))()}>Supprimer</button>}
      </div>
      <Assistant tip={'org-c-' + c.phase}>{PHASE_TIPS[c.phase]}</Assistant>
      <Phases c={c} />
      {reg && <Registrations c={c} />}
      <Candidates c={c} locked={!candidatesEditable(db, c)} />
      {c.phase !== 'registration' && <Stats c={c} />}
    </>
  )
}

const PHASE_TIPS = {
  registration: 'Phase Inscriptions : partage le lien d’inscription (WhatsApp ou copier) pour que les candidats s’inscrivent, accepte les bons profils, puis passe aux votes. Il te faut au moins 2 candidats.',
  voting: 'Les votes sont ouverts. Les inscriptions et l’ajout de candidats sont verrouillés ; tu peux encore corriger une fiche ou disqualifier un candidat qui triche. Partage la page du concours autour de toi pour récolter un maximum de votes, puis passe aux résultats quand tu veux.',
  results: 'Les résultats sont visibles par tout le monde. Quand tu es prêt, passe à la dernière étape pour terminer le concours.',
  ended: 'Concours terminé. Tes gains sont dans ton portefeuille : tu peux demander un retrait dès 500 FCFA, traité sous 24 à 48 h.',
}

export default function Organizer() {
  usePageMeta({ title: 'Espace organisateur', description: 'Crée ton concours en ligne, reçois des votes payants et suis tes revenus.', noindex: true })
  const db = useDb()
  const user = useUser()
  const [sp] = useSearchParams()
  const [sel, setSel] = useState(sp.get('c'))
  const [creating, setCreating] = useState(false)
  if (!contestsOn(db)) return <Empty>Les concours ouvrent bientôt.</Empty>
  if (!user) return (
    <>
      <h1 className="h1">Organise ton concours</h1>
      <p>Miss, talents, élections, événements : crée gratuitement ton concours, partage le lien et reçois des votes payants.</p>
      <Link className="btn buy" to="/compte">Créer mon compte gratuit</Link>
    </>
  )
  const mine = myContests(db, user)
  const c = mine.find((x) => x.id === sel)
  return (
    <>
      <h1 className="h1">Espace organisateur</h1>
      <Link className="muted small" to="/tableau-de-bord">← Tableau de bord</Link>
      <p className="muted">Création gratuite.</p>
      {creating && <Assistant tip="org-c-new">Pas de dates à fixer. Ajoute une belle photo de couverture, une description et un règlement clair (conditions, récompenses), puis choisis le prix du vote.</Assistant>}
      {!creating && !c && mine.length === 0 && <Assistant tip="org-c-first">Bienvenue ! Crée ton premier concours en 2 minutes : titre, description, règlement et prix du vote. Il est publié tout de suite, puis tu le pilotes phase par phase.</Assistant>}
      {creating ? <Editor onDone={(id) => { setCreating(false); setSel(id) }} /> : c ? (
        <>
          <button className="btn ghost small" type="button" onClick={() => setSel(null)}>← Mes concours</button>
          <Detail c={c} />
        </>
      ) : (
        <>
          <button className="btn buy" type="button" onClick={() => setCreating(true)}>Créer un concours</button>
          {mine.length === 0 ? <Empty>Tu n’as pas encore de concours.</Empty> : (
            <ul className="tracks">{mine.map((x) => {
              const st = contestState(x), m = contestMoney(db, x.id)
              return (
                <li key={x.id} className="track simple">
                  <div className="tmeta grow"><b>{x.title}</b><span>{stateLabel(x, st)} · {m.votes} vote(s) · reste à recevoir {fcfa(m.due)}</span></div>
                  <button className="btn small ghost" type="button" onClick={() => setSel(x.id)}>Ouvrir</button>
                </li>
              )
            })}</ul>
          )}
        </>
      )}
    </>
  )
}
