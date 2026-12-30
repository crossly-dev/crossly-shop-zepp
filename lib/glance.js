// The buyer glance: reading the answer of GET /v1/buyer/glance, and the compact form that travels to the watch
// over Bluetooth and is kept there as the last good answer.
//
// The rules of the contract, all applied here:
//   - a field this file does not know is ignored
//   - a section that is null (the token lacks its scope) or of the wrong type is null: the watch shows "--"
//   - an order `stage` that is not known is drawn as in_transit
//   - an offer whose `kind` is not known is left out; the counts stay
//   - a price drop `source` that is not known is a watched item
//   - an entry with no id (orders, offers) or no slug (price drops) is dropped, the rest are kept
//   - a count that is not a finite number is unknown; a huge one is held at a ceiling
//   - an amount with no currency, or with a code that is not three letters, is no amount: nothing assumes dollars
//   - an object with none of the glance's fields is not a glance (null), never an empty account

import {
  DROP_SOURCES,
  MAX_CARRIER_LENGTH,
  MAX_EVENT_LENGTH,
  MAX_HEADLINE_LENGTH,
  MAX_LIST_NAME_LENGTH,
  MAX_REFERENCE_LENGTH,
  MAX_TITLE_LENGTH,
  OFFER_KINDS,
  STAGES,
  UNKNOWN_STAGE,
} from './constants.js'
import { cents, count, epochSeconds, int, isObject, obj, str } from './parse.js'

const TOP_LEVEL_FIELDS = ['generatedAt', 'refreshAfterSeconds', 'headline', 'orders', 'offers', 'priceDrops', 'unreadMessages']

/** A text cut to `max` UTF-16 units, ending in "..." when cut. Text the server already clipped passes untouched. */
export function clip(text, max) {
  if (typeof text !== 'string') return null
  if (text.length <= max) return text
  return text.slice(0, Math.max(1, max - 3)).replace(/\s+$/, '') + '...'
}

/** "USD" for a three letter code in any case, else null. */
export function currencyCode(value) {
  return typeof value === 'string' && /^[A-Za-z]{3}$/.test(value) ? value.toUpperCase() : null
}

/** "2027-01-02" when the text is a real calendar day, else null. */
export function calendarDay(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return match[0]
}

function stageOf(value) {
  return typeof value === 'string' && STAGES.indexOf(value) !== -1 ? value : UNKNOWN_STAGE
}

function readOrder(row) {
  const id = str(row, 'id')
  if (!id) return null
  return {
    id,
    reference: clip(str(row, 'reference'), MAX_REFERENCE_LENGTH),
    title: clip(str(row, 'title'), MAX_TITLE_LENGTH),
    stage: stageOf(isObject(row) ? row.stage : null),
    carrier: clip(str(row, 'carrier'), MAX_CARRIER_LENGTH),
    eta: calendarDay(str(row, 'eta')),
    lastEvent: clip(str(row, 'lastEvent'), MAX_EVENT_LENGTH),
    shippedAt: epochSeconds(str(row, 'shippedAt')),
    deliveredAt: epochSeconds(str(row, 'deliveredAt')),
  }
}

function readOffer(row) {
  const id = str(row, 'id')
  if (!id) return null
  const kind = str(row, 'kind')
  if (kind === null || OFFER_KINDS.indexOf(kind) === -1) return null
  const items = int(row, 'itemCount')
  return {
    id,
    kind,
    title: clip(str(row, 'title'), MAX_TITLE_LENGTH),
    itemCount: items !== null && items >= 1 ? Math.min(items, 999) : 1,
    amountCents: cents(row, 'amountCents'),
    listedCents: cents(row, 'listedCents'),
    currency: currencyCode(isObject(row) ? row.currency : null),
    expiresAt: epochSeconds(str(row, 'expiresAt')),
  }
}

function readDrop(row) {
  const slug = str(row, 'slug')
  if (!slug) return null
  const source = str(row, 'source')
  return {
    title: clip(str(row, 'title'), MAX_TITLE_LENGTH),
    source: source !== null && DROP_SOURCES.indexOf(source) !== -1 ? source : DROP_SOURCES[0],
    listName: clip(str(row, 'listName'), MAX_LIST_NAME_LENGTH),
    wasCents: cents(row, 'wasCents'),
    nowCents: cents(row, 'nowCents'),
    currency: currencyCode(isObject(row) ? row.currency : null),
  }
}

