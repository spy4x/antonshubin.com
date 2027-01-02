import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App, asset } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import WhyNotJustAi, {
  WHY_NOT_JUST_AI_HEAD,
  WHY_NOT_JUST_AI_UPDATED,
} from "./routes/[[lang]]/why-not-just-ai.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { OFFERS, promise, PROMISES, requireOffer } from "./content/home.ts"
import { requireOutcomeNote, requireProject } from "./content/projects.ts"
import {
  ADDED_POST,
  BUILT_STEPS,
  COMPARISON_PRODUCTS,
  comparisonRows,
  ENOUGH_POST,
  HOURLY_AI_BILLING,
  processSteps,
  REVIEW_LINE,
  RINGMASTER_LINE,
  SHIPPED,
  WEEKLY_AUDIT,
  WHY_NOT_JUST_AI_H1,
  WHY_NOT_JUST_AI_LEAD,
  WHY_NOT_JUST_AI_TITLE,
  whyNotJustAiFaqs,
} from "./content/why-not-just-ai.ts"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The page as served, behind the website's middleware, with `scheduleUrl` set or not. */
async function why(scheduleUrl?: string): Promise<string> {
  const app = new App<State>()
    .use(
      pageMiddleware(
        { ...config, scheduleUrl },
        () => Promise.reject(new Error(`API`)),
        () => true,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("{/:lang}?/why-not-just-ai", { component: view(WhyNotJustAi) })
    .handler()
  const response = await app(new Request(`${config.webAppOrigin}/why-not-just-ai`), info)
  expect(response.status).toBe(200)
  return await response.text()
}

/** Tags stripped, the entities the renderer writes decoded and white space collapsed. */
function plain(html: string): string {
  return html.replace(/<[^>]+>/g, ` `).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`)
    .replace(/&quot;/g, `"`).replace(/\s+/g, ` `).trim()
}

/** The text inside the first `<tag>`. */
function textOf(html: string, tag: string): string {
  const match = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))
  if (!match) throw new Error(`no <${tag}>`)
  return plain(match[0])
}

/** The part of the page from `marker` to the next `end`; a missing marker fails by name. */
function slice(html: string, marker: string, end: string): string {
  const start = html.indexOf(marker)
  if (start < 0) throw new Error(`no ${marker}`)
  return html.slice(start, html.indexOf(end, start))
}

/** Every node of the page's JSON-LD graphs, flattened. */
function jsonLdNodes(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => {
      const data = JSON.parse(m[1])
      return data["@graph"] ?? [data]
    })
}

/** Each `data-umami-event*` set inside `<main>`, as `event key=value ...`, in page order. */
function events(html: string): string[] {
  const main = html.match(/<main[\s\S]*?<\/main>/)![0]
  return [...main.matchAll(/<(?:a|button)\s[^>]*data-umami-event[^>]*>/g)].map((tag) => {
    const attrs = [...tag[0].matchAll(/data-umami-event(?:-([a-z]+))?="([^"]*)"/g)]
    return attrs.map(([, key, value]) => key ? `${key}=${value}` : value).join(` `)
  })
}

/** The questions and answers the page shows, as `<details>` disclosures, with each answer's `id`. */
function shownFaqs(html: string): { id: string; q: string; a: string }[] {
  const section = slice(html, `data-faq-section`, `</section>`)
  return [...section.matchAll(/<details[\s\S]*?<\/details>/g)].map((m) => ({
    // Inside the answer: a browser opens a closed `<details>` for a link to an element inside it.
    id: m[0].match(/<\/summary>[\s\S]*?\bid="([^"]+)"/)?.[1] ?? ``,
    q: textOf(m[0], `h3`),
    a: plain(m[0].slice(m[0].indexOf(`</summary>`) + `</summary>`.length)),
  }))
}

