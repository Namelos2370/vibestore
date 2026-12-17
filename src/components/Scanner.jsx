import { useEffect, useRef, useState } from 'react'
import { checkinTicket } from '../lib/store'
import { fmtDate } from './contest'

const MSG = {
  ok: ['Entrée validée', 'ok'],
  used: ['Billet déjà utilisé', 'bad'],
  invalid: ['Billet invalide', 'bad'],
  other_event: ['Billet d’un autre événement', 'bad'],
}

/** Contrôle à l'entrée : caméra (QR code) ou saisie du code à la main. */
export default function Scanner({ user, event }) {
  const video = useRef(null)
  const stream = useRef(null)
  const raf = useRef(0)
  const last = useRef({ code: '', at: 0 })
  const [on, setOn] = useState(false)
  const [code, setCode] = useState('')
  const [res, setRes] = useState(null)
  const [err, setErr] = useState('')
  const [count, setCount] = useState(0)

  async function check(c) {
    try {
      const r = await checkinTicket(user, event.id, c)
      setRes(r); setErr('')
      if (r.result === 'ok') setCount((n) => n + 1)
      if (navigator.vibrate) navigator.vibrate(r.result === 'ok' ? 80 : [120, 60, 120])
    } catch (x) { setErr(x.message) }
  }
  function stop() {
    cancelAnimationFrame(raf.current)
    if (stream.current) stream.current.getTracks().forEach((t) => t.stop())
    stream.current = null; setOn(false)
  }
  useEffect(() => stop, [])
  async function start() {
    setErr('')
    try {
      const jsQR = (await import('jsqr')).default
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      const v = video.current
      v.srcObject = stream.current; await v.play(); setOn(true)
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true })
      const tick = () => {
        if (v.readyState >= 2 && v.videoWidth) {
          cv.width = v.videoWidth; cv.height = v.videoHeight
          cx.drawImage(v, 0, 0)
          const q = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height)
          const now = Date.now()
          if (q && q.data && (q.data !== last.current.code || now - last.current.at > 4000)) { last.current = { code: q.data, at: now }; check(q.data) }
        }
        raf.current = requestAnimationFrame(tick)
      }
      tick()
    } catch { setErr('Caméra indisponible : autorise-la dans le navigateur, ou saisis le code du billet ci-dessous.') }
  }
  const m = res && MSG[res.result]
  return (
    <section className="panel">
      <h2>Contrôle à l’entrée</h2>
      <p className="muted small">Scanne le QR code du billet avec la caméra de ce téléphone. Un billet n’entre qu’une seule fois. {count > 0 && <b>{count} entrée(s) validée(s) depuis l’ouverture de cet écran.</b>}</p>
      <video ref={video} className="scanvideo" playsInline muted style={{ display: on ? 'block' : 'none' }} />
      <div className="row wrap">
        {on ? <button className="btn ghost" type="button" onClick={stop}>Arrêter la caméra</button> : <button className="btn buy" type="button" onClick={start}>Scanner avec la caméra</button>}
      </div>
      <form className="row wrap" onSubmit={(e) => { e.preventDefault(); if (code.trim()) { check(code); setCode('') } }}>
        <label className="field grow"><span>Ou saisis le code du billet</span><input id="tcode" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder="ABCD-1234-EF56" /></label>
        <button className="btn ghost" type="submit">Vérifier</button>
      </form>
      {err && <p className="err" role="alert">{err}</p>}
      {m && <div className={'scanres ' + m[1]} role="status"><b>{m[0]}</b>{res.type && <span>{res.type}</span>}{res.result === 'used' && res.usedAt ? <span>Déjà scanné le {fmtDate(res.usedAt)}</span> : null}</div>}
    </section>
  )
}
