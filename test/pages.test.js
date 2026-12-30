// Drives the real page files (page/*/index.js and page/ui/*) against fakes of the Zepp OS modules.
// This is not the simulator: it proves the pages run without errors, draw the right text for each state, use
// only strings that exist, navigate to registered pages and keep every widget on the screen.
//
// The clock is held at the moment the contract's examples were generated (12:04 PM, December 30, in the tests'
// zone), so "today", "Pay by 9:15 PM" and "Updated 12:04 PM" are exact.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CACHE_KEY, METHODS } from '../lib/constants.js'
import { NOW, NOW_MS, changed, fixture, fullBody, replyOf } from './helpers.js'
import { DEVICES, reset, zepp } from './mocks/state.js'

Date.now = () => NOW_MS

let loads = 0

/** Imports a page file fresh and returns the object it registered with Page(). */
async function loadPage(name) {
  let registered = null
  globalThis.Page = (options) => {
    registered = options
  }
  await import('../page/' + name + '/index.js?load=' + ++loads)
  assert.ok(registered, 'page/' + name + ' did not call Page()')
  return registered
}

async function open(name, params) {
  const page = await loadPage(name)
  if (page.onInit) page.onInit(params)
  page.build()
  return page
}

async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve))
}

const texts = () => zepp().widgets.filter((w) => w.type === 'TEXT').map((w) => w.options.text)
const buttons = () => zepp().widgets.filter((w) => w.type === 'BUTTON').map((w) => w.options.text)
const GLANCE_REQUEST = { data: { method: METHODS.glance }, options: { timeout: 30000 } }
const MORE = (shown, total) => 'Showing ' + shown + ' of ' + total + '. See the rest in Crossly Shop on your phone.'

function click(label) {
  const button = zepp().widgets.find((w) => w.type === 'BUTTON' && w.options.text.indexOf(label) === 0)
  assert.ok(button, 'no button "' + label + '" among ' + JSON.stringify(buttons()))
  button.options.click_func(button)
}

function answer(reply) {
  zepp().request = () => Promise.resolve(reply)
}

/** Puts a reply into the watch's storage as the last good answer. */
function saved(reply) {
  zepp().storage[CACHE_KEY] = JSON.stringify({ v: 1, d: reply })
}

/** Opens a page on a clean watch that answers `reply`, and waits for it to draw. */
async function show(name, reply, params) {
  reset()
  answer(reply)
  const page = await open(name, params)
  await settle()
  return page
}

/** Every widget is on the screen sideways, has a size, and starts at or below the end of the one before it. */
function assertLayout() {
  const { widgets, device } = zepp()
  let bottom = 0
  for (const w of widgets) {
    const o = w.options
    const label = w.type + ' "' + (o.text || '') + '"'
    assert.ok(o.w > 0 && o.h > 0, label + ' has no size')
    assert.ok(o.x >= 0 && o.x + o.w <= device.width, label + ' leaves the screen sideways')
    assert.ok(o.y >= bottom, label + ' overlaps the widget above it')
    if (w.type !== 'FILL_RECT') assert.ok(o.text_size >= 12, label + ' is too small to read')
    bottom = o.y + o.h
  }
  assert.ok(widgets.length > 0, 'nothing was drawn')
}

// ---- Today ----

test('Today: loading, then the headline and the four counts, saved for later', async () => {
  reset()
  let release
  zepp().request = () => new Promise((resolve) => (release = resolve))
  await open('today')
  assert.deepEqual(texts(), ['Crossly Shop', 'Loading'])
  assert.deepEqual(zepp().requests, [GLANCE_REQUEST])
  release(replyOf('busy'))
  await settle()
  assert.deepEqual(texts(), [
    'Crossly Shop',
    "Out for delivery: Nike Dunk Low Panda, men's 10.5",
    'Orders on the way',
    '4',
    'Offers waiting on you',
    '2',
    'Price drops',
    '3',
    'Unread messages',
    '2',
    'Updated 12:04 PM',
  ])
  assert.deepEqual(buttons(), ['Orders', 'Offers', 'Price drops', 'Refresh'])
  assert.deepEqual(JSON.parse(zepp().storage[CACHE_KEY]).d, replyOf('busy'))
  assertLayout()
})

test('Today: an empty account says "Nothing new" and shows zeros, not dashes', async () => {
  await show('today', replyOf('empty'))
  assert.deepEqual(texts(), [
    'Crossly Shop',
    'Nothing new',
    'Orders on the way',
    '0',
    'Offers waiting on you',
    '0',
    'Price drops',
    '0',
    'Unread messages',
    '0',
    'Updated 12:04 PM',
  ])
})

