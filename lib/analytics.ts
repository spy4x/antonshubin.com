/**
 * The site's one list of Umami events (#318) and the only code that talks to
 * Umami. A link or button gets its event through `eventAttrs()`, spread onto
 * the element; an island reports an outcome through `track()`. Event names
 * are a closed list, so a typo fails type checking, and detail goes into
 * properties (`data-umami-event-<key>`) instead of into the name, so Umami can
 * add up "every Book click" across pages. Umami stores the page URL with each
 * event, so no property repeats it.
 */

/** Every event the site sends, in the order of the table in #318. */
export const ANALYTICS_EVENTS = [
  "book",
  "brief",
  "brief-sent",
  "brief-error",
  "call-booked",
  "calendar-shown",
  "calendar-failed",
  "newsletter-signup",
  "outbound",
  "cta",
  "tool-install-copy",
  "demo-play",
  "video",
  "zoom",
  "tool-try",
  "copy",
  "post-read",
  "post-try",
  "case-try",
  "search",
  "search-no-results",
  "not-found",
] as const

/** One of `ANALYTICS_EVENTS`. */
export type AnalyticsEvent = typeof ANALYTICS_EVENTS[number]

/**
 * Where on the page a link sits: the nav, the first screen (`hero`), a fact
 * or price card (`card`), the closing band (`band`), the end of a post
 * (`end`), a line at the top of the main column (`top`), the booking
 * calendar's box and its new-tab link (`calendar`), or anywhere else in the
 * page's own text (`body`).
 */
export const PLACES = [
  "nav",
  "hero",
  "card",
  "band",
  "end",
  "top",
  "calendar",
  "body",
] as const

/** One of `PLACES`. */
export type Place = typeof PLACES[number]

/** Why a brief did not go through: the form refused it, or the server did. */
export type BriefErrorReason = "invalid" | "server"

/** The properties an event can carry; each becomes `data-umami-event-<key>`. */
export interface EventProps {
  place?: Place
  /** The catalog item, project, tool or post the link is about. */
  item?: string
  /**
   * `outbound` only: a short name for where the link goes (`upwork`,
   * `github`, `issues`, `live`, `website`, `registry`, `demo-app` …).
   */
  to?: string
  /** `cta` only: the internal path the link opens. */
  target?: string
  /** `copy` only: which field was copied. */
  field?: string
  /** `brief-error` only. */
  reason?: BriefErrorReason
  /** `brief-sent` only: the catalog slug a prefilled brief was about. */
  service?: string
  /**
   * `tool-try`: which of a tool page's own interactions was used.
   * `post-try`: which component of a post was used (its tag name).
   * `case-try`: which of a case page's interactions was used (`tour`).
   * `tool-install-copy`: which line was copied, where a page has more than
   * one (`install`, `import`).
   */
  part?: string
  /** `case-try` only: the step of the interaction that was picked. */
  step?: string
  /** `search` only: how many rows the last query listed (as a string). */
  results?: string
  /** `search` only: the 1-based position of the chosen row (as a string). */
  position?: string
  /** `search` only: whether the chosen row was an index `"result"` or a `"command"`. */
  kind?: string
  /** `search-no-results` only: the query text (trimmed, capped at 64 chars). */
  query?: string
}

/** The attributes `eventAttrs()` returns, ready to spread onto an element. */
export type EventAttrs =
  & { "data-umami-event": AnalyticsEvent }
  & { [key: `data-umami-event-${string}`]: string }

/**
 * The `data-umami-event` attribute and one `data-umami-event-<key>` per set
 * property, for Umami's own click tracking. Unset properties are left out.
 */
export function eventAttrs(
  name: AnalyticsEvent,
  props: EventProps = {},
): EventAttrs {
  const attrs: EventAttrs = { "data-umami-event": name }
  for (const [key, value] of Object.entries(props)) {
    if (value) attrs[`data-umami-event-${key}`] = String(value)
  }
  return attrs
}

/** Short `to` names for the hosts the site links to most. */
const OUTBOUND_NAMES: Record<string, string> = {
  "github.com": "github",
  "upwork.com": "upwork",
  "youtube.com": "youtube",
  "youtu.be": "youtube",
  "t.me": "telegram",
  "neatsoft.dev": "neatsoft",
  "linkedin.com": "linkedin",
  "x.com": "x",
  "twitter.com": "x",
  "dev.to": "devto",
  "jsr.io": "jsr",
  "npmjs.com": "npm",
}

/** This site's own hosts: a link to one of them is not outbound. */
const OWN_HOSTS = ["antonshubin.com", "www.antonshubin.com"]

/**
 * The `to` property for a link to another site: `email` for `mailto:`, a
 * short name from `OUTBOUND_NAMES`, the first label of one of this site's
 * subdomains (`dash`, `meet`), or else the host without `www.`. Null for
 * a link that stays on this site (a path, a fragment, or this site's host).
 */
