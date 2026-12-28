// Guards for the site trim (#117), the single price list (#120), the label and
// deadline fixes (#134) and the Offer schema (#133). They read the built site
// through test/harness.ts. Assert structure and short phrases, never prose.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { type Site, startSite } from "./harness.ts"
import {
  count,
  jsonLd,
  mainContent,
  pageBody,
  railBottom,
  railColumn,
  visibleText,
} from "./html.ts"
import {
  HOME_AI_ANSWER,
  HOME_DIRECT,
  HOME_H1_CLAIM,
  HOME_H1_NAME,
  HOME_LEAD,
  HOME_VIDEO_ID,
  HOME_VIDEO_LABEL,
  HOME_VIDEO_LENGTH,
  homeProofLine,
} from "../lib/home.ts"
import { BRIEF_LABEL } from "../lib/nav.ts"
import { PICKED_AI_SLUGS } from "../routes/saas-architecture-guide.tsx"
import {
  type CatalogItem,
  catalogItems,
  catalogOffers,
  catalogRedirects,
  formatPrice,
} from "../lib/catalog.ts"
import { blogArticles, highlightProjects, projects } from "../lib/data.ts"
import { firstSentence, projectLead } from "../lib/llms.ts"
import { tools } from "../lib/tools.ts"
import { visibleTestimonials } from "../lib/testimonials.ts"
import { MAX_FAQS } from "../lib/faqs.ts"
import { promises } from "../lib/promises.ts"
import { redirectTable, redirectTarget } from "../lib/redirects.ts"
import { WHY_NOT_JUST_AI_PATH } from "../lib/why-not-just-ai.ts"

/** Registers a test that gets a running copy of the built site and always stops it. */
function siteTest(name: string, fn: (site: Site) => Promise<void>) {
  Deno.test(name, async () => {
    const site = await startSite()
    try {
      await fn(site)
    } finally {
      await site.stop()
    }
  })
}

/** Dollar figures that are not prices: Upwork earnings, a quote inside a sample question. */
const NOT_A_PRICE = new Set(["$300K", "$50K"])

/** Every "$1,500"-style token in a text, with its "K" suffix when it has one. */
function dollarAmounts(text: string): string[] {
  return text.match(/\$\d+(?:,\d{3})*K?/g) ?? []
}

const catalogAmounts = new Set(
  catalogItems.flatMap((i) => i.prices).map((p) =>
    formatPrice({ ...p, from: false, period: undefined })
  ),
)

