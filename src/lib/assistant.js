// Choix de l'assistant des organisateurs (par appareil). VibeGirl par défaut.
import { useEffect, useState } from 'react'
const KEY = 'vibestore.assistant'
export const ASSISTANTS = [
  { id: 'girl', name: 'VibeGirl', fem: true, variant: 'girl-up-top', poses: ['girl-up-top', 'girl-phone-top'], fade: true, thumb: 'girl-bust' },
  { id: 'max', name: 'VibeMax', fem: false, variant: 'max-present-top', poses: ['max-present-top', 'max-thumb-top', 'max-point'], fade: true, left: true, thumb: 'max-point' },
  { id: 'bot', name: 'VibeBot', fem: false, variant: 'bot-pose', poses: ['bot-pose', 'bot-bag'], fade: false, thumb: 'bot-pose' },
  { id: 'fox', name: 'VibeFox', fem: false, variant: 'bust', poses: ['bust'], fade: false, thumb: 'bust' },
]
export const DEFAULT_ASSISTANT = 'girl'
export function getAssistantId() {
  try { const v = localStorage.getItem(KEY); return ASSISTANTS.some((a) => a.id === v) ? v : DEFAULT_ASSISTANT } catch { return DEFAULT_ASSISTANT }
}
export function setAssistantId(id) {
  try { localStorage.setItem(KEY, id) } catch { /* stockage refusé */ }
  window.dispatchEvent(new Event('vibestore:assistant'))
}
export function useAssistant() {
  const [id, setId] = useState(getAssistantId)
  useEffect(() => {
    const on = () => setId(getAssistantId())
    window.addEventListener('vibestore:assistant', on)
    window.addEventListener('storage', on)
    return () => { window.removeEventListener('vibestore:assistant', on); window.removeEventListener('storage', on) }
  }, [])
  return [ASSISTANTS.find((a) => a.id === id) || ASSISTANTS[0], setAssistantId]
}
