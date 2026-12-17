import { useEffect, useState } from 'react'

/** QR code d'un billet (généré dans le navigateur, rien n'est envoyé à un service externe). */
export default function Qr({ text, size = 220 }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let off = false
    import('qrcode').then((m) => (m.default || m).toDataURL(text, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' })).then((u) => { if (!off) setSrc(u) }).catch(() => {})
    return () => { off = true }
  }, [text, size])
  return src ? <img className="qrimg" src={src} width={size} height={size} alt={`QR code du billet ${text}`} /> : <span className="qrimg ph" style={{ width: size, height: size }} aria-hidden="true" />
}