test('Today: a token with the orders scope only shows -- for the rest and says why', async () => {
  await show('today', replyOf('orders-only'))
  assert.deepEqual(texts(), [
    'Crossly Shop',
    'On its way: Le Creuset Dutch oven 5.5 qt, flame',
    'Orders on the way',
    '2',
    'Offers waiting on you',
    '--',
    'Price drops',
    '--',
    'Unread messages',
    '--',
    'Some numbers are hidden: the token is missing a read permission.',
    'Updated 12:04 PM',
  ])
  assertLayout()
})

test('Today: a headline kind this app does not know shows the text Crossly wrote', async () => {
  const body = changed('busy', (b) => {
    b.headline = { kind: 'gift_arrived', text: 'A gift is on its way', title: null, count: 1, ref: null }
  })
  await show('today', replyOf(body))
  assert.equal(texts()[1], 'A gift is on its way')
})

test('Today: the three buttons open the three lists', async () => {
  await show('today', replyOf('busy'))
  click('Orders')
  click('Offers')
  click('Price drops')
  assert.deepEqual(zepp().nav, [
    { type: 'push', url: 'page/orders/index' },
    { type: 'push', url: 'page/offers/index' },
    { type: 'push', url: 'page/drops/index' },
  ])
})

test('Today: Refresh asks again and draws the new answer', async () => {
  await show('today', replyOf('empty'))
  answer(replyOf('busy'))
  click('Refresh')
  assert.equal(zepp().requests.length, 2)
  await settle()
  assert.ok(texts().includes('4'))
  assert.equal(texts().includes('Nothing new'), false)
})

test('Today: a rejected token switches to Not connected and clears the saved answer', async () => {
  reset()
  saved(replyOf('busy'))
  answer({ ok: 0, err: 'auth' })
  await open('today')
  await settle()
  assert.deepEqual(zepp().nav, [{ type: 'replace', url: 'page/connect/index' }])
  assert.equal(CACHE_KEY in zepp().storage, false)
})

test('Today: phone out of reach keeps the saved answer and says since when', async () => {
  reset()
  saved(replyOf('busy', NOW - 300))
  let giveUp
  zepp().request = () => new Promise((resolve, reject) => (giveUp = reject))
  await open('today')
  // The saved answer is on screen before the phone answers.
  assert.ok(texts().includes("Out for delivery: Nike Dunk Low Panda, men's 10.5"))
  assert.ok(texts().includes('Updating'))
  giveUp(new Error('timeout'))
  await settle()
  assert.deepEqual(texts().slice(-2), ["Can't reach your phone.", 'Not updated since 11:59 AM'])
  assert.ok(texts().includes('4'))
  assert.deepEqual(buttons(), ['Orders', 'Offers', 'Price drops', 'Refresh'])
  assertLayout()
})

test('Today: an answer saved on another day says the day', async () => {
  reset()
  saved(replyOf('busy', NOW - 86400))
  answer({ ok: 0, err: 'offline' })
  await open('today')
  await settle()
  assert.deepEqual(texts().slice(-2), ["Can't reach Crossly. Check your phone's internet connection.", 'Not updated since Dec 29, 12:04 PM'])
})

test('Today: while the route is not live (404) or Crossly is down, the saved answer stays', async () => {
  reset()
  saved(replyOf('busy', NOW - 1800))
  answer({ ok: 0, err: 'server' })
  await open('today')
  await settle()
  assert.deepEqual(texts().slice(-2), ["Crossly couldn't load this right now.", 'Not updated since 11:34 AM'])
  assert.ok(texts().includes('4'))
  // The failure did not replace the saved answer.
  assert.equal(JSON.parse(zepp().storage[CACHE_KEY]).d.at, NOW - 1800)
})

test('Today: a rate limit keeps the saved answer and says how long to wait', async () => {
  reset()
  saved(replyOf('busy', NOW - 600))
  answer({ ok: 0, err: 'rate', retry: 12 })
  await open('today')
  await settle()
  assert.deepEqual(texts().slice(-2), ['Crossly is limiting requests. Try again in 1 min.', 'Not updated since 11:54 AM'])
})

