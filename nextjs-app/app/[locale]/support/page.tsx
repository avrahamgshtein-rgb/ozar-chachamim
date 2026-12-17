import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isValidLocale } from '@/lib/i18n'
import { SUPPORT_LINKS, SUPPORT_TITLE } from '@/lib/projectSupport'

const COPY = {
  he: { back: 'חזרה לאוצר חכמים', note: 'בחרו איך תרצו לתמוך בפרויקט:' },
  en: { back: 'Back to Ozar Chachamim', note: 'Choose how you would like to support the project:' },
  ru: { back: 'Вернуться в «Оцар Хахамим»', note: 'Выберите способ поддержать проект:' },
} as const

export default async function SupportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isValidLocale(locale)) notFound()
  const copy = COPY[locale]

  return (
    <main id="main" tabIndex={-1} className="mx-auto min-h-[70dvh] max-w-lg px-5 py-10">
      <Link href={`/${locale}`} className="inline-flex min-h-11 items-center text-sm text-gold-300 underline underline-offset-4">
        {copy.back}
      </Link>
      <section className="mt-5 rounded-3xl border border-gold-500/30 bg-ink-800/40 p-6 sm:p-8">
        <h1 className="font-serif text-3xl font-semibold text-gold-300">{SUPPORT_TITLE[locale]}</h1>
        <p className="mt-3 text-ink-200">{copy.note}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {SUPPORT_LINKS.map(({ label, href }) => (
            <a key={label} href={href} dir="ltr" target="_blank" rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center rounded-xl border border-gold-500/45 px-3 py-2 font-semibold text-gold-300 hover:bg-gold-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              {label}
            </a>
          ))}
        </div>
      </section>
    </main>
  )
}
