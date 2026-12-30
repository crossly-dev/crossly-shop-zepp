import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ERR } from '../lib/constants.js'
import { kindForErrorBody, kindForStatus, requiredScope, retryAfterSeconds } from '../lib/errors.js'
import { buildUrl, createHttp } from '../lib/http.js'
import { GLANCE_URL, TOKEN, fail, fakeFetch, fixture, ok } from './helpers.js'

const QUERY = { orders: 10, limit: 5 }

function client(route, extra) {
  const fetchImpl = fakeFetch(route)
  const http = createHttp(Object.assign({ fetchImpl, getToken: () => TOKEN }, extra))
  return { http, fetchImpl }
}

test('kindForStatus: what each status means', () => {
  assert.equal(kindForStatus(200), null)
  assert.equal(kindForStatus(204), null)
  assert.equal(kindForStatus(401), ERR.auth)
  assert.equal(kindForStatus(403), ERR.scope)
  assert.equal(kindForStatus(429), ERR.rate)
  assert.equal(kindForStatus(400), ERR.server)
  assert.equal(kindForStatus(404), ERR.server)
  assert.equal(kindForStatus(500), ERR.server)
  assert.equal(kindForStatus(503), ERR.server)
  assert.equal(kindForStatus(0), ERR.offline)
  assert.equal(kindForStatus(undefined), ERR.offline)
  assert.equal(kindForStatus(NaN), ERR.offline)
})

test('kindForErrorBody reads the three error bodies of the contract', () => {
  assert.equal(kindForErrorBody(fixture('401-invalid-token')), ERR.auth)
  assert.equal(kindForErrorBody(fixture('401-missing-authorization')), ERR.auth)
  assert.equal(kindForErrorBody(fixture('401-phone-door')), ERR.auth)
  assert.equal(kindForErrorBody(fixture('403-insufficient-scope')), ERR.scope)
  // The rate limiter's own body: `error` is a string, not an object.
  assert.equal(kindForErrorBody(fixture('429-rate-limiter')), ERR.rate)
  assert.equal(kindForErrorBody({ error: 'Internal Server Error' }), ERR.server)
  assert.equal(kindForErrorBody({ error: { code: 'validation_error' } }), ERR.server)
  assert.equal(kindForErrorBody(fixture('empty')), null)
  assert.equal(kindForErrorBody(null), null)
  assert.equal(kindForErrorBody('text'), null)
})

