import { copyToClipboard } from "@spy4x/platform/browser/clipboard"
import { useEffect, useMemo } from "preact/hooks"
import {
  openSiteSearch,
  SiteSearch,
  type SiteSearchCommand,
  type SiteSearchEvent,
} from "@spy4x/preact-ui/site-search"
import { Toastr } from "@spy4x/preact-ui/toastr"
import { createToastStore } from "@spy4x/preact-signals/toast"
import { track } from "../lib/analytics.ts"
import {
  BOOK_HREF,
  BOOK_LABEL,
  BRIEF_LABEL,
  contactHref,
  WRITE_FALLBACK_HREF,
} from "../lib/nav.ts"

export interface LatestPostItem {
  slug: string
  title: string
  dateLabel: string
}

export interface SiteSearchHostProps {
  scheduleUrl: string
  emailAddress: string
  githubUrl: string
  linkedinUrl: string
  latestPosts: LatestPostItem[]
  /** The keys that open it: `searchHotkeys()` in `lib/nav.ts`. */
  hotkeys: string[]
}

const GROUP_ORDER = [
  "Work",
  "Services",
  "Writing",
  "Tools",
  "Pages",
  "Sections",
] as const

/**
 * Opens `href` in this tab. A jump within this page also moves focus to its
 * target: with focus nowhere, the closing dialog would hand it back to the
 * control that opened it and scroll the page back there.
 */
function go(href: string): void {
  const { origin, pathname } = globalThis.location
  const url = new URL(href, origin)
  globalThis.location.assign(href)
  if (url.pathname !== pathname || url.hash === "") return
  const target = document.getElementById(url.hash.slice(1))
  if (target === null) return
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1
  target.focus({ preventScroll: true })
}

function openExternal(href: string): void {
  globalThis.open(href, "_blank", "noopener")
}

function reportSearch(event: SiteSearchEvent): void {
  if (event.query !== "" && event.results === 0) {
    track("search-no-results", { query: event.query })
    return
  }
  if (event.query !== "" || event.chosenPosition !== undefined) {
    track("search", {
      results: String(event.results),
      ...(event.chosenPosition !== undefined
        ? { position: String(event.chosenPosition) }
        : {}),
      ...(event.chosenKind ? { kind: event.chosenKind } : {}),
    })
  }
}

/**
 * Single site-wide `SiteSearch` dialog mounted once per page by `Layout.tsx`.
 * Its own trigger is hidden (`class="hidden"`) because visible triggers live
 * in the server-rendered rail, phone tab bar, `/blog`, `/work` and 404 page;
 * plain left-clicks on `[data-nav-search]` or `[data-search-trigger]` open
 * this dialog via `openSiteSearch()`.
 */
