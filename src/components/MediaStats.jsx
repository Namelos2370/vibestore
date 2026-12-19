import { useState } from 'react'
import { isClip, likeCount, commentCount, fcfa } from '../lib/store'

const n = (v) => new Intl.NumberFormat('fr-FR').format(v || 0)

/** Statistiques des clips et des sons : totaux, puis détail titre par titre. */
export default function MediaStats({ db, tracks, showArtist = false }) {
  const [media, setMedia] = useState('clip')
  const sales = (t) => db.purchases.filter((p) => p.itemType === 'track' && p.itemId === t.id)
  const row = (t) => ({ t, views: t.plays || 0, likes: likeCount(db, t.id), comments: commentCount(db, t.id), sold: sales(t).length, money: sales(t).reduce((s, p) => s + p.amount, 0) })
  const sum = (list) => list.reduce((a, r) => ({ views: a.views + r.views, likes: a.likes + r.likes, comments: a.comments + r.comments, sold: a.sold + r.sold, money: a.money + r.money }), { views: 0, likes: 0, comments: 0, sold: 0, money: 0 })
  const clips = tracks.filter(isClip).map(row)
  const sounds = tracks.filter((t) => !isClip(t)).map(row)
  const list = (media === 'clip' ? clips : sounds).sort((a, b) => b.views - a.views)
  const tot = sum(list)
  const word = media === 'clip' ? 'Vues' : 'Écoutes'
  return (
    <section className="panel">
      <h2>Statistiques</h2>
      <div className="mediaswitch" role="tablist" aria-label="Type de contenu">
        <button type="button" role="tab" aria-selected={media === 'clip'} className={media === 'clip' ? 'on' : ''} onClick={() => setMedia('clip')}>Clips ({clips.length})</button>
        <button type="button" role="tab" aria-selected={media === 'sound'} className={media === 'sound' ? 'on' : ''} onClick={() => setMedia('sound')}>Sons ({sounds.length})</button>
      </div>
      <div className="stats">
        <div className="stat"><span>{word}</span><b>{n(tot.views)}</b></div>
        <div className="stat"><span>J’aime</span><b>{n(tot.likes)}</b></div>
        {media === 'clip' && <div className="stat"><span>Commentaires</span><b>{n(tot.comments)}</b></div>}
        <div className="stat"><span>Ventes</span><b>{n(tot.sold)}</b></div>
        {tot.money > 0 && <div className="stat"><span>Chiffre d’affaires</span><b>{fcfa(tot.money)}</b></div>}
      </div>
      {list.length ? (
        <div className="tblwrap">
          <table className="mstats">
            <thead><tr><th>Titre</th><th>{word}</th><th>J’aime</th>{media === 'clip' && <th>Comm.</th>}<th>Ventes</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.t.id}>
                  <td>{r.t.title}{showArtist && r.t.artist ? <small> · {r.t.artist.name}</small> : null}</td>
                  <td>{n(r.views)}</td><td>{n(r.likes)}</td>{media === 'clip' && <td>{n(r.comments)}</td>}<td>{n(r.sold)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">Aucun {media === 'clip' ? 'clip' : 'son'} pour le moment.</p>}
    </section>
  )
}
