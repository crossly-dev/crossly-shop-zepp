// Orders: the orders on the way, most pressing first, as Crossly ordered them. Each row opens its detail screen.
// Read-only.

import { BasePage } from '../../lib/vendor/zml-page.js'

import { ellipsize, orderLine, orderName, showingLine } from '../../lib/format.js'
import { dataPage, drawForbidden, drawNotes } from '../ui/data-page.js'
import { COLORS, PAGES, goTo, nowSeconds, t } from '../ui/zos.js'

Page(
  BasePage(
    dataPage({
      titleKey: 'orders_title',
      reuse: true,
      draw(screen, model, view, page) {
        if (model.orders === null) {
          drawForbidden(screen, 'buyer:orders:read')
        } else {
          const orders = model.orders.items
          const total = model.orders.count
          if (orders.length === 0 && !(total > 0)) screen.body(t('orders_empty'), COLORS.muted)
          const now = nowSeconds()
          for (let i = 0; i < orders.length; i++) {
            const order = orders[i]
            screen.button(
              ellipsize(orderName(order, t), screen.metrics.buttonChars),
              () => goTo(PAGES.order, order.id),
              true,
            )
            screen.note(orderLine(order, now, t))
          }
          const more = showingLine(orders.length, total, t)
          if (more !== '') screen.note(more)
        }
        drawNotes(screen, view)
        screen.space()
        screen.button(t('action_refresh'), () => page.load(true))
      },
    }),
  ),
)
