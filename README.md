<p align="center">
  <a href="https://crossly.net/shop"><img src="brand/crossly-shop-icon-1024.png" alt="Crossly Shop" height="64"></a>
</p>
<h1 align="center">Crossly Shop for Amazfit watches</h1>
<p align="center">A Zepp OS watch app for shoppers: orders on the way, offers waiting on you, price drops and unread messages from Crossly Shop, at a glance on an Amazfit watch.</p>
<p align="center">
  <a href="https://crossly.net"><img src="https://raw.githubusercontent.com/crossly-dev/.github/main/badges/official-integration.svg" alt="Official Crossly integration" height="28"></a><br>
  <a href="https://github.com/crossly-dev/crossly-shop-zepp/actions/workflows/ci.yml"><img src="https://github.com/crossly-dev/crossly-shop-zepp/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/crossly-dev/crossly-shop-zepp/releases"><img src="https://img.shields.io/github/v/release/crossly-dev/crossly-shop-zepp" alt="Release"></a>
  <a href="https://docs.zepp.com/docs/intro/"><img src="https://img.shields.io/badge/Zepp%20OS-API%20level%203.0%2B-0E8A5F" alt="Zepp OS API level 3.0+"></a>
  <a href="https://github.com/crossly-dev/crossly-shop-zepp/blob/main/LICENSE"><img src="https://img.shields.io/github/license/crossly-dev/crossly-shop-zepp" alt="License"></a>
</p>
<p align="center">
  <a href="https://crossly.net/shop">Crossly Shop</a> ·
  <a href="https://crossly.net/register">Free account</a> ·
  <a href="https://github.com/crossly-dev">All Crossly repos</a>
</p>

> **Status: not in the Zepp App Store yet, and the route it reads is not live yet.** The code builds in CI into an
> installable `.zab` package and the logic is unit tested against the published examples of the answer. It has not
> run on a real watch or in the official simulator, and no request to Crossly has succeeded: today
> `GET https://crossly.net/api/v1/buyer/glance` answers 404, which the app shows as "Crossly couldn't load this
> right now". Nothing in the app has to change when the route goes live. See [TESTING.md](TESTING.md) for what is
> proven and what is not, and [STORE.md](STORE.md) for what is left before a store release.

