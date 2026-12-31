# Changelog

All notable changes to Crossly Shop for Amazfit watches are listed here.

## [0.1.2] - 2026-12-31

- The empty screen is understood and gone. It was not about the screen shape: a page that is redrawn in the moment
  it is built shows nothing, and the demo build's instant answer did exactly that. The demo answer now arrives on a
  later task (`lib/later.js`), as a real answer from the phone always does. The store build's own path is
  unchanged.
- First version that has run in the Zepp OS Simulator: Balance (round) and Active (square).

## [0.1.1] - 2026-12-30

- The watch-side ZML base classes are lowered to ES2018 when the app is built (`scripts/prepare-zml.mjs`). ZML
  0.0.50 ships class fields, which the engine of the Zepp OS Simulator's Balance (Zepp OS 4.0) does not read: the
  app stopped with "SyntaxError: invalid property name" before drawing anything.
- `scripts/check-device-syntax.mjs` parses every watch-side source as ES2018 in CI and in the release build.
- A demo build for simulator screenshots (`scripts/demo.mjs`), which the store package cannot carry.
- Known at the time: in the simulator the pages loaded but stayed empty. Explained and fixed in 0.1.2.

## [0.1.0] - 2026-12-30

First version. Not released to the Zepp App Store.

- Today screen: the one line that matters most, then orders on the way, offers waiting on you, price drops and
  unread messages.
- Orders screen: the orders on the way, most pressing first, with the stage and the arrival day.
- Order screen: status, arrival day, carrier, the carrier's latest line, shipped and delivered times, order number.
- Offers screen: price, listed price, whether it waits for an answer or for payment, and the deadline.
- Price drops screen: the price now, the price when it was saved, and the watchlist or wishlist it is on.
- Every amount is shown in the currency of its own row.
- Not connected screen with the steps to connect.
- Settings page in the Zepp app: paste a Crossly token, test the connection, disconnect.
- The last answer stays visible, with the time it was read, when the phone or Crossly is out of reach.
- A read permission the token lacks shows `--` for that number. A rejected token returns to Not connected.
- Round and square screens on Zepp OS API level 3.0 and newer.