test('Today: phone out of reach with nothing saved offers Try again', async () => {
  reset()
  zepp().request = () => Promise.reject(new Error('timeout'))
  await open('today')
  await settle()
  assert.deepEqual(texts(), ['Crossly Shop', "Can't reach your phone. Keep it nearby with Bluetooth on and the Zepp app running."])
  assert.deepEqual(buttons(), ['Try again'])
  answer(replyOf('busy'))
  click('Try again')
  await settle()
  assert.ok(texts().includes('Orders on the way'))
})

test('Today: a request that throws at once is handled like an unreachable phone', async () => {
  reset()
  zepp().request = () => {
    throw new Error('not connected')
  }
  await open('today')
  await settle()
  assert.deepEqual(buttons(), ['Try again'])
})

test('Today: each failure with nothing saved has its own words', async () => {
  const cases = [
    [{ ok: 0, err: 'rate', retry: 120 }, 'Crossly is limiting requests. Try again in 2 min.'],
    [{ ok: 0, err: 'offline' }, "Can't reach Crossly. Check your phone's internet connection."],
    [{ ok: 0, err: 'server' }, "Crossly couldn't load this right now."],
    [{ ok: 0, err: 'unread' }, 'Crossly sent an answer this watch could not read.'],
    [{ ok: 0, err: 'scope' }, "This token isn't allowed to read that. Create a token with the four read permissions."],
    [
      { ok: 0, err: 'scope', need: 'buyer:orders:read' },
      "This token isn't allowed to read that. Create a token with the four read permissions. Missing permission: buyer:orders:read.",
    ],
  ]
  for (const [reply, message] of cases) {
    await show('today', reply)
    assert.deepEqual(texts(), ['Crossly Shop', message])
    assert.deepEqual(buttons(), ['Try again'])
    // None of these is a dead token: the watch stays on Today.
    assert.deepEqual(zepp().nav, [])
  }
})

test('Today: a token change from the phone reloads, and a closed page ignores late answers', async () => {
  const page = await show('today', replyOf('busy'))
  page.onCall({ method: METHODS.changed })
  assert.equal(zepp().requests.length, 2)
  page.onCall({ method: 'something.else' })
  assert.equal(zepp().requests.length, 2)
  await settle()

  reset()
  let release
  zepp().request = () => new Promise((resolve) => (release = resolve))
  const closing = await open('today')
  closing.onDestroy()
  const drawn = zepp().created
  release(replyOf('busy'))
  await settle()
  assert.equal(zepp().created, drawn)
  assert.equal(CACHE_KEY in zepp().storage, false)
})

// ---- Orders ----

test('Orders: rows in the order Crossly gave, with the stage and the arrival day', async () => {
  await show('orders', replyOf('busy'))
  assert.deepEqual(zepp().requests, [GLANCE_REQUEST])
  assert.deepEqual(texts(), [
    'Orders',
    'Out for delivery, arrives today',
    'On its way, arrives Jan 2',
    'Delivered',
    MORE(3, 4),
    'Updated 12:04 PM',
  ])
  const labels = buttons()
  assert.equal(labels.length, 4)
  assert.ok(labels[0].indexOf('Nike Dunk') === 0 && labels[0].endsWith('...'), labels[0])
  assert.ok(labels[0].length <= 20, labels[0])
  assert.ok(labels[1].indexOf('Le Creuset') === 0)
  assert.ok(labels[2].indexOf('Vintage Pyrex') === 0)
  assert.equal(labels[3], 'Refresh')
  assertLayout()
})

test('Orders: tapping a row opens that order', async () => {
  await show('orders', replyOf('busy'))
  click('Le Creuset')
  assert.deepEqual(zepp().nav, [{ type: 'push', url: 'page/order/index', params: '0e4d9b13-77aa-4f0e-b0f1-6f0a1c2d3e4f' }])
})

test('Orders: none on the way', async () => {
  await show('orders', replyOf('empty'))
  assert.deepEqual(texts(), ['Orders', 'No orders on the way.', 'Updated 12:04 PM'])
  assert.deepEqual(buttons(), ['Refresh'])
})

test('Orders: a count with no rows (orders=0, or rows that could not be read) points to the phone', async () => {
  await show('orders', replyOf('orders-only'))
  assert.deepEqual(texts(), ['Orders', MORE(0, 2), 'Updated 12:04 PM'])
})

test('Orders: a token without the orders scope says so, and names the permission', async () => {
  const body = changed('busy', (b) => {
    b.orders = null
  })
  await show('orders', replyOf(body))
  assert.deepEqual(texts(), ['Orders', "This token isn't allowed to read that.", 'Missing permission: buyer:orders:read.', 'Updated 12:04 PM'])
  assert.deepEqual(buttons(), ['Refresh'])
  assertLayout()
})