This is the buyer app. The seller app, Crossly for Amazfit, is a different app with its own id:
[crossly-dev/crossly-zepp](https://github.com/crossly-dev/crossly-zepp).

## What it shows

A small read-only companion to Crossly Shop. It cannot buy, pay, answer an offer or mark anything read.

| Screen | What you see |
| --- | --- |
| **Crossly Shop** (Today) | The one line that matters most right now, then four numbers: orders on the way, offers waiting on you, price drops, unread messages |
| **Orders** | Your orders on the way, most pressing first: the item, where the parcel is and the day it should arrive |
| **Order** | One order: status, arrival day, carrier, the carrier's latest line, when it shipped and was delivered, the order number |
| **Offers** | Offers where the next move is yours: the price, what it was listed at, whether it waits for your answer or for payment, and by when |
| **Price drops** | Items you saved that cost less now: the price now, the price when you saved it, and the watchlist or wishlist it is on |
| **Not connected** | How to connect the watch |

- Every amount is shown in the currency of its own row. Dollars read `$52.00`, any other currency reads by its
  code, for example `EUR 52.00`. An amount that arrives without a currency is not shown at all.
- If your phone or Crossly is out of reach, the watch keeps showing the last answer it loaded and says since when
  ("Not updated since 2:05 PM").
- A number the token is not allowed to read shows as `--`, and its list says which permission is missing.
- The watch never shows an address, a name, a phone number, a payment detail or a tracking number. The answer it
  reads does not contain them.
- When there are more orders, offers or price drops than the answer lists (10 orders, 5 offers, 5 price drops),
  the list says "Showing 10 of 14. See the rest in Crossly Shop on your phone."

## Supported watches

Any Amazfit watch on **Zepp OS API level 3.0 or newer**, round or square screen. From the official
[device list](https://docs.zepp.com/docs/reference/related-resources/device-list/):

| Screen | Watches |
| --- | --- |
| Round | Balance, Balance 2, Balance 3, Balance Ultra, Active 2 (Round), Active 3 Premium, Active Max, Active Edge, T-Rex Ultra, T-Rex Ultra 2, T-Rex 3, T-Rex 3 Pro (44 mm and 48 mm), Cheetah (Round), Cheetah Pro, Cheetah 2 Pro, Cheetah 2 Ultra, GTR 4, Falcon |
| Square | Active, Active 2 (Square), Bip 5 Unity, Bip 6, Bip Max, Cheetah (Square), GTS 4 |

GTR 4, GTS 4 and Falcon need their latest firmware (they shipped with an older API level).

Not supported: Bip 5, GTR Mini and T-Rex 2 (API level 2.x), GTR 3, GTR 3 Pro, GTS 3, GTS 4 mini and Band 7
(Zepp OS 1.0). They lack the messaging library and screen adaptation this app is built on.

## Connect your watch

You need a Crossly account, the Zepp app on your phone, and your watch paired with it.

1. **Create a token in Crossly.** Sign in at [crossly.net](https://crossly.net), open **Settings**, then
   **API & developers**, then **Personal Access Tokens**, and create a token with these four read permissions and
   nothing else:

   | Scope | On the token page | Used for |
   | --- | --- | --- |
   | `buyer:orders:read` | Your orders, read | Orders on the way |
   | `buyer:offers:read` | Your offers, read | Offers waiting on you |
   | `buyer:wishlist:read` | Your wishlists, read | Price drops |
   | `buyer:profile:read` | Your profile, read | The count of unread messages |

   [This link](https://crossly.net/settings/api/tokens/new?name=Crossly%20Shop%20watch&scopes=buyer:orders:read,buyer:offers:read,buyer:wishlist:read,buyer:profile:read)
   opens the page with the name and the four permissions filled in. The settings page of the app has the same
   link.
2. **Copy the token.** It starts with `crossly_pat_` and is shown only once.
3. **Open the app's settings in the Zepp app.** On your phone, open the Zepp app, go to your watch's page, open
   its app settings and pick **Crossly Shop**.
4. **Paste the token** into the Crossly token field and confirm. The field empties itself. From then on the page
   only shows the last four characters.
5. **Check it.** The page tests the connection by itself and tells you if it works and whether a permission is
   missing. You can run it again with **Test connection**.
6. **Open Crossly Shop on the watch.** If it still says Not connected, tap **Check again**.

To disconnect, tap **Disconnect** on the same settings page. To stop the token working everywhere, delete it
in Crossly.

A token with fewer permissions still works: the part it cannot read shows `--`. A token for the seller side of
Crossly (one without any of the four permissions above) is refused by Crossly, and the watch says which
permission is missing.

## Privacy

- The token is stored in the Zepp app's settings storage on your phone. It is sent only to `crossly.net`, over
  HTTPS, in the `Authorization` header.
- The token never goes to the watch. The watch only receives what it shows: order titles, stages, carrier names,
  arrival days and order numbers; offer titles, prices and deadlines; saved item titles and prices; and a count of
  unread messages. It keeps the last copy in its own app storage so it can show it when the phone is out of reach.
  Removing the token, or a token Crossly rejects, clears that copy.
- The app has no analytics, no ads and no third party SDK. It never writes the token to a log.
- The app only reads. It makes one kind of request, a `GET`, and nothing else.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| **Not connected** | Paste a token in the Zepp app (steps above), then tap **Check again**. If you already did, the token was probably revoked or expired: create a new one. |
| **Can't reach your phone** | Keep the phone nearby with Bluetooth on. Open the Zepp app once so it runs in the background, and allow it to run in the background in your phone's battery settings. |
| **Can't reach Crossly** | The phone has no internet connection. The watch has no internet of its own: every request goes through the phone. |
| **Crossly couldn't load this right now** | Crossly did not answer the request. The token is kept. Tap **Refresh** later. Until the route this app reads is live, this is what every request shows. |
| A number shows `--` | The token is missing that read permission. Create a token with all four and paste it again. **Test connection** names the missing ones. |
| **This token isn't allowed to read that** | The token has none of the four read permissions, or not the one for that list. Create a token with all four. |
| **Crossly is limiting requests** | Too many requests in a short time. Wait the time shown, then tap **Refresh**. |
| **Crossly sent an answer this watch could not read** | The answer was not in the form this version knows. Update the app. |
| "Checking the connection" never changes | Open Crossly Shop on the watch once, then return to the settings page. The check runs in the Zepp app's background service, which starts with the watch app. |
| **Not updated since ...** | The watch is showing the last answer it loaded. Tap **Refresh** when the phone is back. |
| A price drop you expect is missing | An item saved before Crossly recorded prices at save time has no starting price until you open your wishlist in Crossly Shop on your phone once. |

## How it works

A Zepp OS mini program has three parts. Only one of them can use the network.

```
 Watch (Zepp OS)                    Phone (inside the Zepp app)                      Internet
+----------------------+  BLE   +---------------------------------+  HTTPS  +--------------------+
| Device App           | <----> | Side Service                    | <-----> | crossly.net/api/v1 |
| page/  Today, Orders,|  ZML   | app-side/  fetch + Bearer token |   GET   |   /buyer/glance    |
|        Order, Offers,|        |   reads, trims, maps errors     |         +--------------------+
|        Price drops,  |        +---------------------------------+
|        Not connected |                     ^  settings storage
| last good answer     |                     v
+----------------------+        +---------------------------------+
                                | Settings App                    |
                                | setting/  token field, how-to,  |
                                |           test, disconnect      |
                                +---------------------------------+
```

- **Device App** (`app.js`, `page/`): draws the screens and asks the side service for the glance with a
  [ZML](https://github.com/zepp-health/zml) request over Bluetooth. It keeps the last good reply in local storage,
  under one key, and every screen draws from that one reply, so the screens cannot disagree.
- **Side Service** (`app-side/`): reads the token from settings storage, makes the one call with `fetch`, and
  sends the watch a compact reply with only the fields a screen shows.
- **Settings App** (`setting/`): the page in the Zepp app where you paste the token.
- **`lib/`**: all the logic, as plain ES modules with no Zepp OS imports. This is what the unit tests cover.
  `page/ui/zos.js` is the only watch file that imports `@zos/*`.

The one call:

```
GET https://crossly.net/api/v1/buyer/glance?orders=10&limit=5
Authorization: Bearer <token>
Accept: application/json
```

`orders=10` and `limit=5` are the route's maxima: the phone has the memory to read the whole answer (about
6.5 KB), and the reply it sends on to the watch stays under 8 KB (about 1 KB for a typical account). Each section
of the answer needs its own scope, and a section the token may not read is `null`, which the watch shows as `--`.
**Test connection** makes the same call and nothing else.

A list opened from Today within two minutes of the last answer draws from the copy the watch already holds and
asks the phone for nothing: Crossly itself reuses one answer per person for two minutes, so asking again would
return the same thing. **Refresh** always asks.

What happens when the call fails:

| Answer | On the watch |
| --- | --- |
| `401` | Back to Not connected. The saved answer is cleared. The token stays in the Zepp app until you replace it or tap Disconnect. |
| `403` | "This token isn't allowed to read that", with the missing permission when Crossly names it. The token is kept. |
| `429` | "Crossly is limiting requests. Try again in N min." The saved answer stays visible. |
| `404`, `5xx` | "Crossly couldn't load this right now." The saved answer stays visible, with the time it was read. |
| No network, timeout | The saved answer with the time it was read, or an error with **Try again** if there is none. |
| A `200` that is not a glance | "Crossly sent an answer this watch could not read." Never shown as an empty account. |

Values the app does not know are handled the way the contract asks: an unknown parcel stage reads "On its way",
an offer of an unknown kind is left out (the count still includes it), an unknown headline shows the text Crossly
wrote, and a field the app has never seen is ignored.

## Develop

Node 22 or newer.

```bash
npm test                 # unit tests: Node's built-in runner, no dependencies, no SDK
npm run check            # syntax check of every file
npm run icons            # rebuild the icons from brand/crossly-shop-icon-1024.png

npm install              # ZML and the type definitions
npm install -g @zeppos/zeus-cli
zeus build               # dist/*.zab, the installable package
zeus dev                 # run in the official simulator
zeus preview             # QR code to install on a real watch (needs a Zepp account)
```

[TESTING.md](TESTING.md) has every way to test this app, with exact commands. Every push runs the unit tests
and a real `zeus build` in GitHub Actions, runs the built phone bundles against a fake Crossly API that serves
the example answers in `test/fixtures`, and uploads the `.zab` as an artifact.

Before a store release the placeholder `appId` in `app.json` (`1099878`) must be replaced with the one the Zepp
developer console assigns. See [STORE.md](STORE.md).

## License

[MIT](LICENSE). Amazfit and Zepp are trademarks of their owners. This is a Crossly project and is not made or
endorsed by Zepp Health.
