import { useState } from 'react'
import { makeBackup } from '../lib/store'

const KEY = 'vibestore.backup'
const WEEK = 7 * 864e5
const lastAt = () => { try { return Number(localStorage.getItem(KEY)) || 0 } catch { return 0 } }

/** Admin : fabrique un fichier avec toutes les données, à garder hors du site (Drive, ordinateur). */
export default function BackupCard({ admin }) {
  const [last, setLast] = useState(lastAt)
  const [step, setStep] = useState('')
  const [file, setFile] = useState(null)
  const [err, setErr] = useState('')
  const late = Date.now() - last > WEEK

  async function create() {
    setErr(''); setFile(null); setStep('Préparation…')
    try {
      const b = await makeBackup(admin, (done, total) => setStep(`Préparation… ${done} / ${total}`))
      const d = new Date(), p = (n) => String(n).padStart(2, '0')
      setFile({ rows: b.rows, blob: new File([JSON.stringify(b.data)], `vibestore-sauvegarde-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}h${p(d.getMinutes())}.json`, { type: 'application/json' }) })
    } catch (x) { setErr(x.message) } finally { setStep('') }
  }
  async function save() {
    setErr('')
    const f = file.blob
    try {
      // sur téléphone : feuille de partage (Fichiers, Drive…) ; sinon téléchargement classique
      if (/iPhone|iPad|Android/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] })
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000) }
    } catch (x) { if (x.name !== 'AbortError') setErr('Enregistrement impossible sur cet appareil. Réessaie depuis un ordinateur.'); return }
    const t = Date.now(); setLast(t); try { localStorage.setItem(KEY, String(t)) } catch { /* stockage indisponible */ }
  }
  const size = file ? file.blob.size : 0
  return (
    <section className="panel">
      <h2>Sauvegarde {late && <span className="mbadge warn">À faire</span>}</h2>
      <p className="muted small">{last ? `Dernière sauvegarde depuis cet appareil : ${new Date(last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Aucune sauvegarde faite depuis cet appareil.'} Fais-en une par semaine. Le fichier contient les ventes, votes, billets, comptes, artistes et concours, mais pas les mots de passe ni les fichiers audio, vidéo et images.</p>
      {err && <p className="err" role="alert">{err}</p>}
      {file && <p className="ok" role="status">Sauvegarde prête et vérifiée : {file.rows.toLocaleString('fr-FR')} lignes, {size > 1e6 ? (size / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(size / 1000)) + ' Ko'}.</p>}
      <div className="row wrap">
        {file && <button className="btn buy small" type="button" onClick={save}>Enregistrer le fichier</button>}
        <button className={'btn small ' + (file ? 'ghost' : 'buy')} type="button" disabled={!!step} onClick={create}>{step || (file ? 'Recommencer' : 'Créer une sauvegarde')}</button>
      </div>
      <p className="muted small">Ce fichier contient des e-mails et des numéros de téléphone : garde-le dans un endroit privé et ne l’envoie à personne.</p>
    </section>
  )
}
