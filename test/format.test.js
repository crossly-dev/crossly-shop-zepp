// Words, money, days and times. The tests run in America/Chicago (test/mocks/register.mjs), six hours behind UTC
// in winter, so a UTC instant of the answer is shown in the watch's own zone.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  UNKNOWN,
  dropName,
  dropPlace,
  dropPrice,
  ellipsize,
  fill,
  formatCount,
  formatDay,
  formatInstant,
  formatMoney,
  groupDigits,
  headlineText,
  minorDigits,
  offerDeadline,
  offerName,
  offerPrice,
  offerState,
  orderFacts,
  orderLine,
  orderName,
  showingLine,
  stageLabel,
} from '../lib/format.js'
import { readGlance } from '../lib/glance.js'
import { NOW, changed, englishT, fixture } from './helpers.js'

const t = englishT()
const at = (iso) => Date.parse(iso) / 1000
const busy = () => readGlance(fixture('busy'))

test('the tests run in a zone that is not UTC', () => {
  assert.equal(new Date(NOW * 1000).getHours(), 12)
  assert.equal(new Date(NOW * 1000).getDate(), 30)
})

test('groupDigits', () => {
  assert.equal(groupDigits(0), '0')
  assert.equal(groupDigits(999), '999')
  assert.equal(groupDigits(1000), '1,000')
  assert.equal(groupDigits(1234567), '1,234,567')
})

test('money: dollars get the dollar sign, with the cents always shown', () => {
  assert.equal(formatMoney(5200, 'USD'), '$52.00')
  assert.equal(formatMoney(46500, 'USD'), '$465.00')
  assert.equal(formatMoney(5, 'USD'), '$0.05')
  assert.equal(formatMoney(0, 'USD'), '$0.00')
  assert.equal(formatMoney(123456789, 'USD'), '$1,234,567.89')
  assert.equal(formatMoney(5200, 'usd'), '$52.00')
})

test('money: every other currency is shown by its own code', () => {
  assert.equal(formatMoney(5200, 'EUR'), 'EUR 52.00')
  assert.equal(formatMoney(5200, 'GBP'), 'GBP 52.00')
  assert.equal(formatMoney(5200, 'CAD'), 'CAD 52.00')
  assert.equal(formatMoney(123456, 'CHF'), 'CHF 1,234.56')
  // A code this app has never heard of is still that row's currency.
  assert.equal(formatMoney(5200, 'XXZ'), 'XXZ 52.00')
})

test('money: currencies with no minor unit and with three minor digits', () => {
  assert.equal(formatMoney(5200, 'JPY'), 'JPY 5,200')
  assert.equal(formatMoney(1500000, 'KRW'), 'KRW 1,500,000')
  assert.equal(formatMoney(0, 'VND'), 'VND 0')
  assert.equal(formatMoney(5200, 'KWD'), 'KWD 5.200')
  assert.equal(formatMoney(1234567, 'BHD'), 'BHD 1,234.567')
  assert.equal(formatMoney(7, 'TND'), 'TND 0.007')
  assert.equal(minorDigits('JPY'), 0)
  assert.equal(minorDigits('OMR'), 3)
  assert.equal(minorDigits('USD'), 2)
  assert.equal(minorDigits('HUF'), 2)
})

test('money: no currency, or a bad one, is no amount at all', () => {
  for (const bad of [null, undefined, '', 'US', 'USDT', '$', 840, 'U$D']) {
    assert.equal(formatMoney(5200, bad), '', String(bad))
  }
})

test('money: an amount that is not whole minor units of zero or more is no amount', () => {
  for (const bad of [null, undefined, NaN, Infinity, -1, 52.5, '5200']) {
    assert.equal(formatMoney(bad, 'USD'), '', String(bad))
  }
})

