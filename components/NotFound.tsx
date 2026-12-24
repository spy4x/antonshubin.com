import { Head } from "fresh/runtime"
import { IconSearch } from "@spy4x/preact-icons"
import { notFoundMatches } from "@spy4x/preact-ui/site-search"
import { Layout } from "./Layout.tsx"
import Button from "./Button.tsx"
import { navItemFor } from "../lib/nav.ts"
import { getSearchIndex } from "../lib/search-index.ts"
import { EMAIL_ADDRESS, emailContact } from "../lib/profiles.ts"
import { eventAttrs } from "../lib/analytics.ts"
import TrackPageEvent from "../islands/TrackPageEvent.tsx"

/** The three sections a lost visitor most likely wants, in this order. */
const SECTIONS = ["/work", "/tools", "/blog"]

/** Turns a missing pathname into readable search words for the 404 search button. */
function pathWords(pathname: string): string {
  let decoded = pathname
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    decoded = pathname.replace(/%[0-9a-f]{0,2}/gi, " ")
  }
  return decoded
    .replace(/\.(?:html?|php|aspx?)$/i, "")
    // A section's own name (`/blog/…`) is in no result, so it would empty the search.
    .replace(/^\/(?:blog|work|catalog|tools)\/(?=.)/i, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1)
    .slice(0, 6)
    .join(" ")
}

/**
 * The "page not found" page (#293, #485), for `routes/_404.tsx` and for every
 * `[slug]` route whose slug matches nothing (they answer 404 themselves, so
 * `_404` never sees them). A real title and H1, closest matches from the
 * search index, buttons to the sections people most likely wanted, a search
 * trigger, and an email line. `pathname` is the requested path: a dead link
 * inside a section puts that section's button first. The view counts as
 * `not-found` in Umami (#318), which stores the URL with it.
 */
export function NotFound({ pathname }: { pathname: string }) {
  // A dead link inside a section (`/blog/no-such-post`) most likely wanted
  // that section, so its button comes first, under the nav's own word.
  const section = navItemFor(pathname)
  const matches = notFoundMatches(getSearchIndex(), pathname, 6)
    .filter((m) => m.href !== section?.href)
    .slice(0, 3)
  const words = pathWords(pathname)
  const searchLabel = words ? `Search for “${words}”` : "Search the site"
  const buttons = [
    section
      ? { href: section.href, label: `Back to ${section.label}` }
      : { href: "/", label: "Home" },
    ...SECTIONS
      .map((href) => navItemFor(href)!)
      .filter((item) => item.href !== section?.href)
      .map((item) => ({ href: item.href, label: item.label })),
  ]

  return (
    <Layout currentPath="/404">
      <Head>
        <title>Page not found — Anton Shubin</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div class="max-w-2xl mx-auto py-16 sm:py-24">
        <h1 class="text-3xl sm:text-4xl text-parchment mb-4 text-balance">
          Page not found
        </h1>
        <p class="text-graphite mb-8 max-w-md">
          {matches.length > 0
            ? "The link might be broken, or the page may have been moved."
            : "The link might be broken, or the page may have been moved. These are the places people usually want."}
        </p>

        {matches.length > 0 && (
          <section aria-labelledby="closest-matches" class="mb-8">
            <h2
              id="closest-matches"
              class="text-lg font-semibold text-parchment mb-3"
            >
              Closest matches
            </h2>
            <ul class="flex flex-col gap-1">
              {matches.map((match) => (
                <li key={match.id ?? match.href}>
                  <a
                    href={match.href}
                    aria-current="false"
                    class="flex items-center min-h-11 sm:min-h-9 w-fit rounded-sm text-parchment underline decoration-rule-strong underline-offset-4 hover:decoration-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment"
                  >
                    {match.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div class="flex flex-wrap gap-3">
          <a
            href={`/search?q=${encodeURIComponent(words)}`}
            data-search-trigger
            data-search-query={words}
            aria-current="false"
            class="inline-flex items-center gap-2 min-h-11 sm:min-h-9 px-5 py-2.5 rounded-md border border-rule-strong bg-paper text-parchment font-semibold transition-colors hover:border-parchment hover:bg-lamp focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment"
          >
            <IconSearch aria-hidden="true" class="size-4 shrink-0" />
            <span>{searchLabel}</span>
          </a>
          {buttons.map((b) => (
            <Button key={b.href} href={b.href} size="lg">
              {b.label}
            </Button>
          ))}
        </div>
        <p class="mt-8 text-sm text-graphite">
          Still lost? Email me at{" "}
          <a
            href={emailContact.href}
            {...eventAttrs("outbound", { to: "email" })}
            class="text-parchment underline underline-offset-4"
          >
            {EMAIL_ADDRESS}
          </a>.
        </p>
        <TrackPageEvent name="not-found" />
      </div>
    </Layout>
  )
}