test('Orders: a stage this app does not know reads "On its way", and a title that is missing reads "Order"', async () => {
  const body = changed('busy', (b) => {
    b.orders.items[0].stage = 'at_customs'
    b.orders.items[0].title = null
  })
  await show('orders', replyOf(body))
  assert.equal(texts()[1], 'On its way, arrives today')
  assert.equal(buttons()[0], 'Order')
})

test('Orders: opened within two minutes of the last answer, it draws from it and asks the phone nothing', async () => {
  reset()
  saved(replyOf('busy', NOW - 60))
  zepp().request = () => {
    throw new Error('the phone must not be asked')
  }
  await open('orders')
  await settle()
  assert.equal(zepp().requests.length, 0)
  assert.deepEqual(texts(), ['Orders', 'Out for delivery, arrives today', 'On its way, arrives Jan 2', 'Delivered', MORE(3, 4), 'Updated 12:03 PM'])
})

test('Orders: an older saved answer is shown at once and refreshed', async () => {
  reset()
  saved(replyOf('empty', NOW - 300))
  let release
  zepp().request = () => new Promise((resolve) => (release = resolve))
  await open('orders')
  assert.deepEqual(texts(), ['Orders', 'No orders on the way.', 'Updating'])
  assert.equal(zepp().requests.length, 1)
  release(replyOf('busy'))
  await settle()
  assert.ok(texts().includes('Out for delivery, arrives today'))
})

test('Orders: Refresh always asks, even right after an answer', async () => {
  reset()
  saved(replyOf('empty', NOW - 10))
  answer(replyOf('busy'))
  await open('orders')
  assert.equal(zepp().requests.length, 0)
  click('Refresh')
  assert.equal(zepp().requests.length, 1)
  await settle()
  assert.ok(texts().includes(MORE(3, 4)))
})

test('Orders: a rejected token goes to Not connected', async () => {
  await show('orders', { ok: 0, err: 'auth' })
  assert.deepEqual(zepp().nav, [{ type: 'replace', url: 'page/connect/index' }])
})

// ---- Order ----

test('Order: where one parcel is, from the saved answer, without a request', async () => {
  reset()
  saved(replyOf('busy'))
  await open('order', '0e4d9b13-77aa-4f0e-b0f1-6f0a1c2d3e4f')
  assert.equal(zepp().requests.length, 0)
  assert.deepEqual(texts(), [
    'Le Creuset Dutch oven 5.5 qt, flame',
    'Status',
    'On its way',
    'Arrives',
    'Jan 2',
    'Carrier',
    'USPS',
    'Latest',
    'Arrived at USPS regional facility',
    'Shipped',
    'Dec 28, 2:40 PM',
    'Order number',
    '112-9988776-5544332',
  ])
  assert.deepEqual(buttons(), [])
  assertLayout()
})

test('Order: a delivered order shows when it arrived', async () => {
  reset()
  saved(replyOf('busy'))
  await open('order', '9a1f6c20-1b2c-4d3e-8f90-a1b2c3d4e5f6')
  const drawn = texts()
  assert.equal(drawn[0], 'Vintage Pyrex mixing bowl set')
  assert.equal(drawn[drawn.indexOf('Delivered', 3) + 1], 'Dec 29, 11:31 AM')
  assert.equal(drawn[drawn.indexOf('Arrives') + 1], 'yesterday')
})

test('Order: an order that is gone, or no saved answer at all, says so', async () => {
  reset()
  saved(replyOf('busy'))
  await open('order', 'not-in-the-list')
  assert.deepEqual(texts(), ['Order', 'This order is no longer in the list.'])
  reset()
  await open('order', undefined)
  assert.deepEqual(texts(), ['Order', 'This order is no longer in the list.'])
  reset()
  zepp().storage[CACHE_KEY] = '{broken'
  await open('order', '0e4d9b13-77aa-4f0e-b0f1-6f0a1c2d3e4f')
  assert.deepEqual(texts(), ['Order', 'This order is no longer in the list.'])
})

// ---- Offers ----

