import { Link } from 'react-router-dom'
import { usePageMeta } from '../lib/seo'
import { useDb, useUser, myTickets, fcfa } from '../lib/store'
import { Empty } from '../components/ui'
import Qr from '../components/Qr'
import { fmtDay, evPlace } from '../components/contest'

const pretty = (c) => c.replace(/(.{4})/g, '$1 ').trim()

export default function MyTickets() {
  usePageMeta({ title: 'Mes billets', description: 'Tes billets d’événements avec QR code.', noindex: true })
  const db = useDb()
  const user = useUser()
  if (!user) return <><h1 className="h1">Mes billets</h1><p>Connecte-toi pour retrouver tes billets.</p><Link className="btn buy" to="/compte">Connexion / Inscription</Link></>
  const list = myTickets(db, user)
  return (
    <>
      <h1 className="h1">Mes billets</h1>
      <p className="muted">Présente le QR code à l’entrée (luminosité de l’écran au maximum). Un billet n’entre qu’une seule fois : ne le partage pas en photo.</p>
      {list.length === 0 ? <Empty>Tu n’as pas encore de billet. <Link to="/billets">Voir les événements</Link></Empty> : (
        <div className="cgrid">
          {list.map((t) => {
            const e = db.events.find((x) => x.id === t.eventId)
            const ty = db.ticketTypes.find((x) => x.id === t.typeId)
            return (
              <section key={t.id} className={'panel ticket' + (t.status === 'used' ? ' used' : '')}>
                <b>{e ? e.title : 'Événement'}</b>
                <span className="muted small">{e ? fmtDay(e.start) : ''}{e && evPlace(e) ? ` · ${evPlace(e)}` : ''}</span>
                <span className="small">{ty ? ty.name : 'Billet'} · {t.price ? fcfa(t.price) : 'Gratuit'}</span>
                <div className="qrbox"><Qr text={t.code} />{t.status === 'used' && <span className="qrused">Utilisé</span>}</div>
                <code className="tcodeline">{pretty(t.code)}</code>
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
