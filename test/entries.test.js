// Drives the real entry files that only run inside the Zepp app: the settings page (setting/index.js), the side
// service (app-side/index.js) and the app entry (app.js), against fakes of their globals.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { KEYS, METHODS, NEW_TOKEN_URL } from '../lib/constants.js'
import { unpackGlance } from '../lib/glance.js'
import { GLANCE_URL, TOKEN, fail, fakeFetch, fixture, memoryStorage, ok } from './helpers.js'
import { reset, zepp } from './mocks/state.js'

let loads = 0

async function settle() {
  for (let i = 0; i < 8; i++) await new Promise((resolve) => setImmediate(resolve))
}

// ---- settings page ----

function element(type) {
  return (props, children) => ({
    type,
    props: props || {},
    children: children === undefined ? [] : Array.isArray(children) ? children : [children],
  })
}

async function loadSettings() {
  let registered = null
  globalThis.AppSettingsPage = (options) => {
    registered = options
  }
  for (const type of ['Section', 'View', 'Text', 'TextInput', 'Button', 'Link', 'Toast']) globalThis[type] = element(type)
  await import('../setting/index.js?load=' + ++loads)
  assert.ok(registered, 'setting/index.js did not call AppSettingsPage()')
  return registered
}

function flatten(node, out) {
  const list = out || []
  if (node && typeof node === 'object') {
    list.push(node)
    for (const child of node.children || []) flatten(child, list)
  }
  return list
}

function render(page, storage) {
  const nodes = flatten(page.build({ settingsStorage: storage }))
  return {
    nodes,
    text: nodes.filter((node) => node.type === 'Text' || node.type === 'Link').map((node) => node.children.join('')),
    input: nodes.find((node) => node.type === 'TextInput'),
    buttons: nodes.filter((node) => node.type === 'Button'),
    button: (label) => nodes.find((node) => node.type === 'Button' && node.props.label === label),
  }
}

test('settings: not connected shows the field and the how-to with every scope', async () => {
  const page = await loadSettings()
  const view = render(page, memoryStorage({}))
  assert.ok(view.text.includes('Not connected. Paste a Crossly token for Crossly Shop below.'))
  assert.equal(view.input.props.label, 'Crossly token')
  assert.equal(view.input.props.value, '')
  assert.deepEqual(view.buttons, [])
  const howto = view.text.join('\n')
  for (const scope of ['buyer:orders:read', 'buyer:offers:read', 'buyer:wishlist:read', 'buyer:profile:read']) assert.ok(howto.includes(scope), scope)
  assert.ok(howto.includes('sent only to crossly.net'))
  assert.ok(howto.includes('No address, name or tracking number.'))
  // The link opens the token page with the name and the four scopes filled in.
  const link = view.nodes.find((node) => node.type === 'Link')
  assert.equal(link.props.source, NEW_TOKEN_URL)
  assert.deepEqual(link.children, ['Create the token on crossly.net'])
})

test('settings: pasting a token saves it, empties the field, masks it and asks for a test', async () => {
  const page = await loadSettings()
  const storage = memoryStorage({})
  render(page, storage).input.props.onChange('  Bearer ' + TOKEN + '\n')
  assert.equal(storage.data[KEYS.token], TOKEN)
  assert.ok(storage.data[KEYS.testRequest])

  const view = render(page, storage)
  assert.equal(view.input.props.value, '')
  assert.equal(view.input.props.label, 'Replace token')
  assert.ok(view.text.includes('Connected with token crossly_pat_....abcd'))
  assert.ok(view.text.some((text) => text.startsWith('Checking the connection.')))
  assert.equal(JSON.stringify(view.nodes).includes(TOKEN), false, 'the full token is on the page')
  assert.deepEqual(view.buttons.map((button) => button.props.label), ['Test connection', 'Disconnect'])
})