export function outboundTo(href: string): string | null {
  if (href.startsWith("mailto:")) return "email"
  if (!/^https?:\/\//i.test(href)) return null
  let host: string
  try {
    host = new URL(href).hostname.toLowerCase()
  } catch {
    return null
  }
  if (OWN_HOSTS.includes(host)) return null
  const bare = host.replace(/^www\./, "")
  if (bare.endsWith(`.${OWN_HOSTS[0]}`)) return bare.split(".")[0]
  return OUTBOUND_NAMES[bare] ?? bare
}

/** The written brief: on the booking page, or the home page's form. */
const BRIEF_HREF = /^\/(?:book(?:\?[^#]*)?#brief|#audit-form)$/
/** The booking page itself. */
const BOOK_HREF = /^\/book(?:\?[^#]*)?$/

/**
 * The event for a link given only its `href`: `outbound` (with `to` and
 * `item`) for another site, `brief` or `book` (with `place` and `item`) for
 * the brief or the booking page, and `cta` (with `place` and `target`) for
 * any other page here. `to` overrides the name `outboundTo()` would pick.
 */
export function linkEvent(
  href: string,
  props: Pick<EventProps, "place" | "item" | "to"> = {},
): EventAttrs {
  const to = outboundTo(href)
  if (to) {
    return eventAttrs("outbound", { to: props.to ?? to, item: props.item })
  }
  const place = props.place ?? "body"
  if (BRIEF_HREF.test(href)) {
    return eventAttrs("brief", { place, item: props.item })
  }
  if (BOOK_HREF.test(href)) {
    return eventAttrs("book", { place, item: props.item })
  }
  return eventAttrs("cta", { place, target: href })
}

/** Umami's tracker, when the page loaded it (never for crawlers, `/pay` or `/unsubscribe`). */
interface UmamiGlobal {
  umami?: { track?: (name: string, data?: Record<string, string>) => void }
}

// Bound memory even if the async script never answers.
const pending: (() => void)[] = []

/**
 * Send now or once the tracker runs. A missing or blocked tracker must
 * never break the page. Omit unset properties as in `eventAttrs()`.
 */
export function track(name: AnalyticsEvent, props: EventProps = {}): void {
  const data: Record<string, string> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value) data[key] = String(value)
  }
  function sendIfReady(): boolean {
    try {
      const umami = (globalThis as UmamiGlobal).umami
      if (!umami?.track) return false
      if (Object.keys(data).length > 0) umami.track(name, data)
      else umami.track(name)
    } catch {
      // A failed event must not prevent the next one.
    }
    return true
  }

  if (sendIfReady()) return
  if (typeof document === "undefined" || document.readyState === "complete") {
    return
  }
  if (!pending.length) {
    const script = document.querySelector("script[data-website-id]")
    if (!script) return
    script.addEventListener("load", () => {
      for (const deliver of pending.splice(0)) deliver()
    }, { once: true })
    script.addEventListener("error", () => {
      pending.length = 0
    }, { once: true })
  }
  if (pending.length < 64) pending.push(sendIfReady)
}

/** The `post-try` events this page view has sent, as `item` and `part`. */
const postTries = new Set<string>()

/**
 * Sends `post-try` (#537) the first time a reader uses a post's component in
 * this page view, and nothing after that. A component calls it on every
 * input; `item` is the post's slug and `part` the component's tag name. It
 * takes no other value, so nothing the reader entered reaches analytics.
 */
export function trackPostTry(item: string, part: string): void {
  const key = `${item}\n${part}`
  if (postTries.has(key)) return
  postTries.add(key)
  track("post-try", { item, part })
}

/** The `case-try` events this page view has sent, as `item`, `part` and `step`. */
const caseTries = new Set<string>()

/**
 * Sends `case-try` (#523) the first time a visitor picks a step of a case
 * page's interaction in this page view, and nothing for that step after
 * that: `item` is the project's slug, `part` the interaction, `step` the
 * step's id.
 */
export function trackCaseTry(item: string, part: string, step: string): void {
  const key = `${item}\n${part}\n${step}`
  if (caseTries.has(key)) return
  caseTries.add(key)
  track("case-try", { item, part, step })
}

/**
 * The local-storage key Umami's tracker checks before every page view and
 * event: while it holds any value, the tracker sends nothing from this
 * browser. `/privacy` offers it as a button (`islands/AnalyticsOptOut.tsx`).
 */
export const ANALYTICS_OPT_OUT_KEY = "umami.disabled"

/**
 * True when this browser has switched the counting off: the key holds a
 * non-empty value, the tracker's own test. False when storage is blocked.
 */
export function analyticsOptedOut(): boolean {
  try {
    return Boolean(localStorage.getItem(ANALYTICS_OPT_OUT_KEY))
  } catch {
    return false
  }
}

/**
 * Switches the counting off or back on for this browser. Returns false when
 * the browser refused to store the choice (a private window, blocked site
 * data), in which case nothing changed.
 */
export function setAnalyticsOptOut(off: boolean): boolean {
  try {
    if (off) localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1")
    else localStorage.removeItem(ANALYTICS_OPT_OUT_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * Pages that never load the tracker: `/unsubscribe` carries a working
 * unsubscribe token in its URL, `/subscribe/confirm` a confirmation token that
 * holds the address, and `/pay` holds bank details. Umami stores the full URL
 * of every page view.
 */
export const UNTRACKED_PATHS = ["/unsubscribe", "/subscribe/confirm", "/pay"]

/** False for a path in `UNTRACKED_PATHS`, with or without a trailing slash. */
export function analyticsAllowed(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
  return !UNTRACKED_PATHS.includes(path)
}
