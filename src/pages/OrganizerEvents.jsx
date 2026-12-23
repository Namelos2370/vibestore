import Assistant from '../components/Assistant'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, ticketsOn, myEvents, eventState, eventTypes, eventMoney, eventEditable, typeSold, createEvent, updateEvent, submitEvent, finishEvent, withdrawEvent, deleteEvent, saveTicketType, deleteTicketType, fcfa, PAYOUT_METHODS, MIN_TICKET_PRICE, validTicketPrice } from '../lib/store'
import { Empty } from '../components/ui'
import Scanner from '../components/Scanner'
import { Pic, evStateLabel, toLocalInput, fmtDate, evPlace } from '../components/contest'

const blank = () => ({ title: '', description: '', venue: '', city: '', startsAt: toLocalInput(Date.now() + 14 * 86400000), endsAt: toLocalInput(Date.now() + 14 * 86400000 + 6 * 3600000), payoutMethod: 'momo', payoutNumber: '', cover: null })

function Types({ e }) {
  const db = useDb()
  const user = useUser()
  const list = eventTypes(db, e.id)
  const locked = !eventEditable(e, user)
  const [f, setF] = useState({ id: '', name: '', price: '', quantity: '' })
  const [err, setErr] = useState('')
  async function add(x) {
    x.preventDefault(); setErr('')
    try { await saveTicketType(user, e.id, f); setF({ id: '', name: '', price: '', quantity: '' }) } catch (y) { setErr(y.message) }
  }
  return (
    <section className="panel">
      <h2>Types de billets ({list.length})</h2>
      {list.length ? (
        <ul className="clist">{list.map((t) => (
          <li key={t.id} className="citem">
            <div className="cinfo"><b>{t.name}</b><span className="muted small">{fcfa(t.price)} · {typeSold(db, t.id)} vendu(s) sur {t.quantity}</span></div>
            {!locked && <>
              <button className="btn small ghost" type="button" onClick={() => setF({ id: t.id, name: t.name, price: t.price, quantity: t.quantity })}>Modifier</button>
              <button className="btn small ghost danger" type="button" onClick={() => window.confirm(`Retirer « ${t.name} » ?`) && deleteTicketType(user, t.id).catch((y) => window.alert(y.message))}>Retirer</button>
            </>}
          </li>
        ))}</ul>
      ) : <Empty>Aucun billet. Ajoute par exemple « Standard » et « VIP ».</Empty>}
      {locked ? <p className="muted small">Les billets ne peuvent plus changer pendant la vente. Écris à l’équipe VibeStore en cas d’erreur.</p> : (
        <form onSubmit={add}>
          <h3>{f.id ? 'Modifier le billet' : 'Ajouter un type de billet'}</h3>
          <div className="row wrap">
            <label className="field grow2"><span>Nom</span><input id="ttname" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} placeholder="Standard, VIP, Table…" /></label>
            <label className="field grow"><span>Prix (FCFA, 0 = gratuit)</span><input id="ttprice" type="number" min="0" step="100" value={f.price} onChange={(x) => setF({ ...f, price: x.target.value })} /></label>
            <label className="field grow"><span>Nombre de places</span><input id="ttqty" type="number" min="1" value={f.quantity} onChange={(x) => setF({ ...f, quantity: x.target.value })} /></label>
          </div>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn buy small" type="submit">{f.id ? 'Enregistrer' : 'Ajouter'}</button>
          {f.id && <button className="btn ghost small" type="button" onClick={() => setF({ id: '', name: '', price: '', quantity: '' })}>Annuler</button>}
        </form>
      )}
    </section>
  )
}

function Stats({ e }) {
  const db = useDb()
  const m = eventMoney(db, e.id)
  function csv() {
    const rows = [['Type', 'Prix', 'Vendus', 'Entrés'], ...eventTypes(db, e.id).map((t) => {
      const ts = db.tickets.filter((x) => x.typeId === t.id && (x.status === 'valid' || x.status === 'used'))
      return [t.name, t.price, ts.length, ts.filter((x) => x.status === 'used').length]
    })]
    const text = rows.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })); a.download = `billets-${e.title.replace(/\W+/g, '-').toLowerCase()}.csv`; a.click()
  }
  return (
    <section className="panel">
      <h2>Ventes et revenus</h2>
      <div className="stats">
        <div className="stat"><span>Billets vendus</span><b>{m.sold}</b></div>
        <div className="stat"><span>Déjà entrés</span><b>{m.entered}</b></div>
        <div className="stat"><span>Encaissé</span><b>{fcfa(m.gross)}</b></div>
        <div className="stat"><span>Commission VibeStore</span><b>{fcfa(m.commission)}</b></div>
        <div className="stat"><span>Ta part</span><b>{fcfa(m.net)}</b></div>
        <div className="stat"><span>Déjà versé</span><b>{fcfa(m.paid)}</b></div>
        <div className="stat"><span>Reste à recevoir</span><b>{fcfa(m.due)}</b></div>
      </div>
      <button className="btn ghost small" type="button" onClick={csv}>Exporter (CSV)</button>
      <p className="muted small">Les versements te sont faits par l’équipe VibeStore sur le numéro indiqué, après vérification. Les billets en attente de paiement ne comptent pas.</p>
    </section>
  )
}

