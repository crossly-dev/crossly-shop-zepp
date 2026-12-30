// Maps HTTP outcomes to the few failure kinds the watch can explain.
//
// The status decides. 401 = the token is dead, 403 = the token holds none of the read scopes, 429 = slow down,
// anything else that is not a 2xx (a 404 while the route is not live yet, a 5xx) = Crossly could not load it.
// `message` is never read: it is for people and may change.

import { ERR } from './constants.js'
import { isObject, num, obj, str } from './parse.js'

const DEFAULT_RETRY_SECONDS = 60
const MAX_RETRY_SECONDS = 3600

/** null for a 2xx status, else the failure kind. */
export function kindForStatus(status) {
  if (typeof status !== 'number' || !isFinite(status)) return ERR.offline
  if (status >= 200 && status < 300) return null
  if (status === 401) return ERR.auth
  if (status === 403) return ERR.scope
  if (status === 429) return ERR.rate
  if (status === 0) return ERR.offline
  return ERR.server
}

/**
 * The failure kind when the phone gave no status at all but the body is an error. Used only as a fallback.
 * The rate limiter's body has `error` as a string ("Too Many Requests"), not as an object.
 */
export function kindForErrorBody(body) {
  if (!isObject(body)) return null
  if (typeof body.error === 'string') {
    return /too many|rate/i.test(body.error) || num(body, 'retryAfter') !== null ? ERR.rate : ERR.server
  }
  const error = obj(body, 'error')
  if (!error) return null
  const code = (str(error, 'code') || '').toLowerCase()
  if (/unauth|invalid_token|missing_authorization|token_expired|token_revoked/.test(code)) return ERR.auth
  if (/forbidden|scope|permission/.test(code)) return ERR.scope
  if (/rate|too_many/.test(code)) return ERR.rate
  return ERR.server
}

function headerValue(headers, name) {
  if (!isObject(headers)) return null
  if (typeof headers.get === 'function') {
    try {
      const value = headers.get(name)
      if (value !== null && value !== undefined) return String(value)
    } catch (e) {
      // fall through to the plain object lookup
    }
  }
  const wanted = name.toLowerCase()
  const keys = Object.keys(headers)
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === wanted) {
      const value = headers[keys[i]]
      return Array.isArray(value) ? String(value[0]) : String(value)
    }
  }
  return null
}

/**
 * Seconds to wait after a 429: the Retry-After header, else `retryAfter` in the body (top level in the rate
 * limiter's own body, or inside an error object), else one minute.
 */
export function retryAfterSeconds(headers, body) {
  let seconds = null
  const header = headerValue(headers, 'retry-after')
  if (header !== null && /^\s*\d+(\.\d+)?\s*$/.test(header)) seconds = Number(header)
  if (seconds === null) seconds = num(body, 'retryAfter')
  if (seconds === null) {
    const error = obj(body, 'error')
    seconds = num(obj(error, 'details'), 'retryAfter')
    if (seconds === null) seconds = num(error, 'retryAfter')
  }
  if (seconds === null || !(seconds > 0)) seconds = DEFAULT_RETRY_SECONDS
  return Math.min(MAX_RETRY_SECONDS, Math.max(1, Math.ceil(seconds)))
}

/** The scope a 403 says is missing (`error.required`), when it is one of the buyer read scopes; else null. */
export function requiredScope(body) {
  const required = str(obj(body, 'error'), 'required')
  return required !== null && /^buyer:[a-z-]+:read$/.test(required) ? required : null
}