test('Offers: price, listed price, items, state and deadline, soonest first as Crossly gave them', async () => {
  await show('offers', replyOf('busy'))
  assert.deepEqual(texts(), [
    'Offers',
    'Patagonia Better Sweater, medium',
    '$52.00 · Listed at $68.00',
    'Accepted, waiting for payment',
    'Pay by 9:15 PM',
    "Levi's 501 jeans, 32x32",
    '$64.00 · Listed at $80.00 · 2 items',
    'Waiting for your answer',
    'Answer by Dec 31, 10:00 AM',
    'Answer and pay in Crossly Shop on your phone.',
    'Updated 12:04 PM',
  ])
  // Read only: nothing here answers or pays.
  assert.deepEqual(buttons(), ['Refresh'])
  assertLayout()
})

test('Offers: none waiting', async () => {
  await show('offers', replyOf('empty'))
  assert.deepEqual(texts(), ['Offers', 'No offers are waiting on you.', 'Updated 12:04 PM'])
})

test('Offers: a token without the offers scope says so', async () => {
  await show('offers', replyOf('orders-only'))
  assert.deepEqual(texts(), ['Offers', "This token isn't allowed to read that.", 'Missing permission: buyer:offers:read.', 'Updated 12:04 PM'])
})

test('Offers: each row in its own currency, and a row without one shows no amount', async () => {
  const body = changed('busy', (b) => {
    b.offers.items[0].currency = 'EUR'
    b.offers.items[1].currency = null
  })
  await show('offers', replyOf(body))
  const drawn = texts()
  assert.ok(drawn.includes('EUR 52.00 · Listed at EUR 68.00'))
  assert.ok(drawn.includes('2 items'))
  assert.equal(drawn.some((text) => text.includes('64.00') || text.includes('80.00')), false)
  assert.equal(drawn.filter((text) => text.includes('$')).length, 0)
})

test('Offers: an offer of a kind this app does not know is left out, and the count still tells of it', async () => {
  const body = changed('busy', (b) => {
    b.offers.items[0].kind = 'seller_bundle_invite'
  })
  await show('offers', replyOf(body))
  const drawn = texts()
  assert.equal(drawn.includes('Patagonia Better Sweater, medium'), false)
  assert.ok(drawn.includes("Levi's 501 jeans, 32x32"))
  assert.ok(drawn.includes(MORE(1, 2)))
})

// ---- Price drops ----

test('Price drops: now, was, and where each was saved', async () => {
  await show('drops', replyOf('busy'))
  assert.deepEqual(texts(), [
    'Price drops',
    'Herman Miller Aeron, size B',
    '$465.00 · Was $540.00',
    'Watchlist',
    'KitchenAid Artisan mixer, 5 qt',
    '$249.00 · Was $279.00',
    'New kitchen',
    MORE(2, 3),
    'Updated 12:04 PM',
  ])
  assert.deepEqual(buttons(), ['Refresh'])
  assertLayout()
})

test('Price drops: none', async () => {
  await show('drops', replyOf('empty'))
  assert.deepEqual(texts(), ['Price drops', 'No price drops on your watchlist or wishlists.', 'Updated 12:04 PM'])
})

test('Price drops: a token without the wishlist scope says so', async () => {
  await show('drops', replyOf('orders-only'))
  assert.deepEqual(texts(), ['Price drops', "This token isn't allowed to read that.", 'Missing permission: buyer:wishlist:read.', 'Updated 12:04 PM'])
})

test('Price drops: two rows in two currencies each show their own; an unknown source is a watched item', async () => {
  const body = changed('busy', (b) => {
    b.priceDrops.items[0].currency = 'JPY'
    b.priceDrops.items[1].currency = 'GBP'
    b.priceDrops.items[1].source = 'registry'
  })
  await show('drops', replyOf(body))
  const drawn = texts()
  assert.ok(drawn.includes('JPY 46,500 · Was JPY 54,000'))
  assert.ok(drawn.includes('GBP 249.00 · Was GBP 279.00'))
  assert.equal(drawn.filter((text) => text === 'Watchlist').length, 2)
})

test('Price drops: a wishlist without a name reads "Wishlist", and a row without a currency shows no amount', async () => {
  const body = changed('busy', (b) => {
    b.priceDrops.items[1].listName = null
    delete b.priceDrops.items[0].currency
  })
  await show('drops', replyOf(body))
  assert.deepEqual(texts().slice(0, 6), ['Price drops', 'Herman Miller Aeron, size B', 'Watchlist', 'KitchenAid Artisan mixer, 5 qt', '$249.00 · Was $279.00', 'Wishlist'])
})

// ---- Not connected ----