test('counts', () => {
  assert.equal(formatCount(0), '0')
  assert.equal(formatCount(4), '4')
  assert.equal(formatCount(12345), '12,345')
  assert.equal(formatCount(null), UNKNOWN)
  assert.equal(formatCount(undefined), UNKNOWN)
  assert.equal(formatCount(NaN), UNKNOWN)
  assert.equal(UNKNOWN, '--')
})

test('fill and ellipsize', () => {
  assert.equal(fill('Pay by {time}', { time: '3:15 PM' }), 'Pay by 3:15 PM')
  assert.equal(fill('{a} and {b}', { a: 1 }), '1 and {b}')
  assert.equal(fill('plain', null), 'plain')
  assert.equal(ellipsize('short', 20), 'short')
  assert.equal(ellipsize("Nike Dunk Low Panda, men's 10.5", 20), 'Nike Dunk Low Pan...')
  assert.equal(ellipsize(null, 20), '')
})

test('the six stages in words, and an unknown one as "On its way"', () => {
  assert.equal(stageLabel('processing', t), 'Getting ready')
  assert.equal(stageLabel('shipped', t), 'Shipped')
  assert.equal(stageLabel('in_transit', t), 'On its way')
  assert.equal(stageLabel('out_for_delivery', t), 'Out for delivery')
  assert.equal(stageLabel('delivered', t), 'Delivered')
  assert.equal(stageLabel('problem', t), 'Delivery problem')
  assert.equal(stageLabel('at_customs', t), 'On its way')
  assert.equal(stageLabel(null, t), 'On its way')
  assert.equal(stageLabel('toString', t), 'On its way')
})

test('an arrival day against the watch\'s own today', () => {
  assert.equal(formatDay('2026-12-30', NOW, t), 'today')
  assert.equal(formatDay('2026-12-31', NOW, t), 'tomorrow')
  assert.equal(formatDay('2026-12-29', NOW, t), 'yesterday')
  assert.equal(formatDay('2027-01-02', NOW, t), 'Jan 2')
  assert.equal(formatDay('2026-12-25', NOW, t), 'Dec 25')
  assert.equal(formatDay('2027-02-14', NOW, t), 'Feb 14')
})

test('an arrival day is a calendar day: the watch\'s zone moves "today", never the day itself', () => {
  // 03:30 UTC on December 31 is still 9:30 PM on December 30 in Chicago.
  const lateEvening = at('2026-12-31T03:30:00.000Z')
  assert.equal(formatDay('2026-12-30', lateEvening, t), 'today')
  assert.equal(formatDay('2026-12-31', lateEvening, t), 'tomorrow')
  // Across the new year.
  const newYearsEve = at('2027-01-01T05:00:00.000Z')
  assert.equal(formatDay('2027-01-01', newYearsEve, t), 'tomorrow')
  assert.equal(formatDay('2026-12-31', newYearsEve, t), 'today')
})

test('an unreadable day is no day', () => {
  assert.equal(formatDay(null, NOW, t), '')
  assert.equal(formatDay('', NOW, t), '')
  assert.equal(formatDay('soon', NOW, t), '')
  assert.equal(formatDay('2027-13-40', NOW, t), '')
  // Without a clock the day is still shown as a date.
  assert.equal(formatDay('2026-12-30', null, t), 'Dec 30')
})

test('an instant in the watch\'s zone: the time alone today, with the date on any other day', () => {
  assert.equal(formatInstant(at('2026-12-31T03:15:00.000Z'), NOW, t), '9:15 PM')
  assert.equal(formatInstant(at('2026-12-31T16:00:00.000Z'), NOW, t), 'Dec 31, 10:00 AM')
  assert.equal(formatInstant(at('2026-12-27T15:12:00.000Z'), NOW, t), 'Dec 27, 9:12 AM')
  assert.equal(formatInstant(at('2026-12-30T06:00:00.000Z'), NOW, t), '12:00 AM')
  assert.equal(formatInstant(at('2026-12-30T18:00:00.000Z'), NOW, t), '12:00 PM')
  assert.equal(formatInstant(at('2026-12-30T18:05:00.000Z'), NOW, t), '12:05 PM')
  assert.equal(formatInstant(NOW, null, t), 'Dec 30, 12:04 PM')
})

