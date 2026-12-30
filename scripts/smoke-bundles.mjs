// Runs the two phone bundles out of the built .zab (the real output of `zeus build`, with the real ZML inside)
// in a bare JavaScript context with stand-ins for the Zepp app's globals. Zero dependencies.
//
// It proves that the built settings page renders its English text and stores a pasted token, and that the built
// side service answers a watch request by making the one call, GET /v1/buyer/glance on crossly.net with the Bearer
// token, against a fake Crossly api that serves the contract's example bodies (test/fixtures). It is not the Zepp
// app: Bluetooth and the real settings renderer are not involved.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'

import { innerText, unzip } from './zip.mjs'

const TOKEN = 'crossly_pat_live_5m0ke000_smoke00000000000000000000wxyz'
const GLANCE_URL = 'https://crossly.net/api/v1/buyer/glance?orders=10&limit=5'
const fixture = (name) => readFileSync(join('test', 'fixtures', name + '.json'), 'utf8')

function fail(message, detail) {
  console.error('FAILED: ' + message)
  if (detail) console.error(detail)
  process.exit(1)
}

function memoryStorage(initial) {
  const data = Object.assign({}, initial)
  const listeners = []
  const emit = (key, newValue, oldValue) => listeners.slice().forEach((listener) => listener({ key, newValue, oldValue }))
  return {
    data,
    getItem: (key) => (key in data ? data[key] : undefined),
    setItem(key, value) {
      const old = data[key]
      data[key] = String(value)
      emit(key, data[key], old)
    },
    removeItem(key) {
      const old = data[key]
      delete data[key]
      emit(key, undefined, old)
    },
    clear() {
      for (const key of Object.keys(data)) delete data[key]
      emit(null)
    },
    toObject: () => Object.assign({}, data),
    addListener: (event, listener) => listeners.push(listener),
    removeListener(event, listener) {
      const index = listeners.indexOf(listener)
      if (index !== -1) listeners.splice(index, 1)
    },
  }
}

const logged = []
const quietConsole = {}
function printable(arg) {
  if (typeof arg === 'string') return arg
  if (arg && typeof arg === 'object' && typeof arg.stack === 'string') return arg.stack
  try {
    return JSON.stringify(arg)
  } catch (e) {
    return String(arg)
  }
}
for (const level of ['log', 'info', 'debug', 'warn', 'error', 'trace']) {
  quietConsole[level] = (...args) => logged.push(level + ': ' + args.map(printable).join(' '))
}

// A host global this script does not model: any property, any call, and it reads as "en-US" when used as text.
const anything = new Proxy(function () {}, {
  get: (target, property) => {
    if (property === Symbol.toPrimitive) return () => 'en-US'
    if (property === 'then') return undefined
    return anything
  },
  apply: () => anything,
})
const stubbed = []

// zeus compiles every i18n/*.po into the bundle and looks strings up through HmUtils.gettextFactory.
const HmUtils = new Proxy(
  {
    gettextFactory(tables) {
      const strings = (tables && (tables['en-US'] || tables[Object.keys(tables)[0]])) || {}
      return (key) => (key in strings ? strings[key] : key)
    },
    getLanguage: () => 'en-US',
  },
  { get: (target, property) => (property in target ? target[property] : anything) },
)

function baseSandbox(extra) {
  return Object.assign(
    { console: quietConsole, setTimeout, clearTimeout, setInterval, clearInterval, Promise, URL, TextEncoder, TextDecoder, Buffer, HmUtils },
    extra,
  )
}

/** The name in "ReferenceError: X is not defined", or null. */
function missingGlobal(text) {
  const match = /ReferenceError: ([A-Za-z_$][\w$]*) is not defined/.exec(String(text))
  return match ? match[1] : null
}

/**
 * Loads a bundle, then calls `start` (if given). zeus wraps every bundle in try/catch and logs the error, so a
 * host global that is missing shows up as a logged ReferenceError: it is then replaced by `anything` and the
 * bundle is loaded again. The names end up in the output, so the list of unmodelled globals is visible.
 */
function run(name, code, sandbox, start) {
  sandbox.globalThis = sandbox
  for (let attempt = 0; attempt < 12; attempt++) {
    const mark = logged.length
    let problem = null
    try {
      vm.runInNewContext(code, sandbox, { filename: name })
      problem = logged.slice(mark).find((line) => missingGlobal(line)) || null
      if (problem === null && start) start()
    } catch (error) {
      problem = String(error && error.stack ? error.stack : error)
    }
    if (problem === null) return
    const missing = missingGlobal(problem)
    if (missing === null || missing in sandbox) fail(name + ' failed', problem)
    sandbox[missing] = anything
    stubbed.push(name + ': ' + missing)
  }
  fail(name + ' needs too many unknown host globals', stubbed.join(', '))
}

async function settle() {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
}

const dist = 'dist'
const zabName = readdirSync(dist).find((name) => name.endsWith('.zab'))
if (!zabName) fail('no .zab in dist/')
const zpk = unzip(readFileSync(join(dist, zabName))).find((entry) => entry.name.endsWith('.zpk'))
const zpkBuffer = zpk.read()
const settingCode = innerText(zpkBuffer, 'app-side.zip', 'setting.js')
const sideCode = innerText(zpkBuffer, 'app-side.zip', 'app-side.js')
if (!settingCode || !sideCode) fail('the package has no phone bundles')

