import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ERR, KEYS, METHODS } from '../lib/constants.js'
import { unpackGlance } from '../lib/glance.js'
import { createSide } from '../lib/side.js'
import { GLANCE_URL, NOW, NOW_MS, TOKEN, fail, fakeFetch, fixture, memoryStorage, ok } from './helpers.js'

function side(initial, route, extra) {
  const storage = memoryStorage(initial)
  const fetchImpl = fakeFetch(route === undefined ? ok(fixture('busy')) : route)
  const notified = []
  const instance = createSide(
    Object.assign({ storage, fetchImpl, notify: (payload) => notified.push(payload), now: () => NOW_MS }, extra),
  )
  return { side: instance, storage, fetchImpl, notified }
}

const result = (storage) => JSON.parse(storage.data[KEYS.testResult])

test('a glance request with a token answers the packed glance', async () => {
  const s = side({ [KEYS.token]: TOKEN })
  const reply = await s.side.handle({ method: METHODS.glance })
  assert.equal(reply.ok, 1)
  assert.equal(reply.at, NOW)
  assert.equal(unpackGlance(reply).orders.count, 4)
  assert.deepEqual(s.fetchImpl.calls.map((call) => call.url), [GLANCE_URL])
  assert.equal(s.fetchImpl.calls[0].headers.Authorization, 'Bearer ' + TOKEN)
})

test('without a token the answer is auth and nothing is sent', async () => {
  for (const initial of [{}, { [KEYS.token]: '' }, { [KEYS.token]: 'not a token' }, { [KEYS.token]: 'eyJhbGciOi.e30.sig' }]) {
    const s = side(initial)
    assert.deepEqual(await s.side.handle({ method: METHODS.glance }), { ok: 0, err: ERR.auth })
    assert.equal(s.fetchImpl.calls.length, 0)
  }
})

test('a method that is not ours gets null, so other handlers can answer', () => {
  const s = side({ [KEYS.token]: TOKEN })
  assert.equal(s.side.handle({ method: 'http.request' }), null)
  assert.equal(s.side.handle({ method: 'crossly.today' }), null)
  assert.equal(s.side.handle({}), null)
  assert.equal(s.side.handle(null), null)
  assert.equal(s.fetchImpl.calls.length, 0)
})

test('the token is read for each request: a replaced token is used at once', async () => {
  const s = side({ [KEYS.token]: TOKEN })
  await s.side.handle({ method: METHODS.glance })
  s.storage.setItem(KEYS.token, TOKEN + 'zz')
  await s.side.handle({ method: METHODS.glance })
  assert.deepEqual(s.fetchImpl.calls.map((call) => call.headers.Authorization), ['Bearer ' + TOKEN, 'Bearer ' + TOKEN + 'zz'])
})

test('a pasted token is cleaned before use', async () => {
  const s = side({ [KEYS.token]: '  Bearer ' + TOKEN + '\n' })
  await s.side.handle({ method: METHODS.glance })
  assert.equal(s.fetchImpl.calls[0].headers.Authorization, 'Bearer ' + TOKEN)
})

test('a rejected token answers auth and the token stays where the person can replace it', async () => {
  const s = side({ [KEYS.token]: TOKEN }, { status: 401, body: fixture('401-invalid-token') })
  assert.deepEqual(await s.side.handle({ method: METHODS.glance }), { ok: 0, err: ERR.auth })
  assert.equal(s.storage.data[KEYS.token], TOKEN)
})

test('a 403 keeps the token and names the permission', async () => {
  const s = side({ [KEYS.token]: TOKEN }, { status: 403, body: fixture('403-insufficient-scope') })
  assert.deepEqual(await s.side.handle({ method: METHODS.glance }), { ok: 0, err: ERR.scope, need: 'buyer:orders:read' })
  assert.equal(s.storage.data[KEYS.token], TOKEN)
})

test('storage that throws is treated as no token', async () => {
  const fetchImpl = fakeFetch(ok(fixture('busy')))
  const broken = {
    getItem: () => {
      throw new Error('storage')
    },
    setItem: () => {
      throw new Error('storage')
    },
  }
  const instance = createSide({ storage: broken, fetchImpl })
  assert.deepEqual(await instance.handle({ method: METHODS.glance }), { ok: 0, err: ERR.auth })
  assert.equal(await instance.start(), null)
  assert.equal(await instance.settingsChanged({ key: KEYS.testRequest }), null)
})

test('a new token tells the watch and runs the connection test', async () => {
  const s = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r1' })
  const written = await s.side.settingsChanged({ key: KEYS.token, newValue: TOKEN })
  assert.deepEqual(s.notified, [{ method: METHODS.changed }])
  assert.deepEqual(written, { req: 'r1', at: NOW, status: 'ok', missing: [] })
  assert.deepEqual(result(s.storage), written)
  assert.deepEqual(s.fetchImpl.calls.map((call) => call.url), [GLANCE_URL])
})

test('the connection test names the missing scopes', async () => {
  const s = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r2' }, ok(fixture('orders-only')))
  await s.side.settingsChanged({ key: KEYS.testRequest })
  assert.deepEqual(result(s.storage), {
    req: 'r2',
    at: NOW,
    status: 'partial',
    missing: ['buyer:offers:read', 'buyer:wishlist:read', 'buyer:profile:read'],
  })
  // A test request alone does not disturb the watch.
  assert.deepEqual(s.notified, [])
})

