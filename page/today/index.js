// Today: the one line that matters most, then orders on the way, offers waiting on you, price drops and unread
// messages. Read-only.

import { BasePage } from '../../lib/vendor/zml-page.js'

import { formatCount, headlineText } from '../../lib/format.js'
import { missingSections, offersWaiting } from '../../lib/glance.js'
import { dataPage, drawNotes } from '../ui/data-page.js'
import { COLORS, PAGES, goTo, t } from '../ui/zos.js'

Page(
  BasePage(
    dataPage({
      titleKey: 'home_title',
      draw(screen, model, view, page) {
        const headline = headlineText(model.headline, t)
        if (headline !== '') screen.body(headline, COLORS.accent)
        screen.label(t('home_orders_label'))
        screen.value(formatCount(model.orders ? model.orders.count : null))
        screen.label(t('home_offers_label'))
        screen.value(formatCount(offersWaiting(model.offers)))
        screen.label(t('home_price_drops_label'))
        screen.value(formatCount(model.drops ? model.drops.count : null))
        screen.label(t('home_unread_label'))
        screen.value(formatCount(model.unread))
        if (missingSections(model).length > 0) screen.note(t('partial_scope'))
        drawNotes(screen, view)
        screen.space()
        screen.button(t('orders_title'), () => goTo(PAGES.orders))
        screen.button(t('offers_title'), () => goTo(PAGES.offers))
        screen.button(t('drops_title'), () => goTo(PAGES.drops))
        screen.button(t('action_refresh'), () => page.load(true), true)
      },
    }),
  ),
)