siteTest(
  "the catalog page lists exactly the four catalog items",
  async (site) => {
    const html = await site.html("/catalog")
    assertEquals(count(html, /data-catalog-item="/g), 4)
    for (const item of catalogItems) {
      assert(html.includes(`data-catalog-item="${item.slug}"`), item.slug)
    }
  },
)

siteTest(
  "the rail lists Work, Services, Search, Writing, Tools and How I work, then Contact last",
  async (site) => {
    const html = await site.html("/")
    const hrefs = (part: string) =>
      [...part.matchAll(/<a[^>]*\bhref="([^"]*)"[^>]*>/g)].map((m) => m[1])
    assertEquals(hrefs(railColumn(html)), [
      "/work",
      "/catalog",
      // The phone's Search tab: CSS hides it in the desktop column, which has
      // its own Search under the portrait.
      "/search",
      "/blog",
      "/tools",
      "/how-i-work",
    ])
    // `/book`, or `/book#brief` when this run has no SCHEDULE_URL.
    const bottom = hrefs(railBottom(html))
    assertEquals(bottom.length, 1, `rail bottom: ${bottom}`)
    assert(bottom[0].startsWith("/book"), `the rail ends on ${bottom[0]}`)
  },
)

/**
 * The six retired slugs and their new homes, written out here on purpose. The
 * test must not read its expectation from `catalogRedirects`, the map that
 * produces the redirects: a deleted or repointed entry would then pass.
 */
const EXPECTED_REDIRECTS: Record<string, string> = {
  "technical-discovery-sprint":
    "/catalog/zero-to-production-saas-mvp#how-it-starts",
  "bulletproof-backend-api": "/catalog/zero-to-production-saas-mvp#backend-api",
  "surgical-ai-integration":
    "/catalog/zero-to-production-saas-mvp#ai-integration",
  "mcp-server-development": "/catalog/zero-to-production-saas-mvp#mcp-servers",
  "post-launch-support-maintenance": "/catalog/cto-advisory-retainer",
  "free-architecture-audit": "/book#brief",
}

siteTest(
  "each retired catalog slug answers 301 to its new home",
  async (site) => {
    assertEquals(catalogRedirects, EXPECTED_REDIRECTS)
    for (const [slug, target] of Object.entries(EXPECTED_REDIRECTS)) {
      const res = await site.get(`/catalog/${slug}`)
      await res.body?.cancel()
      assertEquals(res.status, 301, slug)
      const location = res.headers.get("location") ?? ""
      assertEquals(location.replace(site.origin, ""), target, slug)
    }
  },
)

siteTest("a redirect keeps the query string", async (site) => {
  const res = await site.get("/catalog/free-architecture-audit?utm_source=x")
  await res.body?.cancel()
  assertEquals(
    (res.headers.get("location") ?? "").replace(site.origin, ""),
    "/book?utm_source=x#brief",
  )
})

siteTest(
  "the old booking page /contact-me answers one 301 to /book, query string kept",
  async (site) => {
    for (const from of ["/contact-me", "/contact-me/"]) {
      const res = await site.get(`${from}?service=codebase-health-audit`)
      await res.body?.cancel()
      assertEquals(res.status, 301, from)
      const location = (res.headers.get("location") ?? "").replace(
        site.origin,
        "",
      )
      assertEquals(location, "/book?service=codebase-health-audit", from)
      const landed = await site.get(location)
      await landed.body?.cancel()
      assertEquals(landed.status, 200, `${from} -> ${location}`)
    }
  },
)

for (const [alias, to] of [["/works", "/work"], ["/services", "/catalog"]]) {
  siteTest(
    `page alias ${alias} answers one 301 to ${to}, query string kept`,
    async (site) => {
      const query = "?utm_source=x&ref=y"
      for (const from of [alias, `${alias}/`]) {
        const res = await site.get(from + query)
        await res.body?.cancel()
        assertEquals(res.status, 301, from)
        const location = res.headers.get("location")?.replace(site.origin, "")
        assertEquals(location, to + query, from)
      }
      const landed = await site.get(to + query)
      await landed.body?.cancel()
      assertEquals(landed.status, 200, to)
    },
  )
}

siteTest("the free audit carries no deadline anywhere", async (site) => {
  for (
    const path of [
      "/",
      "/catalog",
      "/how-i-work",
      "/book",
      "/infrastructure",
      "/llms.txt",
      "/llms-full.txt",
      ...catalogItems.map((i) => `/catalog/${i.slug}`),
    ]
  ) {
    const text = visibleText(await site.html(path))
    assert(!/48[\s-]?(hours?|h\b)/i.test(text), `${path} promises 48 hours`)
  }
})

siteTest(
  "every price in the llms files equals lib/catalog.ts",
  async (site) => {
    for (const path of ["/llms.txt", "/llms-full.txt"]) {
      // A blog post's line and its indented TL;DR are article text, not my
      // prices, so they are left out.
      let inPost = false
      const text = (await site.html(path)).split("\n").filter((line) => {
        if (!line.startsWith("  ")) inPost = line.includes("/blog/")
        return !inPost
      }).join("\n")
      const amounts = dollarAmounts(text)
      for (const amount of amounts) {
        assert(
          catalogAmounts.has(amount) || NOT_A_PRICE.has(amount),
          `${path} states ${amount}, which is not a price in lib/catalog.ts`,
        )
      }
      for (const amount of catalogAmounts) {
        assert(amounts.includes(amount), `${path} does not state ${amount}`)
      }
    }
  },
)

/**
 * Every page that shows a catalog price, with the dollar figures on it that are
 * not my prices. Add a page here when it starts showing a price.
 */
const PRICE_PAGES: Record<string, string[]> = {
  // Upwork earnings. Testimonials carry no dollar figure (#231).
  "/": ["$300K"],
  "/catalog": [],
  ...Object.fromEntries(catalogItems.map((i) => [`/catalog/${i.slug}`, []])),
  "/how-i-work": [],
  // The fact card and "Already built it with AI?" read priceLabel() (#486).
  "/why-not-just-ai": [],
  // The service cards of /infrastructure (#295) read priceLabel().
  "/infrastructure": [],
  // Every client project page with a catalogSlug links its "Similar work
  // today" item (#246).
  ...Object.fromEntries(
    projects.freelance
      .filter((p) => p.catalogSlug)
      .map((p) => [`/work/${p.slug}`, []]),
  ),
  "/saas-architecture-guide": [],
}

/** The amounts of one catalog item, as {@link dollarAmounts} reads them. */
function itemAmounts(item: CatalogItem): string[] {
  return item.prices.map((p) =>
    formatPrice({ ...p, from: false, period: undefined })
  )
}

/**
 * The catalog item named last before `index` in `text`, by its title or short
 * title, ignoring case. Every price card and price line on the site puts the
 * item's name before its price (#586).
 */
function itemNamedBefore(text: string, index: number) {
  const before = text.slice(0, index).toLowerCase()
  let found: { item: CatalogItem; at: number } | undefined
  for (const item of catalogItems) {
    for (const name of [item.title, item.shortTitle]) {
      const at = before.lastIndexOf(name.toLowerCase())
      if (at >= 0 && (!found || at > found.at)) found = { item, at }
    }
  }
  return found?.item
}

siteTest(
  "every price shown on a page is the price of the catalog item named before it",
  async (site) => {
    for (const [path, notPrices] of Object.entries(PRICE_PAGES)) {
      const text = visibleText(await site.html(path))
      const amounts = [...text.matchAll(/\$\d+(?:,\d{3})*K?/g)]
        .filter((m) => !notPrices.includes(m[0]))
      assert(amounts.length > 0, `${path} is listed but shows no price`)
      for (const m of amounts) {
        const item = itemNamedBefore(text, m.index)
        assert(item, `${path} shows ${m[0]} before naming a catalog item`)
        assert(
          itemAmounts(item).includes(m[0]),
          `${path} shows ${
            m[0]
          } for ${item.shortTitle}, whose price in lib/catalog.ts is ${
            itemAmounts(item).join(" and ")
          }`,
        )
      }
    }
  },
)

siteTest(
  "every price in a post's sentence that links a catalog item is that item's price",
  async (site) => {
    let linking = 0
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      // A paragraph, list item or table cell of the post's own text.
      for (
        const block of html.match(/<(p|li|td)\b[^>]*>[\s\S]*?<\/\1>/g) ?? []
      ) {
        const slugs = [...block.matchAll(/href="\/catalog\/([a-z0-9-]+)/g)]
          .map((m) => m[1])
        if (slugs.length === 0) continue
        linking++
        const prices = catalogItems.filter((i) => slugs.includes(i.slug))
          .flatMap(itemAmounts)
        for (const amount of dollarAmounts(visibleText(block))) {
          assert(
            prices.includes(amount),
            `/blog/${article.slug} states ${amount} beside a link to /catalog/${
              slugs.join(", /catalog/")
            }, whose price in lib/catalog.ts is ${prices.join(" and ")}`,
          )
        }
      }
    }
    assert(linking > 0, "no post text links a catalog item")
  },
)

// Doesn't use `siteTest`: the server reads `SCHEDULE_URL` once at process
// start, so it is passed to the spawned server through `startSite()`. The
// primary CTA (`data-primary-cta`) only renders when `SCHEDULE_URL` resolves
// to a URL — issue #156 replaced the previous behaviour of rendering it
// anyway with an empty `href`.
Deno.test(
  "the home page puts reviews under the hero, the AI answer next and price last, in seven sections, with one primary call to action",
  async () => {
    const site = await startSite({
      env: { SCHEDULE_URL: "https://meet.example.com" },
    })
    try {
      const html = await site.html("/")
      const main = mainContent(html)
      // Reviews under the hero, then the AI answer, proof before price and
      // the ask after both (#529, #615); "testimonials" shows only while a
      // review is cleared for the site. The tools section left home in #615.
      assertEquals(
        [...main.matchAll(/<section[^>]*data-home-section="([^"]*)"/g)].map((
          m,
        ) => m[1]),
        visibleTestimonials().length > 0
          ? [
            "hero",
            "testimonials",
            "why-ai",
            "work",
            "how-it-works",
            "services",
            "cta",
          ]
          : ["hero", "why-ai", "work", "how-it-works", "services", "cta"],
      )
      assert(
        count(main, /<section[\s>]/g) <= 7,
        "more than seven <section> elements",
      )
      assertEquals(count(main, /data-primary-cta/g), 1)
    } finally {
      await site.stop()
    }
  },
)

Deno.test(
  "the home page shows Book twice, in the hero beside the brief and in the closing band",
  async () => {
    const site = await startSite({
      env: { SCHEDULE_URL: "https://meet.example.com" },
    })
    try {
      const body = pageBody(await site.html("/"))
      assertEquals(count(body, /data-primary-book/g), 2)
      const start = body.indexOf('data-home-section="hero"')
      const hero = body.slice(start, body.indexOf("</section>", start))
      assertEquals(count(hero, /data-primary-book/g), 1, "Book in the hero")
      assert(
        visibleText(hero).includes(BRIEF_LABEL),
        "no brief action in the hero",
      )
      const band = body.slice(body.indexOf("<section data-closing-band"))
      assertEquals(count(band, /data-primary-book/g), 1, "Book in the band")
    } finally {
      await site.stop()
    }
  },
)

siteTest(
  "the home lead is the text that the page, the Person JSON-LD and llms.txt share",
  async (site) => {
    const html = await site.html("/")
    const lead = html.match(/<p[^>]*data-home-lead[^>]*>([\s\S]*?)<\/p>/)
    assertEquals(visibleText(lead?.[1] ?? ""), HOME_LEAD)
    const person = jsonLd(html)
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [])
      .find((n) => (n as { "@type"?: string })["@type"] === "Person") as
        | { description: string }
        | undefined
    assert(person?.description.includes(HOME_LEAD), person?.description)
    assert((await site.html("/llms.txt")).includes(HOME_LEAD), "llms.txt")
  },
)

