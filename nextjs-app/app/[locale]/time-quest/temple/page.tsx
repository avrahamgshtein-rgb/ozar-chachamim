import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { TempleStandalone } from '@/components/timeQuest/temple/TempleStandalone'
import { isValidLocale } from '@/lib/i18n'
import { absoluteUrl } from '@/lib/siteUrl'

export const metadata: Metadata = {
  title: 'בית המקדש בתלת־ממד · שערי הזמן',
  description: 'חלונות תלת־ממדיים אל ההיכל, העזרה והלשכות, עם דברי המקורות ושאלות לילדים.',
  alternates: { canonical: absoluteUrl('/he/time-quest/temple') },
  robots: { index: false, follow: true },
}

export default async function TemplePage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params
  if (!isValidLocale(locale)) notFound()
  if (locale !== 'he') redirect('/he/time-quest/temple')
  return <main id="main" className="fixed inset-0 overflow-hidden"><TempleStandalone /></main>
}
