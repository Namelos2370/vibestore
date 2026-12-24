import { useEffect, useState } from 'react'
import { mailAudience, mailTest, createCampaign, runCampaign, loadCampaigns, retryCampaign } from '../lib/store'

const KINDS = [['update', 'Mise à jour'], ['promo', 'Promotion']]
const AUD = [['all', 'Tous les organisateurs'], ['contest', 'Organisateurs de concours'], ['event', 'Organisateurs d’événements']]
const VIDE = { subject: '', body: '', ctaLabel: '', ctaUrl: '' }
const day = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const s = (n) => (n > 1 ? 's' : '')

/** Admin : écrire par e-mail aux organisateurs. Les promotions ne partent qu'à ceux qui les ont acceptées. */
export default function OrganizerMail({ admin }) {
  const [kind, setKind] = useState('update')
  const [audience, setAudience] = useState('all')
  const [f, setF] = useState(VIDE)
  const [people, setPeople] = useState(null)
  const [past, setPast] = useState([])
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)
  const load = () => Promise.all([mailAudience(admin).then(setPeople), loadCampaigns(admin).then(setPast)]).catch(() => setMsg({ ok: false, t: 'Fonction pas encore active : lance le SQL v1.33 dans Supabase, puis recharge la page.' }))
  useEffect(() => { load() }, [])
  const inAud = (people || []).filter((p) => audience === 'all' || p[audience])
  const n = kind === 'promo' ? inAud.filter((p) => p.promo).length : inAud.length
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  // lien sans texte : texte par défaut ; « www.… » ou « site.com » : https:// ajouté
  const raw = f.ctaUrl.trim()
  const url = !raw || raw.startsWith('/') || /^[a-z]+:/i.test(raw) ? raw : 'https://' + raw
  const mail = { ...f, ctaUrl: url, ctaLabel: url ? f.ctaLabel.trim() || 'En savoir plus' : '' }
  const miss = [
    f.subject.trim().length < 3 && 'écris un objet',
    f.body.trim().length < 10 && 'écris un message (10 caractères au moins)',
    f.ctaLabel.trim() && !f.ctaUrl.trim() && 'ajoute le lien du bouton, ou efface son texte',
    url && !/^(\/$|\/[^/\s]\S*$|https:\/\/\S+$)/.test(url) && 'le lien doit commencer par https:// ou par /',
  ].filter(Boolean)
  const ready = !miss.length

  async function send(id) {
    const r = await runCampaign(admin, id, (k) => setBusy(`Envoi… ${k}`))
    const bad = r.failed ? ` ${r.failed} adresse${s(r.failed)} refusée${s(r.failed)}.` : ''
    setMsg(r.stopped
      ? { ok: false, t: `${r.sent} e-mail${s(r.sent)} envoyé${s(r.sent)}, puis l’envoi s’est arrêté (limite du jour ou panne du service). Reprends plus tard avec « Continuer » : personne ne le recevra deux fois.${bad}` }
      : { ok: true, t: `${r.sent} e-mail${s(r.sent)} envoyé${s(r.sent)}.${bad}` })
  }
  async function go(what, fn) {
    setMsg(null); setBusy(what)
    try { await fn() } catch (e) { setMsg({ ok: false, t: e.message }) }
    setBusy(''); load()
  }
  const test = () => go('Test…', async () => { const r = await mailTest(admin, { kind, ...mail }); setMsg({ ok: true, t: `Test envoyé à ${r.to}.` }) })
  function submit(e) {
    e.preventDefault()
    if (!window.confirm(`Envoyer « ${f.subject.trim()} » à ${n} organisateur${s(n)} ? Un e-mail envoyé ne peut pas être repris.`)) return
    go('Envoi…', async () => { const c = await createCampaign(admin, { kind, audience, ...mail }); setF(VIDE); await send(c.id) })
  }
  return (
    <section className="panel">
      <h3>Écrire aux organisateurs</h3>
      <div className="mfilters" role="group" aria-label="Type d’e-mail">
        {KINDS.map(([k, l]) => <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}
      </div>
      <p className="muted small">{kind === 'update' ? 'Informations utiles à leur activité : nouveauté, changement de règle, maintenance. Pas d’offre commerciale ici.' : 'Offres et conseils. Envoyé seulement aux organisateurs qui les ont acceptés, avec un lien pour se désinscrire.'}</p>
      <form onSubmit={submit}>
        <label className="field"><span>Destinataires</span><select id="maud" value={audience} onChange={(e) => setAudience(e.target.value)}>{AUD.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="field"><span>Objet</span><input id="msub" value={f.subject} onChange={set('subject')} maxLength={120} required /></label>
        <label className="field"><span>Message</span><textarea id="mbody" rows={7} value={f.body} onChange={set('body')} maxLength={4000} required placeholder="« Bonjour » et le nom sont ajoutés automatiquement." /></label>
        <div className="row wrap">
          <label className="field grow"><span>Texte du bouton (facultatif)</span><input id="mcta" value={f.ctaLabel} onChange={set('ctaLabel')} maxLength={40} placeholder="En savoir plus" /></label>
          <label className="field grow"><span>Lien du bouton</span><input id="murl" value={f.ctaUrl} onChange={set('ctaUrl')} maxLength={500} autoCapitalize="none" placeholder="/tableau-de-bord" /></label>
        </div>
        {people && <p><b>{n} destinataire{s(n)}</b>{kind === 'promo' && inAud.length > n && <span className="muted small"> · {inAud.length - n} n’{inAud.length - n > 1 ? 'ont' : 'a'} pas accepté les promotions</span>}</p>}
        {!ready && <p className="muted small" role="status"><b>Pour envoyer :</b> {miss.join(' ; ')}.</p>}
        {msg && <p className={msg.ok ? 'ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}
        <div className="row wrap">
          <button className="btn ghost" type="button" disabled={!!busy || !ready} onClick={test}>M’envoyer un test</button>
          <button className="btn buy" type="submit" disabled={!!busy || !ready || !n}>{busy || 'Envoyer'}</button>
        </div>
      </form>
      {past.length > 0 && (
        <>
          <h4 style={{ marginTop: 22 }}>Derniers envois</h4>
          <ul className="tracks">
            {past.map((c) => (
              <li key={c.id} className="row wrap mrow">
                <div className="tmeta grow"><b>{c.subject}</b><span>{c.kind === 'promo' ? 'Promotion' : 'Mise à jour'} · {day(c.created_at)} · {c.sent} envoyé{s(c.sent)} sur {c.total}{c.failed > 0 ? ` · ${c.failed} en échec` : ''}</span></div>
                {c.left_n > 0 && <button className="btn small buy" type="button" disabled={!!busy} onClick={() => go('Envoi…', () => send(c.id))}>Continuer</button>}
                {c.left_n === 0 && c.failed > 0 && <button className="btn small ghost" type="button" disabled={!!busy} onClick={() => go('Envoi…', async () => { await retryCampaign(admin, c.id); await send(c.id) })}>Réessayer les échecs</button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