siteTest(
  "the home hero shows the Upwork proof line and the direct-contact line instead of a fact card",
  async (site) => {
    const html = await site.html("/")
    const start = html.indexOf('data-home-section="hero"')
    const hero = html.slice(start, html.indexOf("</section>", start))
    const text = visibleText(hero)
    assert(text.includes(homeProofLine()), text)
    assert(text.includes(HOME_DIRECT), text)
    assert(!text.includes("At a glance"), "the fact card is back")
  },
)

siteTest(
  "the home AI section links the full comparison and never says Anton checks every change himself",
  async (site) => {
    const html = await site.html("/")
    const start = html.indexOf('data-home-section="why-ai"')
    assert(start > 0, "no why-ai section")
    const section = html.slice(start, html.indexOf("</section>", start))
    assert(
      section.includes(`href="${WHY_NOT_JUST_AI_PATH}"`),
      "no comparison link",
    )
    assert(section.includes('href="#audit-form"'), "no team set-up link")
    const text = visibleText(mainContent(html))
    assert(text.includes(HOME_AI_ANSWER), "the short answer is missing")
    assert(
      !/\bI (read|test|review|check)\b[^.]*every change/i.test(text),
      "the home page says Anton checks every change himself",
    )
  },
)

siteTest(
  "the label leads and 'fractional CTO' is only the Fractional CTO service's name",
  async (site) => {
    const html = await site.html("/")
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ""
    assert(title.includes("Senior Full-Stack Engineer &amp; Tech Lead"), title)
    const person = jsonLd(html)
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [])
      .find((n) => (n as { "@type"?: string })["@type"] === "Person") as
        | { jobTitle: string; description: string }
        | undefined
    assert(person, "no Person in the JSON-LD")
    assertEquals(person.jobTitle, "Senior Full-Stack Engineer & Tech Lead")
    assert(!/fractional/i.test(person.description), person.description)
    // The one allowed mention is the item's own name (its title or short
    // title), wherever it is linked.
    const cto = catalogItems.find((i) => i.slug === "cto-advisory-retainer")!
    for (
      const path of [
        "/",
        "/how-i-work",
        "/book",
        "/work",
        "/blog",
        "/infrastructure",
      ]
    ) {
      const text = visibleText(await site.html(path))
        .replaceAll(cto.title, "")
        .replaceAll(cto.shortTitle, "")
      assert(
        !/fractional/i.test(text),
        `${path} mentions "fractional" outside the Fractional CTO service's name`,
      )
    }
  },
)