function Editor({ e, onDone }) {
  const db = useDb()
  const user = useUser()
  const priv = e ? db.eventPrivate[e.id] || {} : {}
  const [f, setF] = useState(e ? { title: e.title, description: e.description, venue: e.venue, city: e.city, startsAt: toLocalInput(e.start), endsAt: toLocalInput(e.end), payoutMethod: priv.payoutMethod || 'momo', payoutNumber: priv.payoutNumber || '', cover: null } : blank())
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState([{ name: 'Standard', price: '', quantity: '' }])
  const set = (k) => (x) => setF({ ...f, [k]: x.target.value })
  const setRow = (i, k) => (x) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: x.target.value } : r)))
  async function submit(x) {
    x.preventDefault(); setErr('')
    const filled = rows.filter((r) => r.price !== '' || r.quantity !== '')
    if (!e && !filled.length) { setErr('Ajoute au moins un billet avec son prix et le nombre de places.'); return }
    setBusy(true)
    try {
      if (e) { await updateEvent(user, e.id, f); onDone(e.id); return }
      for (const r of filled) { if (!(r.name || '').trim() || !validTicketPrice(r.price) || !(Number(r.quantity) >= 1)) throw new Error(`Chaque billet a besoin d’un nom, d’un prix de 0 (gratuit) ou d’au moins ${MIN_TICKET_PRICE} FCFA, et d’un nombre de places.`) }
      const id = await createEvent(user, f)
      for (const r of filled) await saveTicketType(user, id, r)
      onDone(id)
    } catch (y) { setErr(y.message) } finally { setBusy(false) }
  }
  return (
    <form className="panel form" onSubmit={submit}>
      <h2>{e ? 'Modifier l’événement' : 'Nouvel événement'}</h2>
      <label className="field"><span>Nom de l’événement</span><input id="etitle" value={f.title} onChange={set('title')} placeholder="Ex. Soirée de gala" /></label>
      <label className="field"><span>Présentation (programme, invités, consignes)</span><textarea id="edesc" rows="4" value={f.description} onChange={set('description')} /></label>
      <label className="field"><span>Affiche (facultatif)</span><input id="ecover" type="file" accept="image/*" onChange={(x) => setF({ ...f, cover: x.target.files?.[0] || null })} /></label>
      <div className="row wrap">
        <label className="field grow2"><span>Lieu (salle, adresse)</span><input id="evenue" value={f.venue} onChange={set('venue')} /></label>
        <label className="field grow"><span>Ville</span><input id="ecity" value={f.city} onChange={set('city')} placeholder="Yaoundé" /></label>
      </div>
      <div className="row wrap">
        <label className="field grow"><span>Début</span><input id="estart" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} /></label>
        <label className="field grow"><span>Fin</span><input id="eend" type="datetime-local" value={f.endsAt} onChange={set('endsAt')} /></label>
      </div>
      {!e && (
        <>
          <h3>Billets et prix</h3>
          <p className="muted small">Par exemple Standard 2 000 FCFA, VIP 10 000 FCFA. Tu pourras en ajouter d’autres avant de publier.</p>
          {rows.map((r, i) => (
            <div className="row wrap" key={i}>
              <label className="field grow2"><span>Nom du billet</span><input id={'tn' + i} value={r.name} onChange={setRow(i, 'name')} placeholder="Standard, VIP…" /></label>
              <label className="field grow"><span>Prix (FCFA, 0 = gratuit)</span><input id={'tp' + i} type="number" inputMode="numeric" min="0" step="100" value={r.price} onChange={setRow(i, 'price')} /></label>
              <label className="field grow"><span>Places</span><input id={'tq' + i} type="number" inputMode="numeric" min="1" value={r.quantity} onChange={setRow(i, 'quantity')} /></label>
              {rows.length > 1 && <button className="btn ghost small danger" type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Retirer</button>}
            </div>
          ))}
          <button className="btn ghost small" type="button" onClick={() => setRows([...rows, { name: '', price: '', quantity: '' }])}>+ Ajouter un autre billet</button>
        </>
      )}
      <p className="muted small">Tes retraits se font ensuite depuis ton portefeuille, avec le numéro de ton choix.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn buy" type="submit" disabled={busy}>{e ? 'Enregistrer' : 'Créer l’événement'}</button>
      {e && <button className="btn ghost" type="button" onClick={() => onDone(e.id)}>Annuler</button>}
    </form>
  )
}

