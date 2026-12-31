// Checks on the project itself: app.json against the files on disk, i18n keys against the code, icon sizes,
// the copy rules, the fixtures, and that no source file can log the token or reach anything but the one route.

import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { API_BASE, APP_VERSION, GLANCE_LIMIT, GLANCE_ORDERS, GLANCE_PATH, SCOPES, STAGES } from '../lib/constants.js'
import { buildUrl } from '../lib/http.js'
import { GLANCE_URL, ROOT, fixture, readPo } from './helpers.js'

const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8'))
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

function sourceFiles(dir) {
  const found = []
  for (const name of readdirSync(join(ROOT, dir))) {
    const relative = dir + '/' + name
    if (name === 'vendor') continue // generated (scripts/prepare-zml.mjs), not this project's code
    if (statSync(join(ROOT, relative)).isDirectory()) found.push(...sourceFiles(relative))
    else if (name.endsWith('.js')) found.push(relative)
  }
  return found
}

function read(relative) {
  return readFileSync(join(ROOT, relative), 'utf8')
}

function pngSize(relative) {
  const file = readFileSync(join(ROOT, relative))
  assert.equal(file.toString('latin1', 1, 4), 'PNG', relative + ' is not a PNG')
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20), colorType: file[25] }
}

test('app.json is a v3 config for API level 3.0 with round and square screens', () => {
  assert.equal(app.configVersion, 'v3')
  assert.equal(app.app.appType, 'app')
  assert.equal(app.app.appName, 'Crossly Shop')
  assert.equal(typeof app.app.appId, 'number')
  assert.equal(app.runtime.apiVersion.minVersion, '3.0')
  assert.equal(app.debug, false)
  const target = app.targets.common
  assert.deepEqual(target.platforms.map((platform) => platform.st).sort(), ['r', 's'])
  assert.equal(app.defaultLanguage, 'en-US')
  assert.equal(app.i18n['en-US'].appName, 'Crossly Shop')
  assert.equal(readPo('app-side/i18n/en-US.po').appName, 'Crossly Shop')
})

test('the app id is its own: never the id of the seller app, Crossly for Amazfit', () => {
  assert.notEqual(app.app.appId, 1145493)
  assert.equal(app.app.appId, 1145494)
  assert.equal(pkg.name, 'crossly-shop-zepp')
})

test('every page, the side service and the settings page in app.json exist', () => {
  const module = app.targets.common.module
  assert.deepEqual(module.page.pages, [
    'page/today/index',
    'page/orders/index',
    'page/order/index',
    'page/offers/index',
    'page/drops/index',
    'page/connect/index',
  ])
  for (const page of module.page.pages) assert.ok(existsSync(join(ROOT, page + '.js')), page)
  assert.ok(existsSync(join(ROOT, module['app-side'].path + '.js')))
  assert.ok(existsSync(join(ROOT, module.setting.path + '.js')))
  // The page paths the code navigates to are the ones registered.
  const zos = read('page/ui/zos.js')
  for (const page of module.page.pages) assert.ok(zos.includes("'" + page + "'"), page + ' is not in PAGES')
})

test('only the permissions the app uses are requested', () => {
  assert.deepEqual(app.permissions.slice().sort(), ['data:os.device.info', 'device:os.local_storage'])
})

test('versions agree', () => {
  assert.equal(app.app.version.name, pkg.version)
  assert.equal(APP_VERSION, pkg.version)
  assert.ok(Number.isInteger(app.app.version.code) && app.app.version.code >= 1)
  assert.ok(read('CHANGELOG.md').includes('## [' + pkg.version + ']'), 'CHANGELOG.md has no entry for ' + pkg.version)
})

test('icons exist for each screen type at the sizes Zepp OS asks for', () => {
  for (const platform of app.targets.common.platforms) {
    const size = pngSize('assets/common.' + platform.st + '/' + app.app.icon)
    assert.deepEqual(size, { width: 248, height: 248, colorType: 6 })
  }
  assert.deepEqual(pngSize('store/icon-240.png'), { width: 240, height: 240, colorType: 6 })
  // The source of every icon is the Crossly Shop mark, kept in the repository.
  assert.deepEqual(pngSize('brand/crossly-shop-icon-1024.png').width, 1024)
})