// ---- the built settings page ----

function element(type) {
  return (props, children) => ({
    type,
    props: props || {},
    children: children === undefined ? [] : Array.isArray(children) ? children : [children],
  })
}

function flatten(node, out) {
  const list = out || []
  if (node && typeof node === 'object') {
    list.push(node)
    for (const child of node.children || []) flatten(child, list)
  }
  return list
}

let settingsPage = null
const settingSandbox = baseSandbox({
  AppSettingsPage: (options) => {
    settingsPage = options
  },
})
for (const type of ['Section', 'View', 'Text', 'TextInput', 'Button', 'Link', 'Toast', 'Toggle', 'Select', 'Image', 'Slider', 'Auth', 'TextImageRow']) {
  settingSandbox[type] = element(type)
}
run('setting.js', settingCode, settingSandbox)
if (!settingsPage || typeof settingsPage.build !== 'function') {
  fail(
    'setting.js did not register a settings page',
    ['--- what the bundle logged ---', logged.join('\n'), '--- start of setting.js ---', settingCode.slice(0, 300), '--- end of setting.js ---', settingCode.slice(-300)].join('\n'),
  )
}

const phoneStorage = memoryStorage({})
function renderSettings() {
  let tree
  try {
    tree = settingsPage.build({ settingsStorage: phoneStorage })
  } catch (error) {
    const at = settingCode.indexOf('gettext')
    fail('the built settings page threw in build()', String(error && error.stack) + '\n--- setting.js near gettext ---\n' + settingCode.slice(Math.max(0, at - 300), at + 500))
  }
  const nodes = flatten(tree)
  return {
    nodes,
    text: nodes.filter((node) => node.type === 'Text' || node.type === 'Link').map((node) => node.children.join('')),
    input: nodes.find((node) => node.type === 'TextInput'),
    labels: nodes.filter((node) => node.type === 'Button').map((node) => node.props.label),
  }
}

function expect(condition, message, detail) {
  console.log((condition ? '  ok    ' : '  FAIL  ') + message)
  if (!condition) fail(message, detail)
}

console.log('Built settings page (setting.js, ' + settingCode.length + ' chars):')
let view = renderSettings()
expect(view.text.includes('Not connected. Paste a Crossly token for Crossly Shop below.'), 'shows the not connected text in English', JSON.stringify(view.text))
expect(view.input && view.input.props.label === 'Crossly token', 'has the token field', JSON.stringify(view.input && view.input.props))
expect(view.text.some((text) => text.includes('buyer:orders:read, buyer:offers:read, buyer:wishlist:read, buyer:profile:read')), 'lists the four read scopes')
const link = view.nodes.find((node) => node.type === 'Link')
expect(link && String(link.props.source).startsWith('https://crossly.net/settings/api/tokens/new?'), 'links to the token page on crossly.net', JSON.stringify(link && link.props))
view.input.props.onChange('  ' + TOKEN + ' ')
expect(phoneStorage.data['shop.token'] === TOKEN, 'stores the pasted token, trimmed')
view = renderSettings()
expect(view.text.includes('Connected with token crossly_pat_....wxyz'), 'shows the token masked', JSON.stringify(view.text))
expect(view.input.props.value === '' && !JSON.stringify(view.nodes).includes(TOKEN), 'never shows the full token again')
expect(JSON.stringify(view.labels) === JSON.stringify(['Test connection', 'Disconnect']), 'has Test connection and Disconnect', JSON.stringify(view.labels))

// ---- the built side service (with the real ZML) ----

// The fake Crossly api: the glance route answers `current`; every other URL is a 404, as on the real server.
const requests = []
let current = { status: 200, body: fixture('busy') }
function fakeFetch(options) {
  requests.push(options)
  if (String(options.url) === GLANCE_URL) return Promise.resolve({ status: current.status, statusText: '', headers: current.headers || {}, body: current.body })
  return Promise.resolve({ status: 404, statusText: 'Not Found', headers: {}, body: '{"message":"Route not found","error":"Not Found","statusCode":404}' })
}

const socketListeners = []
let sideService = null
const sideSandbox = baseSandbox({
  AppSideService: (options) => {
    sideService = options
  },
  settings: { settingsStorage: phoneStorage },
  fetch: fakeFetch,
  messaging: {
    peerSocket: {
      addListener: (event, listener) => socketListeners.push(listener),
      removeListener() {},
      send() {},
    },
  },
  Logger: { getLogger: () => Object.assign({}, quietConsole) },
  sideService: { appInfo: { app: { appName: 'Crossly Shop', appId: 1 } } },
  getApp: () => ({}),
})
run('app-side.js', sideCode, sideSandbox, () => {
  if (!sideService) fail('app-side.js did not register a side service', '--- what the bundle logged ---\n' + logged.join('\n'))
  // ZML's BaseSideService returns the object the Zepp app drives: start it the way the app does.
  sideService.onInit()
})

