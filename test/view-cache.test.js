import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createCache } from '../lib/cache.js'
import { CACHE_KEY, FRESH_SECONDS } from '../lib/constants.js'
import { estimateTextHeight, metrics } from '../lib/layout.js'
import { MODE, isFresh, resolveView, retryMinutes } from '../lib/view.js'
import { NOW, replyOf } from './helpers.js'

function store() {
  const data = {}
  return {
    data,
    get: (key) => (key in data ? data[key] : ''),
    set: (key, value) => {
      data[key] = value
    },
    remove: (key) => {
      delete data[key]
    },
  }
}

const FRESH = replyOf('busy', NOW)
const OLD = replyOf('empty', NOW - 7200)

test('cache saves a good reply and loads it back', () => {
  const backing = store()
  const cache = createCache(backing)
  assert.equal(cache.load(), null)
  assert.equal(cache.save(FRESH), true)
  assert.deepEqual(cache.load(), FRESH)
  assert.equal(typeof backing.data[CACHE_KEY], 'string')
  assert.deepEqual(Object.keys(backing.data), [CACHE_KEY])
})

test('cache refuses failures and survives corrupt or foreign data', () => {
  const backing = store()
  const cache = createCache(backing)
  assert.equal(cache.save({ ok: 0, err: 'offline' }), false)
  assert.equal(cache.save(null), false)
  assert.equal(cache.save({ ok: 1 }), false)
  assert.equal(cache.save({ ok: 1, at: NaN }), false)
  assert.deepEqual(backing.data, {})
  backing.data[CACHE_KEY] = '{not json'
  assert.equal(cache.load(), null)
  backing.data[CACHE_KEY] = JSON.stringify({ v: 99, d: FRESH })
  assert.equal(cache.load(), null)
  backing.data[CACHE_KEY] = JSON.stringify({ v: 1, d: { ok: 1 } })
  assert.equal(cache.load(), null)
  backing.data[CACHE_KEY] = JSON.stringify({ v: 1, d: { ok: 0, at: NOW, err: 'server' } })
  assert.equal(cache.load(), null)
  backing.data[CACHE_KEY] = JSON.stringify([1, 2])
  assert.equal(cache.load(), null)
  backing.data[CACHE_KEY] = 42
  assert.equal(cache.load(), null)
})

test('cache never throws when storage does', () => {
  const broken = {
    get: () => {
      throw new Error('storage')
    },
    set: () => {
      throw new Error('full')
    },
    remove: () => {
      throw new Error('storage')
    },
  }
  const cache = createCache(broken)
  assert.equal(cache.load(), null)
  assert.equal(cache.save(FRESH), false)
  cache.clear()
})

test('cache clear forgets the answer', () => {
  const backing = store()
  const cache = createCache(backing)
  cache.save(FRESH)
  cache.clear()
  assert.equal(cache.load(), null)
  assert.deepEqual(backing.data, {})
})

test('cache holds no token and no field the screens do not draw', () => {
  const backing = store()
  createCache(backing).save(FRESH)
  const saved = backing.data[CACHE_KEY]
  assert.equal(saved.includes('crossly_pat_'), false)
  assert.equal(saved.includes('herman-miller-aeron-size-b-8842'), false)
})

test('view: a good reply is shown and saved', () => {
  const view = resolveView({ reply: FRESH, failed: false, cached: OLD })
  assert.deepEqual(view, { mode: MODE.data, data: FRESH, stale: false, at: NOW, noteKey: null, save: true })
})

test('view: a rejected token goes to Not connected and forgets the saved answer', () => {
  assert.deepEqual(resolveView({ reply: { ok: 0, err: 'auth' }, failed: false, cached: OLD }), { mode: MODE.connect, forget: true })
  assert.deepEqual(resolveView({ reply: { ok: 0, err: 'auth' }, failed: false, cached: null }), { mode: MODE.connect, forget: true })
})

test('view: waiting shows the saved answer, or Loading when there is none', () => {
  assert.deepEqual(resolveView({ reply: null, failed: false, cached: OLD }), { mode: MODE.data, data: OLD, stale: true, at: NOW - 7200, noteKey: 'stale_updating' })
  assert.deepEqual(resolveView({ reply: null, failed: false, cached: null }), { mode: MODE.loading })
})