test('the connection test stores every failure kind, and a 404 is "server", not a bad token', async () => {
  const cases = [
    [{ status: 401, body: fixture('401-invalid-token') }, { status: 'auth', missing: [] }],
    [{ status: 403, body: fixture('403-insufficient-scope') }, { status: 'scope', missing: [], need: 'buyer:orders:read' }],
    [{ status: 429, body: fixture('429-rate-limiter') }, { status: 'rate', missing: [], retry: 12 }],
    [fail(404, 'not_found'), { status: 'server', missing: [] }],
    ['throw', { status: 'offline', missing: [] }],
    [ok({}), { status: 'unread', missing: [] }],
  ]
  for (const [route, expected] of cases) {
    const s = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r3' }, route)
    await s.side.settingsChanged({ key: KEYS.testRequest })
    assert.deepEqual(result(s.storage), Object.assign({ req: 'r3', at: NOW }, expected))
  }
})

test('a test without a token is "auth" and asks Crossly nothing', async () => {
  const s = side({ [KEYS.testRequest]: 'r4' })
  await s.side.settingsChanged({ key: KEYS.testRequest })
  assert.deepEqual(result(s.storage), { req: 'r4', at: NOW, status: 'auth', missing: [] })
  assert.equal(s.fetchImpl.calls.length, 0)
})

test('no test request, no test', async () => {
  const s = side({ [KEYS.token]: TOKEN })
  assert.equal(await s.side.settingsChanged({ key: KEYS.token }), null)
  assert.equal(KEYS.testResult in s.storage.data, false)
  // The watch is still told that the token changed.
  assert.deepEqual(s.notified, [{ method: METHODS.changed }])
  assert.equal(s.fetchImpl.calls.length, 0)
})

test('Disconnect (the token removed, or everything cleared) tells the watch', async () => {
  const s = side({})
  await s.side.settingsChanged({ key: KEYS.token, oldValue: TOKEN })
  await s.side.settingsChanged({ key: null })
  await s.side.settingsChanged({})
  assert.equal(s.notified.length, 3)
})

test('our own writes and foreign keys start nothing', async () => {
  const s = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r5' })
  assert.equal(await s.side.settingsChanged({ key: KEYS.testResult }), null)
  assert.equal(await s.side.settingsChanged({ key: KEYS.inputError }), null)
  assert.equal(await s.side.settingsChanged({ key: 'something.else' }), null)
  assert.deepEqual(s.notified, [])
  assert.equal(s.fetchImpl.calls.length, 0)
})

test('start runs a test the settings page asked for while the service was not running', async () => {
  const pending = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r6' })
  await pending.side.start()
  assert.equal(result(pending.storage).req, 'r6')

  const stale = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r7', [KEYS.testResult]: JSON.stringify({ req: 'r6', status: 'ok' }) })
  await stale.side.start()
  assert.equal(result(stale.storage).req, 'r7')

  const done = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r8', [KEYS.testResult]: JSON.stringify({ req: 'r8', status: 'ok' }) })
  assert.equal(await done.side.start(), null)
  assert.equal(done.fetchImpl.calls.length, 0)

  const none = side({ [KEYS.token]: TOKEN })
  assert.equal(await none.side.start(), null)
})

test('when two tests overlap only the newer one writes its result', async () => {
  const releases = []
  const s = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'first' }, () => new Promise((resolve) => releases.push(resolve)))
  // fakeFetch wraps the route's promise in another: resolve through it.
  const one = s.side.settingsChanged({ key: KEYS.testRequest })
  s.storage.setItem(KEYS.testRequest, 'second')
  const two = s.side.settingsChanged({ key: KEYS.testRequest })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(releases.length, 2)
  releases[1](ok(fixture('busy')))
  releases[0]({ status: 401, body: fixture('401-invalid-token') })
  assert.equal(await one, null)
  assert.equal((await two).req, 'second')
  assert.deepEqual(result(s.storage), { req: 'second', at: NOW, status: 'ok', missing: [] })
})

test('a watch that is away does not break a settings change', async () => {
  const throwing = side({ [KEYS.token]: TOKEN }, undefined, {
    notify: () => {
      throw new Error('no connection')
    },
  })
  assert.equal(await throwing.side.settingsChanged({ key: KEYS.token }), null)
  const rejecting = side({ [KEYS.token]: TOKEN }, undefined, { notify: () => Promise.reject(new Error('no connection')) })
  assert.equal(await rejecting.side.settingsChanged({ key: KEYS.token }), null)
  await new Promise((resolve) => setImmediate(resolve))
})

test('the token is never in a reply or in a stored test result', async () => {
  const s = side({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r9' })
  const reply = await s.side.handle({ method: METHODS.glance })
  await s.side.settingsChanged({ key: KEYS.testRequest })
  assert.equal(JSON.stringify(reply).includes('crossly_pat_'), false)
  assert.equal(s.storage.data[KEYS.testResult].includes('crossly_pat_'), false)
})
