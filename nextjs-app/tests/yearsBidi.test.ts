/**
 * A sage's years in Hebrew (lib/utils.ts::formatYearRange). In a right-to-left line an en dash between two
 * numbers resolves to right-to-left, so a browser drew 1658–1718 as 1718–1658 (the Chacham Tzvi's card, 2026-12).
 * `dir="auto"` is no fix: it takes the first strong character, and an all-BCE range carries a Hebrew word, so it
 * resolves to RTL and flips the years again. The numbers are isolated with U+2066 … U+2069 inside the formatter and
 * the Hebrew word stays outside; isolates are plain characters, so this holds in JSX, SVG text, a Leaflet popup's
 * HTML string and a canvas alike. English and Russian (left-to-right lines) are unchanged.
 */
import assert from 'node:assert/strict'
import { formatYearRange, formatYearRangeFor, stripIsolates } from '../lib/utils'

const LRI = '⁦'
const PDI = '⁩'
let n = 0
function test(name: string, fn: () => void) { fn(); n++; console.log('ok', name) }

test('Hebrew, CE range: the numbers are one left-to-right isolate', () => {
  assert.equal(formatYearRange(1658, 1718, 'exact'), `${LRI}1658–1718${PDI}`)
  assert.equal(formatYearRangeFor('he', 1658, 1718), `${LRI}1658–1718${PDI}`)
})

test('Hebrew, all-BCE range: the Hebrew word stays outside the isolate', () => {
  assert.equal(formatYearRange(-1391, -1271, 'exact'), `${LRI}1391–1271${PDI} לפנה״ס`)
})

test('Hebrew, one-sided years and centuries have no pair of numbers and need no isolate', () => {
  assert.equal(formatYearRange(1658), 'נ. 1658')
  assert.equal(formatYearRange(undefined, 1718), 'נפ. 1718')
  assert.equal(formatYearRange(-586), 'נ. 586 לפנה״ס')
  assert.equal(formatYearRange(1100, 1200, 'century'), 'המאה ה־12')
  assert.equal(formatYearRange(-1300, -1200, 'century'), 'המאה ה־13 לפנה״ס')
  assert.equal(formatYearRange(), '')
})

test('Hebrew, a range that crosses the eras is still one isolate', () => {
  assert.equal(formatYearRange(-50, 30, 'exact'), `${LRI}50 לפנה״ס–30${PDI}`)
})

test('English and Russian are unchanged: no isolates', () => {
  assert.equal(formatYearRangeFor('en', 1658, 1718), '1658–1718')
  assert.equal(formatYearRangeFor('ru', 1658, 1718), '1658–1718')
  assert.equal(formatYearRangeFor('en', -1391, -1271), '1391–1271 BCE')
  assert.equal(formatYearRangeFor('ru', -1391, -1271), '1391–1271 до н. э.')
  assert.equal(formatYearRangeFor('en', 1100, 1200, 'century'), '12th century')
  assert.equal(formatYearRangeFor('ru', 1100, 1200, 'century'), 'XII век')
  assert.equal(formatYearRangeFor('en', 1658), 'b. 1658')
  assert.equal(formatYearRangeFor('ru', undefined, 1718), 'ум. 1718')
})

test('stripIsolates removes only the isolates', () => {
  assert.equal(stripIsolates(formatYearRange(-1391, -1271, 'exact')), '1391–1271 לפנה״ס')
  assert.equal(stripIsolates('abc'), 'abc')
})

console.log(`${n} passed`)
