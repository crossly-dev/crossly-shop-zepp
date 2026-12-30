// Shared test doubles. No Zepp OS SDK is needed: lib/ takes everything it needs as arguments.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { packGlance, readGlance } from '../lib/glance.js'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

export const TOKEN = 'crossly_pat_live_a1b2c3d4_test0000000000000000000000abcd'

/** The one URL the app may ask for. */
export const GLANCE_URL = 'https://crossly.net/api/v1/buyer/glance?orders=10&limit=5'

/**
 * The moment the contract's examples were generated, 2026-12-30T18:04:11Z: 12:04 PM on December 30 in the tests'
 * time zone (America/Chicago, set in test/mocks/register.mjs).
 */
export const NOW_MS = Date.UTC(2026, 11, 30, 18, 4, 11)
export const NOW = Math.floor(NOW_MS / 1000)

/** One of the contract's example bodies (docs/BUYER-GLANCE.md), verbatim, from test/fixtures/<name>.json. */
export function fixture(name) {
  return JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', name + '.json'), 'utf8'))
}

/** What the side service sends the watch for a body (a fixture name or an object), read at `at`. */
export function replyOf(body, at) {
  const model = readGlance(typeof body === 'string' ? fixture(body) : body)
  if (model === null) throw new Error('not a glance')
  return packGlance(model, at === undefined ? NOW : at)
}

/** The msgid -> msgstr pairs of a .po file. */
export function readPo(relativePath) {
  const text = readFileSync(join(ROOT, relativePath), 'utf8')
  const entries = {}
  const pattern = /msgid "((?:[^"\\]|\\.)*)"\s*\r?\nmsgstr "((?:[^"\\]|\\.)*)"/g
  let match
  while ((match = pattern.exec(text)) !== null) entries[match[1]] = match[2]
  return entries
}

/** A `t(key)` backed by the real English strings of the watch app. */
export function englishT() {
  const entries = readPo('page/i18n/en-US.po')
  return (key) => {
    if (!(key in entries)) throw new Error('missing i18n key: ' + key)
    return entries[key]
  }
}

/** An in-memory stand-in for the Zepp app's settingsStorage. */
export function memoryStorage(initial) {
  const data = Object.assign({}, initial)
  return {
    data,
    getItem: (key) => (key in data ? data[key] : undefined),
    setItem: (key, value) => {
      data[key] = String(value)
    },
    removeItem: (key) => {
      delete data[key]
    },
  }
}

/**
 * A fake of the side service's `fetch`. `route` is what the glance route answers: a response
 * `{ status, body, headers }`, a function returning one, or the string "throw" for a network failure. Any other
 * URL answers 404, as production does for a route that is not there.
 */
export function fakeFetch(route) {
  const calls = []
  const fetchImpl = (options) => {
    calls.push(options)
    if (options.url !== GLANCE_URL) return Promise.resolve(fail(404, 'not_found'))
    let answer = route
    if (typeof answer === 'function') answer = answer(options)
    if (answer === 'throw') return Promise.reject(new Error('network down'))
    return Promise.resolve(answer)
  }
  fetchImpl.calls = calls
  return fetchImpl
}

export function ok(body) {
  return { status: 200, body }
}

export function fail(status, code, headers) {
  return { status, headers: headers || {}, body: { error: { code: code || 'error', message: 'x' } } }
}

/** A deep copy of a fixture with one change applied, for the "what if this field is odd" tests. */
export function changed(name, change) {
  const body = fixture(name)
  change(body)
  return body
}

/** The fullest answer the route can give: 10 orders, 5 offers, 5 price drops, every text at its ceiling. */
export function fullBody() {
  return changed('busy', (body) => {
    const order = body.orders.items[1]
    body.orders.count = 14
    body.orders.items = []
    for (let i = 0; i < 10; i++) {
      body.orders.items.push(
        Object.assign({}, order, {
          id: 'order-' + i,
          title: 'Order ' + i + ' ' + 'T'.repeat(56),
          lastEvent: 'E'.repeat(80),
          carrier: 'C'.repeat(24),
          deliveredAt: order.shippedAt,
        }),
      )
    }
    const offer = body.offers.items[1]
    body.offers.awaitingYou = 6
    body.offers.toPay = 2
    body.offers.items = []
    for (let i = 0; i < 5; i++) body.offers.items.push(Object.assign({}, offer, { id: 'offer-' + i, title: 'Offer ' + i + ' ' + 'T'.repeat(56) }))
    const drop = body.priceDrops.items[1]
    body.priceDrops.count = 9
    body.priceDrops.items = []
    for (let i = 0; i < 5; i++) {
      body.priceDrops.items.push(Object.assign({}, drop, { slug: 'slug-' + i, title: 'Drop ' + i + ' ' + 'T'.repeat(57), listName: 'L'.repeat(40) }))
    }
    body.headline.text = 'H'.repeat(80)
  })
}
