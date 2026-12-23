// The home page's front door: a server-rendered page that is worth staying on before any script runs (today's
// sage with his portrait, a search over every name, one face per era, the doors to the site's experiences),
// in place of the force graph the home page used to open on. The app itself (components/home/HomeGate.tsx)
// loads only when the visitor enters it. Plain <a> everywhere: a next/link would prefetch what it points to.
import type { CorpusStats } from '@/lib/siteStats'
import type { Locale, Tab } from '@/lib/types'
import { ERA_COLORS, ERA_LABELS, TAB_META } from '@/lib/types'
import { UI } from '@/lib/i18n'
import { getAllConnections, getAllSages, getSageById } from '@/lib/serverData'
import { localizeSage, translatedFields } from '@/lib/serverDataTranslator'
import { displayName, labelParts } from '@/lib/displayName'
import { formatYearRangeFor } from '@/lib/utils'
import { clipWords } from '@/lib/ogText'
import { formatHebrewDate } from '@/lib/today'
import { todayFeature } from '@/lib/todayServer'
import { hasPortrait, portraitAlt, portraitCredit, portraitEpisodeHref, portraitOf } from '@/lib/portraits'
import { SUPPORT_TITLE } from '@/lib/projectSupport'
import { appEntryHref, faceName, homeNames, neighbourCounts, pickEraFaces } from '@/lib/homeDoor'
import { shortName } from '@/lib/tower'
import { gershayim } from '@/lib/hebrewMarks'
import { HOME_TEXT as H } from '@/lib/homeDoorText'
import { SiteTopBar } from '@/components/layout/SiteTopBar'
import { EraChip } from '@/components/ui/EraChip'
import { HomeSearch } from './HomeSearch'
import styles from './home.module.css'

const TABS: Tab[] = ['graph', 'map', 'traditions', 'ideas', 'timeline', 'genealogy', 'about']

/** Hebrew names as the share images write them: the roster's ASCII " and ' inside a word become ״ and ׳. */
function marks(text: string, loc: Locale): string {
  return loc === 'he' ? gershayim(text) : text
}

function tabLabel(tab: Tab, loc: Locale): string {
  const m = TAB_META[tab]
  return loc === 'he' ? m.labelHe : loc === 'ru' ? m.labelRu : m.labelEn
}

/** The day's sage, as the Today page shows him: the same pick, the same words for the badge and the page link. */
function TodayCard({ locale: loc }: { locale: Locale }) {
  const t = todayFeature()
  const sage = localizeSage(t.featured, loc)
  const parts = labelParts(sage.label)
  const name = marks(parts.name, loc)
  const tagline = parts.tagline ? marks(parts.tagline, loc) : null
  const years = formatYearRangeFor(loc, sage.birth_year, sage.death_year, sage.date_precision)
  const line = loc === 'he' || translatedFields(t.featured.id, loc).has('core_concept') ? clipWords(sage.core_concept || '', 170) : ''
  const portrait = portraitOf(t.featured.id)
  const accent = ERA_COLORS[sage.period] ?? '#c9973a'
  const href = `/${loc}/sage/${t.featured.id}`
  const hillula = t.kind === 'hillula'

  return (
    <section aria-labelledby="home-today" className="relative mt-8 overflow-hidden rounded-3xl border border-gold-500/30 bg-gold-500/[0.06] p-5 sm:p-7">
      {/* a wash of the era's colour behind the portrait */}
      <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full opacity-25 blur-3xl" style={{ background: accent }} />
      <div className="relative flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 rounded-full bg-gold-500/15 px-3 py-1 text-xs font-semibold text-gold-300">
          <span aria-hidden>{hillula ? '🕯️' : '📜'}</span>
          {hillula ? H.hillula[loc] : H.daily[loc]}
        </p>
        <p className="text-xs text-ink-400">{formatHebrewDate(t.date, loc)}</p>
      </div>

      <div className="relative mt-5 flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-start">
        {portrait && (
          <figure className="m-0 flex flex-shrink-0 flex-col items-center gap-2" data-home-portrait>
            <img
              src={portrait.src}
              alt={portraitAlt(name, loc, portrait)}
              width={144}
              height={144}
              decoding="async"
              fetchPriority="high"
              data-portrait={t.featured.id}
              data-portrait-kind={portrait.kind}
              className="h-32 w-32 rounded-full border-[3px] object-cover sm:h-36 sm:w-36"
              style={{ borderColor: accent, boxShadow: `0 0 0 6px ${accent}22, 0 12px 40px -8px ${accent}88` }}
            />
            <figcaption className="text-[11px] leading-snug">
              <a href={portraitEpisodeHref(t.featured.id, loc)} data-portrait-credit className="-my-2.5 inline-block py-2.5 text-gold-300/90 hover:underline">
                {portraitCredit(portrait, loc)}
              </a>
            </figcaption>
          </figure>
        )}
        <div className="min-w-0 flex-1">
          <h2 id="home-today" className="font-serif text-3xl font-bold leading-tight text-ink-50 md:text-4xl">
            <a href={href} className="hover:text-gold-300">{name}</a>
          </h2>
          {tagline && <p className="mt-1 font-serif text-lg text-gold-300">{tagline}</p>}
          <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm text-ink-300 sm:justify-start">
            <EraChip period={sage.period} locale={loc} size="sm" />
            {years && <span className="tabular-nums">{years}</span>}
          </p>
          {line && <p className="mt-4 font-serif text-lg leading-relaxed text-ink-200">{line}</p>}
        </div>
      </div>

      <div className="relative mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <a href={href} className="rounded-xl bg-gold-500 px-5 py-3 text-center text-sm font-semibold text-ink-900 hover:bg-gold-400">{H.openPage[loc]}</a>
        <a href={`/${loc}/today`} className="rounded-xl border border-gold-500/40 px-5 py-3 text-center text-sm text-gold-200 hover:bg-gold-500/10">
          {H.todayLink[loc]} <span aria-hidden>{loc === 'he' ? '←' : '→'}</span>
        </a>
      </div>
    </section>
  )
}

