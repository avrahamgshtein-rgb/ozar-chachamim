import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isValidLocale } from '@/lib/i18n'
import { SITE_URL } from '@/lib/siteUrl'
import type { Run } from '@/lib/beitMidrashTypes'
import { BEIT_MIDRASH_PATH, BEIT_MIDRASH_SAGES, beitMidrashHref, beitMidrashRobots, getBeitMidrash } from '@/lib/beitMidrash'
import { SiteTopBar } from '@/components/layout/SiteTopBar'
import { PageNotes } from '@/components/beitMidrash/PageNotes'
import { StudyDesk } from '@/components/beitMidrash/StudyDesk'
import '@/components/beitMidrash/beit-midrash.css'

// A sage's study page: his life and shelf, then the daf of two sugyot. Hebrew only (see ../page.tsx).

interface PageProps {
  params: Promise<{ locale: string; id: string }>
}

export function generateStaticParams() {
  return BEIT_MIDRASH_SAGES.map(s => ({ id: s.id }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, id } = await params
  const sage = getBeitMidrash(id)
  if (!isValidLocale(locale) || !sage) return {}
  return {
    title: `בית המדרש: ${sage.title}`,
    description: sage.lead,
    alternates: { canonical: `${SITE_URL}${beitMidrashHref(sage.id)}` },
    robots: beitMidrashRobots(locale),
  }
}

export default async function BeitMidrashSagePage({ params }: PageProps) {
  const { locale, id } = await params
  const sage = getBeitMidrash(id)
  if (!isValidLocale(locale) || !sage) notFound()

  return (
    <div className="bm-page h-dvh overflow-y-auto scroll-smooth bg-ink-900 text-ink-100">
      <SiteTopBar locale={locale} path={`/beit-midrash/${sage.id}`} />
      <main id="main" lang="he" dir="rtl" className="mx-auto max-w-5xl px-4 pb-20 pt-6 font-sans sm:px-6 md:pt-10">
        <PageNotes locale={locale} />

        <header className="no-print grid gap-7 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:items-end md:gap-11">
          <div>
            <p><a href={BEIT_MIDRASH_PATH} className="link-gold inline-flex min-h-11 items-center font-medium">בית המדרש</a></p>
            <h1 className="font-serif text-4xl font-black text-ink-50 md:text-6xl">{sage.title}</h1>
            <p className="mt-3 max-w-xl text-lg text-ink-200">{sage.lead}</p>
            <p className="mt-2"><a href={`/he/sage/${sage.id}`} className="link-gold inline-flex min-h-11 items-center">{`לדף של ${sage.title} באתר`}</a></p>
          </div>
          <ol role="list" className="list-none border-s-2 border-gold-500">
            {sage.life.map(l => (
              <li key={l.when} className="flex gap-3.5 px-4 py-1">
                <b className="min-w-[3.25rem] font-semibold text-gold-300">{l.when}</b>
                <span>{l.what}</span>
              </li>
            ))}
          </ol>
        </header>

        <section className="no-print" aria-labelledby="bm-shelf-title">
          <h2 id="bm-shelf-title" className="mb-4 mt-10 font-serif text-3xl font-bold text-ink-50">{sage.shelfTitle}</h2>
          <ul role="list" className="bm-shelf" tabIndex={0} aria-label={sage.shelfTitle}>
            {sage.books.map(b => (
              <li key={b.title} className={b.open ? 'bm-open' : undefined}>
                <b>{b.title}</b>
                <span>{b.desc}</span>
                {b.open && <em>פתוח כאן</em>}
              </li>
            ))}
          </ul>
        </section>

        <StudyDesk key={sage.id} sageId={sage.id} sugyot={sage.sugyot} voices={sage.voices} />

        <footer className="no-print mt-14 space-y-2 border-t border-ink-700/60 pt-6 text-sm text-ink-300">
          {sage.sources.map((p, i) => <p key={i}>{p.map((r, j) => <Source key={j} run={r} />)}</p>)}
        </footer>
      </main>
    </div>
  )
}

function Source({ run }: { run: Run }) {
  if (!run.href) return <>{run.text}</>
  // the padding gives a finger 44 px without moving the line
  return <a href={run.href} target="_blank" rel="noopener noreferrer" className="link-gold -my-3 inline-block py-3">{run.text}</a>
}
