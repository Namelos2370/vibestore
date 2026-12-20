import { useState } from 'react'

// VibeFox (renard) et VibeBot (robot assistant). Images détourées dans /public/mascot, animations en CSS (silencieuses).
// variant : 'full' / 'bust' (VibeFox), 'bot-bag' / 'bot-pose' (VibeBot). mood : 'idle' (flotte), 'cheer' (saute de joie), 'peek' (petit balancement)
const IMG = {
  full: ['fox-full', 560, 1094], bust: ['fox-bust', 720, 938],
  'bot-bag': ['bot-bag', 520, 637], 'bot-pose': ['bot-pose', 520, 747],
}
export default function Mascot({ variant = 'bust', mood = 'idle', size = 200, className = '', alt = '' }) {
  const [hop, setHop] = useState(false)
  const [file, iw, ih] = IMG[variant] || IMG.bust
  const src = `/mascot/${file}.webp`
  const ratio = ih / iw
  const w = size
  const h = Math.round(size * ratio)
  function tap() { setHop(true); setTimeout(() => setHop(false), 700) }
  return (
    <span className={`mascot m-${mood}${hop ? ' hop' : ''} ${className}`.trim()} style={{ width: w, height: h }} onClick={tap} role="img" aria-label={alt || (variant.startsWith('bot') ? 'VibeBot, l’assistant de VibeStore' : 'VibeFox, la mascotte de VibeStore')}>
      <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" draggable="false" />
    </span>
  )
}