test('an unreadable instant is no time', () => {
  assert.equal(formatInstant(null, NOW, t), '')
  assert.equal(formatInstant(NaN, NOW, t), '')
  assert.equal(formatInstant('1798653851', NOW, t), '')
  assert.equal(formatInstant(1e20, NOW, t), '')
})

test('headline: the text Crossly wrote, for kinds this app knows and kinds it does not', () => {
  assert.equal(headlineText(busy().headline, t), "Out for delivery: Nike Dunk Low Panda, men's 10.5")
  assert.equal(headlineText({ kind: 'gift_arrived', text: 'A gift is on its way' }, t), 'A gift is on its way')
  assert.equal(headlineText({ kind: 'unread_messages', text: '2 unread messages' }, t), '2 unread messages')
  assert.equal(headlineText(readGlance(fixture('empty')).headline, t), 'Nothing new')
  assert.equal(headlineText({ kind: 'none', text: null }, t), 'Nothing new')
  assert.equal(headlineText({ kind: 'price_drop', text: null }, t), '')
  assert.equal(headlineText(null, t), '')
})

test('showingLine only speaks when there is more than the list holds', () => {
  assert.equal(showingLine(3, 4, t), 'Showing 3 of 4. See the rest in Crossly Shop on your phone.')
  assert.equal(showingLine(10, 1234, t), 'Showing 10 of 1,234. See the rest in Crossly Shop on your phone.')
  assert.equal(showingLine(3, 3, t), '')
  assert.equal(showingLine(3, 2, t), '')
  assert.equal(showingLine(3, null, t), '')
})

test('orders: the line under each row', () => {
  const orders = busy().orders.items
  assert.equal(orderName(orders[0], t), "Nike Dunk Low Panda, men's 10.5")
  assert.equal(orderLine(orders[0], NOW, t), 'Out for delivery, arrives today')
  assert.equal(orderLine(orders[1], NOW, t), 'On its way, arrives Jan 2')
  // Delivered: the arrival day is in the past, so only the stage is said.
  assert.equal(orderLine(orders[2], NOW, t), 'Delivered')
  assert.equal(orderLine(Object.assign({}, orders[1], { eta: null }), NOW, t), 'On its way')
  assert.equal(orderLine(Object.assign({}, orders[1], { stage: 'problem', eta: '2026-12-31' }), NOW, t), 'Delivery problem, arrives tomorrow')
  assert.equal(orderName(Object.assign({}, orders[0], { title: null }), t), 'Order')
})

test('order detail: status, arrival, carrier, latest line, times and the order number', () => {
  const orders = busy().orders.items
  assert.deepEqual(orderFacts(orders[1], NOW, t), [
    { label: 'Status', value: 'On its way' },
    { label: 'Arrives', value: 'Jan 2' },
    { label: 'Carrier', value: 'USPS' },
    { label: 'Latest', value: 'Arrived at USPS regional facility' },
    { label: 'Shipped', value: 'Dec 28, 2:40 PM' },
    { label: 'Order number', value: '112-9988776-5544332' },
  ])
  assert.deepEqual(orderFacts(orders[2], NOW, t), [
    { label: 'Status', value: 'Delivered' },
    { label: 'Arrives', value: 'yesterday' },
    { label: 'Carrier', value: 'FedEx' },
    { label: 'Latest', value: 'Delivered, front door' },
    { label: 'Shipped', value: 'Dec 26, 8:02 AM' },
    { label: 'Delivered', value: 'Dec 29, 11:31 AM' },
    { label: 'Order number', value: '112-1029384-7565748' },
  ])
})

