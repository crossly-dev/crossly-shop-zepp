// Shared constants. Pure data: no Zepp OS imports, so every module in lib/ runs under plain Node.

export const APP_VERSION = '0.1.1'

/** The public Crossly API. The one path this app reads is relative to this. */
export const API_BASE = 'https://crossly.net/api'

/** The one read behind every screen: the buyer glance. */
export const GLANCE_PATH = 'buyer/glance'

/**
 * How many orders, and how many offers and price drops (each), the phone asks for. These are the route's maxima:
 * the phone has the memory, and the watch then lists everything the answer can carry.
 */
export const GLANCE_ORDERS = 10
export const GLANCE_LIMIT = 5

/** One HTTP call may take this long before it counts as offline. */
export const HTTP_TIMEOUT_MS = 20000

/** Text ceilings of the contract, applied again on the phone so a message to the watch stays small. */
export const MAX_TITLE_LENGTH = 64
export const MAX_HEADLINE_LENGTH = 80
export const MAX_EVENT_LENGTH = 80
export const MAX_CARRIER_LENGTH = 24
export const MAX_LIST_NAME_LENGTH = 40
export const MAX_REFERENCE_LENGTH = 40

/**
 * Crossly builds one answer per person and reuses it for this long. A list opened from Today inside that window
 * draws from the copy the watch already holds and asks for nothing.
 */
export const FRESH_SECONDS = 120

/** Keys in the Zepp app's settings storage (phone). */
export const KEYS = {
  token: 'shop.token',
  testRequest: 'shop.test.request',
  testResult: 'shop.test.result',
  inputError: 'shop.input.error',
}

/** The request the watch sends to the side service, and the one-way call the side service sends back. */
export const METHODS = {
  glance: 'shop.glance',
  changed: 'shop.changed',
}

/** Watch request timeout in milliseconds (the Bluetooth round trip plus the HTTP call behind it). */
export const REQUEST_TIMEOUT = 30000

/** The key in the watch's local storage that holds the last good answer. */
export const CACHE_KEY = 'shop.cache.glance'

/**
 * Why a call failed. `auth` sends the watch back to Not connected. `unread` is an answer that arrived but is not a
 * glance (none of its fields): it is a failed read, never an empty account.
 */
export const ERR = {
  auth: 'auth',
  scope: 'scope',
  rate: 'rate',
  offline: 'offline',
  server: 'server',
  unread: 'unread',
}

/** Where a parcel is. The index is what travels to the watch. A stage this list does not know is `in_transit`. */
export const STAGES = ['processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'problem']
export const UNKNOWN_STAGE = 'in_transit'

/** The two kinds of offer that wait on the buyer. An entry of any other kind is left out. */
export const OFFER_KINDS = ['awaiting_you', 'to_pay']

/** Where a price drop was saved. A source this list does not know is `watchlist`. */
export const DROP_SOURCES = ['watchlist', 'wishlist']

/** The section of the answer each read scope opens, in the order the settings page lists them. */
export const SECTION_SCOPES = [
  { section: 'orders', scope: 'buyer:orders:read' },
  { section: 'offers', scope: 'buyer:offers:read' },
  { section: 'drops', scope: 'buyer:wishlist:read' },
  { section: 'unread', scope: 'buyer:profile:read' },
]

/** The read scopes the token needs. */
export const SCOPES = SECTION_SCOPES.map((entry) => entry.scope)

/** The page on crossly.net that makes the token, with the name and the four scopes filled in. */
export const NEW_TOKEN_URL =
  'https://crossly.net/settings/api/tokens/new?name=Crossly%20Shop%20watch&scopes=' + SCOPES.join(',')
