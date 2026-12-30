// The contract (docs/BUYER-GLANCE.md of Crossly): the example bodies from test/fixtures, and every rule a client
// must follow for values it does not know.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { COUNT_CEILING } from '../lib/parse.js'
import { calendarDay, clip, currencyCode, missingSections, offersWaiting, packGlance, readGlance, unpackGlance } from '../lib/glance.js'
import { NOW, changed, fixture, replyOf } from './helpers.js'

const at = (iso) => Date.parse(iso) / 1000

test('empty account: every section is there and empty, nothing is unknown', () => {
  const model = readGlance(fixture('empty'))
  assert.deepEqual(model, {
    headline: { kind: 'none', text: 'Nothing new' },
    orders: { count: 0, items: [] },
    offers: { awaitingYou: 0, toPay: 0, items: [] },
    drops: { count: 0, items: [] },
    unread: 0,
  })
  assert.deepEqual(missingSections(model), [])
})

test('busy account: headline, counts and unread', () => {
  const model = readGlance(fixture('busy'))
  assert.deepEqual(model.headline, { kind: 'order_out_for_delivery', text: "Out for delivery: Nike Dunk Low Panda, men's 10.5" })
  assert.equal(model.orders.count, 4)
  assert.equal(model.offers.awaitingYou, 1)
  assert.equal(model.offers.toPay, 1)
  assert.equal(model.drops.count, 3)
  assert.equal(model.unread, 2)
  assert.equal(offersWaiting(model.offers), 2)
})

test('busy account: orders keep the server order and every field a screen shows', () => {
  const orders = readGlance(fixture('busy')).orders.items
  assert.equal(orders.length, 3)
  assert.deepEqual(orders[0], {
    id: '5b0c7a52-3d1e-4c58-9a44-0f6f2f7f1a10',
    reference: '112-4567890-1234567',
    title: "Nike Dunk Low Panda, men's 10.5",
    stage: 'out_for_delivery',
    carrier: 'UPS',
    eta: '2026-12-30',
    lastEvent: 'Out for delivery',
    shippedAt: at('2026-12-27T15:12:00.000Z'),
    deliveredAt: null,
  })
  assert.deepEqual(orders.map((order) => order.stage), ['out_for_delivery', 'in_transit', 'delivered'])
  assert.equal(orders[2].deliveredAt, at('2026-12-29T17:31:00.000Z'))
})

test('busy account: offers carry their own currency and deadline', () => {
  const offers = readGlance(fixture('busy')).offers.items
  assert.deepEqual(offers, [
    {
      id: 'c2f0a8d4-6b5e-4a39-9c1d-7e8f9a0b1c2d',
      kind: 'to_pay',
      title: 'Patagonia Better Sweater, medium',
      itemCount: 1,
      amountCents: 5200,
      listedCents: 6800,
      currency: 'USD',
      expiresAt: at('2026-12-31T03:15:00.000Z'),
    },
    {
      id: '7d6c5b4a-3f2e-4d1c-8b0a-9f8e7d6c5b4a',
      kind: 'awaiting_you',
      title: "Levi's 501 jeans, 32x32",
      itemCount: 2,
      amountCents: 6400,
      listedCents: 8000,
      currency: 'USD',
      expiresAt: at('2026-12-31T16:00:00.000Z'),
    },
  ])
})

test('busy account: price drops with was, now, currency and where they were saved', () => {
  const drops = readGlance(fixture('busy')).drops.items
  assert.deepEqual(drops, [
    { title: 'Herman Miller Aeron, size B', source: 'watchlist', listName: null, wasCents: 54000, nowCents: 46500, currency: 'USD' },
    { title: 'KitchenAid Artisan mixer, 5 qt', source: 'wishlist', listName: 'New kitchen', wasCents: 27900, nowCents: 24900, currency: 'USD' },
  ])
})

test('a token with the orders scope only: the other three sections are null, not empty', () => {
  const model = readGlance(fixture('orders-only'))
  assert.deepEqual(model.orders, { count: 2, items: [] })
  assert.equal(model.offers, null)
  assert.equal(model.drops, null)
  assert.equal(model.unread, null)
  assert.deepEqual(missingSections(model), ['offers', 'drops', 'unread'])
  assert.equal(offersWaiting(model.offers), null)
  assert.equal(model.headline.kind, 'order_on_the_way')
})