test('the one URL of the app is the buyer glance with the route\'s maxima', () => {
  assert.equal(API_BASE, 'https://crossly.net/api')
  assert.equal(GLANCE_PATH, 'buyer/glance')
  assert.equal(buildUrl(API_BASE, GLANCE_PATH, { orders: GLANCE_ORDERS, limit: GLANCE_LIMIT }), GLANCE_URL)
  assert.ok(GLANCE_ORDERS >= 0 && GLANCE_ORDERS <= 10)
  assert.ok(GLANCE_LIMIT >= 0 && GLANCE_LIMIT <= 5)
})

test('the fixtures are the contract\'s examples', () => {
  const names = readdirSync(join(ROOT, 'test', 'fixtures')).sort()
  assert.deepEqual(names, [
    '401-invalid-token.json',
    '401-missing-authorization.json',
    '401-phone-door.json',
    '403-insufficient-scope.json',
    '429-rate-limiter.json',
    'busy.json',
    'empty.json',
    'orders-only.json',
  ])
  const fields = ['generatedAt', 'refreshAfterSeconds', 'headline', 'orders', 'offers', 'priceDrops', 'unreadMessages']
  for (const name of ['busy', 'empty', 'orders-only']) {
    assert.deepEqual(Object.keys(fixture(name)), fields, name)
    assert.deepEqual(Object.keys(fixture(name).headline), ['kind', 'text', 'title', 'count', 'ref'], name)
  }
  // The contract's own busy example never carries an address, a name, a tracking number or a price on an order.
  for (const order of fixture('busy').orders.items) {
    assert.deepEqual(Object.keys(order), ['id', 'reference', 'title', 'stage', 'carrier', 'eta', 'lastEvent', 'shippedAt', 'deliveredAt'])
  }
  assert.equal(typeof fixture('429-rate-limiter').error, 'string')
  assert.equal(fixture('401-invalid-token').error.code, 'invalid_token')
  // No fixture holds anything shaped like a real token.
  for (const name of names) assert.equal(/crossly_pat_|eyJ[A-Za-z0-9_-]{10,}/.test(read('test/fixtures/' + name)), false, name)
})

test('the watch strings cover every key the code uses', () => {
  const entries = readPo('page/i18n/en-US.po')
  const used = new Set()
  const sources = [...sourceFiles('page'), ...sourceFiles('lib')].filter((file) => !file.startsWith('lib/settings-view') && file !== 'lib/demo.on.js')
  const pattern = /'((?:home|orders|order|offers|offer|drops|drop|detail|stage|day|list|section|action|loading|updated|mon|time|error|stale|partial|connect)(?:_[a-z0-9]+)*)'/g
  for (const file of sources) {
    const text = read(file)
    let match
    while ((match = pattern.exec(text)) !== null) used.add(match[1])
  }
  // Bare words that match the pattern but are not i18n keys (section names, error kinds).
  for (const word of [...used]) {
    if (word.indexOf('_') === -1 && !(word in entries)) used.delete(word)
  }
  for (const stage of STAGES) assert.ok(used.has('stage_' + stage), 'stage_' + stage + ' is not used')
  assert.ok(used.size >= 70, 'found only ' + used.size + ' keys: the pattern is broken')
  const missing = [...used].filter((key) => !(key in entries)).sort()
  assert.deepEqual(missing, [])
  const unused = Object.keys(entries).filter((key) => !used.has(key)).sort()
  assert.deepEqual(unused, [])
})

