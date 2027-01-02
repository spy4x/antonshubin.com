import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App, asset } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import HowIWork, { HOW_I_WORK_HEAD, HOW_I_WORK_UPDATED } from "./routes/[[lang]]/how-i-work.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { FAQS, GOOD_FIT, HOW_I_WORK_NAME, PROMISE_WHY } from "./content/how-i-work.ts"
import { OFFERS, PRICING_RULE, PROMISES } from "./content/home.ts"
import { repeatClientsLine } from "./content/testimonials.ts"
import { SITE_PAGES } from "./pages.ts"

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

/** The page as served at `path`, behind the website's middleware, with `scheduleUrl` set or not. */
async function howIWork(scheduleUrl?: string, path = `/how-i-work`): Promise<string> {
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
    .route("{/:lang}?/how-i-work", { component: view(HowIWork) })
    .handler()
  const response = await app(new Request(`${config.webAppOrigin}${path}`), info)
  expect(response.status).toBe(200)
  return await response.text()
}

/** The text inside the first `<tag>`, tags stripped and white space collapsed. */
function textOf(html: string, tag: string): string {
  const match = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))
  if (!match) throw new Error(`no <${tag}>`)
  return match[0].replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).replace(/\s+/g, ` `).trim()
}

/** Every node of the page's JSON-LD graphs, flattened. */
function jsonLdNodes(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => {
      const data = JSON.parse(m[1])
      return data["@graph"] ?? [data]
    })
}

/** The part of the page from the section labelled by `id` to its `</section>`. */
function section(html: string, id: string): string {
  const start = html.indexOf(`aria-labelledby="${id}"`)
  if (start < 0) throw new Error(`no section ${id}`)
  return html.slice(start, html.indexOf(`</section>`, start))
}

/** Each `data-umami-event*` set inside `<main>`, as `event key=value ...`, in page order. */
function events(html: string): string[] {
  const main = html.match(/<main[\s\S]*?<\/main>/)![0]
  return [...main.matchAll(/<(?:a|button)\s[^>]*data-umami-event[^>]*>/g)].map((tag) => {
    const attrs = [...tag[0].matchAll(/data-umami-event(?:-([a-z]+))?="([^"]*)"/g)]
    return attrs.map(([, key, value]) => key ? `${key}=${value}` : value).join(` `)
  })
}

