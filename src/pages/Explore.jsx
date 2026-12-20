import { PageHead } from '../components/Mascot'
import { usePageMeta } from '../lib/seo'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDb, catalog, likeCount, artistLine, photoUrl } from '../lib/store'
import { AlbumCard, TrackRow, Empty, MediaSwitch } from '../components/ui'
import { Icon, Verified } from '../components/Icon'

export default function Explore() {
  usePageMeta({ title: 'Explorer la musique', description: 'Parcours les sons, artistes et sorties disponibles sur VibeStore.' })
  const db = useDb()
  const { soundAlbums: albums, sounds: tracks, artists } = catalog(db)
  const [q, setQ] = useState('')
  const s = q.trim().toLowerCase()
  const score = (t) => (t.plays || 0) + 3 * likeCount(db, t.id) // popularité : écoutes + j’aime (pondérés)
  const stats = useMemo(() => {
    const m = {}
    tracks.forEach((t) => { const x = m[t.artistId] || (m[t.artistId] = { plays: 0, likes: 0, score: 0 }); x.plays += t.plays || 0; x.likes += likeCount(db, t.id); x.score += score(t) })
    return m
  }, [tracks, db.likeCounts]) // eslint-disable-line
  const artistScore = (a) => stats[a.id]?.score || 0
  const albumScore = (al) => tracks.filter((t) => t.albumId === al.id).reduce((n, t) => n + score(t), 0)
  const f = useMemo(() => ({
    tracks: tracks.filter((t) => !s || (t.title + ' ' + artistLine(t) + ' ' + t.album.title).toLowerCase().includes(s)),
    albums: albums.filter((a) => !s || (a.title + ' ' + a.artist.name).toLowerCase().includes(s)),
    artists: artists.filter((a) => !s || a.name.toLowerCase().includes(s)),
  }), [s, tracks, albums, artists])
  f.tracks = [...f.tracks].sort((a, b) => score(b) - score(a))
  f.albums = [...f.albums].sort((a, b) => albumScore(b) - albumScore(a))
  f.artists = [...f.artists].sort((a, b) => artistScore(b) - artistScore(a) || a.name.localeCompare(b.name))

  const [all, setAll] = useState({})
  const toggle = (k) => setAll((x) => ({ ...x, [k]: !x[k] }))
  const newest = useMemo(() => [...albums].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), [albums])
  const topTracks = f.tracks.slice(0, 10)

  /** Une rangée : défile de côté, ou s'étale en grille avec « Voir tout ». */
  const Row = ({ id, title, count, children, grid }) => (
    <section className="mrowsec">
      <div className="mrowhead">
        <h2>{title}</h2>
        {count > 3 && <button type="button" className="linkbtn" onClick={() => toggle(id)}>{all[id] ? 'Réduire' : 'Voir tout'}</button>}
      </div>
      <div className={(grid ? 'mgrid' : 'mscroll') + (all[id] ? ' open' : '')}>{children}</div>
    </section>
  )
  const Round = ({ a }) => {
    const img = photoUrl(a.photoPath)
    return (
      <Link to={`/artiste/${a.id}`} className="round">
        <span className="rphoto">{img ? <img src={img} alt="" loading="lazy" decoding="async" /> : <b>{(a.name || '?').charAt(0).toUpperCase()}</b>}</span>
        <span className="rname">{a.name}{a.verified && <Verified />}</span>
        {stats[a.id] && <small>{stats[a.id].plays} écoutes</small>}
      </Link>
    )
  }

  return (
    <>
      <PageHead title="Musique" variant="max-point" size={84} />
      <MediaSwitch />
      <label className="field">
        <span>Rechercher un titre, un album ou un artiste</span>
        <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex. Bikutsi, Nadège…" />
      </label>

      {s ? (
        <>
          <section><h2>Artistes</h2>{f.artists.length ? <div className="mscroll">{f.artists.map((a) => <Round key={a.id} a={a} />)}</div> : <Empty>Aucun artiste trouvé.</Empty>}</section>
          <section><h2>Albums et singles</h2>{f.albums.length ? <div className="grid">{f.albums.map((al) => <AlbumCard key={al.id} al={al} />)}</div> : <Empty>Aucune sortie trouvée.</Empty>}</section>
          <section><h2>Titres</h2>{f.tracks.length ? <ul className="tracks">{f.tracks.map((t) => <TrackRow key={t.id} t={t} />)}</ul> : <Empty>Aucun titre trouvé.</Empty>}</section>
        </>
      ) : albums.length === 0 && artists.length === 0 ? (
        <Empty>Le catalogue est vide pour le moment. Reviens bientôt.</Empty>
      ) : (
        <>
          {newest.length > 0 && <Row id="new" title="Nouveautés" count={newest.length} grid={all.new}>{newest.slice(0, all.new ? 60 : 10).map((al) => <AlbumCard key={al.id} al={al} />)}</Row>}
          {f.artists.length > 0 && <Row id="art" title="Artistes" count={f.artists.length} grid={all.art}>{f.artists.slice(0, all.art ? 100 : 12).map((a) => <Round key={a.id} a={a} />)}</Row>}
          {f.albums.some((al) => albumScore(al) > 0) && <Row id="alb" title="Populaires" count={f.albums.length} grid={all.alb}>{f.albums.slice(0, all.alb ? 60 : 10).map((al) => <AlbumCard key={al.id} al={al} />)}</Row>}
          {f.tracks.length > 0 && (
            <section>
              <div className="mrowhead">
                <h2>Titres les plus aimés</h2>
                {f.tracks.length > 10 && <button type="button" className="linkbtn" onClick={() => toggle('trk')}>{all.trk ? 'Réduire' : 'Voir tout'}</button>}
              </div>
              <ul className="tracks">{(all.trk ? f.tracks : topTracks).map((t) => <TrackRow key={t.id} t={t} />)}</ul>
            </section>
          )}
        </>
      )}
    </>
  )
}
