'use client'

import { usePathname } from 'next/navigation'

// The footer is rendered by the server for every page (so it is in the HTML for a visitor or crawler
// without scripts); this wrapper only drops it on /<locale>/support, where the page shows the same two
// links as its own content. The children are server-rendered and passed through, not rebuilt here.
export function ProjectSupportFooter({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (/^\/(he|en|ru)\/support\/?$/.test(pathname ?? '')) return null
  return <>{children}</>
}
