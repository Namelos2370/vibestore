import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, contestsOn, myContests, contestState, contestCandidates, contestApplications, candidatesEditable, registrationOpen, setRegistration, reviewApplication, contestResults, contestMoney, contestCommission, createContest, updateContest, submitContest, withdrawContest, deleteContest, saveCandidate, deleteCandidate, fcfa, PAYOUT_METHODS, MIN_VOTE_PRICE } from '../lib/store'
import { Empty } from '../components/ui'
import { Pic, stateLabel, toLocalInput, fmtDate } from '../components/contest'

const blank = () => ({ title: '', description: '', rules: '', votePrice: 100, startsAt: toLocalInput(Date.now()), endsAt: toLocalInput(Date.now() + 14 * 86400000), showRanking: true, payoutMethod: 'momo', payoutNumber: '', cover: null })

function Candidates({ c, locked }) {
  const db = useDb()
  const user = useUser()
  const list = contestCandidates(db, c.id)
  const [f, setF] = useState({ id: '', name: '', bio: '', photo: null })
  const [err, setErr] = useState('')
  async function add(e) {
    e.preventDefault(); setErr('')
    try { await saveCandidate(user, c.id, f); setF({ id: '', name: '', bio: '', photo: null }); e.target.reset() } catch (x) { setErr(x.message) }
  }
  return (
    <section className="panel">
      <h2>Candidats ({list.length})</h2>
      {list.length ? (
        <ul className="clist">{list.map((x) => (
          <li key={x.id} className="citem">
            <Pic path={x.photoPath} name={x.name} />
            <div className="cinfo"><b>{x.name}</b>{x.bio && <span className="muted small">{x.bio}</span>}</div>
            {!locked && <>
              <button className="btn small ghost" type="button" onClick={() => setF({ id: x.id, name: x.name, bio: x.bio, photo: null })}>Modifier</button>
              <button className="btn small ghost danger" type="button" onClick={() => window.confirm(`Retirer ${x.name} ?`) && deleteCandidate(user, x.id).catch((e) => window.alert(e.message))}>Retirer</button>
            </>}
          </li>
        ))}</ul>
      ) : <Empty>Aucun candidat. Ajoute au moins 2 candidats.</Empty>}
      {locked ? <p className="muted small">Des votes ont déjà été enregistrés : la liste des candidats ne peut plus changer. Écris à l’équipe VibeStore en cas d’erreur.</p> : (
        <form onSubmit={add}>
          <h3>{f.id ? 'Modifier le candidat' : 'Ajouter un candidat'}</h3>
          <div className="row wrap">
            <label className="field grow"><span>Nom</span><input id="cname" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className="field grow2"><span>Courte présentation (facultatif)</span><input id="cbio" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
          </div>
          <label className="field"><span>Photo (facultatif)</span><input id="cphoto" type="file" accept="image/*" onChange={(e) => setF({ ...f, photo: e.target.files?.[0] || null })} /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn buy small" type="submit">{f.id ? 'Enregistrer' : 'Ajouter'}</button>
          {f.id && <button className="btn ghost small" type="button" onClick={() => setF({ id: '', name: '', bio: '', photo: null })}>Annuler</button>}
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
  const [ends, setEnds] = useState(c.regEnds ? toLocalInput(c.regEnds) : '')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  const url = `${location.origin}/concours/${c.id}/inscription`
  const waText = encodeURIComponent(`Inscris-toi comme candidat au concours « ${c.title} » sur VibeStore : ${url}`)
  const canAdd = candidatesEditable(db, c)
  return (
    <section className="panel">
      <h2>Inscriptions des candidats {pending.length > 0 && <span className="cstate live">{pending.length} à traiter</span>}</h2>
      {c.status !== 'live' ? <p className="muted">Publie ton concours pour obtenir le lien d’inscription : les candidats s’inscrivent eux-mêmes et leurs demandes arrivent ici.</p> : (
        <>
          <p>{registrationOpen(c) ? <b>Inscriptions ouvertes{c.regEnds ? ` jusqu’au ${fmtDate(c.regEnds)}` : ''}.</b> : 'Inscriptions fermées.'}</p>
          <div className="row wrap">
            <label className="field grow"><span>Date limite (facultatif)</span><input id="regend" type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} /></label>
            {registrationOpen(c)
              ? <button className="btn ghost small" type="button" onClick={run(() => setRegistration(user, c.id, false, ''))}>Fermer les inscriptions</button>
              : <button className="btn buy small" type="button" onClick={run(() => setRegistration(user, c.id, true, ends))}>Ouvrir les inscriptions</button>}
            {registrationOpen(c) && ends !== (c.regEnds ? toLocalInput(c.regEnds) : '') && <button className="btn ghost small" type="button" onClick={run(() => setRegistration(user, c.id, true, ends))}>Enregistrer la date</button>}
          </div>
          <div className="row wrap">
            <input readOnly aria-label="Lien d’inscription des candidats" value={url} onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 180 }} />
            <button className="btn ghost small" type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* copie refusée */ } }}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
            <a className="btn buy small" href={`https://wa.me/?text=${waText}`} target="_blank" rel="noopener noreferrer">Partager sur WhatsApp</a>
          </div>
          {!canAdd && <p className="muted small">Des votes ont déjà été enregistrés : les nouvelles candidatures ne peuvent plus être acceptées.</p>}
          {err && <p className="err" role="alert">{err}</p>}
          {pending.length === 0 ? <p className="muted small">Aucune candidature en attente.</p> : (
            <ul className="clist">{pending.map((a) => (
              <li key={a.id} className="citem">
                <Pic path={a.photoPath} name={a.name} />
                <div className="cinfo"><b>{a.name}</b>{a.bio && <span className="muted small">{a.bio}</span>}<a className="small" href={`https://wa.me/237${a.phone}`} target="_blank" rel="noopener noreferrer">Contacter : {a.phone}</a>{a.email && <span className="muted small">{a.email}</span>}</div>
                <button className="btn buy small" type="button" disabled={!canAdd} onClick={run(() => reviewApplication(user, a.id, true))}>Accepter</button>
                <button className="btn ghost small danger" type="button" onClick={run(() => reviewApplication(user, a.id, false))}>Refuser</button>
              </li>
            ))}</ul>
          )}
          {apps.length - pending.length > 0 && <p className="muted small">{apps.filter((a) => a.status === 'accepted').length} acceptée(s), {apps.filter((a) => a.status === 'rejected').length} refusée(s).</p>}
        </>
      )}
    </section>
  )
}