test('the settings strings cover every key the settings page uses', () => {
  const entries = readPo('setting/i18n/en-US.po')
  const text = read('setting/index.js')
  const used = new Set()
  const pattern = /gettext\(\s*(?:model\.connected \? )?'([a-z0-9_]+)'(?:\s*:\s*'([a-z0-9_]+)')?/g
  let match
  while ((match = pattern.exec(text)) !== null) {
    used.add(match[1])
    if (match[2]) used.add(match[2])
  }
  assert.ok(used.size >= 20, 'found only ' + used.size + ' keys')
  assert.deepEqual([...used].filter((key) => !(key in entries)).sort(), [])
  assert.deepEqual(Object.keys(entries).filter((key) => !used.has(key)).sort(), [])
  // The how-to names every scope the token needs.
  assert.ok(entries.howto_3.includes('{scopes}'))
  assert.equal(SCOPES.length, 4)
})

test('strings are not empty and placeholders are well formed', () => {
  for (const file of ['page/i18n/en-US.po', 'setting/i18n/en-US.po', 'app-side/i18n/en-US.po']) {
    const entries = readPo(file)
    assert.ok(Object.keys(entries).length > 0, file)
    for (const [key, value] of Object.entries(entries)) {
      assert.ok(value.trim().length > 0, file + ' ' + key + ' is empty')
      assert.equal(/\{[^a-z]|\{[a-z]+[^a-z}]/.test(value), false, file + ' ' + key + ' has a broken placeholder')
    }
  }
})

test('the words on the watch are the ones the other Crossly Shop watch apps use', () => {
  const entries = readPo('page/i18n/en-US.po')
  const expected = {
    home_title: 'Crossly Shop',
    home_quiet: 'Nothing new',
    home_orders_label: 'Orders on the way',
    home_offers_label: 'Offers waiting on you',
    home_price_drops_label: 'Price drops',
    home_unread_label: 'Unread messages',
    orders_empty: 'No orders on the way.',
    stage_processing: 'Getting ready',
    stage_in_transit: 'On its way',
    stage_problem: 'Delivery problem',
    offers_empty: 'No offers are waiting on you.',
    offer_awaiting_you: 'Waiting for your answer',
    offer_to_pay: 'Accepted, waiting for payment',
    offers_where: 'Answer and pay in Crossly Shop on your phone.',
    drops_empty: 'No price drops on your watchlist or wishlists.',
    connect_title: 'Not connected',
    error_server: "Crossly couldn't load this right now.",
  }
  for (const [key, value] of Object.entries(expected)) assert.equal(entries[key], value, key)
})

test('product copy uses plain punctuation: no em or en dashes', () => {
  const files = ['README.md', 'TESTING.md', 'STORE.md', 'CHANGELOG.md', 'app.json', 'page/i18n/en-US.po', 'setting/i18n/en-US.po']
  for (const file of files) {
    assert.equal(/[–—]/.test(read(file)), false, file + ' contains an em or en dash')
  }
})

test('pure logic imports no Zepp OS module, and only one watch file does', () => {
  for (const file of sourceFiles('lib')) {
    assert.equal(/from '@zos\/|from '@zeppos\/|from 'i18n'/.test(read(file)), false, file + ' imports a Zepp module')
  }
  const importers = sourceFiles('page').filter((file) => /from '@zos\//.test(read(file)))
  assert.deepEqual(importers, ['page/ui/zos.js'])
})

test('nothing in the app can log: the token cannot end up in a log', () => {
  const files = [...sourceFiles('lib'), ...sourceFiles('page'), ...sourceFiles('app-side'), ...sourceFiles('setting'), 'app.js']
  for (const file of files) {
    assert.equal(/console\.|logger\.|\.log\(|\.debug\(/.test(read(file)), false, file + ' logs something')
  }
})

test('the app only ever talks to crossly.net, only with GET, and only to the one route', () => {
  const files = [...sourceFiles('lib'), ...sourceFiles('app-side'), ...sourceFiles('page'), ...sourceFiles('setting'), 'app.js']
  for (const file of files) {
    const text = read(file)
    const hosts = text.match(/https?:\/\/[a-z0-9.-]+/g) || []
    for (const host of hosts) assert.ok(/^https:\/\/(crossly\.net|docs\.zepp\.com)$/.test(host), file + ' mentions ' + host)
    assert.equal(/method:\s*'(POST|PUT|PATCH|DELETE)'/i.test(text), false, file + ' sends a write request')
  }
  // One caller of the http client, with one path.
  const callers = sourceFiles('lib').filter((file) => /http\.get\(/.test(read(file)))
  assert.deepEqual(callers, ['lib/service.js'])
  assert.equal((read('lib/service.js').match(/http\.get\(/g) || []).length, 1)
  assert.ok(read('lib/service.js').includes('http.get(GLANCE_PATH'))
  // Only the side service entry touches `fetch`.
  const fetchers = files.filter((file) => /[^.\w]fetch\(/.test(read(file)))
  assert.deepEqual(fetchers, ['app-side/index.js'])
})

test('the watch never holds the token: no watch file reads settings storage or the token key', () => {
  for (const file of [...sourceFiles('page'), 'app.js']) {
    const text = read(file)
    assert.equal(/settingsStorage|KEYS\.token|Authorization|Bearer/.test(text), false, file)
  }
})
