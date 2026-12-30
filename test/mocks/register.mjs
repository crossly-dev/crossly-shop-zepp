// Loaded with `node --import` before the tests. Installs a resolve hook that points the Zepp OS modules
// (`@zos/*`, ZML, the settings page's `i18n`) at the small fakes in this folder, so the real page, side service
// and settings entry files can be imported and driven under plain Node.
//
// It also pins the time zone, so the tests of days and times mean the same on every machine. The zone is not UTC
// on purpose: an instant of the answer is UTC and the watch shows it in its own zone, and only a zone with an
// offset proves that conversion.

import { register } from 'node:module'

process.env.TZ = 'America/Chicago'

register('./loader.mjs', import.meta.url)
