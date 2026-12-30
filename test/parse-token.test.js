import assert from 'node:assert/strict'
import { test } from 'node:test'

import { COUNT_CEILING, arr, bool, cents, count, epochSeconds, int, isObject, num, obj, parseBody, str } from '../lib/parse.js'
import { looksLikeToken, maskToken, normalizeToken, redact } from '../lib/token.js'
import { TOKEN } from './helpers.js'

test('isObject accepts plain objects only', () => {
  assert.equal(isObject({}), true)
  assert.equal(isObject([]), false)
  assert.equal(isObject(null), false)
  assert.equal(isObject('x'), false)
  assert.equal(isObject(undefined), false)
})

test('str trims, turns numbers into text and refuses the rest', () => {
  assert.equal(str({ a: '  hi ' }, 'a'), 'hi')
  assert.equal(str({ a: 7 }, 'a'), '7')
  assert.equal(str({ a: '' }, 'a'), null)
  assert.equal(str({ a: '   ' }, 'a'), null)
  assert.equal(str({ a: null }, 'a'), null)
  assert.equal(str({ a: {} }, 'a'), null)
  assert.equal(str({}, 'a'), null)
  assert.equal(str(null, 'a'), null)
  assert.equal(str({ a: NaN }, 'a'), null)
})

test('num and int read numbers and numeric strings', () => {
  assert.equal(num({ a: 1.5 }, 'a'), 1.5)
  assert.equal(num({ a: '2.5' }, 'a'), 2.5)
  assert.equal(num({ a: 'x' }, 'a'), null)
  assert.equal(num({ a: Infinity }, 'a'), null)
  assert.equal(num({ a: NaN }, 'a'), null)
  assert.equal(num(null, 'a'), null)
  assert.equal(int({ a: 3.9 }, 'a'), 3)
  assert.equal(int({ a: null }, 'a'), null)
})

test('bool, obj and arr refuse other types', () => {
  assert.equal(bool({ a: true }, 'a'), true)
  assert.equal(bool({ a: 'true' }, 'a'), null)
  assert.deepEqual(obj({ a: { b: 1 } }, 'a'), { b: 1 })
  assert.equal(obj({ a: [] }, 'a'), null)
  assert.equal(obj({ a: 'x' }, 'a'), null)
  assert.deepEqual(arr({ a: [1] }, 'a'), [1])
  assert.deepEqual(arr({ a: 'x' }, 'a'), [])
  assert.deepEqual(arr(null, 'a'), [])
})

test('count: a whole number from zero up, held at a ceiling, never NaN', () => {
  assert.equal(count({ n: 4 }, 'n'), 4)
  assert.equal(count({ n: 0 }, 'n'), 0)
  assert.equal(count({ n: 2.9 }, 'n'), 2)
  assert.equal(count({ n: -3 }, 'n'), 0)
  assert.equal(count({ n: 1e15 }, 'n'), COUNT_CEILING)
  assert.equal(count({ n: NaN }, 'n'), null)
  assert.equal(count({ n: Infinity }, 'n'), null)
  assert.equal(count({ n: -Infinity }, 'n'), null)
  assert.equal(count({ n: '4' }, 'n'), null)
  assert.equal(count({ n: null }, 'n'), null)
  assert.equal(count({}, 'n'), null)
  assert.equal(count(null, 'n'), null)
  assert.equal(count('text', 'n'), null)
})

test('cents: whole minor units of zero or more, nothing rounded into money', () => {
  assert.equal(cents({ a: 5200 }, 'a'), 5200)
  assert.equal(cents({ a: 0 }, 'a'), 0)
  assert.equal(cents({ a: 52.5 }, 'a'), null)
  assert.equal(cents({ a: -1 }, 'a'), null)
  assert.equal(cents({ a: '5200' }, 'a'), null)
  assert.equal(cents({ a: NaN }, 'a'), null)
  assert.equal(cents({ a: Infinity }, 'a'), null)
  assert.equal(cents({ a: 1e300 }, 'a'), null)
  assert.equal(cents({ a: null }, 'a'), null)
  assert.equal(cents(undefined, 'a'), null)
})

test('parseBody takes an object or a JSON string', () => {
  assert.deepEqual(parseBody({ a: 1 }), { a: 1 })
  assert.deepEqual(parseBody('{"a":1}'), { a: 1 })
  assert.deepEqual(parseBody(' [1] '), [1])
  assert.equal(parseBody('<html>'), null)
  assert.equal(parseBody(''), null)
  assert.equal(parseBody('7'), null)
  assert.equal(parseBody(null), null)
  assert.equal(parseBody(7), null)
})

test('epochSeconds reads ISO 8601 in UTC', () => {
  assert.equal(epochSeconds('2026-12-31T03:15:00.000Z'), Date.UTC(2026, 11, 31, 3, 15, 0) / 1000)
  assert.equal(epochSeconds('not a date'), null)
  assert.equal(epochSeconds(''), null)
  assert.equal(epochSeconds(null), null)
})

test('normalizeToken cleans what a phone keyboard adds', () => {
  assert.equal(normalizeToken('  ' + TOKEN + '\n'), TOKEN)
  assert.equal(normalizeToken('"' + TOKEN + '"'), TOKEN)
  assert.equal(normalizeToken('Bearer ' + TOKEN), TOKEN)
  assert.equal(normalizeToken(TOKEN.slice(0, 20) + ' ' + TOKEN.slice(20)), TOKEN)
  assert.equal(normalizeToken(null), '')
  assert.equal(normalizeToken(42), '')
})

test('looksLikeToken checks the shape only', () => {
  assert.equal(looksLikeToken(TOKEN), true)
  assert.equal(looksLikeToken('crossly_pat_'), false)
  assert.equal(looksLikeToken('crossly_oat_abcdefgh12345678'), false)
  assert.equal(looksLikeToken('eyJhbGciOiJSUzI1NiJ9.e30.sig'), false)
  assert.equal(looksLikeToken('crossly_pat_has space here'), false)
  assert.equal(looksLikeToken('crossly_pat_' + 'a'.repeat(600)), false)
  assert.equal(looksLikeToken(''), false)
  assert.equal(looksLikeToken(null), false)
})

test('maskToken shows the last four characters only', () => {
  assert.equal(maskToken(TOKEN), 'crossly_pat_....abcd')
  assert.equal(maskToken(''), '')
  assert.equal(maskToken(null), '')
  assert.equal(maskToken(TOKEN).includes(TOKEN.slice(12, 30)), false)
})

test('redact removes the token from any text', () => {
  assert.equal(redact('GET x Authorization: Bearer ' + TOKEN, TOKEN), 'GET x Authorization: Bearer [token]')
  assert.equal(redact(TOKEN + TOKEN, TOKEN), '[token][token]')
  assert.equal(redact('nothing here', TOKEN), 'nothing here')
  assert.equal(redact('abc', ''), 'abc')
})
