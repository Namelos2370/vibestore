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

/** Paiement refusé par GuTouch : garde la vraie réponse dans l'admin et renvoie un texte clair pour l'acheteur. */
export async function refused(where, tx, phone) {
  // anti-doublon de GuTouch (même opération renvoyée trop vite) : ce n'est pas une panne, donc ni journal ni alerte
  if (/op[eé]ration similaire/i.test(`${tx.raw || ''} ${JSON.stringify(tx.json || {})}`)) return 'Une demande identique vient d’être envoyée avec ce numéro. Si tu l’as déjà validée, ne repaie pas : vérifie d’abord qu’elle est bien comptée. Sinon, attends 5 minutes puis réessaie.'
  const e = env(), j = tx.json || {}
  // jamais d'identifiant, de mot de passe ni de numéro complet dans le journal
  const hide = (s) => [e.password, e.authPass, e.authUser, phone].filter((x) => x && String(x).length > 3).reduce((t, x) => t.split(String(x)).join('***'), String(s || ''))
  const raw = hide(tx.raw).replace(/<[^>]*>/g, ' ').replace(/\b[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '(réf)').replace(/\s+/g, ' ').trim()
  await logError(where, `Refus GuTouch (${tx.http}) : ${raw.slice(0, 220) || 'réponse vide'}`)
  const said = [j.message, j.detail, j.detailMessage, j.errorMessage, j.error_message, j.responseMessage].find((x) => typeof x === 'string' && x.trim()) || ''
  const ours = tx.http === 401 || tx.http === 403 || tx.http >= 500 || /login|password|mot de passe|agent|agence|agency|auth|\bip\b|service ?code|partner/i.test(said)
  if (ours) return 'Le paiement est momentanément indisponible. Aucun montant n’a été débité.'
  return hide(said).slice(0, 200) || 'Le paiement a été refusé par l’opérateur. Aucun montant n’a été débité.'
}
