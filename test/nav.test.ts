// Guards for #529: the navigation holds no call to action. Contact, the
// booking page as an ordinary destination, sits in the rail's bottom zone,
// the More sheet and the phone header on every page, and falls back to the
// brief when there is no booking link. Guards for #433: the library `Rail`'s
// tab bar, More sheet and portrait cell hold what the spec lists. Reads the
// built site through test/harness.ts — see docs/testing.md "Rendered-page
// tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { type Site, startSite } from "./harness.ts"
import {
  mainContent,
  moreSheet,
  phoneHeader,
  railBottom,
  railColumn,
  railTop,
  tabBar,
  visibleText,
} from "./html.ts"

const SCHEDULE_URL = "https://meet.example.com/book"

/** Every page in the sitemap, plus `/pay`, which the sitemap leaves out. */
async function allPaths(site: Site): Promise<string[]> {
  const sitemap = await site.html("/sitemap.xml")
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => new URL(m[1]).pathname)
  assert(paths.length > 10, "sitemap looks empty")
  return [...paths, "/pay"]
}

/** The anchors in `html` whose opening tag carries `marker`: `{ tag, text }` each. */
function links(html: string, marker: string): { tag: string; text: string }[] {
  return [...html.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/g)]
    .filter((m) => m[1].includes(marker))
    .map((m) => ({ tag: m[1], text: visibleText(m[2]) }))
}

/** Every navigation surface of `html`: the rail, its bottom zone, the tab bar and the More sheet. */
function navSurfaces(html: string): string {
  return railColumn(html) + railBottom(html) + tabBar(html) + moreSheet(html)
}

/**
 * Checks Contact on every page: once in the rail's bottom zone, once in the
 * More sheet, once in the phone header, nowhere else in the navigation,
 * going to `href` in the same tab. The rail's and the sheet's are current
 * only on /book; the header's never is (#561): on a phone the More tab is
 * the page's one mark.
 */
async function assertContact(site: Site, href: string): Promise<void> {
  for (const path of await allPaths(site)) {
    const html = await site.html(path)
    const nav = [
      ...links(railBottom(html), "data-nav-contact"),
      ...links(moreSheet(html), "data-nav-contact"),
    ]
    const header = links(phoneHeader(html), "data-header-contact")
    assertEquals(nav.length, 2, `${path}: Contact in rail and sheet`)
    assertEquals(header.length, 1, `${path}: Contact in the phone header`)
    assertEquals(
      links(railColumn(html) + tabBar(html), "data-nav-contact").length,
      0,
      `${path}: Contact among the destinations or tabs`,
    )
    for (const link of [...nav, ...header]) {
      assert(link.tag.includes(`href="${href}"`), `${path}: ${link.tag}`)
      assert(!link.tag.includes("target="), `${path}: ${link.tag}`)
      assertEquals(link.text, "Contact", `${path}: reads "${link.text}"`)
      assertEquals(
        link.tag.match(/aria-current="([^"]*)"/)?.[1],
        path === "/book" && !header.includes(link) ? "page" : "false",
        `${path}: Contact is current only in the rail and sheet on /book: ${link.tag}`,
      )
    }
  }
}

Deno.test("Contact goes to /book from the rail's bottom, the More sheet and the phone header on every page", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    await assertContact(site, "/book")
  } finally {
    await site.stop()
  }
})

Deno.test("Contact goes to the brief on /book when SCHEDULE_URL is unset", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  try {
    await assertContact(site, "/book#brief")
    assert(
      (await site.html("/book")).includes(`id="brief"`),
      "/book lost its brief anchor",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("no navigation entry is a Book call to action, on any page", async () => {
  for (const scheduleUrl of [SCHEDULE_URL, ""]) {
    const site = await startSite({ env: { SCHEDULE_URL: scheduleUrl } })
    try {
      for (const path of await allPaths(site)) {
        const nav = navSurfaces(await site.html(path))
        assert(nav.length > 0, `${path}: no navigation found`)
        assert(
          !nav.includes("data-primary-book"),
          `${path} (SCHEDULE_URL "${scheduleUrl}"): a Book action in the nav`,
        )
        assertEquals(
          links(nav, "href=").filter((l) => /^Book\b|^Write$/.test(l.text)),
          [],
          `${path}: an entry still says Book or Write`,
        )
      }
    } finally {
      await site.stop()
    }
  }
})

/** The visible label of each entry in `html`, in order: links and the More button. */
function entryLabels(html: string): string[] {
  return [...html.matchAll(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1>/g)]
    .map((m) => visibleText(m[2]))
}

Deno.test("the phone tab bar is Work, Services, Search, Writing, More", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    assertEquals(entryLabels(tabBar(await site.html("/"))), [
      "Work",
      "Services",
      "Search",
      "Writing",
      "More",
    ])
  } finally {
    await site.stop()
  }
})

Deno.test("the More sheet lists Home, About, Tools, How I work, Infrastructure, Contact", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    const sheet = moreSheet(await site.html("/"))
    const links = [...sheet.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((m) =>
      m[1]
    )
    assertEquals(links, [
      "/",
      "/about",
      "/tools",
      "/how-i-work",
      "/infrastructure",
      "/book",
    ])
  } finally {
    await site.stop()
  }
})