function Stats({ c }) {
  const db = useDb()
  const m = contestMoney(db, c.id)
  const r = contestResults(db, c)
  const pct = contestCommission(db, c.id)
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
        <div className="stat"><span>Commission VibeStore ({pct} %)</span><b>{fcfa(m.commission)}</b></div>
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
  const db = useDb()
  const user = useUser()
  const priv = c ? db.contestPrivate[c.id] || {} : {}
  const [f, setF] = useState(c ? { title: c.title, description: c.description, rules: c.rules, votePrice: c.votePrice, startsAt: toLocalInput(c.start), endsAt: toLocalInput(c.end), showRanking: c.showRanking, payoutMethod: priv.payoutMethod || 'momo', payoutNumber: priv.payoutNumber || '', cover: null } : blank())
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
      <div className="row wrap">
        <label className="field grow"><span>Prix d’un vote (FCFA, {MIN_VOTE_PRICE} minimum)</span><input id="cprice" type="number" min={MIN_VOTE_PRICE} step="50" value={f.votePrice} onChange={set('votePrice')} /></label>
        <label className="field grow"><span>Début des votes</span><input id="cstart" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} /></label>
        <label className="field grow"><span>Fin des votes</span><input id="cend" type="datetime-local" value={f.endsAt} onChange={set('endsAt')} /></label>
      </div>
      <label className="radio"><input type="checkbox" checked={f.showRanking} onChange={(e) => setF({ ...f, showRanking: e.target.checked })} /> Afficher le classement pendant les votes (sinon il apparaît à la fin)</label>
      <h3>Où recevoir tes revenus</h3>
      <div className="row wrap">
        <label className="field grow"><span>Moyen</span><select id="cpm" value={f.payoutMethod} onChange={set('payoutMethod')}>{PAYOUT_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="field grow2"><span>Numéro ou compte</span><input id="cpn" value={f.payoutNumber} onChange={set('payoutNumber')} placeholder="6 70 00 00 00" /></label>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn buy" type="submit" disabled={busy}>{c ? 'Enregistrer' : 'Créer le concours'}</button>
      {c && <button className="btn ghost" type="button" onClick={() => onDone(c.id)}>Annuler</button>}
    </form>
  )
}

function Detail({ c }) {
  const db = useDb()
  const user = useUser()
  const [edit, setEdit] = useState(false)
  const [err, setErr] = useState('')
  const st = contestState(c)
  const editable = c.status === 'draft' || c.status === 'rejected'
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  if (edit) return <Editor c={c} onDone={() => setEdit(false)} />
  return (
    <>
      <div className="row wrap"><Pic path={c.coverPath} name={c.title} className="cpic" /><div><h2>{c.title}</h2><span className={'cstate ' + st}>{stateLabel(c, st)}</span></div></div>
      <p className="muted">{fcfa(c.votePrice)} le vote · du {fmtDate(c.start)} au {fmtDate(c.end)}</p>
      {c.status === 'rejected' && <p className="err">Refusé : {c.rejectReason}. Corrige puis renvoie-le.</p>}
      {c.status === 'pending' && <p className="ok">L’équipe VibeStore vérifie ton concours. Tu seras prévenu dès sa validation.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row wrap">
        {(editable || c.status === 'pending') && <button className="btn ghost small" type="button" onClick={() => setEdit(true)}>Modifier</button>}
        {editable && <button className="btn buy small" type="button" onClick={run(() => submitContest(user, c.id))}>Publier le concours</button>}
        {c.status === 'pending' && <button className="btn ghost small" type="button" onClick={run(() => withdrawContest(user, c.id))}>Retirer ma demande</button>}
        {(c.status === 'live' || c.status === 'closed') && <Link className="btn buy small" to={`/concours/${c.id}`}>Voir la page publique</Link>}
        {editable && <button className="btn ghost small danger" type="button" onClick={() => window.confirm('Supprimer ce concours ?') && run(() => deleteContest(user, c.id))()}>Supprimer</button>}
      </div>
      <Candidates c={c} locked={!candidatesEditable(db, c)} />
      {c.status !== 'closed' && <Registrations c={c} />}
      {(c.status === 'live' || c.status === 'closed') && <Stats c={c} />}
    </>
  )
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
      <p>Miss, talents, élections, événements : crée gratuitement ton concours, partage le lien et reçois des votes payants. VibeStore garde une petite commission sur chaque vote ; le reste est pour toi.</p>
      <Link className="btn buy" to="/compte">Créer mon compte gratuit</Link>
    </>
  )
  const mine = myContests(db, user)
  const c = mine.find((x) => x.id === sel)
  return (
    <>
      <h1 className="h1">Espace organisateur</h1>
      <p className="muted">Création gratuite. Commission de {db.settings.voteCommissionPct} % sur chaque vote. Ton concours est vérifié par l’équipe VibeStore avant d’ouvrir.</p>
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
