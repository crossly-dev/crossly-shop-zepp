// Sample data of the demo build (scripts/demo.mjs): the "busy account" example of the buyer glance contract, with
// plain item titles in place of brand names and its dates moved to the day the demo runs. No customer data and no
// other company's product names. Nothing imports this file while the demo switch (lib/demo.js) is off.
//
// The titles are the ones of the Garmin app's demo build, so the two stores show the same shopper.

import { METHODS } from './constants.js'
import { packGlance, readGlance } from './glance.js'

export const DEMO = true

/** Only a demo build contains this string: scripts/inspect-zab.mjs searches every built file for it. */
export const DEMO_MARK = 'crossly-demo-build'

const HOUR = 3600
const DAY = 86400

function iso(seconds) {
  return new Date(seconds * 1000).toISOString()
}

function day(seconds) {
  return iso(seconds).slice(0, 10)
}

/** What GET /v1/buyer/glance would answer for the demo shopper at `now` (epoch seconds). */
export function demoBody(now) {
  return {
    generatedAt: iso(now),
    refreshAfterSeconds: 900,
    headline: {
      kind: 'order_out_for_delivery',
      text: "Out for delivery: White leather sneakers, men's 10.5",
      title: "White leather sneakers, men's 10.5",
      count: 1,
      ref: 'demo-order-1',
    },
    orders: {
      count: 4,
      items: [
        { id: 'demo-order-1', reference: '112-4567890-1234567', title: "White leather sneakers, men's 10.5", stage: 'out_for_delivery', carrier: 'UPS', eta: day(now), lastEvent: 'Out for delivery', shippedAt: iso(now - 3 * DAY), deliveredAt: null },
        { id: 'demo-order-2', reference: '112-9988776-5544332', title: 'Cast iron Dutch oven 5.5 qt, orange', stage: 'in_transit', carrier: 'USPS', eta: day(now + 3 * DAY), lastEvent: 'Arrived at USPS regional facility', shippedAt: iso(now - 2 * DAY), deliveredAt: null },
        { id: 'demo-order-3', reference: '112-1029384-7565748', title: 'Vintage glass mixing bowl set', stage: 'delivered', carrier: 'FedEx', eta: day(now - DAY), lastEvent: 'Delivered, front door', shippedAt: iso(now - 4 * DAY), deliveredAt: iso(now - DAY) },
      ],
    },
    offers: {
      awaitingYou: 1,
      toPay: 1,
      items: [
        { id: 'demo-offer-1', kind: 'to_pay', title: 'Linen shirt, medium', itemCount: 1, amountCents: 5200, listedCents: 6800, currency: 'USD', expiresAt: iso(now + 9 * HOUR) },
        { id: 'demo-offer-2', kind: 'awaiting_you', title: 'Straight leg jeans, 32x32', itemCount: 2, amountCents: 6400, listedCents: 8000, currency: 'USD', expiresAt: iso(now + 22 * HOUR) },
      ],
    },
    priceDrops: {
      count: 3,
      items: [
        { slug: 'demo-drop-1', title: 'Mesh office chair, size B', source: 'watchlist', listName: null, wasCents: 54000, nowCents: 46500, dropCents: 7500, currency: 'USD' },
        { slug: 'demo-drop-2', title: 'Stand mixer, 5 qt', source: 'wishlist', listName: 'New kitchen', wasCents: 27900, nowCents: 24900, dropCents: 3000, currency: 'USD' },
      ],
    },
    unreadMessages: 2,
  }
}

/** The reply of the side service for `method`, as if read at `now` (epoch seconds). */
export function demoReply(method, now) {
  if (method === DEMO_MARK) return null
  if (method !== METHODS.glance) return null
  return packGlance(readGlance(demoBody(now)), now)
}