describe(`the How I work page`, () => {
  it(`says the name in its one <h1>, with the sections as <h2>s under it`, async () => {
    const html = await howIWork()
    const main = html.match(/<main[\s\S]*?<\/main>/)![0]
    const headings = [...main.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)]
      .map((m) => [Number(m[1]), m[2].replace(/<[^>]+>/g, ``).trim()] as const)

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(textOf(html, `h1`)).toBe(`How I work`)
    expect(HOW_I_WORK_NAME).toBe(`How I work`)
    expect(headings.filter(([level]) => level <= 2)).toEqual([
      [1, `How I work`],
      [2, `Who this suits`],
      [2, `Five promises`],
      [2, `How I use AI`],
      [2, `Frequently asked questions`],
    ])
    expect(headings.some(([level], i) => level - (headings[i - 1]?.[0] ?? 0) > 1)).toBe(false)
  })

  it(`shows the pricing card with the rule and every price, before the promises`, async () => {
    const html = await howIWork()
    const card = html.match(/<aside[^>]*aria-label="Pricing"[\s\S]*?<\/aside>/)![0]

    expect(card).toContain(PRICING_RULE.replace(`'`, `&#39;`))
    expect(html.match(/data-pricing-rule/g)?.length).toBe(1)
    expect(card.match(/<li[ >]/g)?.length).toBe(OFFERS.length)
    for (const offer of OFFERS) {
      expect(card).toContain(`href="/catalog/${offer.slug}"`)
      expect(card).toContain(offer.price)
    }
    expect(card).toContain(`href="/catalog"`)
    expect(html.indexOf(`aria-label="Pricing"`)).toBeLessThan(html.indexOf(`data-promise-timeline`))
  })

  it(`shows Book in the card and the closing band only when SCHEDULE_URL is set, the brief always`, async () => {
    const set = await howIWork(`https://meet.example.com/intro`)
    const unset = await howIWork()

    expect(events(set).filter((event) => event.startsWith(`book`))).toEqual([
      `book place=card`,
      `book place=band`,
    ])
    expect(events(unset).filter((event) => event.startsWith(`book`))).toEqual([])
    expect(unset).not.toContain(`data-primary-cta`)
    expect(events(unset).filter((event) => event.startsWith(`brief`))).toEqual([
      `brief place=card`,
      `brief place=body`,
      `brief place=band`,
    ])
    expect(unset).not.toContain(`<iframe`)
  })

  it(`says who it suits, with the repeat-clients line and its Upwork note`, async () => {
    const fit = section(await howIWork(), `hiw-fit`)
    const text = fit.replace(/<[^>]+>/g, ` `).replace(/&#39;/g, `'`).replace(/\s+/g, ` `)

    expect(text).toContain(`A good fit`)
    expect(text).toContain(`Not a fit yet`)
    expect(text).toContain(`Capacitor`)
    expect(text).toContain(GOOD_FIT[0])
    expect(text).toContain(repeatClientsLine())
    expect(text).toContain(`100% Job Success on Upwork.`)
    expect(fit).toContain(`data-note-ref="upwork-profile"`)
  })

  it(`lists the five promises in order as <h3>s with an anchor id each, so /how-i-work#<id> lands`, async () => {
    const html = await howIWork()
    const timeline = html.match(/<ol[^>]*data-promise-timeline[\s\S]*?<\/ol>/)![0]
    const ids = PROMISES.map((p) => timeline.indexOf(` id="${p.id}"`))

    expect(ids.every((at) => at >= 0)).toBe(true)
    expect(ids).toEqual([...ids].sort((a, b) => a - b))
    expect(timeline.match(/<h3[ >]/g)?.length).toBe(PROMISES.length)
    expect(timeline).toContain(`data-promise-layout="stack"`)
    expect(timeline).not.toContain(`lg:grid-cols-5`)
    for (const p of PROMISES) {
      expect(timeline, p.id).toContain(PROMISE_WHY[p.id])
    }
    expect(timeline).toContain(`href="/catalog/zero-to-production-saas-mvp"`)
    expect(timeline).toContain(`href="/catalog/cto-advisory-retainer"`)
  })

  it(`answers every question in a disclosure with a #faq-<id> anchor, the fit question last`, async () => {
    const html = await howIWork()
    // The margin leaves room above the answer for the question and the sticky header.
    const at = FAQS.map((faq) => html.indexOf(`<div id="faq-${faq.id}" class="faq-anchor"`))

    expect(at.every((index) => index >= 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(FAQS.length).toBeLessThanOrEqual(8)
    expect(FAQS.at(-1)?.id).toBe(`not-a-good-fit`)
    expect(html).toContain(`href="#faq-ai-and-your-code"`)
    expect(section(html, `hiw-faq`).match(/<details[ >]/g)?.length).toBe(FAQS.length)
  })

  it(`links the AI section's pages as plain paths, and says who answers for the result`, async () => {
    const html = await howIWork()
    const ai = section(html, `hiw-ai`)

    expect(html.match(/href="[^"]*dotfiles[^"]*"/g)).toBeNull()
    expect(ai).not.toContain(`rules the agents work to are public`)
    for (const href of [`/tools/issuemill`, `/infrastructure`]) {
      expect(ai, href).toContain(`href="${href}"`)
    }
    expect(ai).toMatch(/href="\/tools\/issuemill"[^>]*>\s*Issuemill\s*<\/a>/)
    expect(ai).toContain(`data-why-not-just-ai-link`)
    expect(ai).toContain(`href="/why-not-just-ai"`)
    expect(ai).toContain(`I answer for the result`)
    expect(ai).toContain(`data-ai-contract`)
  })

  it(`describes the page as the old site did`, async () => {
    const html = await howIWork()

    expect(textOf(html, `title`)).toBe(`How I work: five promises, pricing and FAQ — Anton Shubin`)
    expect(HOW_I_WORK_HEAD.description).toBe(
      `My five promises: full ownership from day one, a five-day refund, a small first milestone, ` +
        `weekly working software, and free bug fixes for 30 days.`,
    )
    expect(html).toContain(`content="${HOW_I_WORK_HEAD.description}"`)
    expect(html).toContain(`content="https://www.example.com${asset(`/og/how-i-work.png`)}"`)
    expect(HOW_I_WORK_UPDATED).toBe(`2026-12-20`)
    expect(SITE_PAGES.map((page) => page.path)).toContain(`/how-i-work`)
  })

  it(`writes the site graph, a breadcrumb and one FAQPage of the visible questions`, async () => {
    const html = await howIWork()
    const nodes = jsonLdNodes(html)
    const faq = nodes.find((node) => node["@type"] === `FAQPage`)! as {
      "@id": string
      isPartOf: unknown
      mainEntity: { name: string }[]
    }
    const crumbs = nodes.find((node) => node["@type"] === `BreadcrumbList`)!

    expect(nodes.map((node) => node["@type"]).sort()).toEqual(
      [`BreadcrumbList`, `FAQPage`, `Organization`, `Person`, `WebSite`],
    )
    expect(faq["@id"]).toBe(`https://antonshubin.com/how-i-work#faq`)
    expect(faq.isPartOf).toEqual({ "@id": `https://antonshubin.com/#website` })
    expect(faq.mainEntity.map((q) => q.name)).toEqual(FAQS.map((f) => f.question))
    expect(faq.mainEntity.length).toBe(section(html, `hiw-faq`).match(/<details[ >]/g)?.length)
    expect((crumbs.itemListElement as { name: string }[]).map((item) => item.name)).toEqual([
      `Anton Shubin`,
      `How I work`,
    ])
    for (const type of [`Review`, `AggregateRating`]) {
      expect(html, type).not.toContain(`"${type}"`)
    }
  })

  it(`embeds no frame or outside script, so the page needs no frame-src`, async () => {
    const html = await howIWork()

    expect(html).not.toContain(`<iframe`)
    expect(html).not.toContain(`<script src="https://`)
  })

  it(`serves it at every language's address, with the page body left to right`, async () => {
    const html = await howIWork(undefined, `/ar/how-i-work`)

    expect(html).toContain(`<html lang="en" dir="ltr"`)
    expect(textOf(html, `h1`)).toBe(`How I work`)
    expect(html).toContain(`<link rel="canonical" href="https://www.example.com/how-i-work"`)
  })
})

describe(`the How I work page's analytics events`, () => {
  it(`sets the events in page order`, async () => {
    const html = await howIWork(`https://meet.example.com/intro`)

    expect(events(html)).toEqual([
      ...OFFERS.map((offer) => `cta place=card target=/catalog/${offer.slug}`),
      `book place=card`,
      `brief place=card`,
      `cta place=card target=/catalog`,
      `cta place=body target=/catalog/zero-to-production-saas-mvp`,
      `cta place=body target=/catalog/cto-advisory-retainer`,
      `cta place=body target=/tools/issuemill`,
      `cta place=body target=/infrastructure`,
      `cta place=body target=/why-not-just-ai`,
      `cta place=body target=/why-not-just-ai#faq-hourly-while-ai-works`,
      `brief place=body`,
      `book place=band`,
      `brief place=band`,
      `cta place=band target=/catalog`,
    ])
  })
})
