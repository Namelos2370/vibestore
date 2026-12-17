// Thème : « auto » suit le réglage du téléphone (clair/sombre, y compris le passage automatique jour/nuit), sinon clair ou sombre forcé.
import { useEffect, useState } from 'react'
const KEY = 'vibestore.theme'
export const THEMES = [['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']]
export function getThemePref() { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto' } catch { return 'auto' } }
const systemDark = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)').matches : true)
export function resolveTheme(pref = getThemePref()) { return pref === 'auto' ? (systemDark() ? 'dark' : 'light') : pref }
export function applyTheme(pref = getThemePref()) {
  const t = resolveTheme(pref)
  document.documentElement.dataset.theme = t
  const m = document.querySelector('meta[name="theme-color"]')
  if (m) m.setAttribute('content', t === 'light' ? '#F7F5FC' : '#0B0912')
}
export function setThemePref(p) { try { if (p === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p) } catch { /* stockage refusé */ } applyTheme(p) }
export function useTheme() {
  const [pref, setPref] = useState(getThemePref)
  useEffect(() => {
    applyTheme(pref)
    if (pref !== 'auto' || typeof matchMedia !== 'function') return undefined
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => applyTheme('auto')
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [pref])
  return [pref, (p) => { setThemePref(p); setPref(p) }]
}
