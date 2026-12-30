// Decides what a watch screen shows from three inputs: the reply of the side service (if any), whether the request
// failed outright (phone out of reach, Zepp app closed, timeout), and the saved last good reply.

import { ERR, FRESH_SECONDS } from './constants.js'
import { isObject } from './parse.js'

/** Screen modes. */
export const MODE = {
  loading: 'loading',
  data: 'data',
  error: 'error',
  connect: 'connect',
}

/** The message shown when there is nothing saved to fall back to. */
const ERROR_KEYS = {
  unreachable: 'error_phone',
  offline: 'error_network',
  rate: 'error_rate',
  scope: 'error_forbidden',
  server: 'error_server',
  unread: 'error_unread',
}

/** The one line shown with a saved answer, saying why it is not a new one. */
const STALE_KEYS = {
  unreachable: 'stale_phone',
  offline: 'stale_network',
  rate: 'stale_rate',
  scope: 'stale_forbidden',
  server: 'stale_server',
  unread: 'stale_unread',
}

function atOf(data) {
  return typeof data.at === 'number' && isFinite(data.at) ? data.at : null
}

/**
 * True when a saved reply is young enough that Crossly would hand back the same answer: a list opened from Today
 * then draws from it and asks for nothing.
 */
export function isFresh(cached, now) {
  if (!isObject(cached)) return false
  const at = atOf(cached)
  if (at === null || typeof now !== 'number') return false
  const age = now - at
  return age >= 0 && age < FRESH_SECONDS
}

/**
 * @param {object} input
 * @param {object|null} input.reply what the side service answered, if it answered
 * @param {boolean} input.failed true when the request itself failed (no answer from the phone)
 * @param {object|null} input.cached the last good reply from lib/cache.js
 * @returns {{ mode: string, data?: object, stale?: boolean, at?: number|null, noteKey?: string|null,
 *            messageKey?: string, retry?: number, need?: string, save?: boolean, forget?: boolean }}
 */
export function resolveView(input) {
  const reply = isObject(input.reply) ? input.reply : null
  const cached = isObject(input.cached) ? input.cached : null

  if (reply && reply.ok === 1) {
    return { mode: MODE.data, data: reply, stale: false, at: atOf(reply), noteKey: null, save: true }
  }

  if (reply && reply.ok === 0 && reply.err === ERR.auth) {
    // The token is missing, revoked or expired: back to Not connected, and drop an answer that is not ours to show.
    return { mode: MODE.connect, forget: true }
  }

  // Still waiting for the first answer.
  if (!reply && !input.failed) {
    if (cached) return { mode: MODE.data, data: cached, stale: true, at: atOf(cached), noteKey: 'stale_updating' }
    return { mode: MODE.loading }
  }

  const known = reply && typeof reply.err === 'string' && Object.prototype.hasOwnProperty.call(ERROR_KEYS, reply.err)
  const reason = known ? reply.err : reply ? 'server' : 'unreachable'
  const retry = reply && typeof reply.retry === 'number' ? reply.retry : null
  const need = reply && typeof reply.need === 'string' ? reply.need : null

  const view = cached
    ? { mode: MODE.data, data: cached, stale: true, at: atOf(cached), noteKey: STALE_KEYS[reason] }
    : { mode: MODE.error, messageKey: ERROR_KEYS[reason] }
  if (retry !== null) view.retry = retry
  if (need !== null) view.need = need
  return view
}

/** Whole minutes to wait for a rate limit, at least 1. */
export function retryMinutes(seconds) {
  if (typeof seconds !== 'number' || !isFinite(seconds) || seconds <= 0) return 1
  return Math.max(1, Math.ceil(seconds / 60))
}