console.log('Built side service (app-side.js, ' + sideCode.length + ' chars):')
await settle()

// The settings page asked for a connection test when the token was pasted: the service runs it on start.
const testResult = phoneStorage.data['shop.test.result'] ? JSON.parse(phoneStorage.data['shop.test.result']) : null
expect(testResult !== null && testResult.status === 'ok' && testResult.missing.length === 0, 'ran the pending connection test and stored "ok"', JSON.stringify(testResult) + '\n' + logged.join('\n'))

async function ask() {
  const replies = []
  try {
    sideService.onRequest({ method: 'shop.glance' }, (error, data) => replies.push({ error, data }))
  } catch (error) {
    fail('the built side service threw in onRequest()', String(error && error.stack))
  }
  await settle()
  return replies.length === 1 ? replies[0].data : null
}

let reply = await ask()
expect(
  reply && reply.ok === 1 && reply.o && reply.o.n === 4 && reply.o.l.length === 3 && reply.f && reply.f.a === 1 && reply.f.p === 1 && reply.f.l.length === 2 && reply.d && reply.d.n === 3 && reply.d.l.length === 2 && reply.u === 2,
  'answers shop.glance with the busy example: 4 orders, 2 offers, 3 price drops, 2 unread',
  JSON.stringify(reply) + '\n' + logged.join('\n'),
)
expect(Array.isArray(reply.h) && reply.h[0] === 'order_out_for_delivery' && reply.h[1] === "Out for delivery: Nike Dunk Low Panda, men's 10.5", 'carries the headline Crossly wrote', JSON.stringify(reply.h))
expect(reply.f.l[0].c === 'USD' && reply.f.l[0].a === 5200 && reply.d.l[0].c === 'USD' && reply.d.l[0].b === 46500, 'carries every amount with its own currency')
expect(JSON.stringify(reply).length < 2000, 'the reply to the watch is small (' + JSON.stringify(reply).length + ' chars)')
expect(!JSON.stringify(reply).includes('crossly_pat_'), 'keeps the token out of the reply to the watch')

current = { status: 200, body: fixture('empty') }
reply = await ask()
expect(reply && reply.ok === 1 && reply.o.n === 0 && reply.u === 0 && reply.h[0] === 'none', 'an empty account is a good answer with zeros', JSON.stringify(reply))

current = { status: 200, body: fixture('orders-only') }
reply = await ask()
expect(reply && reply.ok === 1 && reply.o.n === 2 && !('f' in reply) && !('d' in reply) && !('u' in reply), 'a token with one scope: the other sections are absent, not zero', JSON.stringify(reply))

current = { status: 403, body: fixture('403-insufficient-scope') }
reply = await ask()
expect(reply && reply.ok === 0 && reply.err === 'scope' && reply.need === 'buyer:orders:read', 'a 403 answers "scope" and names the permission', JSON.stringify(reply))

current = { status: 429, headers: { 'Retry-After': '12' }, body: fixture('429-rate-limiter') }
reply = await ask()
expect(reply && reply.ok === 0 && reply.err === 'rate' && reply.retry === 12, 'a 429 answers "rate" with the wait', JSON.stringify(reply))

// What production answers today, before the route is deployed.
current = { status: 404, body: '{"message":"Route GET:/api/v1/buyer/glance not found","error":"Not Found","statusCode":404}' }
reply = await ask()
expect(reply && reply.ok === 0 && reply.err === 'server' && phoneStorage.data['shop.token'] === TOKEN, 'a 404 (the route is not live yet) answers "server" and keeps the token', JSON.stringify(reply))

current = { status: 401, body: fixture('401-invalid-token') }
reply = await ask()
expect(reply && reply.ok === 0 && reply.err === 'auth', 'a 401 answers "auth"', JSON.stringify(reply))

expect(requests.length === 8 && requests.every((request) => request.method === 'GET' && String(request.url) === GLANCE_URL), 'only ever sends GET ' + GLANCE_URL, JSON.stringify(requests.map((request) => request.method + ' ' + request.url)))
expect(requests.every((request) => request.headers && request.headers.Authorization === 'Bearer ' + TOKEN), 'sends the token as a Bearer header')

// Disconnect from the settings page: the next request is refused without touching the network.
view = renderSettings()
const disconnect = view.nodes.find((node) => node.type === 'Button' && node.props.label === 'Disconnect')
disconnect.props.onClick()
await settle()
const before = requests.length
reply = await ask()
expect(reply && reply.ok === 0 && reply.err === 'auth' && requests.length === before, 'after Disconnect answers "auth" and makes no request', JSON.stringify(reply))
expect(!logged.some((line) => line.includes(TOKEN)), 'never wrote the token to a log', logged.filter((line) => line.includes(TOKEN)).length + ' log lines contain it')

if (logged.length > 0) console.log('\n(' + logged.length + ' log lines from the bundles, none with the token)')
if (stubbed.length > 0) console.log('Host globals this script does not model (replaced by a stand-in): ' + stubbed.join(', '))
console.log('\nOK: the built phone bundles work end to end against a fake Crossly api')
process.exit(0)
