import { useState } from 'react'

// VibeFox (renard) et VibeBot (robot assistant). Images détourées dans /public/mascot, animations en CSS (silencieuses).
// variant : 'full' / 'bust' (VibeFox), 'bot-bag' / 'bot-pose' (VibeBot), 'girl-cheer' / 'girl-bust' (VibeGirl, concours), 'max-point' (VibeMax, musique et clips). mood : 'idle' (flotte), 'cheer' (saute de joie), 'peek' (petit balancement)
const NAMES = { bot: 'VibeBot, l’assistant de VibeStore', girl: 'VibeGirl, la mascotte des concours', max: 'VibeMax, la mascotte de la musique', fox: 'VibeFox, la mascotte de VibeStore' }
const IMG = {
  full: ['fox-full', 560, 1094], bust: ['fox-bust', 720, 938],
  'bot-bag': ['bot-bag', 520, 637], 'bot-pose': ['bot-pose', 520, 747],
  'max-present-top': ['max-present-top', 420, 486], 'girl-phone-top': ['girl-phone-top', 420, 520],
  'girl-up-top': ['girl-up-top', 420, 505], 'max-thumb-top': ['max-thumb-top', 420, 647],
  'girl-cheer': ['girl-cheer', 480, 735], 'girl-bust': ['girl-bust', 400, 555], 'max-point': ['max-point', 460, 643],
}
export default function Mascot({ variant = 'bust', mood = 'idle', size = 200, className = '', alt = '', fade = false }) {
  const [hop, setHop] = useState(false)
  const [file, iw, ih] = IMG[variant] || IMG.bust
  const src = `/mascot/${file}.webp`
  const ratio = ih / iw
  const w = size
  const h = Math.round(size * ratio)
  function tap() { setHop(true); setTimeout(() => setHop(false), 700) }
  return (
    <span className={`mascot m-${mood}${hop ? ' hop' : ''}${fade ? ' fade' : ''} ${className}`.trim()} style={{ width: w, height: h }} onClick={tap} role="img" aria-label={alt || NAMES[variant.split('-')[0]] || NAMES.fox}>
      <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" draggable="false" />
    </span>
  )
}

// En-tête de page : titre à gauche, personnage à droite
export function PageHead({ title, variant, size = 100, fade = false, left = false, children }) {
  return (
    <div className={`pagehead${left ? ' rev' : ''}`}>
      <div className="phtext"><h1 className="h1">{title}</h1>{children}</div>
      <Mascot variant={variant} mood="peek" size={size} fade={fade} />
    </div>
  )
}
