import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useDb, catalog, fcfa, mmss } from '../lib/store'
import { AddButton, Cover, TrackRow, Empty, Clip, shareLink } from '../components/ui'
import { Icon, Verified } from '../components/Icon'
import { usePageMeta } from '../lib/seo'
import { coverUrl } from '../lib/store'

export default function Release() {
  const { id } = useParams()
  const [msg, setMsg] = useState('')
  const db = useDb()
  const { albums, tracks } = catalog(db)
  const al = albums.find((a) => a.id === id)
  usePageMeta(al ? { title: `${al.title} · ${al.artist.name}`, description: `Écoute un extrait de ${al.title} de ${al.artist.name} sur VibeStore et achète-le dès ${fcfa(al.price)}.`, image: al.coverPath ? coverUrl(al.coverPath) : undefined } : { title: 'Sortie introuvable', noindex: true })
  if (!al) return <Empty>Cette sortie n’existe pas ou n’est pas encore publiée. <Link to="/explorer">Retour au catalogue</Link></Empty>
  const list = tracks.filter((t) => t.albumId === al.id)
  const total = list.reduce((s, t) => s + t.duration, 0)

  return (
    <>
      <div className="relhead">
        <Cover album={al} size={180} />
        <div>
          <span className="eyebrow">{al.kind === 'album' ? 'Album' : 'Single'}</span>
          <h1 className="h1">{al.title}</h1>
          <p className="lead"><Link to={`/artiste/${al.artist.id}`}>{al.artist.name}</Link>{al.artist.verified && <Verified />} · {list.length} titre(s) · {mmss(total)}</p>
          <div className="row">
            <AddButton type="album" id={al.id} price={al.price} />
            <button className="btn ghost small" type="button" onClick={async () => { setMsg(await shareLink(al.title, al.artist.name, `/sortie/${al.id}`)); setTimeout(() => setMsg(''), 1800) }}><Icon name="share" size={16} /> Partager</button>
            <span className="muted">{msg || `${al.kind === 'album' ? 'Album complet' : 'Single'} · ${fcfa(al.price)}`}</span>
          </div>
        </div>
      </div>
      <ul className="tracks">{list.map((t) => <TrackRow key={t.id} t={t} showArtist={false} />)}</ul>
      {al.videoUrl && (
        <section>
          <h2>Clip</h2>
          <Clip url={al.videoUrl} />
        </section>
      )}
    </>
  )
}