test('order detail: what is unknown is left out, and there is never an address, a name or a tracking number', () => {
  const bare = { id: 'x', title: null, reference: null, stage: 'processing', carrier: null, eta: null, lastEvent: null, shippedAt: null, deliveredAt: null }
  assert.deepEqual(orderFacts(bare, NOW, t), [{ label: 'Status', value: 'Getting ready' }])
  const labels = orderFacts(busy().orders.items[0], NOW, t).map((fact) => fact.label)
  assert.deepEqual(labels, ['Status', 'Arrives', 'Carrier', 'Latest', 'Shipped', 'Order number'])
})

test('offers: price, listed price, items, state and deadline', () => {
  const offers = busy().offers.items
  assert.equal(offerName(offers[0], t), 'Patagonia Better Sweater, medium')
  assert.equal(offerPrice(offers[0], t), '$52.00 · Listed at $68.00')
  assert.equal(offerState(offers[0], t), 'Accepted, waiting for payment')
  assert.equal(offerDeadline(offers[0], NOW, t), 'Pay by 9:15 PM')
  assert.equal(offerPrice(offers[1], t), '$64.00 · Listed at $80.00 · 2 items')
  assert.equal(offerState(offers[1], t), 'Waiting for your answer')
  assert.equal(offerDeadline(offers[1], NOW, t), 'Answer by Dec 31, 10:00 AM')
})

test('offers: each amount in its own currency, and no amount without one', () => {
  const offer = busy().offers.items[0]
  assert.equal(offerPrice(Object.assign({}, offer, { currency: 'EUR' }), t), 'EUR 52.00 · Listed at EUR 68.00')
  assert.equal(offerPrice(Object.assign({}, offer, { currency: 'JPY' }), t), 'JPY 5,200 · Listed at JPY 6,800')
  assert.equal(offerPrice(Object.assign({}, offer, { currency: null }), t), '')
  assert.equal(offerPrice(Object.assign({}, offer, { currency: null, itemCount: 3 }), t), '3 items')
  assert.equal(offerPrice(Object.assign({}, offer, { listedCents: null }), t), '$52.00')
  assert.equal(offerPrice(Object.assign({}, offer, { amountCents: null }), t), 'Listed at $68.00')
  assert.equal(offerName(Object.assign({}, offer, { title: null }), t), 'Offer')
  assert.equal(offerDeadline(Object.assign({}, offer, { expiresAt: null }), NOW, t), '')
})

test('price drops: now, was and where it was saved', () => {
  const drops = busy().drops.items
  assert.equal(dropName(drops[0], t), 'Herman Miller Aeron, size B')
  assert.equal(dropPrice(drops[0], t), '$465.00 · Was $540.00')
  assert.equal(dropPlace(drops[0], t), 'Watchlist')
  assert.equal(dropPrice(drops[1], t), '$249.00 · Was $279.00')
  assert.equal(dropPlace(drops[1], t), 'New kitchen')
  assert.equal(dropPlace(Object.assign({}, drops[1], { listName: null }), t), 'Wishlist')
  assert.equal(dropName(Object.assign({}, drops[0], { title: null }), t), 'Untitled')
})

test('price drops: each amount in its own currency, and no amount without one', () => {
  const drop = busy().drops.items[0]
  assert.equal(dropPrice(Object.assign({}, drop, { currency: 'GBP' }), t), 'GBP 465.00 · Was GBP 540.00')
  assert.equal(dropPrice(Object.assign({}, drop, { currency: 'KWD' }), t), 'KWD 46.500 · Was KWD 54.000')
  assert.equal(dropPrice(Object.assign({}, drop, { currency: null }), t), '')
  assert.equal(dropPrice(Object.assign({}, drop, { nowCents: null }), t), 'Was $540.00')
  // Two rows of one answer in two currencies: each shows its own.
  const mixed = readGlance(changed('busy', (b) => {
    b.priceDrops.items[1].currency = 'CAD'
  })).drops.items
  assert.deepEqual(mixed.map((row) => dropPrice(row, t)), ['$465.00 · Was $540.00', 'CAD 249.00 · Was CAD 279.00'])
})
