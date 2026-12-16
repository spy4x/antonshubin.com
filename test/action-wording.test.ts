// Guards #190's "one wording per action": every link or button that books
// the call says `BOOK_LABEL`, and every one that opens the written brief
// says `BRIEF_LABEL`, on every sitemap page, `/pay`, the not-found page and
// both llms files. A third wording ("Book a call", "Book a free intro call",
// "Send me your idea") fails here, named with its page. The allowed
// exceptions are listed below with their reason, and each must still be on
// its page, so the list cannot go stale.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "./harness.ts"
import { visibleText } from "./html.ts"
import { BOOK_LABEL, BRIEF_LABEL, CONTACT_LABEL } from "../lib/nav.ts"
import { NEW_TAB_LABEL } from "../lib/meet-embed.ts"
import { decapitalize } from "../lib/promises.ts"

/** RFC 2606 host — never a real scheduler. */
const SCHEDULE = "https://meet.example.com"
const SITE = "https://antonshubin.com"

/** Wordings any booking or brief control may use, on any page. */
const BOOK_WORDINGS = [BOOK_LABEL, decapitalize(BOOK_LABEL)]
const BRIEF_WORDINGS = [BRIEF_LABEL, decapitalize(BRIEF_LABEL)]

/**
 * The navigation's entry for the booking page (#529), on every page in the
 * rail, the More sheet and the phone header: it names a place, not the
 * action, so it is allowed only in the navigation, on every page, rather
 * than page by page in `EXCEPTIONS`; in the page or the footer it fails
 * (#534). It goes to `/book`, or to the brief without a scheduler.
 */
const NAV_WORDINGS = [CONTACT_LABEL]

/**
 * Controls that reach the booking page or the brief with other words, on
 * purpose. Each is `<page> | <label>`.
 */
const EXCEPTIONS: Record<string, string> = {
  "/book | Skip the calendar":
    "the keyboard skip link names what it skips; the visible link beside it says BRIEF_LABEL",
  "/book | Send my brief":
    "the form's submit button sends the brief, it does not open it",
  "/ | Send my brief":
    "the form's submit button sends the brief, it does not open it",
  "/ | Ask about a team set-up":
    "the team set-up line's own ask (#615): a brief about a different offer than the call",
  "/pay | From outside US? Contact me":
    "a payment question, not a booking; it links the page that lists email and Telegram",
  "/tools | Open my live booking page":
    "mig's running instance, the hub card's live link",
  "/tools/mig | Open my live booking page":
    "mig's running instance, the tool page's live link",
  "/tools/mig | Load my calendar here":
    "loads the same calendar in place on the tool page (#457); without JavaScript it opens /book#book",
  "/blog/mig-tiny-self-hosted-scheduler | Open my live booking page":
    "mig's running instance, the post's live link read from lib/tools.ts",
  "/blog/code-audit-ai-built-app | Open my live booking page":
    "mig's running instance, the post's live link read from lib/tools.ts",
  "/blog/mig-tiny-self-hosted-scheduler | /book":
    "a post's own prose, which prints the path",
}

type Kind = "book" | "brief" | "other"

