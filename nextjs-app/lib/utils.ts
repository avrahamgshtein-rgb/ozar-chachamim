import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Locale } from './types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * The century a century-precision window starts in. CE and BCE count in
 * opposite directions: the window 1100..1200 is the 12th century, but
 * -1300..-1200 is the 13th century BCE, not the 14th.
 */
function centuryOf(birth: number): number {
  return birth < 0 ? Math.ceil(-birth / 100) : Math.floor(birth / 100) + 1
}

export const LRI = '⁦'
export const PDI = '⁩'

/** The text without bidi isolates, for what is not a browser's layout: meta tags, canvas, Satori. */
export function stripIsolates(text: string): string {
  return text.replace(/[⁦-⁩]/g, '')
}

/**
 * The same isolate for a year range a component builds itself, rather than through
 * `formatYearRange` (the Traditions axis and the Timeline milestones each join two years with a
 * dash of their own). Hebrew only: in a left-to-right line there is nothing to flip. Pass only the
 * two numbers and the dash — a Hebrew word that belongs to the whole span stays outside, as
 * `formatYearRange` keeps "לפנה״ס" outside.
 */
export function isolateYears(range: string, locale: Locale = 'he'): string {
  return locale === 'he' ? `${LRI}${range}${PDI}` : range
}

/**
 * Hebrew life-span label.
 *
 * `precision: 'century'` means the year pair is a 100-year window rather than
 * a lifespan, so it renders as "המאה ה־12" — printing "1100–1200" there would
 * assert dates the source never gave.
 */
export function formatYearRange(
  birth?: number,
  death?: number,
  precision?: 'exact' | 'century',
): string {
  if (birth == null && death == null) return ''

  const bce = (y: number) => `${Math.abs(y)} לפנה״ס`
  const one = (y: number) => (y < 0 ? bce(y) : `${y}`)

  if (precision === 'century' && birth != null) {
    const n = centuryOf(birth)
    return birth < 0 ? `המאה ה־${n} לפנה״ס` : `המאה ה־${n}`
  }

  if (birth != null && death != null) {
    // One "לפנה״ס" at the end when the whole span is BCE, rather than on each year.
    // The numbers are isolated (LRI … PDI) so a browser draws them birth first: in a right-to-left
    // line an en dash between two numbers resolves to RTL and would flip them (1718–1658). The
    // Hebrew word stays outside the isolate. `dir="auto"` is no fix: with a Hebrew word in the
    // string it resolves to RTL and flips the years again.
    if (birth < 0 && death < 0) return `${LRI}${Math.abs(birth)}–${Math.abs(death)}${PDI} לפנה״ס`
    return `${LRI}${one(birth)}–${one(death)}${PDI}`
  }
  if (birth != null) return `נ. ${one(birth)}`
  if (death != null) return `נפ. ${one(death)}`
  return ''
}

/** One year in the reader's locale: "586 לפנה״ס" / "586 BCE" / "586 до н. э.". */
export function formatYear(year: number, locale: Locale = 'he'): string {
  if (year >= 0) return `${year}`
  const n = Math.abs(year)
  return locale === 'en' ? `${n} BCE` : locale === 'ru' ? `${n} до н. э.` : `${n} לפנה״ס`
}

/**
 * `formatYearRange` for any locale. Hebrew delegates to it unchanged; English
 * and Russian follow the same rules (a century window reads as a century, one
 * BCE suffix for an all-BCE span), including its century arithmetic, so a sage
 * never shows a different century depending on the interface language.
 */
export function formatYearRangeFor(
  locale: Locale,
  birth?: number,
  death?: number,
  precision?: 'exact' | 'century',
): string {
  if (locale === 'he') return formatYearRange(birth, death, precision)
  if (birth == null && death == null) return ''

  const en = locale === 'en'
  const bceSuffix = en ? ' BCE' : ' до н. э.'
  const one = (y: number) => formatYear(y, locale)

  if (precision === 'century' && birth != null) {
    const n = centuryOf(birth)
    const name = en ? `${ordinal(n)} century` : `${roman(n)} век`
    return birth < 0 ? name + bceSuffix : name
  }

  if (birth != null && death != null) {
    if (birth < 0 && death < 0) return `${Math.abs(birth)}–${Math.abs(death)}${bceSuffix}`
    return `${one(birth)}–${one(death)}`
  }
  if (birth != null) return `${en ? 'b.' : 'род.'} ${one(birth)}`
  return `${en ? 'd.' : 'ум.'} ${one(death!)}`
}

function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

function roman(n: number): string {
  const parts: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let out = ''
  for (const [v, s] of parts) while (n >= v) { out += s; n -= v }
  return out
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .trim()
}
