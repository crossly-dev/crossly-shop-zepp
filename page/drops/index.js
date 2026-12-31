// Price drops: saved items that cost less now than when they were saved, biggest saving first. Each row carries
// its own currency. Read-only.

import { BasePage } from '../../lib/vendor/zml-page.js'

import { dropName, dropPlace, dropPrice, showingLine } from '../../lib/format.js'
import { dataPage, drawForbidden, drawNotes } from '../ui/data-page.js'
import { COLORS, t } from '../ui/zos.js'

Page(
  BasePage(
    dataPage({
      titleKey: 'drops_title',
      reuse: true,
      draw(screen, model, view, page) {
        if (model.drops === null) {
          drawForbidden(screen, 'buyer:wishlist:read')
        } else {
          const drops = model.drops.items
          const total = model.drops.count
          if (drops.length === 0 && !(total > 0)) screen.body(t('drops_empty'), COLORS.muted)
          for (let i = 0; i < drops.length; i++) {
            const drop = drops[i]
            screen.row(dropName(drop, t))
            const price = dropPrice(drop, t)
            if (price !== '') screen.line(price, COLORS.accent)
            screen.line(dropPlace(drop, t))
            screen.space()
          }
          const more = showingLine(drops.length, total, t)
          if (more !== '') screen.note(more)
        }
        drawNotes(screen, view)
        screen.space()
        screen.button(t('action_refresh'), () => page.load(true))
      },
    }),
  ),
)
