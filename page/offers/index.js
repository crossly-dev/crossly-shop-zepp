// Offers: the offers where the next move is the buyer's, the one that runs out soonest first. Read-only: the watch
// cannot answer or pay, it says where to.

import { BasePage } from '../../lib/vendor/zml-page.js'

import { offerDeadline, offerName, offerPrice, offerState, showingLine } from '../../lib/format.js'
import { offersWaiting } from '../../lib/glance.js'
import { dataPage, drawForbidden, drawNotes } from '../ui/data-page.js'
import { COLORS, nowSeconds, t } from '../ui/zos.js'

Page(
  BasePage(
    dataPage({
      titleKey: 'offers_title',
      reuse: true,
      draw(screen, model, view, page) {
        if (model.offers === null) {
          drawForbidden(screen, 'buyer:offers:read')
        } else {
          const offers = model.offers.items
          const total = offersWaiting(model.offers)
          if (offers.length === 0 && !(total > 0)) screen.body(t('offers_empty'), COLORS.muted)
          const now = nowSeconds()
          for (let i = 0; i < offers.length; i++) {
            const offer = offers[i]
            screen.row(offerName(offer, t))
            const price = offerPrice(offer, t)
            if (price !== '') screen.line(price, COLORS.accent)
            screen.line(offerState(offer, t))
            const deadline = offerDeadline(offer, now, t)
            if (deadline !== '') screen.line(deadline)
            screen.space()
          }
          const more = showingLine(offers.length, total, t)
          if (more !== '') screen.note(more)
          if (offers.length > 0 || total > 0) screen.note(t('offers_where'))
        }
        drawNotes(screen, view)
        screen.space()
        screen.button(t('action_refresh'), () => page.load(true))
      },
    }),
  ),
)
