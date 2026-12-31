// The demo switch (scripts/demo.mjs): off in the repository, and what a demo build shows when it is on.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { METHODS } from '../lib/constants.js'
import { DEMO, demoReply } from '../lib/demo.js'
import * as on from '../lib/demo.on.js'
import { readGlance, unpackGlance } from '../lib/glance.js'
import { MODE, resolveView } from '../lib/view.js'
import { DEMO_MARK, OFF, ON, status } from '../scripts/demo.mjs'
import { ROOT } from './helpers.js'

const NOW = 1798480000
// Names a store listing must not show: other companies' products.
const BRANDS = /nike|dunk|adidas|levi|pyrex|creuset|patagonia|herman miller|aeron|kitchenaid|artisan|apple|samsung|sony|lego/i

test('the repository holds the switch in its shipping position: off, with no sample data', () => {
  const text = readFileSync(join(ROOT, 'lib', 'demo.js'), 'utf8').replace(/\r\n/g, '\n')
  assert.equal(text, OFF)
  assert.equal(status(), 'off')
  assert.equal(DEMO, false)
  assert.equal(demoReply(METHODS.glance, NOW), null)
  assert.ok(!text.includes(DEMO_MARK))
})

test('the on position only re-exports the sample data file, and that file carries the marker', () => {
  assert.ok(ON.includes("from './demo.on.js'"))
  assert.equal(on.DEMO, true)
  assert.equal(on.DEMO_MARK, DEMO_MARK)
  assert.ok(readFileSync(join(ROOT, 'lib', 'demo.on.js'), 'utf8').includes("'" + DEMO_MARK + "'"))
})

test('nothing but the switch imports the sample data', () => {
  for (const file of ['page/ui/data-page.js', 'app-side/index.js', 'setting/index.js', 'lib/side.js', 'lib/service.js', 'app.js']) {
    assert.ok(!readFileSync(join(ROOT, file), 'utf8').includes('demo.on'), file)
  }
  const page = readFileSync(join(ROOT, 'page/ui/data-page.js'), 'utf8')
  assert.ok(page.includes("from '../../lib/demo.js'"))
  assert.match(page, /request = DEMO\s+\? later\(demoReply\(/)
  assert.ok(!/Promise\.resolve\(demoReply/.test(page), 'a demo answer in the same task leaves the screen empty')
})

test('the demo body is a glance the reader takes whole', () => {
  const model = readGlance(on.demoBody(NOW))
  assert.ok(model)
  assert.equal(model.orders.count, 4)
  assert.equal(model.orders.items.length, 3)
  assert.equal(model.offers.awaitingYou + model.offers.toPay, 2)
  assert.equal(model.offers.items.length, 2)
  assert.equal(model.drops.count, 3)
  assert.equal(model.drops.items.length, 2)
  assert.equal(model.unread, 2)
})

test('the demo reply is a good reply and reads back with plain titles and no brand', () => {
  const reply = on.demoReply(METHODS.glance, NOW)
  assert.equal(reply.ok, 1)
  assert.equal(reply.at, NOW)
  const view = resolveView({ reply, failed: false, cached: null })
  assert.equal(view.mode, MODE.data)
  assert.equal(view.save, true)
  const model = unpackGlance(reply)
  assert.equal(model.headline.kind, 'order_out_for_delivery')
  assert.deepEqual(model.orders.items.map((order) => order.title), ["White leather sneakers, men's 10.5", 'Cast iron Dutch oven 5.5 qt, orange', 'Vintage glass mixing bowl set'])
  assert.deepEqual(model.offers.items.map((offer) => offer.title), ['Linen shirt, medium', 'Straight leg jeans, 32x32'])
  assert.deepEqual(model.drops.items.map((drop) => drop.title), ['Mesh office chair, size B', 'Stand mixer, 5 qt'])
  for (const offer of model.offers.items) assert.ok(offer.expiresAt > NOW)
  assert.ok(!BRANDS.test(JSON.stringify(reply)))
  assert.ok(!BRANDS.test(JSON.stringify(on.demoBody(NOW))))
})

test('the sample data answers nothing else', () => {
  assert.equal(on.demoReply(METHODS.changed, NOW), null)
  assert.equal(on.demoReply(DEMO_MARK, NOW), null)
})
