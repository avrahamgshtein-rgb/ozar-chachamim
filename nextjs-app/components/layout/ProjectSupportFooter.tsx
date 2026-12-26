'use client'

import { usePathname } from 'next/navigation'

// The footer is rendered by the server for every page (so it is in the HTML for a visitor or crawler
// without scripts); this wrapper only drops it on /<locale>/support, where the page shows the same two
// links as its own content. The children are server-rendered and passed through, not rebuilt here.
// On /<locale>/time-quest (and its /temple page) the game is the whole window (a fixed frame over the page), so the footer is
// behind it and cannot be seen: there it stays in the HTML but is `inert`, so Tab and a screen reader
// never land on links nobody can see. The game's own "עוד" panel leads back to the site.
export function ProjectSupportFooter({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (/^\/(he|en|ru)\/support\/?$/.test(pathname ?? '')) return null
  if (/^\/(he|en|ru)\/time-quest(\/temple)?\/?$/.test(pathname ?? '')) return <div inert>{children}</div>
  return <>{children}</>
}