test('a field this app does not know is ignored, at every level', () => {
  const body = changed('busy', (b) => {
    b.loyaltyTier = 'gold'
    b.headline.emoji = 'x'
    b.orders.nextPage = 'abc'
    b.orders.items[0].trackingNumber = '1Z999'
    b.offers.items[0].sellerName = 'Somebody'
    b.priceDrops.items[0].image = 'https://example.com/a.jpg'
  })
  assert.deepEqual(readGlance(body), readGlance(fixture('busy')))
  // And what the watch gets carries none of it.
  const wire = JSON.stringify(replyOf(body))
  for (const leaked of ['1Z999', 'Somebody', 'example.com', 'gold']) assert.equal(wire.includes(leaked), false, leaked)
})

test('a stage this app does not know is drawn as in transit; a missing one too', () => {
  const body = changed('busy', (b) => {
    b.orders.items[0].stage = 'at_customs'
    b.orders.items[1].stage = null
    delete b.orders.items[2].stage
  })
  assert.deepEqual(readGlance(body).orders.items.map((order) => order.stage), ['in_transit', 'in_transit', 'in_transit'])
})

test('all six stages are known', () => {
  for (const stage of ['processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'problem']) {
    const body = changed('busy', (b) => {
      b.orders.items[0].stage = stage
    })
    assert.equal(readGlance(body).orders.items[0].stage, stage)
    assert.equal(unpackGlance(replyOf(body)).orders.items[0].stage, stage)
  }
})

test('an offer of a kind this app does not know is left out, and the counts stay', () => {
  const body = changed('busy', (b) => {
    b.offers.items[0].kind = 'seller_bundle_invite'
    b.offers.awaitingYou = 2
  })
  const offers = readGlance(body).offers
  assert.equal(offers.items.length, 1)
  assert.equal(offers.items[0].kind, 'awaiting_you')
  assert.equal(offers.awaitingYou, 2)
  assert.equal(offers.toPay, 1)
  assert.equal(offersWaiting(offers), 3)
})

test('a price drop source this app does not know is a watched item', () => {
  const body = changed('busy', (b) => {
    b.priceDrops.items[1].source = 'registry'
  })
  assert.equal(readGlance(body).drops.items[1].source, 'watchlist')
})

test('an entry with no id or no slug is dropped and the rest are kept', () => {
  const body = changed('busy', (b) => {
    delete b.orders.items[0].id
    b.orders.items[1].id = ''
    b.offers.items[0].id = null
    b.priceDrops.items[0].slug = '   '
    b.orders.items.push('not an object', null, 7)
  })
  const model = readGlance(body)
  assert.deepEqual(model.orders.items.map((order) => order.title), ['Vintage Pyrex mixing bowl set'])
  assert.deepEqual(model.offers.items.map((offer) => offer.title), ["Levi's 501 jeans, 32x32"])
  assert.deepEqual(model.drops.items.map((drop) => drop.title), ['KitchenAid Artisan mixer, 5 qt'])
  assert.equal(model.orders.count, 4)
})

test('a section of the wrong type reads as one the token may not read', () => {
  const body = changed('busy', (b) => {
    b.orders = 'soon'
    b.offers = []
    b.priceDrops = 3
    b.unreadMessages = 'two'
  })
  const model = readGlance(body)
  assert.equal(model.orders, null)
  assert.equal(model.offers, null)
  assert.equal(model.drops, null)
  assert.equal(model.unread, null)
  assert.deepEqual(missingSections(model), ['orders', 'offers', 'drops', 'unread'])
})

test('items that is not a list is an empty list', () => {
  const body = changed('busy', (b) => {
    b.orders.items = null
    b.offers.items = 'x'
    delete b.priceDrops.items
  })
  const model = readGlance(body)
  assert.deepEqual(model.orders, { count: 4, items: [] })
  assert.deepEqual(model.offers.items, [])
  assert.deepEqual(model.drops.items, [])
})

test('counts that are not numbers are unknown, and absurd ones are held at a ceiling', () => {
  // JSON cannot carry NaN, but a phone may hand the side service an already parsed body.
  const body = changed('busy', (b) => {
    b.orders.count = NaN
    b.offers.awaitingYou = Infinity
    b.offers.toPay = '1'
    b.priceDrops.count = 1e12
    b.unreadMessages = -5
  })
  const model = readGlance(body)
  assert.equal(model.orders.count, null)
  assert.equal(model.offers.awaitingYou, null)
  assert.equal(model.offers.toPay, null)
  assert.equal(offersWaiting(model.offers), null)
  assert.equal(model.drops.count, COUNT_CEILING)
  assert.equal(model.unread, 0)
  // The lists are still read.
  assert.equal(model.orders.items.length, 3)
})

test('offersWaiting adds the two kinds and survives one of them missing', () => {
  assert.equal(offersWaiting({ awaitingYou: 2, toPay: 3 }), 5)
  assert.equal(offersWaiting({ awaitingYou: null, toPay: 3 }), 3)
  assert.equal(offersWaiting({ awaitingYou: 2, toPay: null }), 2)
  assert.equal(offersWaiting({ awaitingYou: 0, toPay: 0 }), 0)
  assert.equal(offersWaiting(null), null)
})

test('an amount with no currency, or a code that is not three letters, carries no currency: nothing assumes dollars', () => {
  for (const bad of [null, undefined, '', 'US', 'USDT', '$', 840, 'U$D', {}]) {
    const body = changed('busy', (b) => {
      b.offers.items[0].currency = bad
      b.priceDrops.items[0].currency = bad
    })
    const model = readGlance(body)
    assert.equal(model.offers.items[0].currency, null, String(bad))
    assert.equal(model.drops.items[0].currency, null, String(bad))
    // The row next to it keeps its own.
    assert.equal(model.offers.items[1].currency, 'USD')
    assert.equal(unpackGlance(replyOf(body)).offers.items[0].currency, null)
  }
})

test('each row keeps its own currency', () => {
  const body = changed('busy', (b) => {
    b.offers.items[0].currency = 'EUR'
    b.offers.items[1].currency = 'jpy'
    b.priceDrops.items[0].currency = 'KWD'
  })
  const model = unpackGlance(replyOf(body))
  assert.deepEqual(model.offers.items.map((offer) => offer.currency), ['EUR', 'JPY'])
  assert.deepEqual(model.drops.items.map((drop) => drop.currency), ['KWD', 'USD'])
})

test('amounts that are not whole minor units are no amount', () => {
  const body = changed('busy', (b) => {
    b.offers.items[0].amountCents = 52.5
    b.offers.items[0].listedCents = null
    b.offers.items[1].amountCents = '6400'
    b.priceDrops.items[0].wasCents = -1
    b.priceDrops.items[0].nowCents = NaN
  })
  const model = readGlance(body)
  assert.equal(model.offers.items[0].amountCents, null)
  assert.equal(model.offers.items[0].listedCents, null)
  assert.equal(model.offers.items[1].amountCents, null)
  assert.equal(model.drops.items[0].wasCents, null)
  assert.equal(model.drops.items[0].nowCents, null)
})

test('an object with none of the glance fields is not a glance', () => {
  assert.equal(readGlance({}), null)
  assert.equal(readGlance({ message: 'Route GET:/api/v1/buyer/glance not found', error: 'Not Found', statusCode: 404 }), null)
  assert.equal(readGlance(fixture('401-invalid-token')), null)
  assert.equal(readGlance({ data: fixture('busy') }), null)
  assert.equal(readGlance(null), null)
  assert.equal(readGlance([]), null)
  assert.equal(readGlance('x'), null)
})

test('a body with only some of the fields is still a glance, with the rest unknown', () => {
  const model = readGlance({ unreadMessages: 3 })
  assert.deepEqual(model, { headline: null, orders: null, offers: null, drops: null, unread: 3 })
  assert.deepEqual(readGlance({ generatedAt: '2026-12-30T18:04:11.482Z' }), { headline: null, orders: null, offers: null, drops: null, unread: null })
})

test('headline: an unknown kind keeps its text; no kind and no text is no headline', () => {
  const unknown = changed('busy', (b) => {
    b.headline = { kind: 'gift_arrived', text: 'A gift is on its way', title: null, count: 1, ref: null }
  })
  assert.deepEqual(readGlance(unknown).headline, { kind: 'gift_arrived', text: 'A gift is on its way' })
  assert.equal(readGlance(changed('busy', (b) => (b.headline = null))).headline, null)
  assert.equal(readGlance(changed('busy', (b) => (b.headline = 'Out for delivery'))).headline, null)
  assert.equal(readGlance(changed('busy', (b) => (b.headline = {}))).headline, null)
  assert.deepEqual(readGlance(changed('busy', (b) => (b.headline = { text: 'Only text' }))).headline, { kind: '', text: 'Only text' })
})

test('missing titles and carrier facts are null, never the text "null"', () => {
  const body = changed('busy', (b) => {
    b.orders.items[0].title = null
    b.orders.items[0].carrier = null
    b.orders.items[0].eta = null
    b.orders.items[0].lastEvent = null
    b.orders.items[0].shippedAt = null
    b.orders.items[0].reference = ''
  })
  const order = unpackGlance(replyOf(body)).orders.items[0]
  assert.deepEqual(order, {
    id: '5b0c7a52-3d1e-4c58-9a44-0f6f2f7f1a10',
    title: null,
    reference: null,
    stage: 'out_for_delivery',
    carrier: null,
    eta: null,
    lastEvent: null,
    shippedAt: null,
    deliveredAt: null,
  })
  assert.equal(JSON.stringify(replyOf(body)).includes('null'), false)
})

test('calendarDay takes a real YYYY-MM-DD and nothing else', () => {
  assert.equal(calendarDay('2027-01-02'), '2027-01-02')
  assert.equal(calendarDay(' 2028-02-29 '), '2028-02-29')
  assert.equal(calendarDay('2027-02-30'), null)
  assert.equal(calendarDay('2027-13-01'), null)
  assert.equal(calendarDay('2027-1-2'), null)
  assert.equal(calendarDay('2027-01-02T00:00:00Z'), null)
  assert.equal(calendarDay('tomorrow'), null)
  assert.equal(calendarDay(null), null)
})

test('currencyCode and clip', () => {
  assert.equal(currencyCode('usd'), 'USD')
  assert.equal(currencyCode('EUR'), 'EUR')
  assert.equal(currencyCode('EU'), null)
  assert.equal(currencyCode(' USD'), null)
  assert.equal(clip('short', 64), 'short')
  assert.equal(clip('x'.repeat(64), 64).length, 64)
  const cut = clip('y'.repeat(200), 64)
  assert.equal(cut.length, 64)
  assert.ok(cut.endsWith('...'))
  assert.equal(clip(null, 64), null)
  // Text the server already clipped (it ends in U+2026) passes untouched.
  const served = 'z'.repeat(63) + '…'
  assert.equal(clip(served, 64), served)
})

test('text longer than the contract allows is cut on the phone', () => {
  const body = changed('busy', (b) => {
    b.orders.items[0].title = 'T'.repeat(500)
    b.orders.items[0].lastEvent = 'E'.repeat(500)
    b.orders.items[0].carrier = 'C'.repeat(500)
    b.priceDrops.items[1].listName = 'L'.repeat(500)
    b.headline.text = 'H'.repeat(500)
  })
  const model = readGlance(body)
  assert.equal(model.orders.items[0].title.length, 64)
  assert.equal(model.orders.items[0].lastEvent.length, 80)
  assert.equal(model.orders.items[0].carrier.length, 24)
  assert.equal(model.drops.items[1].listName.length, 40)
  assert.equal(model.headline.text.length, 80)
})

test('wire form: what the watch unpacks is what the phone read', () => {
  for (const name of ['empty', 'busy', 'orders-only']) {
    const model = readGlance(fixture(name))
    const back = unpackGlance(packGlance(model, NOW))
    assert.equal(back.at, NOW)
    delete back.at
    assert.deepEqual(back, model, name)
  }
})

test('wire form survives JSON, which is how it crosses Bluetooth and is saved', () => {
  const reply = replyOf('busy')
  assert.deepEqual(unpackGlance(JSON.parse(JSON.stringify(reply))), unpackGlance(reply))
})

test('wire form: a missing section is an absent key, and a zero is kept', () => {
  const only = replyOf('orders-only')
  assert.deepEqual(Object.keys(only).sort(), ['at', 'h', 'o', 'ok'])
  assert.deepEqual(only.o, { l: [], n: 2 })
  const empty = replyOf('empty')
  assert.deepEqual(empty, { ok: 1, at: NOW, h: ['none', 'Nothing new'], o: { l: [], n: 0 }, f: { l: [], a: 0, p: 0 }, d: { l: [], n: 0 }, u: 0 })
})

test('wire form is small: the fullest answer the route can give stays under 8 KB', () => {
  const body = changed('busy', (b) => {
    const order = b.orders.items[1]
    b.orders.items = []
    for (let i = 0; i < 10; i++) {
      b.orders.items.push(Object.assign({}, order, { id: order.id.slice(0, -2) + (10 + i), title: 'T'.repeat(64), lastEvent: 'E'.repeat(80), carrier: 'C'.repeat(24), deliveredAt: order.shippedAt }))
    }
    const offer = b.offers.items[1]
    b.offers.items = []
    for (let i = 0; i < 5; i++) b.offers.items.push(Object.assign({}, offer, { id: offer.id.slice(0, -1) + i, title: 'T'.repeat(64) }))
    const drop = b.priceDrops.items[1]
    b.priceDrops.items = []
    for (let i = 0; i < 5; i++) b.priceDrops.items.push(Object.assign({}, drop, { slug: 's' + i, title: 'T'.repeat(64), listName: 'L'.repeat(40) }))
    b.headline.text = 'H'.repeat(80)
  })
  const reply = replyOf(body)
  assert.equal(reply.o.l.length, 10)
  assert.equal(reply.f.l.length, 5)
  assert.equal(reply.d.l.length, 5)
  const bytes = Buffer.byteLength(JSON.stringify(reply), 'utf8')
  assert.ok(bytes < 8192, bytes + ' bytes')
  // The contract's own busy example is well under 2 KB on the wire.
  assert.ok(Buffer.byteLength(JSON.stringify(replyOf('busy')), 'utf8') < 2000)
})

test('the watch never gets a slug, a headline ref, or anything the screens do not draw', () => {
  const wire = JSON.stringify(replyOf('busy'))
  assert.equal(wire.includes('herman-miller-aeron-size-b-8842'), false)
  assert.equal(wire.includes('generatedAt'), false)
  assert.equal(wire.includes('dropCents'), false)
})

test('unpackGlance never throws on a damaged or foreign saved reply', () => {
  for (const damaged of [null, undefined, 'x', 7, [], {}, { ok: 1 }, { ok: 1, at: 'now', o: 'x', f: [], d: 3, u: 'two', h: 'none' }]) {
    const model = unpackGlance(damaged)
    assert.equal(model.orders, null)
    assert.equal(model.offers, null)
    assert.equal(model.drops, null)
    assert.equal(model.unread, null)
    assert.equal(model.headline, null)
    assert.equal(model.at, null)
  }
  const odd = unpackGlance({ ok: 1, at: NOW, o: { n: 2, l: [null, 'x', { i: '' }, { i: 'a', s: 99 }, { i: 'b', s: 'x', e: 'soon', h: 'x' }] }, f: { l: [{ i: 'o1', k: 7 }, { i: 'o2', k: 0, a: 'x', c: 'dollars' }] }, d: { l: [null, {}] } })
  assert.deepEqual(odd.orders.items.map((order) => [order.id, order.stage, order.eta, order.shippedAt]), [['a', 'in_transit', null, null], ['b', 'in_transit', null, null]])
  assert.deepEqual(odd.offers.items, [{ id: 'o2', kind: 'awaiting_you', title: null, itemCount: 1, amountCents: null, listedCents: null, currency: null, expiresAt: null }])
  assert.deepEqual(odd.drops.items, [{ title: null, source: 'watchlist', listName: null, wasCents: null, nowCents: null, currency: null }])
})