test('retryAfterSeconds: the header, then the body, then one minute', () => {
  assert.equal(retryAfterSeconds({ 'Retry-After': '12' }, null), 12)
  assert.equal(retryAfterSeconds({ 'retry-after': ['7'] }, null), 7)
  assert.equal(retryAfterSeconds({ get: (name) => (name === 'retry-after' ? '30' : null) }, null), 30)
  assert.equal(retryAfterSeconds({}, fixture('429-rate-limiter')), 12)
  assert.equal(retryAfterSeconds(null, { error: { retryAfter: 5 } }), 5)
  assert.equal(retryAfterSeconds(null, { error: { details: { retryAfter: 9 } } }), 9)
  assert.equal(retryAfterSeconds(null, null), 60)
  assert.equal(retryAfterSeconds({ 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' }, null), 60)
  assert.equal(retryAfterSeconds({ 'Retry-After': '0' }, null), 60)
  assert.equal(retryAfterSeconds({ 'Retry-After': '999999' }, null), 3600)
  assert.equal(retryAfterSeconds({ 'Retry-After': '1.2' }, null), 2)
})

test('requiredScope names a buyer read scope and nothing else', () => {
  assert.equal(requiredScope(fixture('403-insufficient-scope')), 'buyer:orders:read')
  assert.equal(requiredScope({ error: { required: 'buyer:wishlist:read' } }), 'buyer:wishlist:read')
  assert.equal(requiredScope({ error: { required: 'listings:write' } }), null)
  assert.equal(requiredScope({ error: { required: '<b>x</b>' } }), null)
  assert.equal(requiredScope({ error: 'Too Many Requests' }), null)
  assert.equal(requiredScope(null), null)
})

test('buildUrl makes the one URL of the app', () => {
  assert.equal(buildUrl('https://crossly.net/api', 'buyer/glance', QUERY), GLANCE_URL)
  assert.equal(buildUrl('https://crossly.net/api/', '/buyer/glance', QUERY), GLANCE_URL)
  assert.equal(buildUrl('https://crossly.net/api', 'buyer/glance'), 'https://crossly.net/api/v1/buyer/glance')
  assert.equal(buildUrl('https://crossly.net/api', 'x', { a: null, b: '', c: 'a b' }), 'https://crossly.net/api/v1/x?c=a%20b')
})

test('http: a 200 answers the body, with GET, the Bearer token and Accept', async () => {
  const { http, fetchImpl } = client(ok(fixture('busy')))
  const result = await http.get('buyer/glance', QUERY)
  assert.equal(result.ok, true)
  assert.equal(result.data.orders.count, 4)
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(fetchImpl.calls[0], {
    url: GLANCE_URL,
    method: 'GET',
    headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/json' },
  })
})

test('http: the body may arrive as a JSON string or behind json()', async () => {
  const asText = await client({ status: 200, body: JSON.stringify(fixture('empty')) }).http.get('buyer/glance', QUERY)
  assert.equal(asText.ok, true)
  assert.equal(asText.data.headline.kind, 'none')
  const asResponse = await client({ status: 200, json: async () => fixture('empty') }).http.get('buyer/glance', QUERY)
  assert.equal(asResponse.ok, true)
  const broken = await client({ status: 200, json: async () => { throw new Error('bad json') } }).http.get('buyer/glance', QUERY)
  assert.deepEqual(broken, { ok: false, kind: ERR.unread })
})

test('http: 401 with either code is auth', async () => {
  for (const name of ['401-invalid-token', '401-missing-authorization']) {
    const result = await client({ status: 401, body: fixture(name) }).http.get('buyer/glance', QUERY)
    assert.deepEqual(result, { ok: false, kind: ERR.auth })
  }
})

test('http: 403 is scope and names the permission the answer asked for', async () => {
  const result = await client({ status: 403, body: fixture('403-insufficient-scope') }).http.get('buyer/glance', QUERY)
  assert.deepEqual(result, { ok: false, kind: ERR.scope, need: 'buyer:orders:read' })
  const bare = await client({ status: 403, body: '<html>' }).http.get('buyer/glance', QUERY)
  assert.deepEqual(bare, { ok: false, kind: ERR.scope })
})

test('http: 429 keeps the wait, from the header or from the body whose error is a string', async () => {
  const header = await client({ status: 429, headers: { 'Retry-After': '45' }, body: fixture('429-rate-limiter') }).http.get('buyer/glance', QUERY)
  assert.deepEqual(header, { ok: false, kind: ERR.rate, retry: 45 })
  const body = await client({ status: 429, headers: {}, body: fixture('429-rate-limiter') }).http.get('buyer/glance', QUERY)
  assert.deepEqual(body, { ok: false, kind: ERR.rate, retry: 12 })
  const text = await client({ status: 429, body: JSON.stringify(fixture('429-rate-limiter')) }).http.get('buyer/glance', QUERY)
  assert.deepEqual(text, { ok: false, kind: ERR.rate, retry: 12 })
  const nothing = await client({ status: 429 }).http.get('buyer/glance', QUERY)
  assert.deepEqual(nothing, { ok: false, kind: ERR.rate, retry: 60 })
})

test('http: 404 (the route is not live yet), 400 and 5xx are "Crossly could not load it", never a bad token', async () => {
  const notFound = { message: 'Route GET:/api/v1/buyer/glance not found', error: 'Not Found', statusCode: 404 }
  assert.deepEqual(await client({ status: 404, body: notFound }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.server })
  assert.deepEqual(await client(fail(400, 'validation_error')).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.server })
  assert.deepEqual(await client(fail(500, 'internal')).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.server })
  assert.deepEqual(await client({ status: 503, body: 'Service Unavailable' }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.server })
})

test('http: no connection is offline and the error text is not kept', async () => {
  const result = await client('throw').http.get('buyer/glance', QUERY)
  assert.deepEqual(result, { ok: false, kind: ERR.offline })
})

test('http: a fetch that rejects with a status keeps the meaning of that status', async () => {
  const reject = (error) => () => {
    throw error
  }
  const http = (error) => createHttp({ fetchImpl: reject(error), getToken: () => TOKEN })
  assert.deepEqual(await http({ status: 401 }).get('buyer/glance', QUERY), { ok: false, kind: ERR.auth })
  assert.deepEqual(await http({ statusCode: 403 }).get('buyer/glance', QUERY), { ok: false, kind: ERR.scope })
  assert.deepEqual(await http({ response: { status: 429 }, headers: { 'Retry-After': '20' } }).get('buyer/glance', QUERY), { ok: false, kind: ERR.rate, retry: 20 })
  assert.deepEqual(await http({ status: 502 }).get('buyer/glance', QUERY), { ok: false, kind: ERR.server })
  assert.deepEqual(await http(new Error('socket hang up')).get('buyer/glance', QUERY), { ok: false, kind: ERR.offline })
  assert.deepEqual(await http('a string').get('buyer/glance', QUERY), { ok: false, kind: ERR.offline })
})

test('http: a host that gives no status is judged by the body', async () => {
  assert.deepEqual(await client({ body: fixture('401-invalid-token') }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.auth })
  assert.deepEqual(await client({ body: fixture('403-insufficient-scope') }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.scope, need: 'buyer:orders:read' })
  assert.deepEqual(await client({ body: fixture('429-rate-limiter') }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.rate, retry: 12 })
  const good = await client({ body: fixture('empty') }).http.get('buyer/glance', QUERY)
  assert.equal(good.ok, true)
})

test('http: a 200 that is not a JSON object is a failed read', async () => {
  assert.deepEqual(await client({ status: 200, body: '<html>Sign in to the WiFi</html>' }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.unread })
  assert.deepEqual(await client({ status: 200, body: [] }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.unread })
  assert.deepEqual(await client({ status: 200 }).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.unread })
  assert.deepEqual(await client(null).http.get('buyer/glance', QUERY), { ok: false, kind: ERR.unread })
})

