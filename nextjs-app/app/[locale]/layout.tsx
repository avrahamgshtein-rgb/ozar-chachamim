import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isValidLocale, getDirection, getHtmlLang, OG_LOCALES, UI } from '@/lib/i18n'
import type { Locale } from '@/lib/types'
import { SITE_URL } from '@/lib/siteUrl'
import { SAGE_INDEX_TEXT } from '@/lib/sageIndexText'
import { verificationMetadata } from '@/lib/siteVerification'
import { SkipLink } from '@/components/layout/SkipLink'
import { SiteTelemetry } from '@/components/layout/SiteTelemetry'
import { Soundtrack } from '@/components/layout/Soundtrack'
import { fontVariables, THEME_INIT_SCRIPT } from '../fonts'

const SUPPORT_TITLE: Record<Locale, string> = {
  he: 'תמכו באוצר חכמים',
  en: 'Support Ozar Chachamim',
  ru: 'Поддержите «Оцар Хахамим»',
}

const SUPPORT_LINKS = [
  { label: 'bit', href: 'https://www.bitpay.co.il/app/me/04F61CB9-635D-10F9-040E-8AD9B0A05BEA1BF4' },
  { label: 'PayPal', href: 'https://paypal.me/avgpaypal' },
] as const

function ProjectSupport({ locale }: { locale: Locale }) {
  return (
    <footer className="border-t border-ink-500/30 px-4 py-4 text-center">
      <details className="mx-auto max-w-sm">
        <summary className="mx-auto w-fit cursor-pointer rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
          {SUPPORT_TITLE[locale]}
        </summary>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          {SUPPORT_LINKS.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              dir="ltr"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              {label}
            </a>
          ))}
        </div>
      </details>
    </footer>
  )
}

interface LocaleLayoutProps {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export async function generateStaticParams() {
  return [{ locale: 'he' }, { locale: 'en' }, { locale: 'ru' }]
}

// Site-wide defaults only. Canonical URLs and hreflang alternates are set per
// page (home, about, sage pages): set here they would be inherited by every
// child route, pointing the about page's canonical at the home page.
export async function generateMetadata({ params }: LocaleLayoutProps): Promise<Metadata> {
  const { locale } = await params
  if (!isValidLocale(locale)) return {}
  const t = UI[locale]
  const verification = verificationMetadata()

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: `${t.appTitle} — ${t.appSubtitle}`,
      template: `%s | ${t.appTitle}`,
    },
    description: t.seoDescription,
    applicationName: t.appTitle,
    openGraph: {
      siteName: t.appTitle,
      type: 'website',
      locale: OG_LOCALES[locale],
    },
    twitter: { card: 'summary' },
    // Search Console / Bing ownership codes (lib/siteVerification.ts): no tag at all while they are empty.
    ...(verification ? { verification } : {}),
  }
}

// This is the document shell: <html> is rendered here rather than in
// app/layout.tsx so lang/dir come out right in the server HTML for every
// locale. The previous shell always shipped he/rtl and patched en/ru from a
// client script, which ran only after first paint.
export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params

  if (!isValidLocale(locale)) {
    notFound()
  }

  const validLocale = locale as Locale

  return (
    // suppressHydrationWarning: the theme script sets data-theme before React
    // hydrates, so that one attribute legitimately differs from the server HTML.
    <html
      lang={getHtmlLang(validLocale)}
      dir={getDirection(validLocale)}
      className={fontVariables}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans bg-ink-900 text-ink-100 antialiased">
        <SkipLink label={UI[validLocale].skipToContent} />
        {/* The second skip link goes to the plain list of every sage (the graph and the map are not readable
            without sight or a pointer). It also gives every page of the site, home included, an ordinary
            link to the one page that links to all the sages. */}
        <a href={`/${validLocale}/sages`} className="skip-link">{SAGE_INDEX_TEXT[validLocale].skip}</a>
        {children}
        <ProjectSupport locale={validLocale} />
        <SiteTelemetry />
        <Soundtrack />
      </body>
    </html>
  )
}
