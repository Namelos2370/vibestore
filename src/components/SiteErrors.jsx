import { useEffect, useState } from 'react'
import { loadSiteErrors, resolveSiteError } from '../lib/store'

const when = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Admin : problèmes techniques rencontrés par les visiteurs ou le serveur. Rien ne s'affiche quand tout va bien. */
export default function SiteErrors({ admin }) {
  const [list, setList] = useState([])
  const [err, setErr] = useState('')
  const load = () => loadSiteErrors(admin).then(setList).catch(() => setList([]))
  useEffect(() => { load() }, [])
  if (!list.length) return null
  return (
    <section className="panel">
      <h2>Problèmes techniques <span className="mcount">{list.length}</span></h2>
      <p className="muted small">Erreurs rencontrées par les visiteurs ou par le serveur de paiement. Copie le détail pour le faire corriger, puis marque le problème comme réglé : il reviendra ici s’il se reproduit.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <ul className="tracks">
        {list.map((x) => (
          <li key={x.fingerprint} className="row wrap mrow">
            <div className="tmeta grow"><b>{x.message}</b><span>{x.source === 'serveur' ? 'Serveur' : 'Navigateur'} · {x.page} · {x.hits} fois · {when(x.last_at)}</span></div>
            <button className="btn small ghost" type="button" onClick={() => navigator.clipboard.writeText(`${x.message}\n${x.page}\n${x.device}\n${x.detail}`).catch(() => setErr('Copie impossible sur cet appareil.'))}>Copier</button>
            <button className="btn small buy" type="button" onClick={() => resolveSiteError(admin, x.fingerprint).then(load).catch((e) => setErr(e.message))}>Réglé</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
