import { useState } from 'react'

// VibeFox, la mascotte. Images détourées dans /public/mascot, animations en CSS (silencieuses).
// variant : 'full' (plein pied) ou 'bust' (buste). mood : 'idle' (flotte), 'cheer' (saute de joie), 'peek' (petit balancement)
export default function Mascot({ variant = 'bust', mood = 'idle', size = 200, className = '', alt = '' }) {
  const [hop, setHop] = useState(false)
  const src = `/mascot/fox-${variant}.webp`
  const ratio = variant === 'full' ? 1094 / 560 : 938 / 720
  const w = size
  const h = Math.round(size * ratio)
  function tap() { setHop(true); setTimeout(() => setHop(false), 700) }
  return (
    <span className={`mascot m-${mood}${hop ? ' hop' : ''} ${className}`.trim()} style={{ width: w, height: h }} onClick={tap} role="img" aria-label={alt || 'VibeFox, la mascotte de VibeStore'}>
      <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" draggable="false" />
    </span>
  )
}