function Faces({ locale: loc }: { locale: Locale }) {
  const faces = pickEraFaces(getAllSages(), getAllConnections(), hasPortrait)
  return (
    <section aria-labelledby="home-faces" className={`mt-12 ${styles.rise}`} style={{ animationDelay: '120ms' }}>
      <div className="mx-auto max-w-3xl">
        <h2 id="home-faces" className="font-serif text-2xl font-bold text-ink-50">{H.facesHeading[loc]}</h2>
        <p className="mt-1 text-sm text-ink-400">{H.facesLine[loc]}</p>
      </div>
      <ul className={`${styles.strip} -mx-4 mt-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:gap-1 lg:overflow-visible lg:px-0`}>
        {faces.map(({ period, id }) => {
          const sage = getSageById(id)!
          const name = marks(faceName(labelParts(localizeSage(sage, loc).label).name, shortName), loc)
          const portrait = portraitOf(id)!
          const color = ERA_COLORS[period]
          return (
            <li key={period} className="w-[92px] flex-shrink-0 snap-start lg:w-0 lg:min-w-0 lg:flex-1">
              <a href={`/${loc}/sage/${id}`} className={`${styles.tile} group flex flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center`} data-era-face={period}>
                <img
                  src={portrait.srcSm}
                  alt=""
                  title={portraitCredit(portrait, loc)}
                  width={80}
                  height={80}
                  loading="lazy"
                  decoding="async"
                  className={`${styles.face} h-20 w-20 rounded-full border-2 object-cover`}
                  style={{ borderColor: color, boxShadow: `0 0 0 3px ${color}26` }}
                />
                <span className="line-clamp-2 text-xs font-semibold leading-snug text-ink-100 group-hover:text-gold-300">{name}</span>
                <span className="text-[11px] leading-none" style={{ color }}>{ERA_LABELS[period][loc]}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Door({ href, icon, title, line, arrow }: { href: string; icon: string; title: string; line: string; arrow: string }) {
  return (
    <a
      href={href}
      className="flex items-center gap-4 rounded-2xl border border-ink-700/50 bg-ink-800/30 p-4 transition-colors hover:border-gold-500/40 hover:bg-gold-500/[0.06]"
    >
      <span aria-hidden className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-xl bg-gold-500/10 text-2xl">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-lg font-bold text-ink-50">{title}</span>
        <span className="mt-0.5 block text-sm leading-snug text-ink-300">{line}</span>
      </span>
      <span aria-hidden className="text-gold-400">{arrow}</span>
    </a>
  )
}

export function HomeDoor({ locale: loc, stats }: { locale: Locale; stats: CorpusStats }) {
  const dir = loc === 'he' ? 'rtl' : 'ltr'
  const arrow = dir === 'rtl' ? '←' : '→'
  const ui = UI[loc]
  const fmt = (n: number) => n.toLocaleString(loc === 'he' ? 'he-IL' : loc === 'ru' ? 'ru-RU' : 'en-US')

  const sages = getAllSages()
  const degree = neighbourCounts(getAllConnections(), new Set(sages.map(s => s.id)))
  const names = homeNames(sages, id => marks(displayName(localizeSage(getSageById(id)!, loc).label), loc), degree)

  const counts = [
    { n: stats.sages, word: H.countSages[loc](stats.sages) },
    { n: stats.withResearch, word: H.countResearch[loc](stats.withResearch) },
    { n: stats.connections, word: H.countLinks[loc](stats.connections) },
  ]

  return (
    <div className="h-dvh overflow-y-auto overflow-x-hidden scroll-smooth bg-ink-900 text-ink-100">
      <SiteTopBar locale={loc} path="" home />
      <main id="main" lang={loc} dir={dir} className="relative mx-auto max-w-5xl px-4 pb-16 pt-8 font-sans sm:px-6 md:pt-12">
        {/* the gold of the medallion, faint, behind the title */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgb(var(--gold-500-rgb)/0.16),transparent_65%)]" />

        <div className="relative mx-auto max-w-3xl">
          <header className="text-center">
            <h1 className="font-serif text-5xl font-bold leading-none text-gold-300 md:text-6xl">{ui.appTitle}</h1>
            <p className="mt-3 text-base text-ink-300 md:text-lg">{ui.appSubtitle}</p>
            <dl aria-label={H.countsLabel[loc]} className="mx-auto mt-6 grid max-w-md grid-cols-3 divide-x divide-ink-700/50 rtl:divide-x-reverse">
              {counts.map(c => (
                <div key={c.word} className="flex flex-col-reverse items-center gap-1 px-2">
                  <dt className="text-xs leading-tight text-ink-400">{c.word}</dt>
                  <dd className="font-serif text-2xl font-bold tabular-nums text-ink-50 md:text-3xl">{fmt(c.n)}</dd>
                </div>
              ))}
            </dl>
          </header>

          <div className="mt-8">
            <HomeSearch locale={loc} names={names} label={ui.searchLabel} placeholder={ui.searchPlaceholder} />
          </div>

          <TodayCard locale={loc} />
        </div>

        <Faces locale={loc} />

        <div className="mx-auto max-w-3xl">
          <section aria-labelledby="home-doors" className={`mt-12 ${styles.rise}`} style={{ animationDelay: '200ms' }}>
            <h2 id="home-doors" className="font-serif text-2xl font-bold text-ink-50">{H.doorsHeading[loc]}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Door href={`/${loc}/tower`} icon="🌌" title={H.tower[loc]} line={H.towerLine[loc]} arrow={arrow} />
              <Door href={`/${loc}/riddle`} icon="🧩" title={H.riddle[loc]} line={H.riddleLine[loc]} arrow={arrow} />
              <Door href={`/${loc}/connect`} icon="🔗" title={H.connect[loc]} line={H.connectLine[loc]} arrow={arrow} />
              {loc === 'he' && <Door href="/he/time-quest" icon="🕹️" title={H.quest} line={H.questLine} arrow={arrow} />}
              {loc === 'he' && <Door href="/he/kids" icon="🧭" title={H.kids} line={H.kidsLine} arrow={arrow} />}
            </div>
          </section>

          <section aria-labelledby="home-explore" className="mt-12">
            <h2 id="home-explore" className="font-serif text-2xl font-bold text-ink-50">{H.exploreHeading[loc]}</h2>
            <ul className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-8">
              {/* the network, the app's own first view, is the main way in: two cells wide, so the seven read 4 + 4 */}
              {TABS.map(tab => {
                const icon = TAB_META[tab].icon
                const main = tab === 'graph'
                return (
                  <li key={tab} className={main ? 'col-span-2' : undefined}>
                    <a
                      href={appEntryHref(loc, tab)}
                      data-home-enter={tab}
                      className={main
                        ? 'flex h-full min-h-[72px] items-center justify-center gap-2.5 rounded-xl border border-gold-500/40 bg-gold-500/10 px-3 py-2 text-gold-200 transition-colors hover:bg-gold-500/15 hover:text-gold-100'
                        : 'flex h-full min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border border-ink-700/50 bg-ink-800/30 px-1 py-2 text-ink-300 transition-colors hover:border-gold-500/40 hover:bg-gold-500/[0.06] hover:text-gold-300'}
                    >
                      {icon === 'temple'
                        ? <img src="/icons/temple.svg" alt="" width={20} height={20} className="h-5 w-5 opacity-80" />
                        : <span aria-hidden className={main ? 'font-mono text-2xl leading-none' : 'font-mono text-lg leading-none'}>{icon}</span>}
                      <span className={main ? 'text-sm font-semibold leading-tight' : 'text-center text-[11px] font-medium leading-tight'}>{tabLabel(tab, loc)}</span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>

          <nav aria-label={H.footerLabel[loc]} className="mt-14 border-t border-ink-700/40 pt-6">
            <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
              <li><a href={`/${loc}/sages`} className="inline-flex min-h-11 items-center px-2 text-gold-400 hover:underline">{H.allSages[loc]}</a></li>
              <li><a href={`/${loc}/about`} className="inline-flex min-h-11 items-center px-2 text-gold-400 hover:underline">{tabLabel('about', loc)}</a></li>
              <li><a href={`/${loc}/support`} className="inline-flex min-h-11 items-center px-2 text-gold-400 hover:underline">{SUPPORT_TITLE[loc]}</a></li>
            </ul>
          </nav>
        </div>
      </main>
    </div>
  )
}
