// Journal des erreurs du serveur (fichier interne, pas une route) : visible dans l'admin, avec une alerte par e-mail.
// Variable Vercel facultative : ALERT_EMAIL (par défaut l'adresse de contact).
import { SB_URL, env, serviceHeaders } from './_gutouch.js'

/** Ne lève jamais d'erreur. `where` = nom de la fonction, `err` = erreur ou texte. */
export async function logError(where, err) {
  const msg = `[${where}] ${String((err && err.message) || err)}`.slice(0, 300)
  console.error(msg, (err && err.stack) || '')
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/log_app_error`, { method: 'POST', headers: serviceHeaders(env().service), body: JSON.stringify({ p_message: msg, p_detail: String((err && err.stack) || '').slice(0, 1500), p_page: '/api/' + where }), signal: AbortSignal.timeout(4000) })
    if (r.ok && (await r.json()) === true) { const { sendAlert } = await import('./_mail.js'); await sendAlert(msg) }
  } catch { /* le journal ne doit jamais gêner la réponse */ }
}
