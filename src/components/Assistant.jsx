import { useState } from 'react'
import Mascot from './Mascot'

const k = (key) => `vibestore.tip.${key}`
const seen = (key) => { try { return localStorage.getItem(k(key)) === '1' } catch { return false } }

// VibeGirl, l'assistante des organisateurs : un conseil court selon l'étape, qu'on peut fermer.
export default function Assistant({ tip, children }) {
  const [hidden, setHidden] = useState(() => seen(tip))
  if (hidden) return null
  const close = () => { try { localStorage.setItem(k(tip), '1') } catch {} setHidden(true) }
  return (
    <aside className="assist" aria-label="Conseil de VibeGirl, ton assistante">
      <div className="assisttext">
        <b>VibeGirl, ton assistante</b>
        <p>{children}</p>
      </div>
      <Mascot variant="girl-up-top" mood="peek" size={76} fade />
      <button type="button" className="assistx" onClick={close} aria-label="Fermer ce conseil">×</button>
    </aside>
  )
}
