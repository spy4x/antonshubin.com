// Cache-Control policy per response, applied by main.ts's cache middleware.
// A pure function of the request's path and the response's status and
// header, so a unit test can cover every tier.

import { pagesFor } from "./pages.ts"

// Core page routes (kept 5 minutes in the browser, see cacheControlFor below):
// `lib/pages.ts`'s list, minus the pages it marks as kept off the edge tier.
export const CORE_PAGES = new Set(pagesFor("edge").map((p) => p.path))

const isAsset = (pathname: string) =>
  pathname.startsWith("/assets/") || pathname.startsWith("/_fresh/")
const isImage = (pathname: string) => pathname.startsWith("/img/")
/** The tool pages' demo clips and posters (docs/images.md "Videos"). */
const isVideo = (pathname: string) => pathname.startsWith("/video/")

/**
 * Favicons, `manifest.json` and other small static files at the site root —
 * served straight off disk by Fresh's `staticFiles()`, same as `/img/*`, but
 * not under an `/img/` or content-hashed `/assets/`/`/_fresh/` prefix.
 * Treated the same as `/img/*` below.
 */
const isStaticRootFile = (pathname: string) =>
  pathname === "/manifest.json" ||
  /^\/(favicon|apple-icon)[\w.-]*\.(png|ico)$/.test(pathname)

/** What {@link cacheControlFor} decides from. */
export interface CacheInput {
  pathname: string
  status: number
  /** The Cache-Control header the route already set, if any. */
  current: string | null
  /** The address carries the `?v=` of the picture's current content. */
  versioned?: boolean
}

/**
 * Returns the Cache-Control value to set on a response, or `undefined` to
 * leave the route's own header (or none) in place.
 *
 * Order matters, and the static-file tiers (assets/images/static root files)
 * are checked *before* the "respect the route's own no-store" rule below —
 * see that check's own comment for why (#183 follow-up: Fresh's
 * `staticFiles()` stamps every static file it doesn't recognise as
 * content-hashed with `Cache-Control: no-store` by default, and checking
 * `current` first meant that default silently beat every static-file tier
 * below it, on `/fonts/*`, `/img/*`, favicons and unstamped JS chunks alike).
 * A error is never cached, nor is a static file's redirect, then
 * assets/images/static files, then a route's own deliberate `no-store`
 * (routes/unsubscribe.tsx shows one subscriber's address), then the tools
 * pages, and the core pages with the post, project and service pages.
 */
export function cacheControlFor(
  { pathname, status, current, versioned }: CacheInput,
): string | undefined {
  // Never cache an error. A 404 for a core page (for example /hackathons
  // while its list is empty) would otherwise stay in browsers and at the edge
  // after the page comes back.
  if (status >= 400) return "no-store"

  // Never store a static file's redirect: Fresh's `?__frsh_c=` one points at
  // whichever build is live now. A 304 only revalidates, so it keeps its tier.
  if (
    status >= 300 && status < 400 && status !== 304 &&
    (isAsset(pathname) || isImage(pathname) || isVideo(pathname) ||
      isStaticRootFile(pathname))
  ) return "no-store"

  // Content-hashed assets — cache forever (fingerprint = immutable)
  if (isAsset(pathname)) return "public, max-age=31536000, immutable"

  // A picture asked for by its current version: a change gives it a new
  // address, so keep it a year (docs/cache-control.md "Picture versions"). A
  // stale or missing `v` falls through: a year under an old address would
  // outlive a revert to that version.
  if (isImage(pathname) && versioned) {
    return "public, max-age=31536000, immutable"
  }

  // Images, videos and small static root files (rare changes) — cache 7 days,
  // serve stale while refreshing. Checked before the `current` no-store
  // check below: Fresh's static-file middleware stamps a plain `no-store`
  // on any static file it doesn't itself recognise as content-hashed, and
  // that must not shadow this tier (see this function's own doc comment).
  if (isImage(pathname) || isVideo(pathname) || isStaticRootFile(pathname)) {
    return "public, max-age=604800, stale-while-revalidate=86400"
  }

  // A route's own deliberate no-store (not a static file, checked above —
  // routes/unsubscribe.tsx shows one subscriber's address, and every
  // status >= 400 response already returned above) wins from here down.
  if (current?.includes("no-store")) return undefined

  // ── Caching strategy ─────────────────────────────────────────
  //
  // Cloudflare (orange-cloud) accepts these Cache-Control headers
  // for static assets and caches them at the edge automatically.
  // HTML pages are treated as DYNAMIC by default — to enable edge
  // caching for HTML too, add a CF Cache Rule:
  //   Field: Hostname = antonshubin.com
  //   Then:  Cache Eligibility → Eligible for cache
  //   Edge TTL → no longer than the core tier below (5 minutes)
  // Without that rule, these headers still help the browser cache
  // (the site has no service worker any more, #285).
  // Before adding that rule: pages differ by user agent (routes/_app.tsx
  // leaves Umami out for known bots, see lib/bots.ts) and Cloudflare ignores
  // Vary for HTML. A single cached copy would reach everyone, so a bot's
  // page would drop analytics for every visitor. The rule needs a cache key
  // that separates bots from browsers.

  // The tools hub and every tool page show versions, stars and CI status that
  // the server refreshes hourly (lib/tools-live.ts): keep them for an hour.
  if (pathname === "/tools" || pathname.startsWith("/tools/")) {
    return "public, max-age=3600, stale-while-revalidate=600"
  }

  // Core pages — 5 minutes in the browser (#491). /blog and the home page list
  // the newest posts, and a longer copy hid a new post from returning
  // visitors for days. Cloudflare treats HTML as DYNAMIC (above), so the
  // browser is the only cache and the server load does not change. The short
  // stale-while-revalidate keeps a stale list from showing for long: a day
  // of it would still serve the old /blog on the first visit back. A post,
  // project or service page shares the tier, so an edit shows as soon.
  if (
    CORE_PAGES.has(pathname) || pathname === "/search.json" ||
    pathname.startsWith("/blog/") || pathname.startsWith("/work/") ||
    pathname.startsWith("/catalog/")
  ) {
    return "public, max-age=300, stale-while-revalidate=60"
  }

  return undefined
}