test('http: without a token nothing is sent', async () => {
  const fetchImpl = fakeFetch(ok(fixture('empty')))
  for (const token of [null, '', undefined]) {
    const http = createHttp({ fetchImpl, getToken: () => token })
    assert.deepEqual(await http.get('buyer/glance', QUERY), { ok: false, kind: ERR.auth })
  }
  assert.equal(fetchImpl.calls.length, 0)
})

test('http: a call that never answers times out as offline', async () => {
  let fire = null
  const timers = {
    setTimeout: (callback) => {
      fire = callback
      return 1
    },
    clearTimeout: () => {},
  }
  const http = createHttp({ fetchImpl: () => new Promise(() => {}), getToken: () => TOKEN, timers })
  const pending = http.get('buyer/glance', QUERY)
  await Promise.resolve()
  fire()
  assert.deepEqual(await pending, { ok: false, kind: ERR.offline })
})

test('http: the token is read for every call', async () => {
  let token = TOKEN
  const fetchImpl = fakeFetch(ok(fixture('empty')))
  const http = createHttp({ fetchImpl, getToken: () => token })
  await http.get('buyer/glance', QUERY)
  token = TOKEN + 'x'
  await http.get('buyer/glance', QUERY)
  assert.deepEqual(fetchImpl.calls.map((call) => call.headers.Authorization), ['Bearer ' + TOKEN, 'Bearer ' + TOKEN + 'x'])
})
