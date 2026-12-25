# Cache-Control headers

Cache policy lives in `lib/cache-control.ts`'s `cacheControlFor()`, a pure
function unit-tested in `lib/cache-control.test.ts`, applied to every response
by `main.ts`'s cache middleware. `/sw.js` (the retired worker) sets its own
header in `routes/sw.js.ts`. When adding or changing routes, add a new core page
to `lib/pages.ts` (see [pages/site-frame.md](pages/site-frame.md)): its
`CORE_PAGES` set and the sitemap both read that one list.

Cache tiers:

| Tier              | Duration                        | Targets                                                              | Use case                                                            |
| ----------------- | ------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Immutable         | 1 year (`max-age=31536000`)     | `/assets/*`, `/_fresh/*`, `/img/*?v=<current>`                       | Content-hashed files and versioned pictures                         |
| Images and static | 7 days + stale-while-revalidate | `/img/*`, `/video/*`, favicons, `/manifest.json`                     | Photos, illustrations, demo clips, small root files (rarely change) |
| Core pages        | 5 minutes + 1 minute stale      | `CORE_PAGES` set, `/search.json`, `/blog/*`, `/work/*`, `/catalog/*` | SSR pages; `/` and `/blog` list new posts as soon as they go live   |
| Tools pages       | 1 hour + stale-while-revalidate | `/tools`, `/tools/*`                                                 | Versions, stars and CI status the server refreshes hourly           |
| No cache          | `no-cache, must-revalidate`     | `/sw.js`                                                             | Set by `routes/sw.js.ts` (byte-for-byte PWA update detection)       |

Error responses (status ≥ 400) are never cached, regardless of which tier the
path would otherwise fall into — a 404 must not survive in a browser or at the
edge once the page comes back. A route that sets `no-store` itself (for example
`routes/unsubscribe.tsx`, which shows one subscriber's address) keeps it.

A redirect (3xx except 304) of a static file, meaning any path in the Immutable
or Images and static tier, is never stored either. Fresh answers a `?__frsh_c=`
from an older build with a redirect to whichever build is live now. A 304 keeps
the file's tier, and a page's redirect keeps the page's.

## Picture versions

A picture in a page's `img` or `source` has the address `/img/x.webp?v=<hash>`,
the first six bytes of the file's SHA-256. A deploy that leaves the file
unchanged leaves the address, so a returning visitor keeps their copy; a
replaced file gets a new address in the next build (#1122).

- `vite.config.ts` hashes every file under `static/img` once per build
  (`scripts/image-version-map.ts`) and puts the map in the server bundle only. A
  dev server has no map.
- `main.ts`'s Preact hook versions each `img` and `source` the server draws, and
  keeps Fresh from adding its build id (`lib/image-versions.ts`).
- `client.ts`'s hook keeps Fresh from adding it again on hydration.
- An island has no map: its caller passes `versionedImage()` or
  `versionedSrcset()` addresses as props. So does anything that is not an `img`
  or `source`, such as `data-zoom-src` and a post's Markdown pictures.
- Not versioned: `og:image`, JSON-LD, RSS, emails, `/video/*`, favicons.

Only the current version is kept for a year. A missing or old `v` gets the 7-day
tier: it receives today's bytes, and a year under an old address would outlive a
revert.

## Other responses

`/search.json` sends a weak `ETag` (`routes/search.json.ts`) and answers a
matching `If-None-Match` with a 304, so a browser whose five minutes are over
does not download the index again until a deploy changes it.

**A static-file tier always wins over Fresh's own default, even when `current`
already says `no-store`** (#183 follow-up, fixed alongside #184): Fresh's
`staticFiles()` middleware stamps a plain `Cache-Control: no-store` on any
static file it doesn't itself recognise as content-hashed — which, before this
fix, silently meant `/fonts/*` (self-hosted under `assets/fonts/`, Vite
content-hashes them into `/assets/*` — see [pages/type.md](pages/type.md)),
`/img/*`, favicons and any unstamped `/_fresh/*` JS chunk never got their real
tier, because `cacheControlFor()` checked "does the response already say
no-store?" _before_ checking whether the path was a recognised
asset/image/static file. `cacheControlFor()` now checks the
asset/image/static-root-file tiers first; only a path that doesn't match any of
them still respects an existing `no-store` (which is how a route's own
deliberate one, like `routes/unsubscribe.tsx`'s, keeps winning).
`lib/cache-control.test.ts` pins both directions: a hashed font/image/favicon/JS
chunk gets its tier even when `current` is already `"no-store"`, and
`/unsubscribe` keeps `no-store` regardless.

The site sends `X-Robots-Tag: noindex` for any status ≥ 400 and
`noindex, nofollow` for `/pay`, `/unsubscribe` and `/subscribe/confirm`
(`routes/_middleware.ts`).