describe(`the why-not-just-ai page`, () => {
  it(`asks the question in its one <h1> and names the page in its title`, async () => {
    const html = await why()

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(textOf(html, `h1`)).toBe(WHY_NOT_JUST_AI_H1)
    expect(textOf(html, `title`)).toBe(WHY_NOT_JUST_AI_TITLE)
    expect(WHY_NOT_JUST_AI_HEAD.title).toBe(WHY_NOT_JUST_AI_TITLE)
    expect(WHY_NOT_JUST_AI_UPDATED).toBe(`2026-12-20`)
  })

  it(`answers in the first screen: the lead after the H1, then the short answer, then the main column`, async () => {
    const html = await why()
    const at = [`<h1`, `data-lead`, `aria-label="The short answer"`, `data-enough`].map((hook) =>
      html.indexOf(hook)
    )

    expect(at.every((index) => index >= 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(textOf(html.match(/<p[^>]*data-lead[^>]*>[\s\S]*?<\/p>/)![0], `p`)).toBe(
      WHY_NOT_JUST_AI_LEAD,
    )
  })

  it(`lists the four offers with their prices in the short answer, each linking its catalog page`, async () => {
    const html = await why()
    const rows = [...slice(html, `data-price-rows`, `</ul>`).matchAll(/<li[ >][\s\S]*?<\/li>/g)]
      .map((m) => m[0])

    expect(rows.length).toBe(OFFERS.length)
    for (const [i, offer] of OFFERS.entries()) {
      expect(rows[i], offer.slug).toContain(`href="/catalog/${offer.slug}"`)
      expect(plain(rows[i]), offer.slug).toBe(`${offer.shortTitle} ${offer.price}`)
    }
  })

  it(`shows Book in the short answer and the closing band only when SCHEDULE_URL is set, the brief always`, async () => {
    const set = await why(`https://meet.example.com/intro`)
    const unset = await why()

    expect(events(set).filter((event) => /^(book|brief)/.test(event))).toEqual([
      `book place=card`,
      `brief place=card`,
      `book place=band`,
      `brief place=band`,
    ])
    expect(set).toContain(`data-why-book`)
    expect(events(unset).filter((event) => /^(book|brief)/.test(event))).toEqual([
      `brief place=card`,
      `brief place=band`,
    ])
    expect(unset).not.toContain(`data-why-book`)
    expect(unset).not.toContain(`data-primary-cta`)
    expect(unset).not.toContain(`intro call`)
    expect(set).toContain(`intro call`)
  })

  it(`compares the two in a real table: a column per product, a row per capability, and the subscription costs less`, async () => {
    const html = await why()
    const table = slice(html, `<table`, `</table>`)
    const cols = [...table.matchAll(/<th[^>]*scope="col"[^>]*>([\s\S]*?)<\/th>/g)].map((m) =>
      plain(m[1])
    )
    const rows = [...table.matchAll(/<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>/g)].map((m) =>
      plain(m[1])
    )
    const expected = comparisonRows()

    expect(cols.slice(1)).toEqual([...COMPARISON_PRODUCTS])
    expect(rows.length).toBe(expected.length)
    for (const [i, row] of expected.entries()) expect(rows[i].startsWith(row.capability)).toBe(true)
    const cost = slice(table, `>Costs less`, `</tr>`)
    expect([...cost.matchAll(/data-value="(\w+)"/g)].map((m) => m[1])).toEqual([`no`, `yes`])
    const text = plain(slice(html, `<table`, `</section>`))
    for (const word of [`Yes`, `Partial`, `No`]) expect(text).toContain(word)
    expect(text).toContain(`Checked on November 9, 2026.`)
    expect(text).toContain(`what I measured in the two posts linked here`)
  })

  it(`does not link to private dotfiles or describe the rules as public`, async () => {
    const html = await why()
    expect(html.match(/href="[^"]*dotfiles[^"]*"/g)).toBeNull()
    expect(plain(html)).not.toMatch(/rules for them are public|public agent rules|mine are public/i)
  })

  it(`shows the five questions its FAQPage lists, who pays for the AI tools and hourly billing among them`, async () => {
    const html = await why()
    const faqs = whyNotJustAiFaqs()
    const shown = shownFaqs(html)
    const who = faqs.findIndex((f) => f.q === `Who pays for the AI tools?`)

    expect(faqs.length).toBe(5)
    expect(faqs[who + 1]?.q).toBe(`If you bill hourly, do I pay while the AI works?`)
    expect(shown).toEqual(faqs.map(({ id, q, a }) => ({ id: `faq-${id}`, q, a })))
    expect(shown.find((f) => f.id === `faq-hourly-while-ai-works`)?.a).toBe(HOURLY_AI_BILLING)
    // The margin leaves room above the answer for the question and the sticky header.
    expect(html).toContain(`<div id="faq-hourly-while-ai-works" class="faq-anchor">`)
    const faq = jsonLdNodes(html).find((n) => n["@type"] === `FAQPage`) as {
      "@id": string
      mainEntity: { name: string; acceptedAnswer: { text: string } }[]
    }
    expect(faq["@id"]).toBe(`https://antonshubin.com/why-not-just-ai#faq`)
    expect(faq.mainEntity.map((q) => ({ q: q.name, a: q.acceptedAnswer.text }))).toEqual(
      shown.map(({ q, a }) => ({ q, a })),
    )
  })

  it(`writes a WebPage about the Person, the questions and a breadcrumb under the site's own ids, and no review or rating`, async () => {
    const html = await why()
    const nodes = jsonLdNodes(html)
    const page = nodes.find((n) => n["@type"] === `WebPage`)!
    const crumbs = nodes.find((n) => n["@type"] === `BreadcrumbList`)!

    expect(page["@id"]).toBe(`https://antonshubin.com/why-not-just-ai#webpage`)
    expect(page.url).toBe(`https://antonshubin.com/why-not-just-ai`)
    expect(page.about).toEqual({ "@id": `https://antonshubin.com/#person` })
    expect(page.isPartOf).toEqual({ "@id": `https://antonshubin.com/#website` })
    expect((crumbs.itemListElement as { name: string }[]).map((item) => item.name)).toEqual([
      `Anton Shubin`,
      `Why not just AI?`,
    ])
    expect(nodes.map((n) => n["@type"]).sort()).toEqual(
      [`BreadcrumbList`, `FAQPage`, `Organization`, `Person`, `WebPage`, `WebSite`],
    )
    for (const type of [`Review`, `AggregateRating`]) expect(html).not.toContain(`"${type}"`)
    expect(html).toContain(`rel="canonical" href="https://www.example.com/why-not-just-ai"`)
    expect(html).toContain(`content="https://www.example.com${asset(`/og/why-not-just-ai.png`)}"`)
  })

  it(`links the post that asks whether you need a developer and the post that walks one change through the table`, async () => {
    const html = await why()
    const enough = slice(html, `aria-labelledby="wna-enough"`, `</section>`)
    const compare = slice(html, `aria-labelledby="wna-compare"`, `</section>`)

    expect(enough).toContain(`href="${ENOUGH_POST.href}"`)
    expect(plain(enough)).toContain(ENOUGH_POST.label)
    expect(compare).toContain(`href="${ADDED_POST.href}"`)
    expect(plain(compare)).toContain(ADDED_POST.label)
  })

  it(`shows the track record under Upwork's note`, async () => {
    const html = await why()
    const card = slice(html, `aria-label="The short answer"`, `</aside>`)

    expect(plain(card.match(/data-proof-line[^>]*>([\s\S]*?)<\/dd>/)![1])).toBe(
      `Top 1% on Upwork · 100% Job Success · 80+ projects`,
    )
    expect(card).toContain(`data-note-ref="upwork-profile"`)
  })

  it(`shows the three shipped projects with their mark, role and period, and a note under each outcome`, async () => {
    const html = await why()
    const rows = slice(html, `data-shipped`, `</section>`).split(`data-shipped-row="`).slice(1)

    expect(rows.map((row) => row.slice(0, row.indexOf(`"`)))).toEqual(
      SHIPPED.map(({ slug }) => slug),
    )
    const marks = rows.map((row) => plain(row).match(/\b(Live|Outcome)\b/)?.[1])
    expect(marks).toEqual([`Live`, `Outcome`, `Outcome`])
    for (const [i, { slug }] of SHIPPED.entries()) {
      expect(rows[i]).toContain(`href="/work/${slug}"`)
      expect(plain(rows[i])).toContain(requireProject(slug).role)
    }
    expect(rows[0]).not.toContain(`data-note-ref`)
    expect(rows[1]).toContain(`data-note-ref="foodrazor-acquired"`)
    expect(rows[2]).toContain(`data-note-ref="corecircle-users"`)
    expect(plain(rows[1])).toContain(`2018–2019`)
  })

  it(`fails loudly for a slug the page names that its data lacks, never rendering an empty card`, () => {
    for (const { slug } of SHIPPED) expect(() => requireProject(slug)).not.toThrow()
    for (const { slug } of BUILT_STEPS) expect(() => requireOffer(slug)).not.toThrow()
    expect(() => requireProject(`no-such-project`)).toThrow(`no client project`)
    expect(() => requireOffer(`no-such-offer`)).toThrow(`no offer`)
    expect(() => requireOutcomeNote(`no-such-note`)).toThrow(`no outcome note`)
    for (const { slug } of SHIPPED) {
      const note = requireProject(slug).outcomeNote
      if (note) expect(() => requireOutcomeNote(note)).not.toThrow()
    }
  })

  it(`points the two first steps for people who built with AI at their offers`, async () => {
    const built = slice(await why(), `data-built-with-ai`, `</section>`)

    for (const { slug } of BUILT_STEPS) {
      const offer = requireOffer(slug)
      expect(built).toContain(`href="/catalog/${slug}"`)
      expect(plain(built)).toContain(`${offer.shortTitle} · ${offer.price}`)
    }
  })

  it(`claims only what its linked posts and the project data say`, async () => {
    const text = textOf(await why(), `main`)

    // A reviewer agent checks every change, not Anton: he reviews the code and sessions weekly.
    expect(text).not.toMatch(/every change myself/i)
    expect(text).not.toMatch(/\bI (read|test|review)\b[^.]*every change/i)
    expect(text).not.toMatch(/most of the jump/i)
    // Only SmartLite is still maintained; the others were acquired.
    expect(text).not.toMatch(/still running|still runs years/i)
    expect(text).toContain(REVIEW_LINE)
    expect(text).toContain(WEEKLY_AUDIT)
  })

  it(`puts the weekly audit and Issuemill before the weekly software, the last step`, () => {
    const steps = processSteps()

    expect(steps.slice(-3)).toEqual([
      WEEKLY_AUDIT,
      RINGMASTER_LINE,
      `You see working software every week, with a short written update.`,
    ])
    expect(RINGMASTER_LINE).toBe(
      `My own tool, Issuemill, keeps the agents on task and their cost under control.`,
    )
  })

  it(`says each promise's full text at most once, so the band does not repeat the last answer`, async () => {
    const text = textOf(await why(), `main`)

    for (const p of PROMISES) {
      expect(text.split(p.desc).length - 1, p.title).toBeLessThanOrEqual(1)
    }
  })

  it(`names no refund period but the five-day promise`, async () => {
    const text = textOf(await why(), `main`)
    const days = /\b(\d+|one|two|three|four|five|six|seven|ten|fourteen|thirty)[- ]days?\b/gi
    const sentences = text.split(/(?<=[.!?])\s+/).filter((s) =>
      /refund/i.test(s) && s.match(days) !== null
    )

    expect(promise(`refund`).title).toBe(`Five-day refund`)
    expect(sentences.length).toBeGreaterThan(0)
    for (const s of sentences) {
      for (const m of s.matchAll(days)) expect(m[1], s).toMatch(/^(five|5)$/i)
    }
  })

  it(`sets one analytics event on each link`, async () => {
    const html = await why(`https://meet.example.com/intro`)
    const all = events(html)

    expect(all.slice(0, 6)).toEqual([
      ...OFFERS.map((offer) => `cta place=card target=/catalog/${offer.slug}`),
      `book place=card`,
      `brief place=card`,
    ])
    expect(all.slice(-3)).toEqual([
      `book place=band`,
      `brief place=band`,
      `cta place=band target=/how-i-work`,
    ])
    expect(all).toContain(`cta place=body target=${ENOUGH_POST.href}`)
  })
})