function readItems(section, reader) {
  const rows = Array.isArray(section.items) ? section.items : []
  const items = []
  for (let i = 0; i < rows.length; i++) {
    const item = reader(rows[i])
    if (item) items.push(item)
  }
  return items
}

function readHeadline(body) {
  const headline = obj(body, 'headline')
  if (!headline) return null
  const kind = str(headline, 'kind')
  const text = clip(str(headline, 'text'), MAX_HEADLINE_LENGTH)
  if (kind === null && text === null) return null
  return { kind: kind || '', text }
}

/**
 * The answer of GET /v1/buyer/glance as the model every screen draws from, or null when the body is not a glance.
 * @returns {{ headline: object|null, orders: object|null, offers: object|null, drops: object|null, unread: number|null }|null}
 */
export function readGlance(body) {
  if (!isObject(body)) return null
  let known = false
  for (let i = 0; i < TOP_LEVEL_FIELDS.length; i++) {
    if (TOP_LEVEL_FIELDS[i] in body) known = true
  }
  if (!known) return null

  const orders = obj(body, 'orders')
  const offers = obj(body, 'offers')
  const drops = obj(body, 'priceDrops')
  return {
    headline: readHeadline(body),
    orders: orders ? { count: count(orders, 'count'), items: readItems(orders, readOrder) } : null,
    offers: offers
      ? { awaitingYou: count(offers, 'awaitingYou'), toPay: count(offers, 'toPay'), items: readItems(offers, readOffer) }
      : null,
    drops: drops ? { count: count(drops, 'count'), items: readItems(drops, readDrop) } : null,
    unread: count(body, 'unreadMessages'),
  }
}

/** How many offers wait on the buyer: both kinds together. null when neither number is known. */
export function offersWaiting(offers) {
  if (!isObject(offers)) return null
  const awaiting = typeof offers.awaitingYou === 'number' ? offers.awaitingYou : null
  const toPay = typeof offers.toPay === 'number' ? offers.toPay : null
  if (awaiting === null && toPay === null) return null
  return (awaiting || 0) + (toPay || 0)
}

/** The sections of a model the token could not read, by section name: a subset of orders, offers, drops, unread. */
export function missingSections(model) {
  const missing = []
  if (!isObject(model)) return missing
  if (model.orders === null) missing.push('orders')
  if (model.offers === null) missing.push('offers')
  if (model.drops === null) missing.push('drops')
  if (model.unread === null) missing.push('unread')
  return missing
}

// Compact wire form. Short keys keep the Bluetooth message small. An absent key means null, and an absent section
// (o, f, d, u) means the token may not read it.
//
//   reply   { ok: 1, at, h?: [kind, text], o?: { n?, l }, f?: { a?, p?, l }, d?: { n?, l }, u? }
//   order   i id, t title, r order number, s stage index, c carrier, e arrival day, l carrier's latest line,
//           h shipped (epoch s), v delivered (epoch s)
//   offer   i id, k kind index, t title, q items (only when above 1), a price, b listed price, c currency,
//           x runs out (epoch s)
//   drop    t title, w 1 for a wishlist, n the wishlist's name, a was, b now, c currency

function put(target, key, value) {
  if (value !== null && value !== undefined && value !== '') target[key] = value
}

function packOrder(order) {
  const packed = { i: order.id }
  put(packed, 't', order.title)
  put(packed, 'r', order.reference)
  packed.s = STAGES.indexOf(order.stage)
  put(packed, 'c', order.carrier)
  put(packed, 'e', order.eta)
  put(packed, 'l', order.lastEvent)
  put(packed, 'h', order.shippedAt)
  put(packed, 'v', order.deliveredAt)
  return packed
}

function packOffer(offer) {
  const packed = { i: offer.id, k: OFFER_KINDS.indexOf(offer.kind) }
  put(packed, 't', offer.title)
  if (offer.itemCount > 1) packed.q = offer.itemCount
  put(packed, 'a', offer.amountCents)
  put(packed, 'b', offer.listedCents)
  put(packed, 'c', offer.currency)
  put(packed, 'x', offer.expiresAt)
  return packed
}