export default function SiteSearchHost(
  { scheduleUrl, emailAddress, githubUrl, linkedinUrl, latestPosts, hotkeys }:
    SiteSearchHostProps,
) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      ) {
        return
      }
      const target = event.target
      if (!(target instanceof Element)) return
      const trigger = target.closest(
        "[data-nav-search], [data-search-trigger]",
      )
      if (!(trigger instanceof HTMLElement)) return
      const query = trigger.dataset.searchQuery ?? ""
      if (openSiteSearch(query)) {
        event.preventDefault()
      }
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [])

  const toasts = useMemo(() => createToastStore(), [])
  // The palette has closed by the time a command runs, so a toast says how
  // the copy went. A failure stays until dismissed: the visitor acts on it.
  const copy = async (text: string, done: string, failed: string) => {
    if (await copyToClipboard(text)) {
      toasts.success({ title: "", body: done })
    } else toasts.error({ title: "", body: failed, duration: 0 })
  }

  const commands: SiteSearchCommand[] = [
    {
      id: "suggest:work",
      label: "Work",
      detail: "Client projects and case studies",
      group: "Suggested",
      run: () => go("/work"),
    },
    {
      id: "suggest:services",
      label: "Services",
      detail: "Offers, scope and pricing",
      group: "Suggested",
      run: () => go("/catalog"),
    },
    ...latestPosts.map((post) => ({
      id: `suggest:post:${post.slug}`,
      label: post.title,
      detail: post.dateLabel,
      group: "Suggested",
      run: () => go(`/blog/${post.slug}`),
    })),
    ...(scheduleUrl
      ? [{
        id: "action:book",
        label: BOOK_LABEL,
        group: "Actions",
        aliases: ["book a call", "call", "meeting", "consult", "созвон"],
        run: () => go("/book"),
      }]
      : []),
    {
      id: "action:brief",
      label: BRIEF_LABEL,
      group: "Actions",
      aliases: ["brief", "quote", "hire"],
      // With a calendar the brief has its own heading further down.
      run: () =>
        go(scheduleUrl ? `${BOOK_HREF}#brief-heading` : WRITE_FALLBACK_HREF),
    },
    {
      id: "action:email",
      label: "Email me",
      detail: emailAddress,
      group: "Actions",
      aliases: ["email anton", "mail", "contact"],
      run: () => go(`mailto:${emailAddress}`),
    },
    {
      id: "action:copy-email",
      label: "Copy my email address",
      detail: emailAddress,
      group: "Actions",
      aliases: ["copy email"],
      run: () =>
        void copy(
          emailAddress,
          "Copied my email address.",
          `Couldn't copy. My email address is ${emailAddress}.`,
        ),
    },
    {
      id: "action:newsletter",
      label: "Subscribe to the newsletter",
      detail: "Weekly at most, when there is a new post",
      group: "Actions",
      aliases: ["newsletter", "subscribe"],
      run: () => go("/blog#newsletter-heading"),
    },
    {
      id: "action:rss",
      label: "Open the RSS feed",
      detail: "/rss.xml",
      group: "Actions",
      aliases: ["rss", "feed"],
      run: () => go("/rss.xml"),
    },
    {
      id: "action:github",
      label: "Open GitHub",
      detail: "github.com/spy4x",
      group: "Actions",
      aliases: ["github", "code", "repos"],
      run: () => openExternal(githubUrl),
    },
    {
      id: "action:linkedin",
      label: "Open LinkedIn",
      detail: "linkedin.com/in/anton-shubin",
      group: "Actions",
      aliases: ["linkedin"],
      run: () => openExternal(linkedinUrl),
    },
    {
      id: "action:copy-url",
      label: "Copy link to this page",
      group: "Actions",
      aliases: ["copy link", "copy url", "share"],
      run: () =>
        void copy(
          globalThis.location.href,
          "Copied the link to this page.",
          "Couldn't copy. Copy the link from the address bar.",
        ),
    },
  ]

  const fallback: SiteSearchCommand[] = [
    {
      id: "fallback:contact",
      label: scheduleUrl ? BOOK_LABEL : BRIEF_LABEL,
      run: () => go(contactHref(scheduleUrl)),
    },
    {
      id: "fallback:email",
      label: "Email me",
      detail: emailAddress,
      aliases: ["email anton"],
      run: () => go(`mailto:${emailAddress}`),
    },
  ]

  return (
    <>
      <SiteSearch
        src="/search.json"
        fetch={(url) => fetch(url)}
        hotkeys={hotkeys}
        groupOrder={GROUP_ORDER}
        searchPage="/search?q="
        commands={commands}
        fallback={fallback}
        onSearched={reportSearch}
        class="hidden"
        labels={{
          search: "Site search",
          placeholder: "Search the site…",
          empty: (query) =>
            query.trim()
              ? `No results for “${query.trim()}”. Try “SaaS”, “self-hosting” or “tools”, or pick an action below.`
              : "Type a word to search pages, posts, work and tools.",
          error:
            "Couldn't load search results. Check your connection and try again, or reload the page.",
        }}
      />
      {/* At the top, clear of the phone tab bar. */}
      <Toastr
        toasts={toasts.list.value}
        onDismiss={toasts.remove}
        corner="top-right"
      />
    </>
  )
}
