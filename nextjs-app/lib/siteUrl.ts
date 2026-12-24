/**
 * Single source of truth for the site's canonical origin.
 *
 * Override with NEXT_PUBLIC_SITE_URL when deploying elsewhere. The default is
 * the owner's own domain (bought through Vercel on 2026-10-27), attached to the
 * project this repo's GitHub Action deploys.
 *
 * It is the `www` host, because that is the host Vercel actually serves: the
 * apex answers every request with a 308 to `www` (path and query string kept,
 * so a pasted `?utm_source=...` link still arrives), which is what Vercel's own
 * docs recommend ("use the `www` subdomain as your primary domain, with a
 * redirect from the non-`www` domain to it"). Until 2026-12-19 this constant was
 * the apex, so the canonical, hreflang and sitemap all named a host that
 * redirects, and every address was reached in two hops. The apex is deliberately
 * NOT in LEGACY_HOSTS below: Vercel redirects it before the app is reached, so a
 * rule here would never run.
 *
 * Note: https://ozar-chachamim.vercel.app is a SEPARATE Vercel project serving a
 * different dataset. It is deliberately not referenced here and is not
 * redirected or retired by this project (the owner can redirect it in that
 * project's own Domains settings).
 */

const DEFAULT_SITE_URL = 'https://www.ozarchachamim.org'

/**
 * The address(es) this project was published under before the domain: every link, video and podcast
 * description shared up to 2026-10-27 carries it, so it must keep answering. next.config.ts redirects
 * each of these hosts to SITE_URL (lib/legacyRedirects.ts). Only the production host of THIS project:
 * Vercel's per-deployment and preview addresses are not listed and stay as they are.
 */
export const LEGACY_HOSTS: readonly string[] = ['ozar-chachamim-app.vercel.app']

function normalise(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return DEFAULT_SITE_URL
  return /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
}

export const SITE_URL: string = normalise(
  process.env.NEXT_PUBLIC_SITE_URL ?? DEFAULT_SITE_URL,
)

/** Absolute URL for a site-relative path. */
export function absoluteUrl(path = '/'): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/**
 * A host where we test and never serve the public: a local server, or one of
 * Vercel's preview and per-deployment addresses. The site's own domain and the
 * old production host are not test hosts. The error page uses it to say what
 * broke only there (2026-12-24); it lives here because this is the one file
 * that may name the hosting provider's address.
 */
export function isTestHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true
  return hostname.endsWith('.vercel.app') && !LEGACY_HOSTS.includes(hostname)
}
