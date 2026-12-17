import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isValidLocale, getDirection, getHtmlLang, OG_LOCALES, UI } from '@/lib/i18n'
import type { Locale } from '@/lib/types'
import { SUPPORT_FOOTER_LABEL, SUPPORT_LINK_NOTE, SUPPORT_LINKS, SUPPORT_TITLE } from '@/lib/projectSupport'
import { SITE_URL } from '@/lib/siteUrl'
import { SAGE_INDEX_TEXT } from '@/lib/sageIndexText'
import { verificationMetadata } from '@/lib/siteVerification'
import { ProjectSupportFooter } from '@/components/layout/ProjectSupportFooter'
import { SkipLink } from '@/components/layout/SkipLink'
import { SiteTelemetry } from '@/components/layout/SiteTelemetry'
import { Soundtrack } from '@/components/layout/Soundtrack'
import { fontVariables, THEME_INIT_SCRIPT } from '../fonts'


function ProjectSupport({ locale }: { locale: Locale }) {
  const ring = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400'
  return (
    <ProjectSupportFooter>
      <footer aria-label={SUPPORT_FOOTER_LABEL[locale]} className="no-print border-t border-ink-500/30 px-4 py-4 text-center">
        <details className="group mx-auto max-w-sm">
          <summary
            className={`mx-auto inline-flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-full border border-gold-500/40 px-4 py-2 text-sm font-semibold text-gold-300 transition-colors hover:border-gold-400 hover:bg-gold-500/10 [&::-webkit-details-marker]:hidden ${ring}`}
          >
            <span aria-hidden>♡</span>
            {SUPPORT_TITLE[locale]}
            <span aria-hidden className="text-xs transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {SUPPORT_LINKS.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                dir="ltr"
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-11 items-center justify-center rounded-xl border border-gold-500/45 px-3 py-2 text-sm font-semibold text-gold-300 hover:bg-gold-500/10 ${ring}`}
              >
                {label}
                <span className="sr-only">, {SUPPORT_LINK_NOTE[locale]}</span>
              </a>
            ))}
          </div>
        </details>
      </footer>
    </ProjectSupportFooter>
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