function Detail({ e }) {
  const user = useUser()
  const [edit, setEdit] = useState(false)
  const [err, setErr] = useState('')
  const st = eventState(e)
  const editable = e.status === 'draft' || e.status === 'rejected'
  const run = (fn) => async () => { setErr(''); try { await fn() } catch (x) { setErr(x.message) } }
  if (edit) return <Editor e={e} onDone={() => setEdit(false)} />
  return (
    <>
      <div className="row wrap"><Pic path={e.coverPath} name={e.title} className="cpic" /><div><h2>{e.title}</h2><span className={'cstate ' + st}>{evStateLabel(st)}</span></div></div>
      <p className="muted">{fmtDate(e.start)} → {fmtDate(e.end)} · {evPlace(e)}</p>
      {e.status === 'rejected' && <p className="err">Refusé : {e.rejectReason}. Corrige puis renvoie-le.</p>}
      {e.status === 'pending' && <p className="ok">L’équipe VibeStore vérifie ton événement. Tu seras prévenu dès sa validation.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row wrap">
        {(editable || e.status === 'pending') && <button className="btn ghost small" type="button" onClick={() => setEdit(true)}>Modifier</button>}
        {editable && <button className="btn buy small" type="button" onClick={run(() => submitEvent(user, e.id))}>Publier l’événement</button>}
        {e.status === 'pending' && <button className="btn ghost small" type="button" onClick={run(() => withdrawEvent(user, e.id))}>Retirer ma demande</button>}
        {(e.status === 'live' || e.status === 'closed') && <Link className="btn buy small" to={`/billets/${e.id}`}>Voir la page publique</Link>}
        {e.status === 'live' && <button className="btn ghost small danger" type="button" onClick={() => window.confirm('Terminer l’événement ? La vente de billets s’arrête tout de suite. Les billets déjà vendus restent valables à l’entrée.') && run(() => finishEvent(user, e.id))()}>Terminer l’événement</button>}
        {editable && <button className="btn ghost small danger" type="button" onClick={() => window.confirm('Supprimer cet événement ?') && run(() => deleteEvent(user, e.id))()}>Supprimer</button>}
      </div>
      <Types e={e} />
      {(e.status === 'live' || e.status === 'closed') && <Stats e={e} />}
      {(e.status === 'live' || e.status === 'closed') && <Scanner user={user} event={e} />}
    </>
  )
}

export default function OrganizerEvents() {
  usePageMeta({ title: 'Mes événements', description: 'Vends des billets avec QR code et contrôle les entrées.', noindex: true })
  const db = useDb()
  const user = useUser()
  const [sp] = useSearchParams()
  const [sel, setSel] = useState(sp.get('e'))
  const [creating, setCreating] = useState(false)
  if (!ticketsOn(db)) return <Empty>La billetterie ouvre bientôt.</Empty>
  if (!user) return (
    <>
      <h1 className="h1">Vends tes billets</h1>
      <p>Concert, soirée, festival : crée gratuitement ton événement, fixe tes tarifs, partage le lien et contrôle les entrées au scanner.</p>
      <Link className="btn buy" to="/compte">Créer mon compte gratuit</Link>
    </>
  )
  const mine = myEvents(db, user)
  const e = mine.find((x) => x.id === sel)
  return (
    <>
      <h1 className="h1">Mes événements</h1>
      <Link className="muted small" to="/tableau-de-bord">← Tableau de bord</Link>
      <p className="muted">Création gratuite.</p>
      {creating && <Assistant tip="org-e-new">Tu peux créer plusieurs types de billets (Standard, VIP…), chacun avec son prix (dès 500 FCFA, ou 0 pour un billet gratuit, limité à 2 par personne) et sa quantité. Il en faut au moins un.</Assistant>}
      {!creating && !e && mine.length === 0 && <Assistant tip="org-e-first">Bienvenue ! Crée ton premier événement : lieu, date et au moins un type de billet. Il est publié tout de suite et tu peux vendre dans la foulée.</Assistant>}
      {!creating && e && <Assistant tip="org-e-detail">Partage le lien de ton événement pour vendre des billets. Le jour J, ouvre le scanner avec ton téléphone : chaque QR code ne peut entrer qu’une seule fois.</Assistant>}
      {creating ? <Editor onDone={(id) => { setCreating(false); setSel(id) }} /> : e ? (
        <>
          <button className="btn ghost small" type="button" onClick={() => setSel(null)}>← Mes événements</button>
          <Detail e={e} />
        </>
      ) : (
        <>
          <button className="btn buy" type="button" onClick={() => setCreating(true)}>Créer un événement</button>
          {mine.length === 0 ? <Empty>Tu n’as pas encore d’événement.</Empty> : (
            <ul className="tracks">{mine.map((x) => {
              const m = eventMoney(db, x.id)
              return (
                <li key={x.id} className="track simple">
                  <div className="tmeta grow"><b>{x.title}</b><span>{evStateLabel(eventState(x))} · {m.sold} billet(s) · reste à recevoir {fcfa(m.due)}</span></div>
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