siteTest(
  "how-i-work has at most MAX_FAQS entries and the JSON-LD comes from them",
  async (site) => {
    const html = await site.html("/how-i-work")
    const shown = count(html, /<div[^>]*\bdata-faq\b/g)
    assert(shown >= 1 && shown <= MAX_FAQS, `${shown} FAQ entries`)
    const faq = jsonLd(html).find((d) =>
      (d as { "@type"?: string })["@type"] === "FAQPage"
    ) as { mainEntity: unknown[] } | undefined
    assert(faq, "no FAQPage JSON-LD")
    assertEquals(faq.mainEntity.length, shown)
  },
)

siteTest(
  "each catalog page carries the Offers built from lib/catalog.ts",
  async (site) => {
    for (const item of catalogItems) {
      const html = await site.html(`/catalog/${item.slug}`)
      const service = jsonLd(html).find((d) =>
        (d as { "@type"?: string })["@type"] === "Service"
      ) as { offers: unknown[] } | undefined
      assert(service, `${item.slug}: no Service JSON-LD`)
      const expected = JSON.parse(
        JSON.stringify(catalogOffers(item, "https://antonshubin.com")),
      )
      assertEquals(service.offers, expected, item.slug)
    }
  },
)

siteTest(
  "no internal link answers 404 or points at a redirected slug",
  async (site) => {
    const sitemap = await site.html("/sitemap.xml")
    const queue = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)]
      .map((m) => new URL(m[1]).pathname)
    assert(queue.length > 10, "sitemap looks empty")
    const seen = new Set<string>()
    const bad: string[] = []
    const redirected = new Set<string>()
    while (queue.length > 0) {
      const path = queue.pop()!
      if (seen.has(path)) continue
      seen.add(path)
      const res = await site.get(path)
      const isHtml = (res.headers.get("content-type") ?? "").includes(
        "text/html",
      )
      if (res.status !== 200) {
        bad.push(`${path} -> ${res.status}`)
        await res.body?.cancel()
        continue
      }
      if (!isHtml) {
        await res.body?.cancel()
        continue
      }
      const html = await res.text()
      for (const m of html.matchAll(/<a\s[^>]*href="(\/[^"#?]*)[^"]*"/g)) {
        if (m[1].startsWith("//")) continue
        // Read the redirect table itself, so a link to an old URL is named
        // as such instead of as a bare 301.
        const target = redirectTarget(m[1])
        if (target) {
          redirected.add(`${path} links ${m[1]}, which redirects to ${target}`)
          continue
        }
        if (!seen.has(m[1])) queue.push(m[1])
      }
    }
    assertEquals([...redirected], [], "internal links that hit a redirect")
    assertEquals(bad, [], "internal links that do not answer 200")
  },
)

// Since routes/[...path].tsx (#177), every unmatched URL runs through
// routes/_middleware.ts, which used to invite indexing on all of them.
siteTest("a missing page tells crawlers not to index it", async (site) => {
  for (const path of ["/no-such-page", "/img/nope.png", "/blog/no-such-post"]) {
    const res = await site.get(path)
    await res.body?.cancel()
    assertEquals(res.status, 404, path)
    assertEquals(res.headers.get("X-Robots-Tag"), "noindex", path)
  }
  const home = await site.get("/")
  await home.body?.cancel()
  assert(
    home.headers.get("X-Robots-Tag")?.startsWith("index"),
    "a real page must still invite indexing",
  )
})

siteTest("no page emits an aggregateRating", async (site) => {
  for (
    const path of [
      "/",
      ...catalogItems.map((i) => `/catalog/${i.slug}`),
      `/work/${projects.freelance[0].slug}`,
      `/blog/${blogArticles[0].slug}`,
    ]
  ) {
    const html = await site.html(path)
    assert(
      !html.includes("aggregateRating"),
      `${path} still emits aggregateRating (#193)`,
    )
  }
})

siteTest(
  "trailing-slash post and project URLs redirect to the slash-free form",
  async (site) => {
    const post = blogArticles[0].slug
    const res = await site.get(`/blog/${post}/?utm_source=x`)
    await res.body?.cancel()
    assertEquals(res.status, 301)
    assertEquals(
      (res.headers.get("location") ?? "").replace(site.origin, ""),
      `/blog/${post}?utm_source=x`,
    )
    // Guards main.ts's middleware order: the redirect middleware sits after
    // the CSP middleware, so a 301 still gets a CSP header set on whatever
    // ctx.next() returned. Moving the redirect middleware ahead of the CSP
    // one (verified by hand, then reverted) makes this go red — a 301 with
    // no Content-Security-Policy header.
    assert(
      res.headers.get("Content-Security-Policy"),
      "a redirect response has no Content-Security-Policy header",
    )

    const project = projects.freelance[0].slug
    const res2 = await site.get(`/work/${project}/`)
    await res2.body?.cancel()
    assertEquals(res2.status, 301)
    assertEquals(
      (res2.headers.get("location") ?? "").replace(site.origin, ""),
      `/work/${project}`,
    )
  },
)

siteTest(
  "every old /projects URL answers one 301 to its /work twin, query string kept",
  async (site) => {
    const old = [...redirectTable].filter(([from]) =>
      from.startsWith("/projects")
    )
    // 23 paths (the index, 21 project pages, homelab), each with and without
    // a trailing slash; lib/redirects.test.ts lists them one by one.
    assertEquals(old.length, 46)
    for (const [from, to] of old) {
      const res = await site.get(`${from}?utm_source=x&utm_campaign=y`)
      await res.body?.cancel()
      assertEquals(res.status, 301, from)
      const location = (res.headers.get("location") ?? "").replace(
        site.origin,
        "",
      )
      assertEquals(location, `${to}?utm_source=x&utm_campaign=y`, from)
      // One hop: the target answers 200 itself, not another redirect.
      const landed = await site.get(location)
      await landed.body?.cancel()
      assertEquals(landed.status, 200, `${from} -> ${location}`)
    }
  },
)

