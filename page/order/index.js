// Order detail: where one parcel is, read from the answer the watch already holds. No network call.
// It shows a stage, an arrival day, a carrier name, the carrier's latest line, two times and the order number.
// The answer carries no address, no name and no tracking number, so none can appear here.

import { BasePage } from '../../lib/vendor/zml-page.js'

import { orderFacts, orderName } from '../../lib/format.js'
import { unpackGlance } from '../../lib/glance.js'
import { COLORS, cache, createScreen, nowSeconds, t } from '../ui/zos.js'

Page(
  BasePage({
    state: {
      orderId: '',
    },

    onInit(params) {
      this.state.orderId = typeof params === 'string' ? params : ''
    },

    build() {
      const screen = createScreen()
      const model = unpackGlance(cache().load())
      const orders = model.orders ? model.orders.items : []
      let order = null
      for (let i = 0; i < orders.length; i++) {
        if (orders[i].id === this.state.orderId) order = orders[i]
      }

      if (order === null) {
        screen.title(t('order_title'))
        screen.body(t('detail_missing'), COLORS.muted)
        screen.end()
        return
      }

      screen.title(orderName(order, t))
      const facts = orderFacts(order, nowSeconds(), t)
      for (let i = 0; i < facts.length; i++) {
        screen.label(facts[i].label)
        screen.fact(facts[i].value)
      }
      screen.end()
    },
  }),
)
