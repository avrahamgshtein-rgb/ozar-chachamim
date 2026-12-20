/**
 * A sage's years in Hebrew (lib/utils.ts::formatYearRange). In a right-to-left line an en dash between two
 * numbers resolves to right-to-left, so a browser drew 1658–1718 as 1718–1658 (the Chacham Tzvi's card, 2026-12).
 * `dir="auto"` is no fix: it takes the first strong character, and an all-BCE range carries a Hebrew word, so it
 * resolves to RTL and flips the years again. The numbers are isolated with U+2066 … U+2069 inside the formatter and
 * the Hebrew word stays outside; isolates are plain characters, so this holds in JSX, SVG text, a Leaflet popup's
 * HTML string and a canvas alike. English and Russian (left-to-right lines) are unchanged.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { formatYear, formatYearRange, formatYearRangeFor, isolateYears, stripIsolates } from '../lib/utils'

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

test('isolateYears: the ranges a component builds itself get the same isolate, Hebrew only', () => {
  assert.equal(isolateYears('1200–1400'), `${LRI}1200–1400${PDI}`)
  assert.equal(isolateYears('1200–1400', 'he'), `${LRI}1200–1400${PDI}`)
  assert.equal(isolateYears('1200–1400', 'en'), '1200–1400')
  assert.equal(isolateYears('1200–1400', 'ru'), '1200–1400')
  assert.equal(stripIsolates(isolateYears('1200–1400')), '1200–1400')
})

// The two places that join two years with a dash of their own, which the first round left flipped:
// the Traditions axis (spanText) and the Timeline milestones (milestoneYears). The components are
// client-only, so the shapes they build are reproduced here rather than imported.
test('the Traditions axis span: the pair is isolated and "כ־" stays outside', () => {
  const span = (a: number, b: number | null) => {
    const end = b == null ? 'היום' : formatYear(b, 'he') + (a < 0 && b > 0 ? ' לספירה' : '')
    const range = `${formatYear(a, 'he')}–${end}`
    return `כ־${b == null ? range : isolateYears(range, 'he')}`
  }
  assert.equal(span(1200, 1400), `כ־${LRI}1200–1400${PDI}`)
  assert.equal(span(-300, 200), `כ־${LRI}300 לפנה״ס–200 לספירה${PDI}`)
  assert.equal(span(1700, null), 'כ־1700–היום', 'an open span ends in a word and has no pair to flip')
})

test('a Timeline milestone range: the circa mark rides inside the isolate', () => {
  const years = (y: number, end: number | null, circa: boolean) => {
    const a = `${circa ? '~' : ''}${formatYear(y, 'he')}`
    return end != null ? isolateYears(`${a}–${formatYear(end, 'he')}`, 'he') : a
  }
  assert.equal(years(1040, 1105, false), `${LRI}1040–1105${PDI}`)
  assert.equal(years(-1000, -900, true), `${LRI}~1000 לפנה״ס–900 לפנה״ס${PDI}`)
  assert.equal(years(1492, null, false), '1492', 'one year, no isolate')
})

// The shapes above are copies, so the source itself is checked: a later edit that drops the isolate
// from either call site brings the flipped years back, and only this assertion would see it.
test('both hand-built ranges still go through isolateYears', () => {
  for (const [file, fn] of [['components/viz/Traditions.tsx', 'spanText'], ['components/viz/Timeline.tsx', 'milestoneYears']] as const) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    const body = src.slice(src.indexOf(`function ${fn}(`)).split('\n}')[0]
    assert.ok(body.includes('isolateYears('), `${file}::${fn} joins two years with a dash and must isolate them`)
  }
})

console.log(`${n} passed`)
