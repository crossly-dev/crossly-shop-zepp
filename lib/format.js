// Display helpers for the watch: money, counts, stages, days and times, and the lines of each list.
// The watch's JS engine has no Intl, so everything here is done by hand. `t` is a lookup of an i18n key.

import { currencyCode } from './glance.js'

/** What an unknown number looks like (a section the token may not read, or a count that did not arrive). */
export const UNKNOWN = '--'

/** ISO 4217 currencies whose minor unit is not a hundredth. Every other currency has two minor digits. */
const ZERO_DIGITS = ['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']
const THREE_DIGITS = ['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']

/** 1234567 -> "1,234,567" */
export function groupDigits(whole) {
  const digits = String(Math.abs(Math.trunc(whole)))
  let out = ''
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ','
    out += digits[i]
  }
  return out
}

/** How many minor digits a currency has: 0, 2 or 3. */
export function minorDigits(code) {
  if (ZERO_DIGITS.indexOf(code) !== -1) return 0
  if (THREE_DIGITS.indexOf(code) !== -1) return 3
  return 2
}

/**
 * An amount in minor units with ITS OWN currency: 5200 USD -> "$52.00", 5200 EUR -> "EUR 52.00", 5200 JPY ->
 * "JPY 5,200", 5200 KWD -> "KWD 5.200". Returns "" (no amount at all) when the amount is not a whole number of
 * zero or more, or when the currency is missing or is not a three letter code: nothing here assumes dollars.
 */
export function formatMoney(cents, currency) {
  if (typeof cents !== 'number' || !isFinite(cents) || cents < 0 || Math.floor(cents) !== cents) return ''
  const code = currencyCode(currency)
  if (code === null) return ''
  const digits = minorDigits(code)
  let amount
  if (digits === 0) {
    amount = groupDigits(cents)
  } else {
    const unit = digits === 3 ? 1000 : 100
    let fraction = String(cents % unit)
    while (fraction.length < digits) fraction = '0' + fraction
    amount = groupDigits(Math.floor(cents / unit)) + '.' + fraction
  }
  return code === 'USD' ? '$' + amount : code + ' ' + amount
}

/** 1234 -> "1,234"; null -> "--" */
export function formatCount(count) {
  if (typeof count !== 'number' || !isFinite(count)) return UNKNOWN
  return groupDigits(Math.max(0, count))
}

/** "Hello {name}" with { name: "x" } -> "Hello x". Unknown placeholders are left alone. */
export function fill(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) =>
    values && values[name] !== undefined && values[name] !== null ? String(values[name]) : match,
  )
}

/** A text cut to `max` characters with "..." so it fits one line of a button. */
export function ellipsize(text, max) {
  if (typeof text !== 'string') return ''
  if (text.length <= max) return text
  return text.slice(0, Math.max(1, max - 3)).replace(/\s+$/, '') + '...'
}

const STAGE_KEYS = {
  processing: 'stage_processing',
  shipped: 'stage_shipped',
  in_transit: 'stage_in_transit',
  out_for_delivery: 'stage_out_for_delivery',
  delivered: 'stage_delivered',
  problem: 'stage_problem',
}

/** Where a parcel is, in words. A stage this app does not know reads as "On its way". */
export function stageLabel(stage, t) {
  const known = typeof stage === 'string' && Object.prototype.hasOwnProperty.call(STAGE_KEYS, stage)
  return t(known ? STAGE_KEYS[stage] : 'stage_in_transit')
}

const MONTH_KEYS = ['mon_jan', 'mon_feb', 'mon_mar', 'mon_apr', 'mon_may', 'mon_jun', 'mon_jul', 'mon_aug', 'mon_sep', 'mon_oct', 'mon_nov', 'mon_dec']

function dayNumber(year, month, day) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000)
}

/**
 * An arrival day ("2027-01-02", a calendar day with no zone) against the watch's own today: "today", "tomorrow",
 * "yesterday", else "Jan 2". "" when the day is missing or unreadable.
 */
export function formatDay(day, nowSeconds, t) {
  if (typeof day !== 'string') return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!match) return ''
  const month = Number(match[2])
  const date = Number(match[3])
  if (month < 1 || month > 12 || date < 1 || date > 31) return ''
  if (typeof nowSeconds === 'number' && isFinite(nowSeconds)) {
    const now = new Date(nowSeconds * 1000)
    const difference = dayNumber(Number(match[1]), month, date) - dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate())
    if (difference === 0) return t('day_today')
    if (difference === 1) return t('day_tomorrow')
    if (difference === -1) return t('day_yesterday')
  }
  return t(MONTH_KEYS[month - 1]) + ' ' + date
}

function clock(date, t) {
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return hour12 + ':' + (minutes < 10 ? '0' : '') + minutes + ' ' + t(hours < 12 ? 'time_am' : 'time_pm')
}