siteTest("an old /projects URL with no new home answers 404", async (site) => {
  for (const path of ["/projects/no-such-project", "/projects/no-such/"]) {
    const res = await site.get(path)
    await res.body?.cancel()
    assertEquals(res.status, 404, path)
  }
})

siteTest(
  "the retired CalDAV slug redirects to the post that absorbed it",
  async (site) => {
    const res = await site.get("/blog/self-hosted-caldav-pwa-architecture")
    await res.body?.cancel()
    assertEquals(res.status, 301)
    assertEquals(
      (res.headers.get("location") ?? "").replace(site.origin, ""),
      "/blog/self-hosted-caldav-web-ui-tasks-org",
    )

    // The trailing-slash form resolves in one hop, not a 301-to-a-301.
    const res2 = await site.get(
      "/blog/self-hosted-caldav-pwa-architecture/",
    )
    await res2.body?.cancel()
    assertEquals(res2.status, 301)
    assertEquals(
      (res2.headers.get("location") ?? "").replace(site.origin, ""),
      "/blog/self-hosted-caldav-web-ui-tasks-org",
    )
  },
)

siteTest(
  "the old template post URL answers one 301 to the Seed post, query string kept",
  async (site) => {
    for (
      const from of [
        "/blog/deno-platform-template",
        "/blog/deno-platform-template/",
      ]
    ) {
      const res = await site.get(`${from}?utm_source=x`)
      await res.body?.cancel()
      assertEquals(res.status, 301, from)
      const location = (res.headers.get("location") ?? "").replace(
        site.origin,
        "",
      )
      assertEquals(location, "/blog/seed-saas-starter?utm_source=x", from)
      const landed = await site.get(location)
      await landed.body?.cancel()
      assertEquals(landed.status, 200, from)
    }
  },
)

siteTest("the home page itself never redirects", async (site) => {
  const res = await site.get("/")
  await res.body?.cancel()
  assertEquals(res.status, 200)
})

siteTest(
  "every post and project page points og:image at its 1200x630 PNG",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      assert(
        html.includes(
          `property="og:image" content="https://antonshubin.com/img/og/blog/${article.slug}.png"`,
        ),
        `/blog/${article.slug}: og:image is not its PNG`,
      )
      assert(html.includes('property="og:image:width" content="1200"'))
      assert(html.includes('property="og:image:height" content="630"'))
    }
    for (const project of projects.freelance) {
      if (!project.slug) continue
      const html = await site.html(`/work/${project.slug}`)
      assert(
        html.includes(
          `property="og:image" content="https://antonshubin.com/img/og/projects/${project.slug}.png"`,
        ),
        `/work/${project.slug}: og:image is not its PNG`,
      )
    }
  },
)

siteTest(
  "the home page's og:image is the landscape default, not the portrait photo",
  async (site) => {
    const html = await site.html("/")
    assert(
      html.includes(
        'property="og:image" content="https://antonshubin.com/img/og/default.png"',
      ),
      "home page og:image is not the new default PNG",
    )
    const ogImageTag = html.match(/<meta property="og:image" content="[^"]*"/)
      ?.[0] ?? ""
    assert(
      !ogImageTag.includes("photo-big.webp"),
      "home page og:image still points at the old portrait photo",
    )
  },
)

siteTest(
  "twitter:site names Anton's confirmed X handle, and the Person sameAs lists his X profile (#193)",
  async (site) => {
    const html = await site.html("/")
    assert(
      html.includes('<meta name="twitter:site" content="@spy4x"/>'),
      "twitter:site should be @spy4x",
    )
    assert(
      html.includes('<meta name="twitter:creator" content="@spy4x"/>'),
      "twitter:creator should be @spy4x",
    )
    const person = jsonLd(html)
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [d])
      .find((n) => (n as { "@type"?: string })["@type"] === "Person") as
        | { sameAs?: string[] }
        | undefined
    for (
      const url of [
        "https://www.upwork.com/freelancers/ashubin",
        "https://github.com/spy4x",
        "https://www.linkedin.com/in/anton-shubin",
        "https://www.youtube.com/@anton-shubin",
        "https://x.com/spy4x",
      ]
    ) {
      assert(person?.sameAs?.includes(url), `Person sameAs lacks ${url}`)
    }
  },
)

siteTest(
  "no head tag on a page carries a Fresh data-key (#195)",
  async (site) => {
    for (const path of ["/", "/book", "/work"]) {
      const head = (await site.html(path)).split("</head>")[0]
      assertEquals(
        count(head, /data-key=/),
        0,
        `${path}: a head tag has a data-key`,
      )
    }
  },
)

siteTest(
  "the breadcrumb's last item is the bare page name, not the full <title>",
  async (site) => {
    async function lastBreadcrumbName(path: string): Promise<string> {
      const html = await site.html(path)
      const breadcrumb = jsonLd(html)
        .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [])
        .find((n) =>
          (n as { "@type"?: string })["@type"] === "BreadcrumbList"
        ) as { itemListElement: { name: string }[] } | undefined
      assert(breadcrumb, `${path}: no BreadcrumbList JSON-LD`)
      return breadcrumb.itemListElement.at(-1)!.name
    }

    const article = blogArticles[0]
    assertEquals(
      await lastBreadcrumbName(`/blog/${article.slug}`),
      article.title,
    )

    const project = projects.freelance[0]
    assertEquals(
      await lastBreadcrumbName(`/work/${project.slug}`),
      project.title,
    )

    assertEquals(await lastBreadcrumbName("/work"), "Work")
  },
)

