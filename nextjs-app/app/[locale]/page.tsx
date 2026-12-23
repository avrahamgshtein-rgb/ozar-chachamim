import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isValidLocale, UI } from '@/lib/i18n'
import { getSiteStats } from '@/lib/siteStats'
import { pageMetadata } from '@/lib/siteMetadata'
import { homeInitScript } from '@/lib/homeDoor'
import type { Locale } from '@/lib/types'
import { HomeDoor } from '@/components/home/HomeDoor'
import { HomeGate } from '@/components/home/HomeGate'

// The door shows the day's sage (lib/todayServer.ts, as /<locale>/today does): rebuilt every half hour like
// the Today page, so both show the same sage.
export const revalidate = 1800

interface PageProps {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params
  if (!isValidLocale(locale)) return {}
  return pageMetadata({ locale, path: '', description: UI[locale].seoDescription })
}

export default async function MainPage({ params }: PageProps) {
  const { locale } = await params

  if (!isValidLocale(locale)) {
    notFound()
  }

  const validLocale = locale as Locale

  // Initial stats come from the same static corpus the client loads (computed
  // at build time; this page is prerendered). They seed the door's counts, and
  // the app's header count and About tab, so neither shows "0" before the client
  // dataset arrives.
  const initialStats = getSiteStats()

  // The page opens on the door (components/home/HomeDoor.tsx); the app (AppShell: the graph, the map and
  // data.json) is loaded by HomeGate only when the visitor enters it. The script runs before the door is
  // painted: an address with app state (?tab=, ?sage= …) shows the app at once and never the door.
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: homeInitScript() }} />
      <HomeGate
        locale={validLocale}
        initialTotal={initialStats.sages}
        initialLastUpdate={new Date().toLocaleDateString('he-IL')}
        initialStats={initialStats}
      >
        <HomeDoor locale={validLocale} stats={initialStats} />
      </HomeGate>
    </>
  )
}
