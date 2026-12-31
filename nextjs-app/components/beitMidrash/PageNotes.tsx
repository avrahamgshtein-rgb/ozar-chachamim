// The two lines above a study page: the language note of the English and Russian addresses, and the draft
// notice (lib/beitMidrash.ts::draftNotice) while nobody has checked our explanations.

import type { Locale } from '@/lib/types'
import { draftNotice } from '@/lib/beitMidrash'

const NOTE: Partial<Record<Locale, string>> = {
  en: 'This study page is in Hebrew.',
  ru: 'Эта учебная страница на иврите.',
}

export function PageNotes({ locale }: { locale: Locale }) {
  const draft = draftNotice()
  return (
    <>
      {NOTE[locale] && (
        <p lang={locale} dir="ltr" className="no-print mb-4 rounded-lg border border-ink-700/40 bg-ink-800/40 px-3 py-2 text-sm text-ink-200">{NOTE[locale]}</p>
      )}
      {draft && (
        <p className="no-print mb-6 rounded-lg border border-gold-500/50 bg-gold-500/10 px-3 py-2 text-sm text-ink-100">{draft}</p>
      )}
    </>
  )
}
