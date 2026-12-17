import type { Sage } from './types'

/**
 * Not every row of the roster is a person.
 *
 * The spreadsheet's `סוג הפרק` column marks an entry as a book, a topic, a
 * historical event or a family of people, and twelve of the roster's entries
 * carry one of those values. The site already refuses to speak of them as
 * people where it writes sentences about them: `rebuild_data_from_csv.py` drops
 * a teacher link with such an end (rule 0), and `scripts/build_description_links.py`
 * gives them no possessive and claims neither teachers nor students.
 *
 * This is that same list, for the app's own code. It is kept here, in one pure
 * module, because the two Python scripts and `tests/descriptionLinks.test.ts`
 * each carried their own copy and a fourth copy in a component would be a
 * fourth thing to forget.
 */
export const NOT_A_PERSON_TYPES: ReadonlySet<string> = new Set([
  'נושא/מושג', 'נושא', 'ספר', 'חיבור', 'אירוע היסטורי', 'דמויות',
])

/**
 * Two books typed `טקסט יסוד`, the same value Ben Sira and Rav Sherira Gaon
 * carry, so the type alone does not tell them apart: they are named, exactly as
 * `scripts/build_catalog_links.py` and `scripts/build_description_links.py`
 * name them. Matched on the canonical Hebrew label, since the English and
 * Russian overlay replaces `label`.
 */
export const BOOK_LABELS: ReadonlySet<string> = new Set(['מחזור ויטרי', 'מדרש רבה'])

/**
 * Whether this entry is a person — someone a sentence may call "he" or "she",
 * who may stand in a street and be spoken to, who may have teachers.
 *
 * `label_he` is preferred when the overlay has replaced `label` with an English
 * or Russian name, so the two named books are caught in every language.
 */
export function isPerson(sage: Pick<Sage, 'label' | 'chapter_type'> & { label_he?: string }): boolean {
  if (NOT_A_PERSON_TYPES.has(sage.chapter_type ?? '')) return false
  return !BOOK_LABELS.has(sage.label_he ?? sage.label ?? '')
}