siteTest(
  "a nested page's back link says the nav's word for its section, and its JSON-LD trail is unchanged",
  async (site) => {
    async function back(path: string): Promise<{ href: string; text: string }> {
      const html = await site.html(path)
      const start = html.indexOf('aria-label="Breadcrumb"')
      assert(start > 0, `${path}: no back link`)
      const nav = html.slice(
        html.lastIndexOf("<nav", start),
        html.indexOf("</nav>", start),
      )
      assertEquals(count(nav, /<a\b/g), 1, `${path}: more than one link`)
      return {
        href: nav.match(/href="([^"]+)"/)![1],
        text: visibleText(nav).replace(/^‹\s*/, ""),
      }
    }
    const project = projects.freelance[0]
    assertEquals(await back(`/work/${project.slug}`), {
      href: "/work",
      text: "Work",
    })
    assertEquals(await back(`/blog/${blogArticles[0].slug}`), {
      href: "/blog",
      text: "Writing",
    })
    assertEquals(await back(`/catalog/${catalogItems[0].slug}`), {
      href: "/catalog",
      text: "Services",
    })
    assertEquals(await back(`/tools/${tools[0].slug}`), {
      href: "/tools",
      text: "Tools",
    })
    const trail = jsonLd(await site.html(`/work/${project.slug}`))
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [d])
      .find((n) => (n as { "@type"?: string })["@type"] === "BreadcrumbList") as
        | { itemListElement: { name: string }[] }
        | undefined
    assertEquals(
      trail?.itemListElement.map((i) => i.name),
      ["Home", "Work", project.title],
    )
  },
)

siteTest(
  "the BreadcrumbList items are absolute addresses that end on the page's own canonical address",
  async (site) => {
    const path = `/work/${projects.freelance[0].slug}`
    const html = await site.html(path)
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert(canonical, `${path}: no canonical link`)
    const trail = jsonLd(html)
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [d])
      .find((n) => (n as { "@type"?: string })["@type"] === "BreadcrumbList") as
        | {
          "@id": string
          itemListElement: { position: number; item: string }[]
        }
        | undefined
    assert(trail, `${path}: no BreadcrumbList JSON-LD`)
    assertEquals(trail["@id"], `${canonical}#breadcrumb`)
    assertEquals(trail.itemListElement.map((i) => i.position), [1, 2, 3])
    const origin = new URL(canonical).origin
    assertEquals(
      trail.itemListElement.map((i) => i.item),
      [`${origin}/`, `${origin}/work`, canonical],
    )
  },
)

siteTest(
  "the WebSite JSON-LD description is the same on every page",
  async (site) => {
    const paths = ["/", "/catalog", `/blog/${blogArticles[0].slug}`]
    const descriptions = new Set<string>()
    for (const path of paths) {
      const html = await site.html(path)
      const website = jsonLd(html)
        .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [])
        .find((n) => (n as { "@type"?: string })["@type"] === "WebSite") as
          | { description: string }
          | undefined
      assert(website, `${path}: no WebSite JSON-LD`)
      descriptions.add(website.description)
    }
    assertEquals(descriptions.size, 1, "WebSite description differs by page")
  },
)

siteTest(
  "the Person JSON-LD states Anton's role at NeatSoft",
  async (site) => {
    const html = await site.html("/")
    const person = jsonLd(html)
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [])
      .find((n) => (n as { "@type"?: string })["@type"] === "Person") as
        | { worksFor: { roleName?: string } }
        | undefined
    assert(person, "no Person in the JSON-LD")
    assertEquals(person.worksFor.roleName, "Co-Founder and CEO")
  },
)

/** One step of the guide's reading order, by its `data-guide-step` id. */
function guideStep(html: string, id: string): string {
  const start = html.indexOf(`data-guide-step="${id}"`)
  assert(start > 0, `the guide has no "${id}" step`)
  const next = html.indexOf("data-guide-step=", start + 1)
  return html.slice(start, next === -1 ? html.indexOf("</ol>", start) : next)
}

siteTest(
  "/saas-architecture-guide's project step lists the highlight case studies with their one-line lead only, and no tool",
  async (site) => {
    const html = await site.html("/saas-architecture-guide")
    const step = guideStep(html, "projects")
    const text = visibleText(step)
    const flat = (t: string) => t.replace(/\s+/g, " ")
    for (const project of highlightProjects()) {
      assert(
        step.includes(`href="/work/${project.slug}"`),
        `the step does not link case study ${project.slug}`,
      )
      const lead = projectLead(project)
      assert(text.includes(lead), `${project.slug}: no lead "${lead}"`)
      // What follows the first sentence of the description is never printed.
      const rest = flat(project.description).slice(
        firstSentence(flat(project.description)).length,
      ).trim()
      if (rest) {
        assert(
          !text.includes(firstSentence(rest)),
          `${project.slug}: the step prints the whole description`,
        )
      }
    }
    for (const t of tools) {
      assert(
        !step.includes(`href="/work/${t.slug}"`) &&
          !step.includes(`href="/tools/${t.slug}"`),
        `the step links tool ${t.slug}, expected only client work`,
      )
    }
  },
)

