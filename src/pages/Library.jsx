import { usePageMeta } from '../lib/seo'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useDb, useUser, catalog, owns, fcfa, myLikes } from '../lib/store'
import { trackAudioUrl } from '../lib/store'
import { useState } from 'react'
import { useOffline, saveOffline, removeOffline } from '../lib/offline'
import { AlbumCard, TrackRow, Empty, ClipCard, MusicTabs } from '../components/ui'

export default function Library() {
  usePageMeta({ title: 'Ma musique', description: 'Ta musique achetée, écoutable aussi hors ligne.', noindex: true })
  const db = useDb()
  const user = useUser()
  const [sp] = useSearchParams()
  const [clip, setClip] = useState(null)
  const off = useOffline()
  const [offErr, setOffErr] = useState('')
  if (!user) return <Navigate to="/compte" replace />
  const { soundAlbums: albums, tracks: allTracks, clips: allClips } = catalog(db)
  const tracks = allTracks.filter((t) => !allClips.includes(t))
  const myTracks = tracks.filter((t) => owns(db, user, { type: 'track', id: t.id }))
  const myClips = allClips.filter((t) => owns(db, user, { type: 'track', id: t.id }))
  const favs = myLikes(db, user)
  const favTracks = favs.map((id) => tracks.find((t) => t.id === id)).filter(Boolean)
  const myAlbums = albums.filter((a) => owns(db, user, { type: 'album', id: a.id }))
  const history = db.purchases.filter((p) => p.userId === user.id).sort((a, b) => b.at - a.at)
  const nameOf = (p) => (p.itemType === 'album' ? db.albums.find((a) => a.id === p.itemId)?.title : db.tracks.find((t) => t.id === p.itemId)?.title) || '—'

  return (
    <>
      <h1 className="h1">Ma musique</h1>
      <MusicTabs />
      {sp.get('achat') === 'ok' && <p className="ok" role="status">Merci pour ton achat ! Tes titres sont disponibles en écoute complète et en téléchargement.</p>}

      {favTracks.length > 0 && (
        <section>
          <h2>{user.role === 'artist' ? 'Titres appréciés' : 'Favoris'}</h2>
          <ul className="tracks">{favTracks.map((t) => <TrackRow key={t.id} t={t} />)}</ul>
        </section>
      )}
      <section>
        <h2>Albums achetés</h2>
        {myAlbums.length ? <div className="grid">{myAlbums.map((al) => <AlbumCard key={al.id} al={al} />)}</div> : <Empty>Aucun album pour l’instant.</Empty>}
      </section>
      <section>
        <h2>Sons achetés</h2>
        {myTracks.length > 0 && off.supported && (
          <div className="offbar">
            <p className="muted small">Enregistre tes sons dans ton téléphone pour les écouter sans réseau ni données mobiles.</p>
            <button className="btn small buy" type="button" disabled={myTracks.every((t) => off.ids.has(t.id))} onClick={async () => {
              setOffErr('')
              for (const t of myTracks) { if (off.ids.has(t.id)) continue; try { await saveOffline(t.id, () => trackAudioUrl(t, 'full', { download: true })) } catch (e) { setOffErr(e.message); break } }
            }}>{myTracks.every((t) => off.ids.has(t.id)) ? 'Tout est disponible hors ligne' : 'Tout enregistrer hors ligne'}</button>
          </div>
        )}
        {offErr && <p className="err" role="alert">{offErr}</p>}
        {myTracks.length ? (
          <ul className="tracks">
            {myTracks.map((t) => (
              <div key={t.id} className="withdl">
                <TrackRow t={t} />
                {off.supported && (off.ids.has(t.id)
                  ? <button className="btn small ghost offok" type="button" title="Retirer de ce téléphone" onClick={() => removeOffline(t.id)}>Hors ligne ✓</button>
                  : <button className="btn small ghost" type="button" disabled={off.busy.has(t.id)} onClick={async () => { setOffErr(''); try { await saveOffline(t.id, () => trackAudioUrl(t, 'full', { download: true })) } catch (e) { setOffErr(e.message) } }}>{off.busy.has(t.id) ? 'Enregistrement…' : 'Hors ligne'}</button>)}
                <button className="btn small ghost" type="button" onClick={async () => { try { const u = await trackAudioUrl(t, 'full', { download: true }); const a = document.createElement('a'); a.href = u; a.download = `${t.artist.name} - ${t.title}`; document.body.appendChild(a); a.click(); a.remove() } catch (e) { window.alert(e.message) } }}>Télécharger</button>
              </div>
            ))}
          </ul>
        ) : <Empty>Tu n’as pas encore acheté de titre. <Link to="/explorer">Explorer le catalogue</Link></Empty>}
        <p className="muted small">Les titres sans fichier audio envoyé jouent un son de test.</p>
      </section>
      <section>
        <h2>Clips achetés</h2>
        {myClips.length ? (
          <div className="clipgrid">
            {myClips.map((t) => (
              <div key={t.id}>
                <ClipCard t={t} />
                <div className="row">
                  <button className="btn small buy" type="button" onClick={async () => { try { setClip({ title: t.title, url: await trackAudioUrl(t, 'full') }) } catch (e) { window.alert(e.message) } }}>Regarder le clip</button>
                  <button className="btn small ghost" type="button" onClick={async () => { try { const u = await trackAudioUrl(t, 'full', { download: true }); const a = document.createElement('a'); a.href = u; a.download = `${t.artist.name} - ${t.title}`; document.body.appendChild(a); a.click(); a.remove() } catch (e) { window.alert(e.message) } }}>Télécharger</button>
                </div>
              </div>
            ))}
          </div>
        ) : <Empty>Tu n’as pas encore acheté de clip. <Link to="/explorer">Explorer le catalogue</Link></Empty>}
      </section>
      <section>
        <h2>Historique des achats</h2>
        {history.length ? (
          <ul className="tracks">
            {history.map((p) => (
              <li key={p.id} className="track simple">
                <div className="tmeta"><b>{nameOf(p)}</b><span>{new Date(p.at).toLocaleDateString('fr-FR')} · {p.method === 'momo' ? 'MTN Mobile Money' : p.method === 'om' ? 'Orange Money' : 'Carte'}</span></div>
                <span className="price">{fcfa(p.amount)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Aucun achat.</Empty>}
      </section>
      {clip && (
        <div className="clipmodal" role="dialog" aria-label={`Clip : ${clip.title}`} onClick={() => setClip(null)}>
          <div className="cbox" onClick={(e) => e.stopPropagation()}>
            <video src={clip.url} controls autoPlay playsInline />
            <button className="btn ghost" type="button" onClick={() => setClip(null)}>Fermer</button>
          </div>
        </div>
      )}
    </>
  )
}
