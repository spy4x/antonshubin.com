import { define } from "../lib/utils.ts"
import { UMAMI_ID, UMAMI_PRECONNECT_ORIGIN, UMAMI_URL } from "../lib/config.ts"
import { resetHead } from "../lib/head.ts"
import { referrerPolicyFor } from "../lib/referrer.ts"
import { isBot } from "../lib/bots.ts"
import { analyticsAllowed } from "../lib/analytics.ts"

export default define.page(function App({ Component, req }) {
  resetHead()

  // Known bots (issue #179) get no analytics script: deciding here, before
  // anything renders, means no regex rewriting the response body afterward.
  const isCrawler = isBot(req.headers.get("user-agent") || "")
  // `/unsubscribe` and `/pay` never load it either (#318): Umami stores each
  // page view's full URL, and the unsubscribe link's token is a credential.
  const tracked = !isCrawler && analyticsAllowed(new URL(req.url).pathname)

  const referrer = referrerPolicyFor(new URL(req.url).pathname)

  return (
    <html lang="en" class="h-full bg-ink">
      <head>
        <meta charset="utf-8" />
        {referrer && <meta name="referrer" content={referrer} />}
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, viewport-fit=cover"
        />
        <meta name="theme-color" content="#15120f" />

        {
          /* Minimal critical CSS to prevent FOUC while CSS loads. Its
            `.sr-only` rule is unlayered, so it would beat Tailwind's layered
            `focus:not-sr-only` and keep the skip link hidden on focus (#293);
            `:not(:focus)` leaves a focused element to Tailwind. */
        }
        <style>
          {`html,body{background-color:#15120f}body{color:#efebe2}.sr-only:not(:focus){position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border-width:0}`}
        </style>

        {
          /* No font preload (#184 review): measured, interleaved,
            fresh-browser-per-sample comparisons proved both preloads made
            the home page's LCP worse — CPU-only and slow-network alike —
            even deprioritized with fetchpriority="low", because the home
            page's LCP element was then the hero <img fetchpriority="high">,
            not text, and any extra early request competes with it. On a
            phone it is now the H1, painted in its fallback face before any font
            arrives (docs/pages/type.md, #874).
            See scripts/lcp.ts's docs and the PR body for the numbers.
            font-display: swap plus assets/styles.css's size-adjusted
            fallback faces are what keep text visible immediately and the
            layout stable once the real fonts arrive instead. */
        }

        {/* Favicon + Apple Touch Icons (modern sizes only) */}
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href="/favicon-32x32.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="96x96"
          href="/favicon-96x96.png"
        />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="/apple-icon-180x180.png"
        />

        {/* PWA */}
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable" content="yes" />

        {/* RSS feed discovery */}
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Anton Shubin — Writing"
          href="https://antonshubin.com/rss.xml"
        />

        {/* Analytics — skipped for known bots and untracked pages, see above */}
        {UMAMI_URL && UMAMI_ID && tracked && (
          <>
            {UMAMI_PRECONNECT_ORIGIN && (
              <>
                <link rel="preconnect" href={UMAMI_PRECONNECT_ORIGIN} />
                <link rel="dns-prefetch" href={UMAMI_PRECONNECT_ORIGIN} />
              </>
            )}
            {
              /* `data-domains` keeps a copy of this build served on another
                host (staging, a preview, a local run) with the real id out of
                the live numbers (#419). */
            }
            <script
              defer
              src={UMAMI_URL}
              data-website-id={UMAMI_ID}
              data-domains="antonshubin.com"
              data-performance="true"
              // What was typed on `/search` is in its address (#485).
              data-exclude-search={/^\/search\/*$/.test(
                  new URL(req.url).pathname,
                )
                ? "true"
                : undefined}
            />
          </>
        )}
      </head>
      {/* min-h, never h: while a dialog locks scrolling, a body of fixed height clips the page to one screen and loses the scroll position. */}
      <body class="min-h-full">
        <Component />
      </body>
    </html>
  )
})
