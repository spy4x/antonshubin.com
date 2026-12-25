import { Head } from "fresh/runtime"
import { define } from "../lib/utils.ts"
import { getBreadcrumb, head } from "../lib/head.ts"
import { SEOHead } from "../components/SEOHead.tsx"
import { Breadcrumb } from "../components/Breadcrumb.tsx"
import { Layout } from "../components/Layout.tsx"
import { getSearchIndex } from "../lib/search-index.ts"
import { SCHEDULE_URL } from "../lib/config.ts"
import { BOOK_LABEL, BRIEF_LABEL, contactHref } from "../lib/nav.ts"
import { searchPage } from "@spy4x/preact-ui/site-search"
import { IconSearch } from "@spy4x/preact-icons"

const BASE = "https://antonshubin.com"

const SUGGESTIONS = (scheduleUrl: string) => [
  { label: "Work", href: "/work" },
  { label: "Services", href: "/catalog" },
  { label: "Writing", href: "/blog" },
  {
    label: scheduleUrl ? BOOK_LABEL : BRIEF_LABEL,
    href: contactHref(scheduleUrl),
  },
]

export default define.page(function Search(ctx) {
  const query = ctx.url.searchParams.get("q") ?? ""
  const trimmed = query.trim()

  head.value = {
    ...head.value,
    title: "Search — Anton Shubin",
    pageName: "Search",
    description: "Search pages, blog posts, client work, services and tools.",
    canonical: `${BASE}/search`,
    ogType: "website",
  }

  const results = searchPage(getSearchIndex(), query, {
    labels: {
      empty: (q) =>
        `No results for “${q.trim()}”. Check the spelling, or try “SaaS”, “self-hosting” or “tools”.`,
      tryInstead: "Try instead",
    },
    suggestions: SUGGESTIONS(SCHEDULE_URL),
  })

  return (
    <Layout currentPath="/search">
      <SEOHead />
      <Head>
        <meta name="robots" content="noindex, follow" />
      </Head>
      <Breadcrumb items={getBreadcrumb(head.value.canonical, "Search")} />
      <div class="max-w-2xl mx-auto py-4 sm:py-8">
        <h1 class="text-3xl sm:text-4xl text-parchment mb-6">Search</h1>
        <form method="get" action="/search" role="search" class="mb-8">
          <label
            for="site-search-input"
            class="block text-sm font-semibold text-parchment mb-2"
          >
            Search pages, posts, work and tools
          </label>
          <div class="flex flex-col sm:flex-row gap-3">
            <div class="relative flex-1">
              <IconSearch
                aria-hidden="true"
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-graphite"
              />
              <input
                id="site-search-input"
                type="search"
                name="q"
                value={query}
                placeholder="Try “SaaS”, “self-hosting” or “tools”"
                autocomplete="off"
                class="w-full min-h-11 rounded-md border border-rule-strong bg-paper pl-10 pr-3 py-2 text-parchment placeholder:text-graphite focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment"
              />
            </div>
            <button
              type="submit"
              class="min-h-11 px-5 rounded-md border border-rule-strong bg-lamp text-parchment font-semibold hover:border-parchment hover:bg-paper transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment"
            >
              Search
            </button>
          </div>
        </form>

        {trimmed === ""
          ? (
            <p class="text-graphite">
              Type a word or phrase above to search pages, posts, work and
              tools.
            </p>
          )
          : results}
      </div>
    </Layout>
  )
})
