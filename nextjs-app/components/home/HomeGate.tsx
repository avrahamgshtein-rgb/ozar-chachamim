'use client'

// The door or the app. The server always renders the door (components/home/HomeDoor.tsx, passed in as children);
// the app (components/layout/AppShell.tsx, with its graph, map and data.json) is loaded only when the visitor
// asks for it: a door link that enters a tab, or an address that already carries app state (lib/homeDoor.ts
// `isAppUrl`), which the inline script of the page has marked on <html> before the first paint, so a deep link
// never shows the door. Entering pushes `?tab=<tab>&app=1`; Back returns to the door, which stayed in the page.
// Which of the two is seen is CSS on `<html data-home>` (home.module.css), one source of truth for the script,
// this component and the browser's back and forward buttons.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { APP_MARKER, HOME_ATTR, isAppUrl } from '@/lib/homeDoor'
import { parseURLState } from '@/lib/urlState'
import type { Locale } from '@/lib/types'
import type { CorpusStats } from '@/lib/siteStats'
import styles from './home.module.css'

const AppShell = dynamic(
  () => import('@/components/layout/AppShell').then(m => ({ default: m.AppShell })),
  { ssr: false, loading: () => <AppSkeleton /> },
)

/** What a deep link shows while the app's code loads: the app's dark frame and a quiet shimmer, never the door. */
function AppSkeleton() {
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-900" aria-busy="true">
      <div className="glass h-16 border-b border-gold-500/10" />
      <div className="absolute inset-x-6 top-24 bottom-24 animate-pulse rounded-3xl bg-ink-800/40 motion-reduce:animate-none" />
      <div className="absolute bottom-4 left-1/2 h-[60px] w-[min(26rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl bg-ink-800/60" />
    </div>
  )
}

function markHtml(app: boolean) {
  if (app) document.documentElement.setAttribute(HOME_ATTR, 'app')
  else document.documentElement.removeAttribute(HOME_ATTR)
}

export function HomeGate({ locale, initialTotal, initialLastUpdate, initialStats, children }: {
  locale: Locale
  initialTotal: number
  initialLastUpdate: string
  initialStats: CorpusStats
  /** The door, rendered by the server. */
  children: ReactNode
}) {
  const [mounted, setMounted] = useState(false)
  const mountedRef = useRef(false)
  /** Which of the two is seen, always in step with `<html data-home>` (the server renders the door). */
  const [shown, setShown] = useState<'door' | 'app'>('door')

  useEffect(() => {
    function show(app: boolean) {
      markHtml(app)
      setShown(app ? 'app' : 'door')
    }

    // A deep link: the app at once, and the marker in the address so a reload stays there after the app's own
    // URL writer drops `tab` (the graph) or `sage` (the card closed).
    if (isAppUrl(window.location.search)) {
      show(true)
      mountedRef.current = true
      setMounted(true)
      const url = new URL(window.location.href)
      if (!url.searchParams.has(APP_MARKER)) {
        url.searchParams.set(APP_MARKER, '1')
        window.history.replaceState(null, '', url)
      }
    } else {
      show(false)
    }

    // Back and forward between the door and the app: the address says which (the app follows it on its own)
    function onPopState() {
      const app = isAppUrl(window.location.search)
      show(app)
      if (app) { mountedRef.current = true; setMounted(true) }
    }

    // A door link that enters the app (`data-home-enter`): stay on this page, push the address, show the app.
    // A press with a modifier (new tab, new window) is left to the browser.
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[data-home-enter]') as HTMLAnchorElement | null
      if (!a) return
      const url = new URL(a.href)
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) return
      e.preventDefault()
      window.history.pushState(null, '', url)
      show(true)
      window.scrollTo(0, 0)
      if (mountedRef.current) {
        // the app is already in the page (entered before, then Back): it reads the address only on load and on
        // popstate, so hand it the tab the visitor chose, as its own popstate handler would
        void import('@/store/useAppStore').then(({ useAppStore }) => {
          const s = parseURLState(window.location.search)
          useAppStore.getState().applyNavigationState(s.tab, s.sage, s.regions, s.periods)
        })
      }
      mountedRef.current = true
      setMounted(true)
    }

    window.addEventListener('popstate', onPopState)
    document.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('popstate', onPopState)
      document.removeEventListener('click', onClick)
    }
  }, [])

  // The one shown comes first in the page, so the layout's skip link (`#main`, the first element with that id)
  // reaches its own <main>; the other is `inert`, so nothing in it takes focus or is read. Keyed, so React moves
  // the two wrappers rather than remounting them: the app keeps its graph, map and data across Back and Forward.
  const app = (
    <div key="app" className={styles.app} inert={shown !== 'app'}>
      {mounted
        ? <AppShell locale={locale} initialTotal={initialTotal} initialLastUpdate={initialLastUpdate} initialStats={initialStats} />
        : <AppSkeleton />}
    </div>
  )
  const door = <div key="door" className={styles.door} inert={shown !== 'door'}>{children}</div>
  return <>{shown === 'app' ? [app, door] : [door, app]}</>
}
