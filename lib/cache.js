// The watch's copy of the last good answer, so the screens stay visible (with the time they were read) when the
// phone is out of reach. `storage` is the watch's local storage behind a tiny get/set/remove interface.
// One key holds the whole glance: every screen draws from the same answer, so they cannot disagree.

import { CACHE_KEY } from './constants.js'
import { isObject } from './parse.js'

const VERSION = 1

export function createCache(storage) {
  /** The saved reply, or null when there is none or it cannot be read. */
  function load() {
    let raw = null
    try {
      raw = storage.get(CACHE_KEY)
    } catch (e) {
      return null
    }
    if (typeof raw !== 'string' || raw === '') return null
    let entry
    try {
      entry = JSON.parse(raw)
    } catch (e) {
      return null
    }
    if (!isObject(entry) || entry.v !== VERSION || !isObject(entry.d)) return null
    if (entry.d.ok !== 1 || typeof entry.d.at !== 'number' || !isFinite(entry.d.at)) return null
    return entry.d
  }

  /** Stores a successful reply (it carries its own `at` time in epoch seconds). Returns false when it could not. */
  function save(reply) {
    if (!isObject(reply) || reply.ok !== 1 || typeof reply.at !== 'number' || !isFinite(reply.at)) return false
    try {
      storage.set(CACHE_KEY, JSON.stringify({ v: VERSION, d: reply }))
      return true
    } catch (e) {
      return false
    }
  }

  /** Forget it: the token was removed or rejected, so the answer is no longer this watch's to show. */
  function clear() {
    try {
      storage.remove(CACHE_KEY)
    } catch (e) {
      // nothing to do
    }
  }

  return { load, save, clear }
}
