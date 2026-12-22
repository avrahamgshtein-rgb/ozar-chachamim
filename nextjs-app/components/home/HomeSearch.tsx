'use client'

// The door's search box: every roster sage's name is in the page already (the server hands a compact list of
// `[id, label, era, links]`), so typing lists the matches at once, with no data.json and no wait. Ranked by
// `searchSagesRanked` as everywhere on the site (nikud, gershayim and final letters forgiven; among equal
// matches the better connected sage first). Each result is an ordinary link to the sage's page. On the
// Hebrew page a query in Latin letters loads the English names once, so "Maimonides" finds the Rambam.
// Keyboard as components/connect/SageCombobox.tsx: arrows move, Enter opens, Escape closes or clears.
import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { loadEnglishNames, searchSagesRanked } from '@/lib/search'
import { ALL_PERIODS } from '@/lib/types'
import type { Locale, Sage } from '@/lib/types'
import type { HomeName } from '@/lib/homeDoor'
import { HOME_TEXT } from '@/lib/homeDoorText'
import { EraChip } from '@/components/ui/EraChip'

const LIMIT = 8

function Highlighted({ text, range }: { text: string; range: [number, number] | null }) {
  if (!range) return <>{text}</>
  return (
    <>
      {text.slice(0, range[0])}
      <mark className="rounded-sm bg-gold-500/20 px-px text-gold-200">{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  )
}

export function HomeSearch({ locale, names, label, placeholder }: {
  locale: Locale
  names: readonly HomeName[]
  /** The field's accessible name. */
  label: string
  placeholder: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  /** Bumped when the English names arrive, so the list is ranked again with them. */
  const [aliases, setAliases] = useState(0)
  const id = useId()

  const pool = useMemo<Sage[]>(
    () => names.map(([sid, l, p]) => ({ id: sid, label: l, period: ALL_PERIODS[p] ?? 'modern' }) as Sage),
    [names],
  )
  const degree = useMemo(() => new Map(names.map(([sid, , , d]) => [sid, d])), [names])
  const hits = useMemo(
    () => (query.trim() ? searchSagesRanked(pool, query, { limit: LIMIT, degree }) : []),
    // `aliases` re-runs the ranking once the English names are in
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool, query, degree, aliases],
  )
  const showList = open && query.trim().length > 0
  const act = hits.length ? Math.min(active, hits.length - 1) : 0
  const hrefOf = (sid: string) => `/${locale}/sage/${sid}`

  function onChange(text: string) {
    setQuery(text)
    setActive(0)
    setOpen(true)
    if (locale === 'he' && /[a-z]/i.test(text)) void loadEnglishNames().then(() => setAliases(n => n + 1))
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!hits.length) return
      e.preventDefault()
      setOpen(true)
      setActive(a => (e.key === 'ArrowDown' ? (a + 1) % hits.length : (a - 1 + hits.length) % hits.length))
    } else if (e.key === 'Enter') {
      if (showList && hits[act]) {
        e.preventDefault()
        window.location.assign(hrefOf(hits[act].sage.id))
      }
    } else if (e.key === 'Escape') {
      if (showList) setOpen(false)
      else setQuery('')
    }
  }

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">{label}</label>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-lg text-gold-400/80">⌕</span>
      <input
        id={`${id}-input`}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? `${id}-list` : undefined}
        aria-autocomplete="list"
        aria-activedescendant={showList && hits[act] ? `${id}-opt-${hits[act].sage.id}` : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        data-home-search
        dir={query ? 'auto' : locale === 'he' ? 'rtl' : 'ltr'}
        value={query}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={cn(
          'w-full min-w-0 rounded-2xl border border-gold-500/30 bg-ink-800/70 py-3.5 pe-4 ps-11 text-base text-ink-50 shadow-glass',
          'placeholder:text-ink-500 focus:border-gold-500/70 focus:outline-none focus:ring-2 focus:ring-gold-500/30',
          '[&::-webkit-search-cancel-button]:hidden',
        )}
      />

      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={HOME_TEXT.results[locale]}
          // pressing a result must not blur the field first, or the list would close before the press lands
          onMouseDown={e => e.preventDefault()}
          className="absolute inset-x-0 top-full z-30 mt-2 max-h-[min(26rem,60dvh)] overflow-y-auto rounded-2xl border border-ink-600/50 bg-ink-800 py-1.5 shadow-glass-lg"
        >
          {hits.length === 0 && <li className="px-4 py-3 text-sm text-ink-400">{HOME_TEXT.noMatch[locale]}</li>}
          {hits.map((h, i) => (
            <li
              key={h.sage.id}
              id={`${id}-opt-${h.sage.id}`}
              role="option"
              aria-selected={i === act}
              onMouseEnter={() => setActive(i)}
            >
              <a
                href={hrefOf(h.sage.id)}
                tabIndex={-1}
                data-sage-id={h.sage.id}
                className={cn(
                  'flex min-h-[48px] items-center justify-between gap-3 px-4 py-2',
                  i === act ? 'bg-gold-500/15' : 'hover:bg-ink-700/40',
                )}
              >
                <span className="min-w-0">
                  <span dir="auto" className="block truncate font-serif text-base text-ink-50"><Highlighted text={h.sage.label} range={h.nameRange} /></span>
                  {h.via && <span dir="auto" className="block truncate text-xs text-ink-400">{h.via}</span>}
                </span>
                <EraChip period={h.sage.period} locale={locale} size="sm" className="flex-shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
