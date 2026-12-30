import assert from 'node:assert/strict'
import { test } from 'node:test'

import { KEYS, NEW_TOKEN_URL, SCOPES, SECTION_SCOPES } from '../lib/constants.js'
import { TEST, acceptToken, settingsModel, testRequestId } from '../lib/settings-view.js'
import { TOKEN, memoryStorage } from './helpers.js'

function withResult(result, request) {
  return memoryStorage({
    [KEYS.token]: TOKEN,
    [KEYS.testRequest]: request === undefined ? 'r1' : request,
    [KEYS.testResult]: JSON.stringify(Object.assign({ req: 'r1', at: 1 }, result)),
  })
}

test('the four buyer read scopes, one per section, and the page that makes the token', () => {
  assert.deepEqual(SCOPES, ['buyer:orders:read', 'buyer:offers:read', 'buyer:wishlist:read', 'buyer:profile:read'])
  assert.deepEqual(SECTION_SCOPES.map((entry) => entry.section), ['orders', 'offers', 'drops', 'unread'])
  assert.equal(
    NEW_TOKEN_URL,
    'https://crossly.net/settings/api/tokens/new?name=Crossly%20Shop%20watch&scopes=buyer:orders:read,buyer:offers:read,buyer:wishlist:read,buyer:profile:read',
  )
  // Read only: no write scope, and nothing of a store.
  for (const scope of SCOPES) assert.match(scope, /^buyer:[a-z]+:read$/)
})

test('not connected: no token, an empty one, or something that is not a token', () => {
  for (const initial of [{}, { [KEYS.token]: '' }, { [KEYS.token]: 'hello' }]) {
    const model = settingsModel(memoryStorage(initial))
    assert.deepEqual(model, { connected: false, masked: '', inputError: false, test: TEST.none, missing: [], retry: null })
  }
})

test('connected: the token is masked and no test has been asked for', () => {
  const model = settingsModel(memoryStorage({ [KEYS.token]: TOKEN }))
  assert.equal(model.connected, true)
  assert.equal(model.masked, 'crossly_pat_....abcd')
  assert.equal(model.test, TEST.none)
  assert.equal(JSON.stringify(model).includes(TOKEN), false)
})

test('a test that was asked for and not answered yet is "checking"', () => {
  assert.equal(settingsModel(memoryStorage({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r2' })).test, TEST.checking)
  // An answer to an older request does not count.
  assert.equal(settingsModel(withResult({ status: 'ok', missing: [] }, 'r2')).test, TEST.checking)
  assert.equal(settingsModel(memoryStorage({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r2', [KEYS.testResult]: 'garbage' })).test, TEST.checking)
})

test('every test outcome has its own state', () => {
  assert.equal(settingsModel(withResult({ status: 'ok', missing: [] })).test, TEST.ok)
  assert.equal(settingsModel(withResult({ status: 'auth', missing: [] })).test, TEST.auth)
  assert.equal(settingsModel(withResult({ status: 'scope', missing: [] })).test, TEST.scope)
  assert.equal(settingsModel(withResult({ status: 'offline', missing: [] })).test, TEST.offline)
  assert.equal(settingsModel(withResult({ status: 'server', missing: [] })).test, TEST.server)
  assert.equal(settingsModel(withResult({ status: 'unread', missing: [] })).test, TEST.unread)
  assert.equal(settingsModel(withResult({ status: 'brand_new_status', missing: [] })).test, TEST.server)
  assert.equal(settingsModel(withResult({})).test, TEST.server)
})

test('a partial test names the missing scopes in the page\'s order, and only scopes this app knows', () => {
  const model = settingsModel(withResult({ status: 'partial', missing: ['buyer:profile:read', 'buyer:offers:read', 'listings:write', '<script>'] }))
  assert.equal(model.test, TEST.partial)
  assert.deepEqual(model.missing, ['buyer:offers:read', 'buyer:profile:read'])
  // "partial" with nothing this app can name is not shown as a problem.
  assert.equal(settingsModel(withResult({ status: 'partial', missing: [] })).test, TEST.ok)
  assert.equal(settingsModel(withResult({ status: 'partial', missing: 'x' })).test, TEST.ok)
})

test('a rate limit keeps its wait', () => {
  const model = settingsModel(withResult({ status: 'rate', missing: [], retry: 150 }))
  assert.equal(model.test, TEST.rate)
  assert.equal(model.retry, 150)
})

test('the input error flag', () => {
  assert.equal(settingsModel(memoryStorage({ [KEYS.inputError]: '1' })).inputError, true)
  assert.equal(settingsModel(memoryStorage({ [KEYS.inputError]: '0' })).inputError, false)
  assert.equal(settingsModel(memoryStorage({ [KEYS.token]: TOKEN, [KEYS.inputError]: '1' })).inputError, true)
})

test('storage that throws reads as not connected', () => {
  const model = settingsModel({
    getItem: () => {
      throw new Error('storage')
    },
  })
  assert.equal(model.connected, false)
})

test('acceptToken cleans a pasted token and refuses anything else', () => {
  assert.deepEqual(acceptToken('  ' + TOKEN + '\n'), { ok: true, token: TOKEN })
  assert.deepEqual(acceptToken('Bearer ' + TOKEN), { ok: true, token: TOKEN })
  assert.deepEqual(acceptToken('my password'), { ok: false })
  assert.deepEqual(acceptToken(''), { ok: false })
  assert.deepEqual(acceptToken(null), { ok: false })
  // An OAuth access token is not what this page takes.
  assert.deepEqual(acceptToken('eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln'), { ok: false })
})

test('testRequestId is the clock as text', () => {
  assert.equal(testRequestId(1798653851000), '1798653851000')
})