test('view: every failure keeps the saved answer and says why it is old', () => {
  const cases = [
    [{ reply: null, failed: true }, 'stale_phone'],
    [{ reply: { ok: 0, err: 'offline' }, failed: false }, 'stale_network'],
    [{ reply: { ok: 0, err: 'server' }, failed: false }, 'stale_server'],
    [{ reply: { ok: 0, err: 'unread' }, failed: false }, 'stale_unread'],
    [{ reply: { ok: 0, err: 'scope' }, failed: false }, 'stale_forbidden'],
    [{ reply: { ok: 0, err: 'rate' }, failed: false }, 'stale_rate'],
    [{ reply: { ok: 0, err: 'something_new' }, failed: false }, 'stale_server'],
    [{ reply: { ok: 0, err: 'toString' }, failed: false }, 'stale_server'],
    [{ reply: { ok: 0 }, failed: false }, 'stale_server'],
    [{ reply: { hello: 1 }, failed: false }, 'stale_server'],
  ]
  for (const [input, noteKey] of cases) {
    const view = resolveView(Object.assign({ cached: OLD }, input))
    assert.deepEqual(view, { mode: MODE.data, data: OLD, stale: true, at: NOW - 7200, noteKey }, noteKey)
    assert.equal('save' in view, false)
    assert.equal('forget' in view, false)
  }
})

test('view: every failure with nothing saved is an error with its own words', () => {
  const cases = [
    [{ reply: null, failed: true }, 'error_phone'],
    [{ reply: { ok: 0, err: 'offline' }, failed: false }, 'error_network'],
    [{ reply: { ok: 0, err: 'server' }, failed: false }, 'error_server'],
    [{ reply: { ok: 0, err: 'unread' }, failed: false }, 'error_unread'],
    [{ reply: { ok: 0, err: 'scope' }, failed: false }, 'error_forbidden'],
    [{ reply: { ok: 0, err: 'rate' }, failed: false }, 'error_rate'],
    [{ reply: { ok: 0, err: 'nope' }, failed: false }, 'error_server'],
  ]
  for (const [input, messageKey] of cases) {
    assert.deepEqual(resolveView(Object.assign({ cached: null }, input)), { mode: MODE.error, messageKey }, messageKey)
  }
})

test('view: a rate limit carries its wait and a 403 the permission it named', () => {
  assert.deepEqual(resolveView({ reply: { ok: 0, err: 'rate', retry: 120 }, failed: false, cached: null }), { mode: MODE.error, messageKey: 'error_rate', retry: 120 })
  assert.equal(resolveView({ reply: { ok: 0, err: 'rate', retry: 120 }, failed: false, cached: OLD }).retry, 120)
  assert.deepEqual(resolveView({ reply: { ok: 0, err: 'scope', need: 'buyer:orders:read' }, failed: false, cached: null }), { mode: MODE.error, messageKey: 'error_forbidden', need: 'buyer:orders:read' })
  assert.equal(resolveView({ reply: { ok: 0, err: 'scope', need: 'buyer:orders:read' }, failed: false, cached: OLD }).need, 'buyer:orders:read')
})

test('isFresh: under two minutes old, and never for an answer from the future', () => {
  assert.equal(FRESH_SECONDS, 120)
  assert.equal(isFresh(FRESH, NOW), true)
  assert.equal(isFresh(FRESH, NOW + 119), true)
  assert.equal(isFresh(FRESH, NOW + 120), false)
  assert.equal(isFresh(OLD, NOW), false)
  assert.equal(isFresh(FRESH, NOW - 5), false)
  assert.equal(isFresh(null, NOW), false)
  assert.equal(isFresh({ ok: 1 }, NOW), false)
  assert.equal(isFresh(FRESH, undefined), false)
})

test('retryMinutes rounds up and never says zero', () => {
  assert.equal(retryMinutes(12), 1)
  assert.equal(retryMinutes(60), 1)
  assert.equal(retryMinutes(61), 2)
  assert.equal(retryMinutes(3600), 60)
  assert.equal(retryMinutes(0), 1)
  assert.equal(retryMinutes(null), 1)
  assert.equal(retryMinutes(NaN), 1)
})

test('geometry: a round screen keeps content inside the circle', () => {
  const px = (value) => value
  const m = metrics({ width: 480, height: 480, round: true }, px)
  assert.equal(m.round, true)
  assert.equal(m.x + m.w + m.x, 480)
  assert.ok(m.x >= 60)
  assert.ok(m.top >= 80)
  assert.ok(m.bottom >= 100)
  assert.ok(m.buttonChars >= 8)
})

test('geometry: a square screen starts under the status bar and uses the width', () => {
  const px = (value) => Math.ceil((value / 390) * 320)
  const m = metrics({ width: 320, height: 380, round: false }, px)
  assert.equal(m.round, false)
  assert.ok(m.x <= 20)
  assert.ok(m.top >= px(64))
  assert.ok(m.w >= 280)
  assert.ok(m.font.label >= 12)
})

test('estimateTextHeight grows with the text and never returns zero', () => {
  const one = estimateTextHeight('short', 28, 300)
  const many = estimateTextHeight('a much longer line of text that has to wrap several times on a small watch', 28, 300)
  assert.ok(one > 0)
  assert.ok(many > one)
  assert.ok(estimateTextHeight('', 28, 300) > 0)
  assert.ok(estimateTextHeight(null, 28, 300) > 0)
  assert.ok(estimateTextHeight('a\nb\nc', 28, 300) > estimateTextHeight('abc', 28, 300))
})
