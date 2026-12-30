# Zepp App Store: listing copy and submission checklist

Nothing has been submitted. No Zepp developer account exists for Crossly yet. This file is what the account
owner needs to publish the app.

Official guide: <https://docs.zepp.com/docs/distribute/>. Console: <https://console.zepp.com/>.

This is the buyer app, **Crossly Shop**. It is a separate store entry from the seller app, Crossly
([crossly-dev/crossly-zepp](https://github.com/crossly-dev/crossly-zepp)): its own app in the console, its own
appId, its own package.

## What has to be true first

1. **The route the app reads is live.** `GET https://crossly.net/api/v1/buyer/glance` answered 404 on 2026-12-30.
   Until it is deployed the app can only show "Crossly couldn't load this right now", and a reviewer would see
   exactly that. Do not submit before a real token returns a real answer (TESTING.md, "one call by hand").
2. **The app ran on a real watch** (TESTING.md, step 4), on one round and one square watch.

## What the account owner has to do

1. **Register as a Zepp developer** at <https://console.zepp.com/> with a Zepp account that belongs to Crossly
   (not a personal one: the store shows the account's nickname as the developer). Set the nickname to
   **Crossly** under Account Center, Account Information, Nickname. The same account as for the seller app.
2. **Create the app** in the console: Create App, name **Crossly Shop**, Submit. The console assigns an
   **appId**.
3. **Put that appId into `app.json`** (`app.appId`), replacing the placeholder `1099878`. The package is rejected
   if its appId differs from the one in the console. `test/project.test.js` pins the placeholder: change the
   number there in the same commit. Commit, tag a release (`v0.1.0` or newer) and take the `.zab` from the
   GitHub release.
4. **Take the screenshots** (see Assets) from the watch through the Zepp app's developer mode, or from the
   simulator's screenshot button.
5. **Publish the privacy policy text** (below) and paste it into the form.
6. **Fill in the release form** with the copy below, upload the `.zab`, and submit for review. Review usually
   takes 1 to 5 working days. If it is rejected, the console shows the reason and lets you edit and resubmit.

Later versions: raise `app.version.code` (must grow with every upload) and `app.version.name` in `app.json`, the
version in `package.json` and `lib/constants.js`, add a CHANGELOG entry, tag, then use **Version Upgrade** in the
console.

## Release form, field by field

| Field | Value |
| --- | --- |
| AppId | Assigned by the console. Must equal `app.appId` in the package. |
| Country and region | The regions where Crossly Shop sells: start with the United States. The docs give no fixed list: the form shows the choices. |
| App classification | Shopping if the form offers it, else Tools or Lifestyle (the docs show the list only as an image). |
| Developer | The account nickname: Crossly |
| Application package | `crossly-shop-zepp-v<version>.zab` from the GitHub release |
| Support devices | Filled in by the console from the package. Check that both round and square watches appear. |
| Version | Filled in from the package |
| Language | English |
| Calling permissions | Device information (`data:os.device.info`), Local storage (`device:os.local_storage`) |
| Does the package include an SDK | No third party SDK. If the form asks about libraries: ZML (`@zeppos/zml`), Zepp's own open source messaging helper. |
| Paid | Free. No in-app purchases. Nothing can be bought from the watch. |

## Listing copy (English)

**App name**

Crossly Shop

**App profile (short description)**

Your orders on the way, offers waiting on you and price drops, on your wrist.

**App details (long description)**

Crossly Shop for Amazfit shows what a shopper checks all day, without taking out the phone.

Today: the one thing that matters most right now, then how many orders are on the way, how many offers are
waiting on you, how many saved items dropped in price, and how many messages are unread.

Orders: where each parcel is, most pressing first, with the day it should arrive. Tap an order for its carrier,
the carrier's latest update and the order number.

Offers: the offers a seller is waiting on you for, with the price, what the item was listed at, and the time you
have left to answer or to pay.

Price drops: items on your watchlist and wishlists that cost less now than when you saved them, with the old
price and the new one.

The app only reads. It cannot buy, pay or answer anything: that stays in Crossly Shop on your phone. It never
shows an address, a name or a tracking number. If your phone is out of reach, the watch keeps the last answer and
tells you since when.

To connect, sign in at crossly.net, open Settings, API & developers, Personal Access Tokens, and create a token
with the four read permissions the app's settings page lists. Then open this app's settings in the Zepp app and
paste it. You need a Crossly account. Create one for free at crossly.net.

Crossly Shop brings listings from independent resellers into one place: secondhand fashion, sneakers,
collectibles and more.

**Keywords (if the form has a field)**

secondhand, thrift, resale, shopping, orders, delivery, tracking, offers, price drops, wishlist

**What is new (version 0.1.0)**

First release.

**Support contact**

support@crossly.net and https://crossly.net/shop

## Privacy statement (paste into the form)

Crossly Shop for Amazfit shows data from your own Crossly account on your watch.

What the app uses: a Crossly Personal Access Token that you create and paste into the app's settings page in the
Zepp app. With it, the app reads one thing from the Crossly API, the buyer glance: your orders on the way (item
title, where the parcel is, carrier name, arrival day, the carrier's latest update, order number, shipped and
delivered times), the offers waiting on you (item title, price, listed price, number of items, deadline), the
price drops on items you saved (item title, old and new price, the name of the wishlist), and the number of
unread messages. It does not read addresses, names, phone numbers, payment details, tracking numbers or the text
of any message.

Where it is stored: the token is stored in the Zepp app's settings storage on your phone. It is never sent to
the watch. The watch stores the last answer it showed, so it can display it when the phone is out of reach.
Removing the token, or a token that Crossly rejects, deletes that copy. Uninstalling the app deletes everything
it stored.

Where it is sent: the token is sent only to crossly.net, over HTTPS, to request your data. The data is sent from
your phone to your watch over Bluetooth. Nothing is sent to anyone else. The app contains no analytics, no
advertising and no third party SDK, and it does not collect health, location, contact or sensor data.

The app only reads data. It cannot buy, pay, answer an offer, or create, change or delete anything in your
Crossly account.

To stop the app's access at any time, tap Disconnect in the app's settings page, or delete the token in Crossly
under Settings, API & developers, Personal Access Tokens.

Your Crossly account data is handled under the Crossly privacy policy at https://crossly.net/privacy. Account and
data deletion: https://privacy.crossly.net/.

## Review note

```
This app needs a Crossly account. For review, open the app's settings in the Zepp app and paste the read-only
demo token given below. The watch then shows the orders, offers, price drops and unread message count of a demo
shopper. The app only reads data.
```

The demo token must be a Personal Access Token of a demo buyer account, with the scopes `buyer:orders:read`,
`buyer:offers:read`, `buyer:wishlist:read` and `buyer:profile:read` and nothing else. It is created by the owner
at submission time and deleted after approval. It is never written in this repository.

## Assets

| Asset | Size and format | Status |
| --- | --- | --- |
| App icon for the store | 240 x 240 px PNG. A circle on a transparent background, no margin around it. | Done: `store/icon-240.png` |
| App icon inside the package, round screens | 248 x 248 px PNG. A 240 px circle with a 4 px transparent safe zone on every side. | Done: `assets/common.r/icon.png` |
| App icon inside the package, square screens | Same, 248 x 248 px PNG | Done: `assets/common.s/icon.png` |
| App introduction screenshots, round | 360 x 360 px PNG, transparent background, the round screenshot placed in the middle with no margin. At least 3 recommended. | **To do** on a watch or the simulator |
| App introduction screenshots, square | 360 x 360 px PNG, transparent background, the screenshot centered with equal margins left and right and none at the top or bottom. At least 3 recommended. | **To do** |
| Application package | `.zab` from `zeus build` | Done by CI and by the release workflow. Needs the real appId. |
| Privacy statement | Text | Done above |

Suggested screenshots: Today with real looking numbers, the Orders list, one order's details, Offers, Price
drops. Use a demo account.

Icon rules the generated icons follow (<https://docs.zepp.com/docs/guides/faq/icon-faq/>): a perfect circle, no
transparent area inside the circle, no black or near black background plate, the main graphic inside the plate.
The Crossly Shop mark (`brand/crossly-shop-icon-1024.png`, the app icon of Crossly Shop: a white stroke and a
green stroke crossing on a near black square) is placed whole on a white circle by `scripts/make-icons.mjs`,
because Zepp does not accept a near black plate. Nothing is redrawn. If the brand team wants another plate color,
change `PLATE` in that script and run `npm run icons`.

## Before submitting

- [ ] The route is live and the "one call by hand" in TESTING.md returns the demo account's glance.
- [ ] The checklist in TESTING.md passed on a round and a square watch.
- [ ] `app.json` has the console's appId and `debug` is `false`.
- [ ] `app.version.code` is higher than any version uploaded before.
- [ ] The `.zab` comes from the release workflow of the tagged commit, and CI is green on it.
- [ ] Three or more screenshots per screen shape, 360 x 360 px PNG.
- [ ] The privacy statement above is pasted, and https://crossly.net/privacy is live.
- [ ] The support contact is one the team monitors.
- [ ] The description names no other company's marketplace.

## Not known from the public docs

- Whether registration asks for identity or company verification for a free app. The docs only state that paid
  apps need a certified corporate developer in Mainland China (<https://docs.zepp.com/docs/guides/faq/paid-app/>).
  This app is free.
- The exact category names and the country list: the docs show them only as screenshots of the form.
- Review criteria beyond the icon and screenshot rules. A reviewer may ask why a shopping app needs a pasted
  token: the answer is that the watch has no browser, and the token is read-only.
- Any package size limit.
- Memory limits per device are not published in the docs read for this project. The app keeps one answer of at
  most 10 orders, 5 offers and 5 price drops, and draws plain text and buttons only.