test('Not connected: shows the steps and waits for the person', async () => {
  reset()
  await open('connect')
  const drawn = texts()
  assert.equal(drawn[0], 'Not connected')
  assert.equal(drawn.filter((text) => /^[123]\. /.test(text)).length, 3)
  assert.ok(drawn.some((text) => text.includes('Personal Access Tokens')))
  assert.ok(drawn.some((text) => text.includes('pick Crossly Shop')))
  assert.equal(drawn[drawn.length - 1], 'Read permissions needed: your orders, your offers, your wishlists, your profile.')
  assert.deepEqual(buttons(), ['Check again'])
  // No request by itself: a revoked token must not bounce between pages.
  assert.equal(zepp().requests.length, 0)
  assertLayout()
})

test('Not connected: Check again moves to Today once the token works, and keeps the answer', async () => {
  reset()
  answer(replyOf('busy'))
  await open('connect')
  click('Check again')
  assert.deepEqual(buttons(), ['Checking'])
  assert.deepEqual(zepp().requests, [GLANCE_REQUEST])
  await settle()
  assert.deepEqual(zepp().nav, [{ type: 'replace', url: 'page/today/index' }])
  assert.equal(JSON.parse(zepp().storage[CACHE_KEY]).d.o.n, 4)
})

test('Not connected: Check again explains a failure and stays', async () => {
  reset()
  answer({ ok: 0, err: 'auth' })
  const page = await open('connect')
  click('Check again')
  await settle()
  assert.equal(texts()[1], 'Still not connected. Paste a token in the Zepp app first.')
  assert.deepEqual(zepp().nav, [])
  assert.deepEqual(buttons(), ['Check again'])

  zepp().request = () => Promise.reject(new Error('timeout'))
  page.onCall({ method: METHODS.changed })
  await settle()
  assert.ok(texts()[1].indexOf("Can't reach your phone.") === 0)
  assert.deepEqual(zepp().nav, [])

  // The route is not live yet: the token may be fine, so this is not "paste a token".
  answer({ ok: 0, err: 'server' })
  click('Check again')
  await settle()
  assert.equal(texts()[1], "Crossly couldn't load this right now.")

  answer({ ok: 0, err: 'scope', need: 'buyer:orders:read' })
  click('Check again')
  await settle()
  assert.ok(texts()[1].endsWith('Missing permission: buyer:orders:read.'))
  assert.equal(CACHE_KEY in zepp().storage, false)
})

// ---- every screen size ----

for (const [name, device] of Object.entries(DEVICES)) {
  test('layout holds on ' + name + ' (' + device.width + ' x ' + device.height + ') with the fullest answer', async () => {
    const full = replyOf(fullBody())
    const big = replyOf(
      changed('busy', (b) => {
        b.orders.count = 99999
        b.priceDrops.count = 99999
        b.unreadMessages = 99999
        b.offers = null
      }),
    )

    reset(device)
    answer(big)
    await open('today')
    await settle()
    assertLayout()

    reset(device)
    answer(full)
    await open('orders')
    await settle()
    assertLayout()
    assert.equal(buttons().length, 11)
    assert.ok(texts().includes(MORE(10, 14)))

    zepp().widgets.length = 0
    await open('order', 'order-3')
    assertLayout()
    assert.ok(texts().includes('E'.repeat(80)))

    reset(device)
    answer(full)
    await open('offers')
    await settle()
    assertLayout()
    assert.ok(texts().includes(MORE(5, 8)))

    reset(device)
    answer(full)
    await open('drops')
    await settle()
    assertLayout()
    assert.ok(texts().includes(MORE(5, 9)))

    reset(device)
    answer({ ok: 0, err: 'scope', need: 'buyer:orders:read' })
    await open('today')
    await settle()
    assertLayout()

    reset(device)
    await open('connect')
    assertLayout()
  })
}

test('layout still works when the watch cannot measure text', async () => {
  reset(DEVICES.square320)
  zepp().measureThrows = true
  answer(replyOf(fullBody()))
  await open('offers')
  await settle()
  assertLayout()
  assert.ok(texts().includes('Answer and pay in Crossly Shop on your phone.'))
})

test('no screen of the busy account shows an id, a slug or a headline ref', async () => {
  const body = fixture('busy')
  for (const page of ['today', 'orders', 'offers', 'drops']) {
    await show(page, replyOf('busy'))
    const drawn = texts().concat(buttons()).join('\n')
    for (const hidden of [body.orders.items[0].id, body.offers.items[0].id, body.priceDrops.items[0].slug, body.headline.ref]) {
      assert.equal(drawn.includes(hidden), false, page + ' shows ' + hidden)
    }
  }
})
