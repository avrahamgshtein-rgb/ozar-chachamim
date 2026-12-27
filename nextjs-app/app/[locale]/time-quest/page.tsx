import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { TimeQuest } from '@/components/timeQuest/TimeQuest'
import { isValidLocale } from '@/lib/i18n'
import { getAllConnections, getAllSages, getSageById } from '@/lib/serverData'
import { buildTimeQuest, meetableIds, teachingPairs } from '@/lib/timeQuest'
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
  // How many links each sage has on the roster: it orders who stands when a
  // station's ground holds fewer sages than the century offers (lib/timeQuest.ts).
  const degree = new Map<string, number>()
  for (const link of getAllConnections()) {
    for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
  }
  const stops = buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0, getAllConnections())
  // The game is the whole window (round 28, the children's format): no site bar
  // above the world, no page scroll. The way back to the site, and the music
  // switch the bar carried, are in the game's own "more" panel. Fixed, so the
  // layout's footer under it adds no scroll either.
  return <main id="main" className="fixed inset-0 overflow-hidden">
    <TimeQuest stops={stops} pairs={teachingPairs(getAllConnections(), meetableIds(stops))} />
  </main>
}
