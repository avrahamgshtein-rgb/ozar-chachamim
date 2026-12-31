import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isValidLocale } from '@/lib/i18n'
import { SITE_URL } from '@/lib/siteUrl'
import { BEIT_MIDRASH_PATH, BEIT_MIDRASH_SAGES, beitMidrashHref, beitMidrashRobots } from '@/lib/beitMidrash'
import { SiteTopBar } from '@/components/layout/SiteTopBar'
import { PageNotes } from '@/components/beitMidrash/PageNotes'

// The index of בית המדרש. Hebrew only, like the kids' track: the English and Russian addresses show the same
// page with a note, and point search engines at the Hebrew one.

interface PageProps {
  params: Promise<{ locale: string }>
}

const TITLE = 'בית המדרש'
const DESCRIPTION = 'לומדים סוגיה מתוך ספרו של החכם: הטקסט, מי שמדבר בו, ושאלות כמו בחברותא.'

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params
  if (!isValidLocale(locale)) return {}
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: `${SITE_URL}${BEIT_MIDRASH_PATH}` },
    robots: beitMidrashRobots(locale),
  }
}

export default async function BeitMidrashIndex({ params }: PageProps) {
  const { locale } = await params
  if (!isValidLocale(locale)) notFound()

  return (
    <div className="h-dvh overflow-y-auto scroll-smooth bg-ink-900 text-ink-100">
      <SiteTopBar locale={locale} path="/beit-midrash" />
      <main id="main" lang="he" dir="rtl" className="mx-auto max-w-5xl px-4 pb-20 pt-6 font-sans sm:px-6 md:pt-10">
        <PageNotes locale={locale} />
        <h1 className="font-serif text-4xl font-bold text-ink-50 md:text-5xl">{TITLE}</h1>
        <p className="mt-3 max-w-2xl text-lg text-ink-200">{DESCRIPTION}</p>
        <ul role="list" className="mt-8 grid gap-4 md:grid-cols-3">
          {BEIT_MIDRASH_SAGES.map(s => (
            <li key={s.id}>
              <a href={beitMidrashHref(s.id)}
                className="flex h-full flex-col rounded-2xl border border-ink-700/60 bg-ink-800/40 p-5 transition-colors hover:border-gold-500/60">
                <h2 className="font-serif text-2xl font-bold text-gold-300">{s.title}</h2>
                <p className="mt-2 text-ink-200">{s.lead}</p>
                <ul role="list" className="mt-auto space-y-1 pt-4 text-sm text-ink-100">
                  {s.sugyot.map(g => <li key={g.id} className="border-s-2 border-gold-500/50 ps-3">{g.title}</li>)}
                </ul>
              </a>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
