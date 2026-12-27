import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  briefPath,
  callVersusSession,
  catalogItems,
  catalogOffers,
  catalogPromises,
  catalogRedirects,
  paidSessionLine,
  priceLabel,
  priceRows,
  QUOTE_NOTE,
  startSteps,
} from "./catalog.ts"
import { promise } from "./promises.ts"
import { blogArticles } from "./data.ts"

Deno.test("the catalog holds the four decided items at the decided prices", () => {
  assertEquals(
    catalogItems.map((i) => [i.slug, priceLabel(i)]),
    [
      ["strategy-call", "$150"],
      ["codebase-health-audit", "From $1,500"],
      ["zero-to-production-saas-mvp", "From $8,000"],
      ["cto-advisory-retainer", "$150/hour or from $3,000/month"],
    ],
  )
})

Deno.test("the six retired slugs redirect to the items that absorbed them", () => {
  assertEquals(catalogRedirects, {
    "technical-discovery-sprint":
      "/catalog/zero-to-production-saas-mvp#how-it-starts",
    "bulletproof-backend-api":
      "/catalog/zero-to-production-saas-mvp#backend-api",
    "surgical-ai-integration":
      "/catalog/zero-to-production-saas-mvp#ai-integration",
    "mcp-server-development":
      "/catalog/zero-to-production-saas-mvp#mcp-servers",
    "post-launch-support-maintenance": "/catalog/cto-advisory-retainer",
    "free-architecture-audit": "/book#brief",
  })
  for (const slug of Object.keys(catalogRedirects)) {
    assertEquals(
      catalogItems.some((i) => i.slug === slug),
      false,
      `"${slug}" is both a live item and a redirect`,
    )
  }
})

Deno.test("a 'from' price is published as minPrice, never as a fixed price", () => {
  for (const item of catalogItems) {
    const offers = catalogOffers(item, "https://example.com") as {
      price?: string
      priceSpecification: { price?: number; minPrice?: number }
    }[]
    assertEquals(offers.length, item.prices.length)
    offers.forEach((offer, i) => {
      const price = item.prices[i]
      if (price.from) {
        assertEquals(offer.price, undefined)
        assertEquals(offer.priceSpecification.price, undefined)
        assertEquals(offer.priceSpecification.minPrice, price.usd)
      } else {
        assertEquals(offer.price, price.period ? undefined : String(price.usd))
        assertEquals(offer.priceSpecification.price, price.usd)
      }
    })
  }
})

Deno.test("every retired slug that points at a fragment points at a heading the item has", () => {
  const build = catalogItems.find((i) =>
    i.slug === "zero-to-production-saas-mvp"
  )
  assert(build?.alsoCovers)
  const ids = build.alsoCovers.map((c) => c.id)
  assertEquals(ids, ["backend-api", "ai-integration", "mcp-servers"])
  const fragments = Object.values(catalogRedirects)
    .filter((to) => to.startsWith("/catalog/") && to.includes("#"))
    .map((to) => to.split("#")[1])
    .sort()
  // "how-it-starts" is the page's own section id; the rest are `alsoCovers` ids.
  assertEquals(fragments, [...ids, "how-it-starts"].sort())
  assert(
    startSteps(build.slug),
    "the build page has the How it starts section",
  )
})

Deno.test("every kind of work that links a post links one that exists", () => {
  const slugs = new Set(blogArticles.map((a) => a.slug))
  const posts = catalogItems.flatMap((i) => i.alsoCovers ?? [])
    .flatMap((c) => c.post ? [c.post] : [])
  assert(posts.length > 0)
  for (const post of posts) assert(slugs.has(post), `no blog post ${post}`)
})

Deno.test("every item has an SEO title and a service type, and no title repeats", () => {
  for (const item of catalogItems) {
    assert(item.seoTitle.length > 0 && item.category.length > 0, item.slug)
    assert(!item.seoTitle.includes("$"), `${item.slug}: a price in the title`)
  }
  assertEquals(new Set(catalogItems.map((i) => i.seoTitle)).size, 4)
})

Deno.test("each item goes by one name: its short title is in its H1 and its page title", () => {
  for (const item of catalogItems) {
    const name = item.shortTitle.toLowerCase()
    assert(item.title.toLowerCase().includes(name), `${item.slug}: H1`)
    assert(item.seoTitle.toLowerCase().includes(name), `${item.slug}: title`)
  }
})

