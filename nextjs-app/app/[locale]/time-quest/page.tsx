import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { SiteTopBar } from '@/components/layout/SiteTopBar'
import { TimeQuest } from '@/components/timeQuest/TimeQuest'
import { isValidLocale } from '@/lib/i18n'
import { getAllSages, getSageById } from '@/lib/serverData'
import { buildTimeQuest } from '@/lib/timeQuest'
import { absoluteUrl } from '@/lib/siteUrl'

export const metadata: Metadata = {
  title: 'שערי הזמן: משחק מסע בין החכמים',
  description: 'משחק פיקסלים בעברית: חוצים אחת־עשרה תקופות, פוגשים חכמים וחכמות מאוצר חכמים ואוספים חותמות זמן.',
  alternates: { canonical: absoluteUrl('/he/time-quest') },
}

export default async function TimeQuestPage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params
  if (!isValidLocale(locale)) notFound()
  if (locale !== 'he') redirect('/he/time-quest')
  return <div className="h-dvh overflow-y-auto">
    <SiteTopBar locale="he" path="/time-quest" />
    <main id="main">
      <TimeQuest stops={buildTimeQuest(getSageById, getAllSages)} />
    </main>
  </div>
}