/**
 * An instant (epoch seconds, from a UTC time of the answer) in the watch's own time zone: "3:15 PM" when it falls
 * on the watch's today, else "Dec 31, 3:15 PM". "" when unreadable.
 */
export function formatInstant(epochSeconds, nowSeconds, t) {
  if (typeof epochSeconds !== 'number' || !isFinite(epochSeconds)) return ''
  const date = new Date(epochSeconds * 1000)
  if (isNaN(date.getTime())) return ''
  const time = clock(date, t)
  if (typeof nowSeconds === 'number' && isFinite(nowSeconds)) {
    const now = new Date(nowSeconds * 1000)
    if (now.getFullYear() === date.getFullYear() && now.getMonth() === date.getMonth() && now.getDate() === date.getDate()) {
      return time
    }
  }
  return t(MONTH_KEYS[date.getMonth()]) + ' ' + date.getDate() + ', ' + time
}

/**
 * The one line on top of Today. "Nothing new" for the kind `none`; for every other kind, known or not, the text
 * Crossly wrote. "" when there is no headline to show.
 */
export function headlineText(headline, t) {
  if (!headline || typeof headline !== 'object') return ''
  if (headline.kind === 'none') return t('home_quiet')
  return typeof headline.text === 'string' ? headline.text : ''
}

/** "Showing 3 of 4. See the rest in Crossly Shop on your phone." when there is more than the list holds, else "". */
export function showingLine(shown, total, t) {
  if (typeof total !== 'number' || !isFinite(total) || total <= shown) return ''
  return fill(t('list_more'), { shown: formatCount(shown), total: formatCount(total) })
}

// ---- orders ----

export function orderName(order, t) {
  return order.title || t('order_untitled')
}

/** "On its way, arrives Jan 2": the line under an order in the list. Just the stage when no day is known. */
export function orderLine(order, nowSeconds, t) {
  const stage = stageLabel(order.stage, t)
  const day = order.stage === 'delivered' ? '' : formatDay(order.eta, nowSeconds, t)
  return day === '' ? stage : fill(t('order_status_arrives'), { stage, day })
}

/** The label and value pairs of the order detail screen, in display order. Unknown facts are left out. */
export function orderFacts(order, nowSeconds, t) {
  const facts = []
  const add = (key, value) => {
    if (value !== null && value !== undefined && value !== '') facts.push({ label: t(key), value: String(value) })
  }
  add('detail_status', stageLabel(order.stage, t))
  add('detail_arrives', formatDay(order.eta, nowSeconds, t))
  add('detail_carrier', order.carrier)
  add('detail_latest', order.lastEvent)
  add('detail_shipped', formatInstant(order.shippedAt, nowSeconds, t))
  add('detail_delivered', formatInstant(order.deliveredAt, nowSeconds, t))
  add('detail_order_number', order.reference)
  return facts
}

// ---- offers ----

export function offerName(offer, t) {
  return offer.title || t('offer_untitled')
}

/** "$52.00 · Listed at $68.00 · 2 items". Parts that are unknown are left out; "" when none is known. */
export function offerPrice(offer, t) {
  const parts = []
  const amount = formatMoney(offer.amountCents, offer.currency)
  if (amount !== '') parts.push(amount)
  const listed = formatMoney(offer.listedCents, offer.currency)
  if (listed !== '') parts.push(fill(t('offer_listed_at'), { amount: listed }))
  if (offer.itemCount > 1) parts.push(fill(t('offer_items'), { n: formatCount(offer.itemCount) }))
  return parts.join(' · ')
}

/** "Accepted, waiting for payment" or "Waiting for your answer". */
export function offerState(offer, t) {
  return t(offer.kind === 'to_pay' ? 'offer_to_pay' : 'offer_awaiting_you')
}

/** "Pay by Dec 31, 3:15 PM" or "Answer by 3:15 PM"; "" when the time is unknown. */
export function offerDeadline(offer, nowSeconds, t) {
  const time = formatInstant(offer.expiresAt, nowSeconds, t)
  if (time === '') return ''
  return fill(t(offer.kind === 'to_pay' ? 'offer_pay_by' : 'offer_answer_by'), { time })
}

// ---- price drops ----

export function dropName(drop, t) {
  return drop.title || t('drop_untitled')
}

/** "$465.00 · Was $540.00". Parts that are unknown are left out; "" when neither is known. */
export function dropPrice(drop, t) {
  const parts = []
  const now = formatMoney(drop.nowCents, drop.currency)
  if (now !== '') parts.push(now)
  const was = formatMoney(drop.wasCents, drop.currency)
  if (was !== '') parts.push(fill(t('drop_was'), { amount: was }))
  return parts.join(' · ')
}

/** Where it was saved: "Watchlist", or the wishlist's name, or "Wishlist" when it has none. */
export function dropPlace(drop, t) {
  if (drop.source === 'wishlist') return drop.listName || t('drop_wishlist')
  return t('drop_watchlist')
}