/** What a control does, from its href, or from its words when it has none. */
function kind(href: string | undefined, label: string): Kind {
  const path = href?.replace(SITE, "")
  if (path !== undefined) {
    if (/^\/book(\?[^#]*)?#brief$|^#brief$|^\/?#audit-form$/.test(path)) {
      return "brief"
    }
    if (
      /^\/book(\?[^#]*)?(#book)?$|^#book$/.test(path) ||
      path.startsWith(SCHEDULE)
    ) {
      return "book"
    }
  }
  if (/^book\b/i.test(label)) return "book"
  if (/^send\b.*\bbrief\b/i.test(label)) return "brief"
  return "other"
}

/** Every `<a>` and `<button>` whose words or target book the call or open the brief. */
function actionControls(
  html: string,
): Array<{ kind: Kind; label: string; at: number }> {
  const found: Array<{ kind: Kind; label: string; at: number }> = []
  for (const m of html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const label = visibleText(m[3]).replace(/\s*\(opens in a new tab\)$/, "")
    const href = m[2].match(/\shref="([^"]*)"/)?.[1]
    const k = kind(href, label)
    if (k !== "other") found.push({ kind: k, label, at: m.index })
  }
  return found
}

/** The pages to scan: the sitemap, `/pay` and a not-found URL. */
async function pagePaths(
  site: Awaited<ReturnType<typeof startSite>>,
): Promise<string[]> {
  const sitemap = await site.html("/sitemap.xml")
  const paths = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)]
    .map((m) => new URL(m[1]).pathname)
  return [...paths, "/pay", "/no-such-page"]
}

/** Scans every page and returns the controls using a wording outside `allowed`. */
async function strayWordings(
  site: Awaited<ReturnType<typeof startSite>>,
  allowed: Record<Exclude<Kind, "other">, string[]>,
  seenExceptions: Set<string>,
): Promise<string[]> {
  const stray: string[] = []
  for (const path of await pagePaths(site)) {
    const res = await site.get(path)
    const html = await res.text()
    // The page and the footer, as `mainContent()` in test/html.ts cuts them:
    // Contact is allowed only outside it, in the navigation.
    const pageStart = html.indexOf(`id="main-content"`)
    const pageEnd = html.indexOf(`data-e2e="rail-shell-dock"`, pageStart)
    assert(pageStart > 0 && pageEnd > pageStart, `${path}: no page content`)
    for (const { kind, label, at } of actionControls(html)) {
      const inPage = at > pageStart && at < pageEnd
      const words = inPage
        ? allowed[kind as "book" | "brief"]
        : [...allowed[kind as "book" | "brief"], ...NAV_WORDINGS]
      if (words.includes(label)) continue
      const key = `${path} | ${label}`
      if (key in EXCEPTIONS) {
        seenExceptions.add(key)
        continue
      }
      stray.push(`${key} (${kind})`)
    }
  }
  return stray
}

Deno.test("every booking and brief control uses one of the two wordings, with a scheduler", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const seen = new Set<string>()
    const stray = await strayWordings(
      site,
      {
        // The scheduler's own page in a new tab is the one other booking link.
        book: [...BOOK_WORDINGS, NEW_TAB_LABEL],
        brief: BRIEF_WORDINGS,
      },
      seen,
    )
    assertEquals(stray, [], "a third booking or brief wording")
    assertEquals(
      Object.keys(EXCEPTIONS).filter((k) => !seen.has(k)),
      [],
      "an exception no page shows any more: drop it from EXCEPTIONS",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("without a scheduler, the nav's Contact opens the brief and the brief keeps its one wording", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  try {
    const stray = await strayWordings(
      site,
      {
        book: BOOK_WORDINGS,
        brief: BRIEF_WORDINGS,
      },
      new Set(),
    )
    assertEquals(stray, [], "a third booking or brief wording")
  } finally {
    await site.stop()
  }
})

Deno.test("both llms files book the call and send the brief in the two wordings only", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const stray: string[] = []
    for (const path of ["/llms.txt", "/llms-full.txt"]) {
      // Blog post descriptions are article text, not the site's actions.
      const text = (await site.html(path)).split("\n")
        .filter((line) => !line.includes("/blog/")).join("\n")
      for (const m of text.matchAll(/\bbook(?: [\w-]+){0,4} call\b/gi)) {
        if (m[0].toLowerCase() !== BOOK_LABEL.toLowerCase()) {
          stray.push(`${path}: ${m[0]}`)
        }
      }
      for (const m of text.matchAll(/\bsend(?: [\w-]+){0,3} brief\b/gi)) {
        if (m[0].toLowerCase() !== BRIEF_LABEL.toLowerCase()) {
          stray.push(`${path}: ${m[0]}`)
        }
      }
    }
    assertEquals(stray, [], "a third booking or brief wording in an llms file")
  } finally {
    await site.stop()
  }
})

/** The opening tag of every anchor that carries `data-primary-book`. */
function primaryBookTags(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0])
    .filter((tag) => tag.includes("data-primary-book"))
}

Deno.test("every primary Book link goes to /book in the same tab, on every page", async () => {
  for (
    const [scheduleUrl, hrefs] of [[SCHEDULE, ["/book"]], ["", [
      "/book",
      "/book#brief",
    ]]] as const
  ) {
    const site = await startSite({ env: { SCHEDULE_URL: scheduleUrl } })
    try {
      let seen = 0
      for (const path of await pagePaths(site)) {
        const res = await site.get(path)
        for (const tag of primaryBookTags(await res.text())) {
          seen++
          assert(
            hrefs.some((href) => tag.includes(`href="${href}"`)),
            `${path} (SCHEDULE_URL "${scheduleUrl}"): Book does not go to /book: ${tag}`,
          )
          assert(
            !tag.includes("target="),
            `${path}: Book opens a new tab: ${tag}`,
          )
        }
      }
      // Without a scheduler only the pages that pass their own target
      // (the booking page itself, How I work) still render Book.
      const least = scheduleUrl ? 20 : 3
      assert(seen > least, `only ${seen} primary Book links found`)
    } finally {
      await site.stop()
    }
  }
})

Deno.test("no page or llms file calls the free offer an audit or links /#audit-form", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const stray: string[] = []
    const paths = [...await pagePaths(site), "/llms.txt", "/llms-full.txt"]
    for (const path of paths) {
      const html = await (await site.get(path)).text()
      // The home page's own in-page `#audit-form` anchor is fine; a link to
      // the home page's form from anywhere else is not.
      if (/(?:^|[("'\s])(?:https?:\/\/[^/\s"')]+)?\/#audit-form/.test(html)) {
        stray.push(`${path}: links /#audit-form`)
      }
      if (/free architecture audit/i.test(html)) {
        stray.push(`${path}: says "free architecture audit"`)
      }
    }
    assertEquals(stray, [], "the free offer has one name, the written brief")
  } finally {
    await site.stop()
  }
})