test('settings: test results are shown in plain words', async () => {
  const page = await loadSettings()
  const storage = memoryStorage({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r1' })
  const show = (result) => {
    storage.setItem(KEYS.testResult, JSON.stringify(Object.assign({ req: 'r1', at: 1, missing: [] }, result)))
    return render(page, storage).text.join('\n')
  }
  assert.ok(show({ status: 'ok' }).includes('It works. All four read permissions are in place.'))
  assert.ok(show({ status: 'partial', missing: ['buyer:offers:read', 'buyer:profile:read'] }).includes('the token is missing: buyer:offers:read, buyer:profile:read.'))
  assert.ok(show({ status: 'auth' }).includes('Crossly did not accept this token.'))
  assert.ok(show({ status: 'scope' }).includes('it holds none of the four read permissions.'))
  assert.ok(show({ status: 'rate', retry: 150 }).includes('Try again in 3 min.'))
  assert.ok(show({ status: 'offline' }).includes('Could not reach crossly.net.'))
  assert.ok(show({ status: 'unread' }).includes('not in a form this app can read.'))
  // A 404 while the route is not live: the page must not call the token bad.
  const server = show({ status: 'server' })
  assert.ok(server.includes("Crossly couldn't load this right now. The token was not judged"))
  assert.equal(server.includes('did not accept'), false)
})

test('settings: Test connection asks for a new test', async () => {
  const page = await loadSettings()
  const storage = memoryStorage({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'old', [KEYS.testResult]: JSON.stringify({ req: 'old', status: 'ok', missing: [] }) })
  render(page, storage).button('Test connection').props.onClick()
  assert.notEqual(storage.data[KEYS.testRequest], 'old')
  assert.ok(render(page, storage).text.some((text) => text.startsWith('Checking the connection.')))
})

test('settings: something that is not a token is refused and nothing is stored', async () => {
  const page = await loadSettings()
  const storage = memoryStorage({})
  render(page, storage).input.props.onChange('my password')
  assert.equal(KEYS.token in storage.data, false)
  assert.ok(render(page, storage).text.some((text) => text.startsWith('That does not look like a Crossly token.')))
  // A good token afterwards clears the warning.
  render(page, storage).input.props.onChange(TOKEN)
  assert.equal(render(page, storage).text.some((text) => text.startsWith('That does not look like')), false)
})

test('settings: Disconnect removes the token and everything about it', async () => {
  const page = await loadSettings()
  const storage = memoryStorage({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r1', [KEYS.testResult]: '{}', [KEYS.inputError]: '1', other: 'kept' })
  render(page, storage).button('Disconnect').props.onClick()
  assert.deepEqual(storage.data, { other: 'kept' })
  assert.ok(render(page, storage).text.includes('Not connected. Paste a Crossly token for Crossly Shop below.'))
})

// ---- side service ----

async function loadSide(initial, route) {
  reset()
  let registered = null
  globalThis.AppSideService = (options) => {
    registered = options
  }
  const storage = memoryStorage(initial)
  globalThis.settings = { settingsStorage: storage }
  const fetchImpl = fakeFetch(route === undefined ? ok(fixture('busy')) : route)
  const realFetch = globalThis.fetch
  globalThis.fetch = fetchImpl
  await import('../app-side/index.js?load=' + ++loads)
  assert.ok(registered, 'app-side/index.js did not call AppSideService()')
  return { service: registered, storage, fetchImpl, restore: () => (globalThis.fetch = realFetch) }
}

test('side service: answers the watch with the packed glance from one GET', async () => {
  const side = await loadSide({ [KEYS.token]: TOKEN })
  try {
    side.service.onInit()
    const replies = []
    side.service.onRequest({ method: METHODS.glance }, (error, data) => replies.push([error, data]))
    await settle()
    assert.equal(replies.length, 1)
    assert.equal(replies[0][0], null)
    const model = unpackGlance(replies[0][1])
    assert.equal(model.orders.count, 4)
    assert.equal(model.unread, 2)
    assert.deepEqual(side.fetchImpl.calls.map((call) => call.method + ' ' + call.url), ['GET ' + GLANCE_URL])
    assert.equal(side.fetchImpl.calls[0].headers.Authorization, 'Bearer ' + TOKEN)
    side.service.onDestroy()
  } finally {
    side.restore()
  }
})

test('side service: no token answers auth, and methods of other handlers get no reply from us', async () => {
  const side = await loadSide({})
  try {
    side.service.onInit()
    const replies = []
    side.service.onRequest({ method: METHODS.glance }, (error, data) => replies.push(data))
    side.service.onRequest({ method: 'http.request', params: { url: 'https://example.com' } }, () => replies.push('wrong'))
    await settle()
    assert.deepEqual(replies, [{ ok: 0, err: 'auth' }])
    assert.equal(side.fetchImpl.calls.length, 0)
  } finally {
    side.restore()
  }
})

test('side service: while the route is not live the watch is told "server", and the token is kept', async () => {
  const side = await loadSide({ [KEYS.token]: TOKEN }, fail(404, 'not_found'))
  try {
    side.service.onInit()
    const replies = []
    side.service.onRequest({ method: METHODS.glance }, (error, data) => replies.push(data))
    await settle()
    assert.deepEqual(replies, [{ ok: 0, err: 'server' }])
    assert.equal(side.storage.data[KEYS.token], TOKEN)
  } finally {
    side.restore()
  }
})

test('side service: a saved token notifies the watch and writes the test result', async () => {
  const side = await loadSide({})
  try {
    side.service.onInit()
    side.storage.setItem(KEYS.token, TOKEN)
    side.storage.setItem(KEYS.testRequest, 'r7')
    side.service.onSettingsChange({ key: KEYS.token, newValue: TOKEN })
    await settle()
    assert.deepEqual(zepp().calls, [{ method: METHODS.changed }])
    const result = JSON.parse(side.storage.data[KEYS.testResult])
    assert.equal(result.req, 'r7')
    assert.equal(result.status, 'ok')
    assert.deepEqual(result.missing, [])
  } finally {
    side.restore()
  }
})

test('side service: a test left pending while it was not running is picked up on start', async () => {
  const side = await loadSide({ [KEYS.token]: TOKEN, [KEYS.testRequest]: 'r8' }, ok(fixture('orders-only')))
  try {
    side.service.onInit()
    await settle()
    const result = JSON.parse(side.storage.data[KEYS.testResult])
    assert.equal(result.req, 'r8')
    assert.equal(result.status, 'partial')
    assert.deepEqual(result.missing, ['buyer:offers:read', 'buyer:wishlist:read', 'buyer:profile:read'])
  } finally {
    side.restore()
  }
})

test('side service: a request before onInit or after onDestroy does not throw', async () => {
  const side = await loadSide({ [KEYS.token]: TOKEN })
  try {
    side.service.onRequest({ method: METHODS.glance }, () => {})
    side.service.onSettingsChange({ key: KEYS.token })
    side.service.onInit()
    side.service.onRun()
    side.service.onDestroy()
    side.service.onRequest({ method: METHODS.glance }, () => {})
    await settle()
  } finally {
    side.restore()
  }
})

// ---- app entry ----

test('app.js registers the app', async () => {
  let registered = null
  globalThis.App = (options) => {
    registered = options
  }
  await import('../app.js?load=' + ++loads)
  assert.equal(typeof registered.onCreate, 'function')
  assert.equal(typeof registered.onDestroy, 'function')
  registered.onCreate()
  registered.onDestroy()
})
