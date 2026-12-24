import { IconSearch } from "@spy4x/preact-icons"

interface SearchFieldTriggerProps {
  query?: string
  class?: string
}

/**
 * Field-shaped link above list pages (`/blog`, `/work`) that opens the
 * site-wide `SiteSearch` dialog once hydrated, and falls back to `/search?q=`
 * with JavaScript off.
 */
export function SearchFieldTrigger(
  { query = "", class: className = "" }: SearchFieldTriggerProps,
) {
  const href = `/search?q=${encodeURIComponent(query)}`
  return (
    <a
      href={href}
      data-search-trigger
      data-search-query={query}
      aria-label="Search the site"
      aria-current="false"
      class={`flex items-center gap-2.5 min-h-11 sm:min-h-9 w-full max-w-md px-3 rounded-md border border-rule-strong bg-paper text-sm text-graphite transition-colors hover:border-parchment hover:text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment ${className}`}
    >
      <IconSearch aria-hidden="true" class="size-4 shrink-0" />
      <span class="truncate">Search the site…</span>
      <kbd
        aria-hidden="true"
        class="ml-auto hidden [@media(pointer:fine)]:inline-flex items-center rounded border border-rule bg-desk px-1.5 py-0.5 text-xs text-graphite"
      >
        Ctrl K
      </kbd>
    </a>
  )
}