siteTest(
  "/saas-architecture-guide links current posts only, each with a line on why to read it, and never an archived one",
  async (site) => {
    const html = await site.html("/saas-architecture-guide")
    const main = html.slice(html.indexOf("<h1"), html.indexOf("<footer"))
    const linked = [...main.matchAll(/href="\/blog\/([^"#?]+)"/g)]
      .map((m) => m[1])
    assert(linked.length > 0, "the guide links no post")
    for (const slug of linked) {
      const article = blogArticles.find((a) => a.slug === slug)
      assert(article, `the guide links unknown post ${slug}`)
      assert(!article.archived, `the guide links archived post ${slug}`)
    }
    const archived = blogArticles.filter((a) => a.archived)
    assert(archived.length > 0, "no archived post to check")
    // Each post's link is followed, inside its list item, by its own line.
    for (const slug of linked) {
      const from = main.indexOf(`href="/blog/${slug}"`)
      const item = main.slice(from, main.indexOf("</li>", from))
      const why = visibleText(item.slice(item.indexOf("</a>")))
      assert(why.length > 20, `no reason to read under ${slug}: "${why}"`)
    }
    assertEquals(count(html, /<h1\b/g), 1)
  },
)

siteTest(
  "/saas-architecture-guide step 4 lists exactly the hand-picked LLM and MCP feature posts",
  async (site) => {
    const picked = PICKED_AI_SLUGS
    for (const slug of picked) {
      const post = blogArticles.find((a) => a.slug === slug)
      assert(
        post && !post.archived,
        `step 4 names the post ${slug}, which no longer loads or is archived: update PICKED_AI_SLUGS in routes/saas-architecture-guide.tsx`,
      )
    }
    const html = await site.html("/saas-architecture-guide")
    const from = html.indexOf('data-guide-step="ai"')
    assert(from > 0, "the guide has no AI step")
    const step = html.slice(from, html.indexOf("</li></ol>", from))
    const linked = [...step.matchAll(/href="\/blog\/([^"#?]+)"/g)]
      .map((m) => m[1])
    assertEquals(linked.sort(), [...picked].sort())
  },
)

siteTest(
  "a catalog icon name never appears as visible text on / or /catalog",
  async (site) => {
    // routes/index.tsx and routes/catalog/index.tsx both render
    // item.icon through CatalogIcon — a regression that swaps that
    // back to printing the bare string ("target", "search", ...)
    // would otherwise slip through unnoticed, since the names read as
    // plausible words rather than obviously broken markup.
    // The brief form's "Where did you find me?" options say "search
    // engine" on purpose (#729), so they are left out; so are the navigation
    // and the search palette's container and loader, which say "Search" (#485).
    const iconNames = catalogItems.map((i) => i.icon)
    for (const path of ["/", "/catalog"]) {
      const html = mainContent(await site.html(path)).replace(
        /<select\b[\s\S]*?<\/select>|<div data-site-search=[\s\S]*?<\/script>/g,
        "",
      )
      const text = visibleText(html).toLowerCase()
      for (const name of iconNames) {
        assert(
          !new RegExp(`\\b${name}\\b`).test(text),
          `${path} renders the catalog icon name "${name}" as visible text`,
        )
      }
    }
  },
)

siteTest(
  "the visible breadcrumb shows only on pages two levels deep, and every page keeps its BreadcrumbList",
  async (site) => {
    const shallow = [
      "/work",
      "/blog",
      "/catalog",
      "/tools",
      "/how-i-work",
      "/infrastructure",
      "/why-not-just-ai",
    ]
    const deep = [
      "/work/smartlite",
      "/tools/ts-libs",
      `/blog/${blogArticles[0].slug}`,
    ]
    for (const path of [...shallow, ...deep]) {
      const html = await site.html(path)
      assertEquals(
        count(html, /aria-label="Breadcrumb"/g),
        deep.includes(path) ? 1 : 0,
        `${path}: visible breadcrumb`,
      )
      assert(
        html.includes('"BreadcrumbList"'),
        `${path}: no BreadcrumbList JSON-LD`,
      )
    }
  },
)

siteTest(
  "the home page has one H1 that holds the name, the role and the claim, and all four catalog prices in the services section, not the hero",
  async (site) => {
    const html = await site.html("/")
    assertEquals(count(html, /<h1[\s>]/g), 1)
    const h1 = visibleText(
      html.slice(html.indexOf("<h1"), html.indexOf("</h1>")),
    )
    assertEquals(h1, `${HOME_H1_NAME} ${HOME_H1_CLAIM}`)
    const section = (id: string) => {
      const start = html.indexOf(`data-home-section="${id}"`)
      assert(start > 0, `no ${id} section`)
      return html.slice(start, html.indexOf("</section>", start))
    }
    const hero = section("hero")
    const services = section("services")
    for (const item of catalogItems) {
      assert(
        services.includes(`href="/catalog/${item.slug}"`),
        `no ${item.slug} card in the services section`,
      )
      assert(
        !hero.includes(`href="/catalog/${item.slug}"`),
        `${item.slug} price is back in the hero`,
      )
    }
  },
)

siteTest(
  "the home page JSON-LD is a WebPage about Anton, with no profile, breadcrumb, review or rating",
  async (site) => {
    const nodes = jsonLd(await site.html("/"))
      .flatMap((d) => (d as { "@graph"?: unknown[] })["@graph"] ?? [d]) as {
        "@type"?: string
        name?: string
        about?: { "@id": string }
      }[]
    const pages = nodes.filter((n) => n["@type"] === "WebPage")
    assertEquals(pages.length, 1)
    assertEquals(pages[0].about, { "@id": "https://antonshubin.com/#person" })
    assertEquals(
      nodes.find((n) => n["@type"] === "WebSite")?.name,
      "Anton Shubin",
    )
    for (
      const type of [
        "ProfilePage",
        "BreadcrumbList",
        "Review",
        "AggregateRating",
      ]
    ) {
      assert(!nodes.some((n) => n["@type"] === type), `${type} on /`)
    }
  },
)

siteTest(
  "the home video poster is the one eager image, its <img> holds no poster URL, and no request goes to YouTube before a press",
  async (site) => {
    const html = await site.html("/")
    const start = html.indexOf("data-home-video")
    assert(start > 0, "no video in the hero")
    const video = html.slice(start, html.indexOf("Watch on YouTube", start))
    const eager = video.match(/<img[^>]*fetchpriority="high"[^>]*>/)?.[0]
    assert(eager, "the poster is not the high-priority image")
    assert(
      !/video-poster/.test(eager),
      `a phone would fetch the large poster: ${eager}`,
    )
    assert(
      /<source[^>]*min-width: 1024px[^>]*video-poster/.test(video),
      "no 1024px poster source",
    )
    assert(
      /<img[^>]*video-poster[^>]*loading="lazy"/.test(video),
      "the phone thumbnail is not lazy",
    )
    assert(
      video.includes(`href="https://www.youtube.com/shorts/${HOME_VIDEO_ID}"`),
      "the facade does not link the short on YouTube",
    )
    assert(
      video.includes(`aria-label="${HOME_VIDEO_LABEL}. ${HOME_VIDEO_LENGTH}"`),
      "the play link has no name",
    )
    assert(!/<iframe/.test(video), "the player renders before a press")
    assert(
      !/photo-(big|mobile)/.test(mainContent(html)),
      "the portrait is back",
    )
    assertEquals(count(mainContent(html), /fetchpriority="high"/g), 1)
    // The work cards stay lazy: the poster is the one eager image (#534).
    assertEquals(count(mainContent(html), /loading="eager"/g), 1)
  },
)

siteTest(
  "the home page shows the five promises as a timeline of steps linking how-i-work",
  async (site) => {
    const html = await site.html("/")
    const start = html.indexOf('data-promise-timeline="compact"')
    assert(start > 0, "no compact promise timeline on /")
    const timeline = html.slice(start, html.indexOf("</ol>", start))
    assertEquals(count(timeline, /<li /g), 5)
    for (const p of promises) {
      assert(timeline.includes(`id="${p.id}"`), `no step ${p.id}`)
      assert(
        timeline.includes(`href="/how-i-work#${p.id}"`),
        `${p.id} does not link how-i-work`,
      )
      assert(visibleText(timeline).includes(p.when), `no "${p.when}" label`)
    }
    assert(!/accent/.test(timeline), "the timeline uses the accent colour")
  },
)

Deno.test(
  "the home closing band holds the brief form and the page's one primary Book",
  async () => {
    const site = await startSite({
      env: { SCHEDULE_URL: "https://meet.example.com" },
    })
    try {
      const html = await site.html("/")
      const start = html.indexOf("<section data-closing-band")
      assert(start > 0, "no closing band on /")
      const band = html.slice(start, html.indexOf("</section>", start))
      assert(
        band.includes('data-home-section="cta"'),
        "band is not the cta section",
      )
      assert(
        band.includes('id="audit-form"'),
        "the brief form is not in the band",
      )
      assertEquals(count(band, /data-primary-cta/g), 1)
      assertEquals(count(html, /data-primary-cta/g), 1)
    } finally {
      await site.stop()
    }
  },
)

siteTest(
  "an address with a broken percent sign answers the not-found page, not a server error",
  async (site) => {
    const usual = await site.get("/blog/no-such-post")
    await usual.body?.cancel()
    for (
      const path of [
        "/%",
        "/blog/100%",
        "/blog/100%/x",
        "/blog/%E4%A4",
        "/blog/%zz",
        "/blog/topic/%",
        "/work/%",
        "/tools/%",
        "/catalog/%",
        "/hackathons/%",
        "/images/%",
        "/video/%",
        "/blog/100%?utm_source=x",
      ]
    ) {
      // The raw, undecodable address is what reaches the server.
      assertEquals(
        new URL(path, site.origin).href,
        `${site.origin}${path}`,
        path,
      )
      const res = await site.get(path)
      const html = await res.text()
      assertEquals(res.status, 404, path)
      assert(/<h1[^>]*>\s*Page not found\s*<\/h1>/.test(html), path)
      assert(res.headers.get("Content-Security-Policy"), `${path}: no CSP`)
      assertEquals(res.headers.get("X-Robots-Tag"), "noindex", path)
      assertEquals(
        res.headers.get("Cache-Control"),
        usual.headers.get("Cache-Control"),
        path,
      )
    }
    const slashed = await site.get("/blog/100%/")
    await slashed.body?.cancel()
    assertEquals(slashed.status, 301)
    assertEquals(slashed.headers.get("Location"), "/blog/100%25")
    const posted = await site.get("/blog/100%", { method: "POST", body: "a=1" })
    await posted.body?.cancel()
    assert(posted.status < 500, `POST answered ${posted.status}`)
  },
)

siteTest(
  "a service or hackathon URL with a trailing slash, and /blog/?tab=, answer 301",
  async (site) => {
    const cases = [
      ...catalogItems.map((i) => [`/catalog/${i.slug}/`, 200] as const),
      ["/catalog/no-such-service/", 404] as const,
      ["/hackathons/no-such-hackathon/", 404] as const,
    ]
    for (const [from, landing] of cases) {
      const res = await site.get(`${from}?utm_source=x`)
      await res.body?.cancel()
      assertEquals(res.status, 301, from)
      const to = `${from.slice(0, -1)}?utm_source=x`
      assertEquals(res.headers.get("Location"), to, from)
      const landed = await site.get(to)
      await landed.body?.cancel()
      assertEquals(landed.status, landing, to)
    }
    const tab = await site.get("/blog/?tab=founders&utm_source=x")
    await tab.body?.cancel()
    assertEquals(tab.status, 301)
    assertEquals(
      tab.headers.get("Location"),
      "/blog/topic/founders?utm_source=x",
    )
  },
)