Deno.test("the llms line says the Should I build this? session is paid, at its price", () => {
  const line = paidSessionLine()
  const session = catalogItems.find((i) => i.slug === "strategy-call")!
  assert(
    line.startsWith(
      `The "${session.shortTitle}" session is paid (${priceLabel(session)}): `,
    ),
    line,
  )
})

Deno.test("the one-off items show only the refund, each id one lib/promises.ts knows", () => {
  assertEquals(catalogPromises("strategy-call"), ["refund"])
  assertEquals(catalogPromises("codebase-health-audit"), ["refund"])
  assertEquals(catalogPromises("zero-to-production-saas-mvp"), [
    "refund",
    "first-milestone",
    "ownership",
    "free-bugfixes",
  ])
  assertEquals(catalogPromises("cto-advisory-retainer"), [
    "refund",
    "first-milestone",
    "ownership",
    "free-bugfixes",
  ])
  for (const item of catalogItems) {
    for (const id of catalogPromises(item.slug)) promise(id)
  }
})

Deno.test("Fractional CTO is two labelled price rows and the break-even line sits on the last", () => {
  const ongoing = catalogItems.find((i) => i.slug === "cto-advisory-retainer")!
  const rows = priceRows(ongoing)
  assertEquals(rows.map((r) => r.label), ["Hourly", "Retainer"])
  assertEquals(rows[0].note, undefined)
  assert(
    rows[1].note?.includes("20 hours"),
    "the 20-hour line is on the retainer",
  )
  const single = priceRows(catalogItems[1])
  assertEquals(single.map((r) => r.label), ["Price"])
})

Deno.test("How it starts has steps on the SaaS MVP and Strategy, none elsewhere", () => {
  assertEquals(startSteps("zero-to-production-saas-mvp")?.length, 3)
  assertEquals(
    startSteps("strategy-call")?.[1].title,
    "You get an invoice and a time",
  )
  assertEquals(startSteps("strategy-call")?.length, 4)
  assertEquals(startSteps("codebase-health-audit"), undefined)
  assertEquals(startSteps("cto-advisory-retainer"), undefined)
})

Deno.test("the written brief link carries the service into the brief form", () => {
  assertEquals(
    briefPath("codebase-health-audit"),
    "/book?service=codebase-health-audit#brief",
  )
})

Deno.test("the free call and the paid session are two different things side by side", () => {
  const { free, paid } = callVersusSession()
  assert(free.title.includes("30-minute"))
  assertEquals(paid.title, "Should I build this?")
  assertEquals(paid.desc, catalogItems[0].summary)
  assertEquals(
    free.desc,
    "A first conversation about your project, before you decide anything.",
  )
  assert(
    !catalogItems[0].desc.includes(paid.desc),
    "the card must not repeat the description above it",
  )
})

Deno.test("the strategy price says how to book the paid hour: a brief, then an invoice and times", () => {
  const [row] = priceRows(catalogItems[0])
  assert(row.note?.includes("written brief"), "the note names the brief")
  assert(
    row.note?.endsWith(startSteps("strategy-call")![1].desc),
    "the note ends with the invoice step's own sentence",
  )
})

Deno.test("every single 'from' price says a quote comes before any work", () => {
  const single = catalogItems.filter((i) =>
    i.prices.length === 1 && i.prices[0].from
  )
  assertEquals(single.map((i) => i.slug), [
    "codebase-health-audit",
    "zero-to-production-saas-mvp",
  ])
  for (const item of single) {
    assertEquals(priceRows(item)[0].note, QUOTE_NOTE, item.slug)
  }
})

Deno.test("no 'Projects this fits' line is written in the first person", () => {
  for (const item of catalogItems) {
    for (const example of item.examples) {
      assertEquals(
        example.match(/\b(I|me|my)\b/),
        null,
        `${item.slug}: "${example}"`,
      )
    }
  }
})

Deno.test("no item but the Should I build this? session calls its call a strategy call", () => {
  for (const item of catalogItems) {
    if (item.slug === "strategy-call") continue
    const text = [item.desc, item.outcome, ...item.cardPoints, ...item.includes]
      .join(" ")
    assert(!/strategy call/i.test(text), `${item.slug}: ${text}`)
  }
})
