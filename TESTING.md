# Testing Crossly Shop for Amazfit watches

Four ways to test this app, from fastest to most real. The first two run on every push in GitHub Actions.

| # | What | Needs | Proves |
| --- | --- | --- | --- |
| 1 | [Unit tests](#1-unit-tests) | Node 22 | All logic against the published examples of the answer, and the real page, settings and side service files driven against fakes of Zepp OS |
| 2 | [`zeus build` in CI](#2-a-real-build-in-ci) | Node 22, Zeus CLI, no account | The project compiles into an installable `.zab` for every round and square watch, and the built phone bundles work against a fake Crossly API |
| 3 | [Official simulator](#3-the-official-simulator) | A desktop with a screen | The screens draw and navigate, on each simulated watch |
| 4 | [A real watch](#4-a-real-watch) | An Amazfit watch, the Zepp app, a Zepp account, a Crossly account | Everything, including Bluetooth, the real settings page and a real answer from Crossly |

## What has been proven so far

- **Proven in CI:**
  - 220 unit tests pass, every file parses, and the icons match the brand mark.
  - `zeus build` (Zeus CLI 1.10.3) produces the `.zab` package (about 1.6 MB) without a Zepp login. It holds 12
    device packages: round 360, 416, 454, 466 and 480 px, square 320 x 380, 390 x 450 and 432 x 514 px, across the
    three chip families Zepp builds for. Each one contains the watch app, the six pages, the side service and the
    settings page.
  - The built settings page and the built side service (with the real ZML library inside) run in a bare
    JavaScript context: pasting a token stores it and masks it, the pending connection test runs, a watch request
    is answered from one `GET https://crossly.net/api/v1/buyer/glance?orders=10&limit=5` with the Bearer token,
    for the busy, empty and one-scope examples and for 401, 403, 404 and 429, and Disconnect stops everything.
- **Not proven:**
  - **No request to Crossly has succeeded.** The route this app reads, `GET /api/v1/buyer/glance`, is not deployed
    yet: on 2026-12-30 production answered it with 404. Everything about the answer is tested against the example
    bodies of the contract (`test/fixtures`), not against a server. The first real answer may still show something
    the examples do not.
  - **Whether a token with the four buyer read scopes is accepted by the live route** has not been observed, for
    the same reason. The token page and the scopes exist on crossly.net today.
  - The app has **not** run in the official simulator or on a real watch. Drawing on a real screen, Bluetooth
    messaging, the settings page inside the Zepp app and the behavior of `fetch` on real phones are written from
    the official documentation and samples, not observed. Steps 3 and 4 below are the checklist that closes that
    gap, and [Known unknowns](#known-unknowns) lists what to look at first.

## 1. Unit tests

```bash
npm test          # node --import ./test/mocks/register.mjs --test "test/*.test.js"
npm run check     # node --check on every .js and .mjs file
npm run icons:check
```

No `npm install` is needed, and the Zepp OS SDK is never loaded.

- **Fixtures.** `test/fixtures/*.json` are the example bodies of the contract, verbatim: an empty account, a busy
  account, a token that holds the orders scope only, the two 401 bodies, the 403 body and the rate limiter's 429
  body (whose `error` is a string). The tests load the files directly.
- **Logic tests.** Everything in `lib/` is a plain ES module that takes what it needs as arguments (`fetch`, the
  settings storage, the clock), so the tests use small fakes from `test/helpers.js`.
- **Entry file tests.** The files that only run inside Zepp OS or the Zepp app (the six pages, the side service
  entry, the settings page, `app.js`) are imported for real, with `@zos/*`, ZML and the settings page's `i18n`
  replaced by the fakes in `test/mocks/`. `npm test` installs them with a Node resolve hook
  (`node --import ./test/mocks/register.mjs`). The fakes record every widget, navigation, stored value and
  request, and they throw on a string key that does not exist, so a typo in a page fails a test.
- **Time.** The same hook sets the time zone to America/Chicago, and the page tests hold the clock at the moment
  the examples were generated (2026-12-30T18:04:11Z, 12:04 PM there). So "arrives today", "Pay by 9:15 PM" and
  "Not updated since 11:59 AM" are exact, and they prove that a UTC instant of the answer is shown in the
  watch's own zone while an arrival day stays the calendar day the carrier gave.

`page/ui/zos.js` is the only watch file that imports `@zos/*` modules, and a test enforces that.

| File | Covers |
| --- | --- |
| `test/parse-token.test.js` | Lenient JSON readers, counts (NaN, infinity, a ceiling), whole minor units, token cleanup, shape check, masking, redaction |
| `test/errors-http.test.js` | 401, 403 (with the permission it names), 429 (header, and the body whose `error` is a string), 404, 400, 5xx, network, timeout, a `fetch` that rejects, a host that gives no status, a 200 that is not JSON, URL building |
| `test/glance.test.js` | The contract: the three example answers, unknown fields, unknown stage, unknown offer kind, unknown price drop source, entries without an id or slug, null and wrong-typed sections, bad counts, bad or missing currency, an object that is not a glance, text ceilings, the compact wire form and its size |
| `test/format.test.js` | Money in its own currency (USD, other codes, 0 and 3 minor digits, no currency), counts, `--`, stages, arrival days against the watch's today, instants in the watch's zone, headline, and every line of the order, offer and price drop rows |
| `test/service.test.js` | The one call and its replies for every status, the connection test (ok, partial with the scopes it names, each failure, 404 is not a bad token) |
| `test/side.test.js` | Side service routing, token read per request, settings changes, pending and overlapping tests, token never in output |
| `test/view-cache.test.js` | Which screen state to show for every outcome, the saved last answer, the two minute reuse, round and square geometry |
| `test/settings.test.js` | What the settings page shows for every state |
| `test/pages.test.js` | The real page files: every state of Today, Orders, Order, Offers, Price drops and Not connected, navigation, the saved answer, and that no widget overlaps or leaves the screen on 480 and 360 px round and 390 and 320 px square screens with the fullest answer the route can give |
| `test/entries.test.js` | The real settings page (paste, mask, test results, disconnect), the real side service entry, and `app.js` |
| `test/project.test.js` | `app.json` against the files, the app id, the fixtures, i18n keys against the code, the shared wording, icon sizes, copy rules, no logging, one GET route on crossly.net, no token on the watch |

Why Node's own test runner: the logic is plain JavaScript, so a test framework and a mock of the Zepp runtime
would only add weight. ZML, the official helper library, tests itself the same way
(`node --test` in [zepp-health/zml](https://github.com/zepp-health/zml/blob/main/package.json)).

What the unit tests cannot see: the real Zepp OS runtime and the real server. The fakes follow the documented
behavior of each API (for example `px()` and `getTextLayout`), which is not the same as a watch drawing the
screen, Bluetooth carrying the messages, or the Zepp app rendering the settings page.

## 2. A real build in CI

`.github/workflows/ci.yml` runs on every push and pull request:

1. `npm run check`, `npm run icons:check`, `npm test`
2. `npm install`, then `npm install --global @zeppos/zeus-cli@1.10.3`
3. `zeus build`, which bundles the Device App, Side Service and Settings App, compiles the watch code to
   QuickJS bytecode and resizes the icon, once per screen size and chip family
4. `node scripts/inspect-zab.mjs`, which opens `dist/*.zab`, prints its manifest and contents, and fails unless
   there is a build for round and for square screens and every device package holds the watch app, the six
   pages, the watch strings, the icon, the side service and the settings page
5. `node scripts/smoke-bundles.mjs`, which takes `setting.js` and `app-side.js` out of the built package and runs
   them with stand-ins for the Zepp app's globals and a fake Crossly API serving `test/fixtures` (see the list
   above)
6. uploads `dist/*.zab` as the artifact `crossly-shop-zepp-zab`

`zeus build` needs no Zepp account and no login. Only `zeus preview` and `zeus bridge` do. The build does
download the current device list from Zepp, so it needs network access.

Run the same thing locally:

```bash
npm install
npm install --global @zeppos/zeus-cli@1.10.3
zeus build
node scripts/inspect-zab.mjs
node scripts/smoke-bundles.mjs
```

What is inside the package: a `.zab` is a ZIP with `manifest.json` and one `.zpk` per screen size and chip
family. A `.zpk` is a ZIP with `device.zip` (the watch app: `app.bin`, `page/*/index.bin`, the icon, the
strings) and `app-side.zip` (`app-side.js` and `setting.js`, which run in the Zepp app on the phone).

Download the package of any CI run:

```bash
gh run download -R crossly-dev/crossly-shop-zepp --name crossly-shop-zepp-zab
```

`.github/workflows/release.yml` does the same on a `v*` tag, checks that the tag matches `package.json` and
`app.json`, attaches `crossly-shop-zepp-<tag>.zab` with a SHA-256 file to a GitHub release, and records a build
provenance attestation. No tag has been pushed.

## 3. The official simulator

The Zepp OS Simulator is a desktop app (Windows, macOS, Linux). Version 2.x needs no virtual network card.
Download: <https://docs.zepp.com/docs/guides/tools/simulator/download/>. Guide:
<https://docs.zepp.com/docs/guides/tools/simulator/>.

1. Install and start the simulator.
2. In its download manager, download one round and one square device, for example **Amazfit Balance** (round,
   480 x 480) and **Amazfit Active** (square, 390 x 450). Add **Bip 5 Unity** (square, 320 x 380) to check the
   smallest screen.
3. Pick a device in the model box and open the device simulator.
4. In this folder run:
   ```bash
   npm install
   npm install --global @zeppos/zeus-cli@1.10.3
   zeus dev
   ```
   `zeus dev` builds the app, installs it into the running simulator and rebuilds on every file change.
5. Open the **Settings App simulator** from the simulator's top bar. That is the page the Zepp app would show.
   Paste a token there.

Logs: the simulator's Console shows the Device App, a second window shows the Side Service, and the settings
simulator has its own console. This app logs nothing by design, so add temporary `console.log` lines while
debugging and remove them before committing (a unit test fails if one is left in).

Can the simulator run headless in CI? Not in a supported way. It is a windowed app, the device images are
downloaded from inside its interface, and there is no documented command line or headless mode. CI therefore
stops at the build, and this repository has no screenshots: none is drawn by hand to stand in for them.

## 4. A real watch

You need an Amazfit watch from the supported list in the README, paired with the Zepp app, and a Zepp account
(the one you use in the Zepp app is enough for a preview; no developer registration is needed for this step).

1. Turn on developer mode in the Zepp app: **Profile**, **Settings**, **About**, then tap the Zepp icon seven
   times. See <https://docs.zepp.com/docs/guides/tools/zepp-app/>.
2. On your computer:
   ```bash
   npm install
   npm install --global @zeppos/zeus-cli@1.10.3
   zeus login        # opens a browser to sign in with the Zepp account
   zeus preview      # builds and prints a QR code
   ```
3. In the Zepp app, open the developer mode entry on your watch's page, tap **Scan**, and scan the QR code. The
   app installs on the watch.
4. In the Zepp app open the watch's app settings, pick **Crossly Shop**, and paste a token.

Real device logs are in the Zepp app's developer mode (the Device App and the Side Service; the Settings App's
logs are not available on a phone).

### Before anything else: one call by hand

Once the route is live, check what the account should show, with the same token and the same call the app makes:

```bash
curl -s -H "Authorization: Bearer $TOKEN" -H "Accept: application/json" \
  "https://crossly.net/api/v1/buyer/glance?orders=10&limit=5"
```

Use a buyer account with an order in transit, a delivered order from yesterday, a seller's counter-offer waiting,
an accepted offer not yet paid, a watched item whose price was lowered, a wishlist item whose price was lowered,
and two unread messages.

### Checklist for the simulator and the watch

Run it on one round and one square watch.

- [ ] First open with no token: the watch shows **Not connected** with the three steps.
- [ ] Paste a token in the settings page: the field empties, the page shows `crossly_pat_....` plus the last
      four characters, and the connection test reports that it works.
- [ ] The watch leaves Not connected by itself after the token is saved, or after **Check again**.
- [ ] Today shows the headline and four numbers. Compare every number with the curl output and with the Crossly
      Shop phone app (the Me tab's badges and the Orders widget). The watch can lag by two minutes.
- [ ] **Orders** opens the list, most pressing first. The line under each row shows the stage and arrival day.
- [ ] Tapping a row opens the order: status, arrival day, carrier, the carrier's latest line, order number. No
      address, no name, no tracking number. The back gesture returns to the list.
- [ ] **Offers** shows the price, the listed price, "Pay by" or "Answer by" in the watch's time zone.
- [ ] **Price drops** shows the price now, "Was", and "Watchlist" or the wishlist's name.
- [ ] Opening a list right after Today does not ask the phone again (no delay). **Refresh** does.
- [ ] A token with only `buyer:orders:read`: the other three numbers show `--`, a line says a permission is
      missing, the lists name the permission, and the settings page names the three missing scopes.
- [ ] A seller token (none of the four scopes): "This token isn't allowed to read that", and the settings page
      says the token holds none of the four permissions. The watch does not go to Not connected.
- [ ] Delete the token in Crossly, then tap Refresh: the watch returns to Not connected.
- [ ] Turn off the phone's Bluetooth: the watch keeps the saved answer and says "Not updated since" with the
      time it was read.
- [ ] Turn on airplane mode on the phone but keep Bluetooth on: "Can't reach Crossly".
- [ ] **Disconnect** in the settings page: the watch returns to Not connected and the saved answer is gone.
- [ ] Long titles do not overlap other text. Nothing is cut off at the round edges.
- [ ] A title that Crossly clipped ends in a single ellipsis character and it draws (see Known unknowns, 8).
- [ ] The crown or bezel scrolls each page.
- [ ] The app icon is a clean circle in the watch's app list.

## Known unknowns

Things written from documentation that a real run must confirm first:

1. **The route itself.** Not live on 2026-12-30. The contract says the shape is additive only, and the app
   ignores what it does not know, but no real answer has been read.
2. **`fetch` response shape in the Side Service.** The code accepts a numeric `status`, a body that is an object
   or a JSON string, and a standard `json()` method, and falls back to the error body when there is no
   status. If a phone reports HTTP errors by rejecting, the code reads a `status` from the error. If it rejects
   with no status at all, a 401 would look like "Can't reach Crossly" instead of returning to Not connected.
3. **Whether the Side Service is running while only the settings page is open.** If it is not, the connection
   test stays on "Checking" until the watch app is opened once. The page says so, and the test is picked up when
   the service starts.
4. **`Authorization` header pass-through** by the Zepp app's `fetch`, and whether it exposes the `Retry-After`
   response header. Without the header the wait comes from the 429 body, else one minute.
5. **Layout numbers.** Margins and font sizes follow the 480 px round and 390 px square design baselines but
   were never seen on a screen. A row's title on the Orders list is a button, cut to one line (about 20
   characters on a 480 px round screen); the full title is on the order's own screen.
6. **Text measuring.** Wrapped text height uses `getTextLayout`, with an estimate as the fallback.
7. **Message size and timing over Bluetooth.** The reply to the watch is about 1 KB for a typical account and
   under 8 KB at the most (a test enforces that). ZML splits a message into chunks; the watch waits up to 30 s.
   The same reply is what the watch stores, in one `LocalStorage` key. No size limit for a message or a stored
   value is published; the seller app sends and stores replies of the same order of size.
8. **Glyphs.** Crossly ends a clipped title with the single character U+2026, and separates parts of a line with
   a middle dot (U+00B7). Whether every Amazfit system font draws both was not seen. Carrier lines arrive in the
   carrier's own language and may use characters a watch font lacks.
9. **The watch's clock and zone.** Arrival days are compared with the watch's own date, and instants are shown
   with the watch's own `Date`. A watch whose time zone differs from the phone's shows the watch's.
10. **The exact menu names in the Zepp app** for reaching an app's settings page differ between app versions.

## Why API level 3.0

The same reasons as the seller app: the official screen adaptation scheme (`configVersion: "v3"`, one build
target, `st: "r"` and `st: "s"`, `px()` scaling) and ZML's standard entries start at API level 3.0, everything the
app calls exists there, and going lower would add three watches at the price of per-device targets. See
[crossly-zepp TESTING.md](https://github.com/crossly-dev/crossly-zepp/blob/main/TESTING.md#why-api-level-30).

## The watch's JavaScript level

The watch code is kept at ES2018. ZML's watch-side files are newer than that, so `scripts/prepare-zml.mjs` (run by
`npm install`, and checked before every CI and release build) writes lowered copies to `lib/vendor/`, and
`app.js` and the pages import those. `node scripts/check-device-syntax.mjs` parses every watch-side source with
an ES2018 parser and fails on anything newer, on an import it cannot follow, or on watch-side `.js` in the built
package (the package holds the watch code as bytecode, which cannot be parsed back).

## Demo build (sample data, for screenshots)

A demo build draws sample data instead of asking the phone: no token, no side service, no network. It exists so
the screens can be photographed in the Zepp OS Simulator. The data is in `lib/demo.on.js` (plain item names, no
customer data, no other company's product names).

```bash
node scripts/demo.mjs on      # then `zeus dev` with the simulator open
node scripts/demo.mjs off     # always, when done
node scripts/demo.mjs build   # on, zeus build, dist-demo/<name>-DEMO-not-for-the-store.zab, off
```

The switch is one file, `lib/demo.js`, and the repository holds it off: a unit test compares it with the shipping
text, the Release workflow refuses to build with it on, and `scripts/inspect-zab.mjs` searches every file of the
built package for the demo marker and fails when it finds it. CI also builds the demo package and requires the
marker there, so the search is known to work. Never upload a demo package to the store.
