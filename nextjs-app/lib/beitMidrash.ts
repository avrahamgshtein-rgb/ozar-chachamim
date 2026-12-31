// "בית המדרש": a study page for a sage, two sugyot each (app/[locale]/beit-midrash). The content is the
// owner's approved sample pages, turned into JSON by scripts/build_beit_midrash.py; nothing is written
// here. Server only (it bundles the JSON): a 'use client' file imports lib/beitMidrashTypes.ts instead.
import type { Metadata } from 'next'
import type { BeitMidrashSage } from './beitMidrashTypes'
import heller from '../content/beit-midrash/328.json'
import eiger from '../content/beit-midrash/202.json'
import ramchal from '../content/beit-midrash/93.json'

/**
 * The ONE switch. The explanations and questions are a draft of ours until a talmid chacham has read them:
 * while this is false every page is `noindex`, none is in the sitemap, and each shows DRAFT_NOTICE. True
 * opens the Hebrew pages to search engines, puts them in the sitemap and removes the notice.
 */
export const BEIT_MIDRASH_REVIEWED = false

export const DRAFT_NOTICE = 'ההסברים והשאלות הם טיוטה שלנו, ועוד לא עברו הגהה של תלמיד חכם.'

export const BEIT_MIDRASH_PATH = '/he/beit-midrash'

/** The pages there are, in the order of the index. To add a sage: his JSON, and one line here. */
export const BEIT_MIDRASH_SAGES = [heller, eiger, ramchal] as unknown as BeitMidrashSage[]

export const getBeitMidrash = (id: string | number): BeitMidrashSage | null =>
  BEIT_MIDRASH_SAGES.find(s => s.id === String(id)) ?? null

export const hasBeitMidrash = (id: string | number): boolean => getBeitMidrash(id) !== null

export const beitMidrashHref = (id: string | number): string => `${BEIT_MIDRASH_PATH}/${id}`

// `reviewed` is a parameter only so that the tests can see both states of the switch.

export const draftNotice = (reviewed = BEIT_MIDRASH_REVIEWED): string | null => (reviewed ? null : DRAFT_NOTICE)

/** The English and Russian addresses show the Hebrew page and are never indexed. */
export function beitMidrashRobots(locale: string, reviewed = BEIT_MIDRASH_REVIEWED): Metadata['robots'] {
  return reviewed && locale === 'he' ? undefined : { index: false, follow: true }
}

export const beitMidrashSitemapPaths = (reviewed = BEIT_MIDRASH_REVIEWED): string[] =>
  reviewed ? [BEIT_MIDRASH_PATH, ...BEIT_MIDRASH_SAGES.map(s => beitMidrashHref(s.id))] : []