Deno.test("the rail's portrait is a library entry linking home with no tooltip", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    const html = await site.html("/blog")
    // From the end of the top zone's opening tag to the column's list.
    const start = html.indexOf(">", html.indexOf(`data-e2e="rail-shell-top"`))
    const top = html.slice(start + 1, html.indexOf("<nav", start))
    // `RailEntry` draws it, so it is a cell like every other rail entry.
    assert(
      /<a\b(?=[^>]*href="\/")(?=[^>]*data-e2e="rail-shell-entry")[^>]*>/
        .test(top),
      top,
    )
    assert(
      top.includes("photo-64.webp"),
      "the portrait is not in the top zone",
    )
    assert(top.includes("Anton"), top)
    assert(
      /<a\b(?=[^>]*href="\/search")(?=[^>]*data-nav-search)[^>]*>/.test(top),
      "Search is not in the top zone",
    )
    assert(!top.includes("data-rail-tip"), "the portrait draws a tooltip")
  } finally {
    await site.stop()
  }
})

/**
 * The navigation entries in `html` that read as current (#561): a link or
 * button with `aria-current` "page" or "true", or holding the library's
 * current bar (`data-current-bar`), which marks the More tab, a button with
 * no `aria-current` of its own. Each entry counts once.
 */
function currentEntries(html: string): string[] {
  return [...html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)]
    .filter((m) =>
      /aria-current="(page|true)"/.test(m[2]) ||
      m[3].includes("data-current-bar")
    )
    .map((m) => m[0].slice(0, m[0].indexOf(">") + 1))
}

/** Pages no navigation list includes: neither screen size marks anything on them. */
const UNLISTED = new Set([
  "/why-not-just-ai",
  "/saas-architecture-guide",
  "/privacy",
  "/pay",
])

Deno.test("every page has exactly one current mark on desktop and one on a phone", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    const paths = await allPaths(site)
    for (const path of UNLISTED) {
      assert(paths.includes(path), `${path} is no longer a page`)
    }
    for (const path of paths) {
      const html = await site.html(path)
      const expected = UNLISTED.has(path) ? 0 : 1
      const desktop = currentEntries(
        railTop(html) + railColumn(html) + railBottom(html),
      )
      assertEquals(desktop.length, expected, `${path}: desktop ${desktop}`)
      const phone = currentEntries(tabBar(html) + phoneHeader(html))
      assertEquals(phone.length, expected, `${path}: phone ${phone}`)
    }
  } finally {
    await site.stop()
  }
})

/**
 * The links of the page and the footer (`mainContent`) that carry a current
 * mark, as `{ path, tag }`. Fresh's renderer marks a link with no
 * `aria-current` of its own, so these must set "false" (#692).
 */
function currentOutsideNav(path: string, html: string): string[] {
  let content = mainContent(html)
  // On /blog and /blog/topic/<id>, the Topics LinkChips filter row marks the
  // active chip with aria-current="page" (docs/pages/navigation.md).
  if (path === "/blog" || path.startsWith("/blog/topic/")) {
    content = content.replace(
      /<nav[^>]*aria-label="Topics"[\s\S]*?<\/nav>/,
      "",
    )
  }
  return currentEntries(content).map((tag) => `${path}: ${tag}`)
}

Deno.test("no link in the page or the footer is marked current, on any page", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    const paths = await allPaths(site)
    // The body link home on /infrastructure, the footer's Contact on /book.
    for (const path of ["/infrastructure", "/book"]) {
      assert(paths.includes(path), `${path} is no longer a page`)
    }
    const marked = []
    for (const path of paths) {
      marked.push(...currentOutsideNav(path, await site.html(path)))
    }
    assertEquals(marked, [])
  } finally {
    await site.stop()
  }
})

Deno.test("the not-found page's buttons are not marked current", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    // "/no-such-page" renders a Home button (`/`); "/work/no-such-case" puts
    // "Back to Work" (`/work`) first, a section of the requested path.
    const marked = []
    for (const path of ["/no-such-page", "/work/no-such-case"]) {
      const res = await site.get(path)
      assertEquals(res.status, 404, path)
      const html = await res.text()
      marked.push(...currentOutsideNav(path, html))
    }
    assertEquals(marked, [])
  } finally {
    await site.stop()
  }
})

Deno.test("the portrait is the page on home and the section on About and Infrastructure only", async () => {
  const site = await startSite({ env: { SCHEDULE_URL } })
  try {
    const portrait: Record<string, string> = {
      "/": "page",
      "/about": "true",
      "/infrastructure": "true",
    }
    for (const path of await allPaths(site)) {
      const top = railTop(await site.html(path))
      const tag = top.match(/<a\b[^>]*href="\/"[^>]*>/)?.[0]
      assert(tag, `${path}: no portrait link`)
      assertEquals(
        tag.match(/aria-current="([^"]*)"/)?.[1],
        portrait[path] ?? "false",
        `${path}: ${tag}`,
      )
    }
  } finally {
    await site.stop()
  }
})
