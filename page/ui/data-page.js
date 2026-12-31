// The shared behavior of the pages that draw the glance (Today, Orders, Offers, Price drops):
// show the saved answer at once, ask the side service, then draw the new answer, the saved one with a note, an
// error with "Try again", or switch to Not connected. The decision itself is lib/view.js (tested); this file only
// wires it to the ZML page and the screen.
//
// All four pages ask for the same thing and share one saved answer, so they cannot disagree. A list opened while
// that answer is under two minutes old (as long as Crossly itself reuses one) draws from it and asks for nothing.

import { METHODS, REQUEST_TIMEOUT } from '../../lib/constants.js'
import { DEMO, demoReply } from '../../lib/demo.js'
import { later } from '../../lib/later.js'
import { fill, formatInstant } from '../../lib/format.js'
import { unpackGlance } from '../../lib/glance.js'
import { MODE, isFresh, resolveView, retryMinutes } from '../../lib/view.js'
import { COLORS, PAGES, cache, createScreen, nowSeconds, switchTo, t } from './zos.js'

/** The words of a failure: the message, and the permission a 403 named, when it named one. */
export function failureText(key, view) {
  let text = fill(t(key), { min: retryMinutes(view.retry) })
  if (view.need) text += ' ' + fill(t('error_need'), { scope: view.need })
  return text
}

/**
 * The grey lines under the data: why a saved answer is showing ("Can't reach your phone."), and when it was read
 * ("Not updated since 2:05 PM", or "Updated 2:05 PM" for a new one).
 */
export function drawNotes(screen, view) {
  const waiting = view.noteKey === 'stale_updating'
  if (view.noteKey) screen.note(failureText(view.noteKey, view), waiting ? COLORS.muted : COLORS.warn)
  if (waiting || typeof view.at !== 'number') return
  const time = formatInstant(view.at, nowSeconds(), t)
  if (time !== '') screen.note(fill(t(view.stale ? 'stale_since' : 'updated'), { time }))
}

/** What a list page shows for a section the token may not read. */
export function drawForbidden(screen, scope) {
  screen.body(t('section_forbidden'), COLORS.muted)
  screen.note(fill(t('error_need'), { scope }))
}

/**
 * @param {object} spec
 * @param {string} spec.titleKey
 * @param {boolean} [spec.reuse] draw from a saved answer under two minutes old without asking the phone
 * @param {(screen: object, model: object, view: object, page: object) => void} spec.draw draws the data rows
 * @returns {object} options for ZML's BasePage
 */
export function dataPage(spec) {
  return {
    state: {
      alive: false,
      busy: false,
      screen: null,
    },

    onInit() {
      this.state.alive = true
      this.state.busy = false
    },

    build() {
      this.state.screen = createScreen()
      this.load(false)
    },

    onDestroy() {
      this.state.alive = false
    },

    /** The side service says the token changed (connected, replaced or removed): ask again. */
    onCall(data) {
      if (data && data.method === METHODS.changed) this.load(true)
    },

    /** `force` asks the phone even when the saved answer is still young (Refresh, Try again, a token change). */
    load(force) {
      if (this.state.busy || !this.state.alive) return
      const store = cache()
      const cached = store.load()
      if (spec.reuse && force !== true && isFresh(cached, nowSeconds())) {
        this.show({ mode: MODE.data, data: cached, stale: false, at: cached.at, noteKey: null })
        return
      }
      this.state.busy = true
      this.show(resolveView({ reply: null, failed: false, cached }))

      let request
      try {
        // A demo build (scripts/demo.mjs) answers with sample data here and never asks the phone. The answer
        // comes on a later task, as a real one does: a redraw in the moment the page is built shows nothing.
        request = DEMO
          ? later(demoReply(METHODS.glance, nowSeconds()))
          : this.request({ method: METHODS.glance }, { timeout: REQUEST_TIMEOUT })
      } catch (e) {
        request = Promise.reject(e)
      }
      request.then(
        (reply) => this.finish(reply, false, cached),
        () => this.finish(null, true, cached),
      )
    },

    finish(reply, failed, cached) {
      this.state.busy = false
      if (!this.state.alive) return
      const store = cache()
      const view = resolveView({ reply, failed, cached })
      if (view.forget) store.clear()
      if (view.save) store.save(reply)
      if (view.mode === MODE.connect) {
        switchTo(PAGES.connect)
        return
      }
      this.show(view)
    },

    show(view) {
      const screen = this.state.screen
      if (!screen) return
      screen.clear()
      screen.title(t(spec.titleKey))

      if (view.mode === MODE.loading) {
        screen.body(t('loading'), COLORS.muted)
      } else if (view.mode === MODE.error) {
        screen.body(failureText(view.messageKey, view))
        screen.button(t('action_retry'), () => this.load(true))
      } else {
        spec.draw(screen, unpackGlance(view.data), view, this)
      }
      screen.end()
    },
  }
}
