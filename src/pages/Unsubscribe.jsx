import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { stopPromo } from '../lib/store'

export default function Unsubscribe() {
  usePageMeta({ title: 'Désinscription', description: 'Ne plus recevoir les offres par e-mail.', noindex: true })
  const [sp] = useSearchParams()
  const [state, setState] = useState('')
  const [err, setErr] = useState('')
  async function go() { setErr(''); setState('busy'); try { await stopPromo(sp.get('t')); setState('done') } catch (e) { setErr(e.message); setState('') } }
  return (
    <section className="panel acct">
      <h1 className="h1">{state === 'done' ? 'C’est fait' : 'Ne plus recevoir nos offres ?'}</h1>
      <p>{state === 'done' ? 'Tu ne recevras plus d’offres par e-mail. Les messages indispensables à ton compte et à tes achats continuent.' : 'Tu continueras à recevoir les messages indispensables à ton compte et à tes achats.'}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {state === 'done' ? <Link className="btn ghost" to="/">Retour à l’accueil</Link> : <button className="btn buy" type="button" disabled={state === 'busy'} onClick={go}>Me désinscrire</button>}
    </section>
  )
}
