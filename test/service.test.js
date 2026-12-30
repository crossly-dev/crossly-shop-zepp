import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ERR } from '../lib/constants.js'
import { unpackGlance } from '../lib/glance.js'
import { createHttp } from '../lib/http.js'
import { createService, missingScopes } from '../lib/service.js'
import { GLANCE_URL, NOW, NOW_MS, TOKEN, changed, fail, fakeFetch, fixture, ok } from './helpers.js'

function service(route) {
  const fetchImpl = fakeFetch(route)
  const http = createHttp({ fetchImpl, getToken: () => TOKEN })
  return { service: createService({ http, now: () => NOW_MS }), fetchImpl }
}

test('glance: one GET, with the route\'s maxima, answers the packed glance stamped with the phone\'s clock', async () => {
  const { service: s, fetchImpl } = service(ok(fixture('busy')))
  const reply = await s.glance()
  assert.equal(reply.ok, 1)
  assert.equal(reply.at, NOW)
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, GLANCE_URL)
  assert.equal(fetchImpl.calls[0].method, 'GET')
  const model = unpackGlance(reply)
  assert.equal(model.orders.count, 4)
  assert.equal(model.orders.items.length, 3)
  assert.equal(model.offers.items.length, 2)
  assert.equal(model.drops.items.length, 2)
  assert.equal(model.unread, 2)
})

test('glance: an empty account is a good answer', async () => {
  const reply = await service(ok(fixture('empty'))).service.glance()
  assert.equal(reply.ok, 1)
  assert.deepEqual(reply.h, ['none', 'Nothing new'])
  assert.equal(reply.u, 0)
})

test('glance: sections the token may not read are simply absent', async () => {
  const reply = await service(ok(fixture('orders-only'))).service.glance()
  assert.equal(reply.ok, 1)
  assert.deepEqual(reply.o, { l: [], n: 2 })
  assert.equal('f' in reply, false)
  assert.equal('d' in reply, false)
  assert.equal('u' in reply, false)
})

test('glance: every failure is a small reply the watch can explain', async () => {
  assert.deepEqual(await service({ status: 401, body: fixture('401-invalid-token') }).service.glance(), { ok: 0, err: ERR.auth })
  assert.deepEqual(await service({ status: 403, body: fixture('403-insufficient-scope') }).service.glance(), { ok: 0, err: ERR.scope, need: 'buyer:orders:read' })
  assert.deepEqual(await service({ status: 429, headers: { 'Retry-After': '90' }, body: fixture('429-rate-limiter') }).service.glance(), { ok: 0, err: ERR.rate, retry: 90 })
  assert.deepEqual(await service(fail(500)).service.glance(), { ok: 0, err: ERR.server })
  assert.deepEqual(await service('throw').service.glance(), { ok: 0, err: ERR.offline })
})

test('glance: today\'s production, where the route is not live yet, reads as a server problem', async () => {
  const reply = await service({ status: 404, body: { message: 'Route GET:/api/v1/buyer/glance not found', error: 'Not Found', statusCode: 404 } }).service.glance()
  assert.deepEqual(reply, { ok: 0, err: ERR.server })
})

test('glance: a 200 that is not a glance is a failed read, never an empty account', async () => {
  assert.deepEqual(await service(ok({})).service.glance(), { ok: 0, err: ERR.unread })
  assert.deepEqual(await service(ok({ data: fixture('busy') })).service.glance(), { ok: 0, err: ERR.unread })
  assert.deepEqual(await service(ok('<html>')).service.glance(), { ok: 0, err: ERR.unread })
})

test('glance: the token never appears in a reply', async () => {
  for (const route of [ok(fixture('busy')), fail(401, 'invalid_token'), 'throw']) {
    const reply = await service(route).service.glance()
    assert.equal(JSON.stringify(reply).includes('crossly_pat_'), false)
  }
})

test('missingScopes maps null sections to the scopes that open them, in the page\'s order', () => {
  assert.deepEqual(missingScopes({ orders: {}, offers: {}, drops: {}, unread: 0 }), [])
  assert.deepEqual(missingScopes({ orders: {}, offers: null, drops: null, unread: null }), ['buyer:offers:read', 'buyer:wishlist:read', 'buyer:profile:read'])
  assert.deepEqual(missingScopes({ orders: null, offers: {}, drops: {}, unread: 2 }), ['buyer:orders:read'])
  assert.deepEqual(missingScopes(null), [])
})

test('test connection: asks the same route once, and nothing else', async () => {
  const { service: s, fetchImpl } = service(ok(fixture('busy')))
  assert.deepEqual(await s.test(), { status: 'ok', missing: [] })
  assert.deepEqual(fetchImpl.calls.map((call) => call.method + ' ' + call.url), ['GET ' + GLANCE_URL])
})

test('test connection: a null section is the missing scope', async () => {
  assert.deepEqual(await service(ok(fixture('orders-only'))).service.test(), {
    status: 'partial',
    missing: ['buyer:offers:read', 'buyer:wishlist:read', 'buyer:profile:read'],
  })
  const noMessages = changed('busy', (b) => {
    b.unreadMessages = null
  })
  assert.deepEqual(await service(ok(noMessages)).service.test(), { status: 'partial', missing: ['buyer:profile:read'] })
})

test('test connection: failures keep their kind, and a 404 is not a bad token', async () => {
  assert.deepEqual(await service({ status: 401, body: fixture('401-invalid-token') }).service.test(), { status: ERR.auth, missing: [] })
  assert.deepEqual(await service({ status: 403, body: fixture('403-insufficient-scope') }).service.test(), { status: ERR.scope, missing: [], need: 'buyer:orders:read' })
  assert.deepEqual(await service({ status: 429, body: fixture('429-rate-limiter') }).service.test(), { status: ERR.rate, missing: [], retry: 12 })
  assert.deepEqual(await service(fail(404, 'not_found')).service.test(), { status: ERR.server, missing: [] })
  assert.deepEqual(await service(fail(503)).service.test(), { status: ERR.server, missing: [] })
  assert.deepEqual(await service('throw').service.test(), { status: ERR.offline, missing: [] })
  assert.deepEqual(await service(ok({ hello: 'world' })).service.test(), { status: ERR.unread, missing: [] })
})
