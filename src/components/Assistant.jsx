import { useState } from 'react'
import Mascot from './Mascot'
import { useAssistant } from '../lib/assistant'

const k = (key) => `vibestore.tip.${key}`
const seen = (key) => { try { return localStorage.getItem(k(key)) === '1' } catch { return false } }

// L'assistant des organisateurs (VibeGirl par défaut, au choix dans le menu) : un conseil court selon l'étape, qu'on peut fermer.
export default function Assistant({ tip, children }) {
  const [a] = useAssistant()
  const pose = a.poses[[...tip].reduce((t, c) => t + c.charCodeAt(0), 0) % a.poses.length]
  const [hidden, setHidden] = useState(() => seen(tip))
  if (hidden) return null
  const close = () => { try { localStorage.setItem(k(tip), '1') } catch {} setHidden(true) }
  return (
    <aside className={`assist${a.left ? ' rev' : ''}`} aria-label={`Conseil de ${a.name}`}>
      <div className="assisttext">
        <b>{a.name}, ton assistant{a.fem ? 'e' : ''}</b>
        <p>{children}</p>
      </div>
      <Mascot variant={pose} mood="peek" size={a.id === 'bot' ? 62 : 76} fade={a.fade} />
      <button type="button" className="assistx" onClick={close} aria-label="Fermer ce conseil">×</button>
    </aside>
  )
}
