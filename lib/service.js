// What the side service does for the watch: make the ONE call, reduce the answer to what a screen shows, and say
// plainly what went wrong. Pure logic over an injected http client (lib/http.js).
//
//   GET /v1/buyer/glance?orders=10&limit=5
//     orders       buyer:orders:read      offers          buyer:offers:read
//     priceDrops   buyer:wishlist:read    unreadMessages  buyer:profile:read
//   A section whose scope the token does not hold is null in the answer, not an error.
//
// Replies to the watch:
//   success  { ok: 1, at, h?, o?, f?, d?, u? }      see lib/glance.js for the packed keys
//   failure  { ok: 0, err, retry?, need? }          err = auth | scope | rate | offline | server | unread

import { ERR, GLANCE_LIMIT, GLANCE_ORDERS, GLANCE_PATH, SECTION_SCOPES } from './constants.js'
import { missingSections, packGlance, readGlance } from './glance.js'

function failureReply(result) {
  const reply = { ok: 0, err: result.kind || ERR.server }
  if (typeof result.retry === 'number') reply.retry = result.retry
  if (typeof result.need === 'string') reply.need = result.need
  return reply
}

/** The scopes behind the sections a model could not read, in the settings page's order. */
export function missingScopes(model) {
  const sections = missingSections(model)
  const scopes = []
  for (let i = 0; i < SECTION_SCOPES.length; i++) {
    if (sections.indexOf(SECTION_SCOPES[i].section) !== -1) scopes.push(SECTION_SCOPES[i].scope)
  }
  return scopes
}

/**
 * @param {object} deps
 * @param {{ get: (path: string, query?: object) => Promise<object> }} deps.http
 * @param {() => number} [deps.now] milliseconds
 */
export function createService(deps) {
  const http = deps.http
  const now = deps.now || (() => Date.now())

  function read() {
    return http.get(GLANCE_PATH, { orders: GLANCE_ORDERS, limit: GLANCE_LIMIT })
  }

  /** The glance for the watch. Never rejects. */
  async function glance() {
    const result = await read()
    if (!result.ok) return failureReply(result)
    const model = readGlance(result.data)
    if (model === null) return { ok: 0, err: ERR.unread }
    return packGlance(model, Math.floor(now() / 1000))
  }

  /**
   * The same call, for the settings page's "Test connection". No other route is asked: a null section in the
   * answer IS the missing scope.
   * @returns {Promise<{ status: string, missing: string[], retry?: number, need?: string }>}
   *   status = ok | partial | auth | scope | rate | offline | server | unread
   */
  async function test() {
    const result = await read()
    if (!result.ok) {
      const outcome = { status: result.kind || ERR.server, missing: [] }
      if (typeof result.retry === 'number') outcome.retry = result.retry
      if (typeof result.need === 'string') outcome.need = result.need
      return outcome
    }
    const model = readGlance(result.data)
    if (model === null) return { status: ERR.unread, missing: [] }
    const missing = missingScopes(model)
    return { status: missing.length === 0 ? 'ok' : 'partial', missing }
  }

  return { glance, test }
}