function packDrop(drop) {
  const packed = {}
  put(packed, 't', drop.title)
  if (drop.source === 'wishlist') packed.w = 1
  put(packed, 'n', drop.listName)
  put(packed, 'a', drop.wasCents)
  put(packed, 'b', drop.nowCents)
  put(packed, 'c', drop.currency)
  return packed
}

/** The reply the side service sends the watch for a model read at `at` (epoch seconds). */
export function packGlance(model, at) {
  const reply = { ok: 1, at }
  if (model.headline) reply.h = [model.headline.kind, model.headline.text || '']
  if (model.orders) {
    reply.o = { l: model.orders.items.map(packOrder) }
    put(reply.o, 'n', model.orders.count)
  }
  if (model.offers) {
    reply.f = { l: model.offers.items.map(packOffer) }
    put(reply.f, 'a', model.offers.awaitingYou)
    put(reply.f, 'p', model.offers.toPay)
  }
  if (model.drops) {
    reply.d = { l: model.drops.items.map(packDrop) }
    put(reply.d, 'n', model.drops.count)
  }
  if (model.unread !== null) reply.u = model.unread
  return reply
}

function unpackList(section, reader) {
  const rows = isObject(section) && Array.isArray(section.l) ? section.l : []
  const items = []
  for (let i = 0; i < rows.length; i++) {
    const item = reader(rows[i])
    if (item) items.push(item)
  }
  return items
}

/** A time in epoch seconds, else null. */
function stamp(packed, key) {
  const value = packed[key]
  return typeof value === 'number' && isFinite(value) && value > 0 ? value : null
}

function unpackOrder(packed) {
  if (!isObject(packed) || typeof packed.i !== 'string' || packed.i === '') return null
  const stage = typeof packed.s === 'number' ? STAGES[packed.s] : null
  return {
    id: packed.i,
    title: str(packed, 't'),
    reference: str(packed, 'r'),
    stage: stage || UNKNOWN_STAGE,
    carrier: str(packed, 'c'),
    eta: calendarDay(str(packed, 'e')),
    lastEvent: str(packed, 'l'),
    shippedAt: stamp(packed, 'h'),
    deliveredAt: stamp(packed, 'v'),
  }
}

function unpackOffer(packed) {
  if (!isObject(packed) || typeof packed.i !== 'string' || packed.i === '') return null
  const kind = typeof packed.k === 'number' ? OFFER_KINDS[packed.k] : null
  if (!kind) return null
  const items = int(packed, 'q')
  return {
    id: packed.i,
    kind,
    title: str(packed, 't'),
    itemCount: items !== null && items > 1 ? items : 1,
    amountCents: cents(packed, 'a'),
    listedCents: cents(packed, 'b'),
    currency: currencyCode(packed.c),
    expiresAt: stamp(packed, 'x'),
  }
}

function unpackDrop(packed) {
  if (!isObject(packed)) return null
  return {
    title: str(packed, 't'),
    source: packed.w === 1 ? 'wishlist' : 'watchlist',
    listName: str(packed, 'n'),
    wasCents: cents(packed, 'a'),
    nowCents: cents(packed, 'b'),
    currency: currencyCode(packed.c),
  }
}

/** The model back out of a reply (fresh from the phone, or the saved copy). Never throws on a damaged reply. */
export function unpackGlance(reply) {
  const source = isObject(reply) ? reply : {}
  const headline = Array.isArray(source.h) && typeof source.h[0] === 'string'
    ? { kind: source.h[0], text: typeof source.h[1] === 'string' && source.h[1] !== '' ? source.h[1] : null }
    : null
  const orders = obj(source, 'o')
  const offers = obj(source, 'f')
  const drops = obj(source, 'd')
  return {
    at: typeof source.at === 'number' && isFinite(source.at) ? source.at : null,
    headline,
    orders: orders ? { count: count(orders, 'n'), items: unpackList(orders, unpackOrder) } : null,
    offers: offers
      ? { awaitingYou: count(offers, 'a'), toPay: count(offers, 'p'), items: unpackList(offers, unpackOffer) }
      : null,
    drops: drops ? { count: count(drops, 'n'), items: unpackList(drops, unpackDrop) } : null,
    unread: count(source, 'u'),
  }
}
