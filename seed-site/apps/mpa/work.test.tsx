import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Work from "./routes/work/index.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { ROLE } from "./content/home.ts"
import { archiveProjects, HIGHLIGHT_SLUGS } from "./content/projects.ts"
import { projectTestimonials, repeatClientsLine } from "./content/testimonials.ts"
import { WORK_TITLE } from "./content/work.ts"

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

/** The work page as served, behind the website's middleware. */
async function work(scheduleUrl = `https://cal.example.com/book`): Promise<string> {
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
    .route("/work", { component: view(Work) })
    .handler()
  const response = await app(new Request(`${config.webAppOrigin}/work`), info)
  expect(response.status).toBe(200)
  return await response.text()
}

const strip = (html: string) =>
  html.replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`).replace(/\s+/g, ` `)
    .trim()

/** The `<li>` of the element carrying `attr`: from its opening tag to its closing `</li>`. */
function item(html: string, attr: string, slug: string): string {
  const at = html.indexOf(`<li ${attr}="${slug}"`)
  if (at < 0) throw new Error(`no ${attr}=${slug}`)
  return html.slice(at, html.indexOf(`</li>`, at))
}

/** Every JSON-LD node on the page. */
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => JSON.parse(m[1])[`@graph`] as Record<string, unknown>[])
}

const attrValues = (html: string, attr: string) =>
  [...html.matchAll(new RegExp(`${attr}="([^"]*)"`, `g`))].map((m) => m[1])

describe(`the work page`, () => {
  it(`has one <h1>, "Client work", and the old title`, async () => {
    const html = await work()

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(strip(html.match(/<h1[ >][\s\S]*?<\/h1>/)![0])).toBe(`Client work`)
    expect(html).toContain(`<title>${WORK_TITLE}</title>`)
  })

  it(`describes itself in at most 160 characters, naming the count and three highlights`, async () => {
    const html = await work()
    const description = html.match(/<meta name="description" content="([^"]*)"/)![1]

    expect(description.length).toBeLessThanOrEqual(160)
    expect(description).toContain(`12 client projects`)
    for (const name of [`SmartLite`, `FoodRazor`, `Corecircle`]) {
      expect(description).toContain(name)
    }
  })

  it(`shares the work card at /img/og/work.png`, async () => {
    const html = await work()

    expect(html).toContain(`content="https://www.example.com/img/og/work.png"`)
  })

  it(`opens with the repeat-clients line, each named project linked, and the scope line`, async () => {
    const html = await work()
    const lead = html.match(/<p[^>]*data-repeat-clients[\s\S]*?<\/p>/)![0]
    const scope = html.match(/<p[^>]*data-work-scope[\s\S]*?<\/p>/)![0]

    expect(strip(lead)).toBe(repeatClientsLine())
    expect(lead).toContain(`href="/work/`)
    expect(strip(scope)).toBe(`${ROLE} · 12 client projects, 2014–now`)
  })

  it(`lists the six highlights in order and every archive project after them, each once`, async () => {
    const html = await work()

    expect(attrValues(html, `data-highlight`)).toEqual([...HIGHLIGHT_SLUGS])
    expect(attrValues(html, `data-archive-row`)).toEqual(archiveProjects().map((p) => p.slug))
    const links = attrValues(html, `data-work-link`)
    expect(links).toEqual([...HIGHLIGHT_SLUGS, ...archiveProjects().map((p) => p.slug)])
    expect(html).not.toContain(`View details`)
  })

  it(`shows every card and row with its period and the project's own link`, async () => {
    const html = await work()

    for (const slug of HIGHLIGHT_SLUGS) {
      const card = item(html, `data-highlight`, slug)
      expect(card).toContain(`data-project-period`)
      expect(card.match(/<a\s[^>]*href="\/work\//g)?.length).toBe(1)
    }
    for (const { slug } of archiveProjects()) {
      const row = item(html, `data-archive-row`, slug)
      expect(row).toContain(`data-project-period`)
      expect(row.match(/<a\s[^>]*href="\/work\//g)?.length).toBe(1)
    }
  })

  it(`gives a highlight its lead, stack, client and role, without a line clamp`, async () => {
    const html = await work()
    const card = item(html, `data-highlight`, `foodrazor`)

    expect(card).toContain(`data-project-lead`)
    expect(card).toContain(`data-stack`)
    expect(card).not.toContain(`line-clamp`)
    expect(strip(card.match(/<p[^>]*data-stack[\s\S]*?<\/p>/)![0])).toContain(` · `)
  })

  it(`quotes a reviewed project's excerpt with its source, and no <blockquote> without a review`, async () => {
    const html = await work()
    const reviewed = HIGHLIGHT_SLUGS.filter((slug) => projectTestimonials(slug).length > 0)
    const bare = HIGHLIGHT_SLUGS.filter((slug) => projectTestimonials(slug).length === 0)

    expect(reviewed.length).toBeGreaterThan(0)
    expect(bare.length).toBeGreaterThan(0)
    for (const slug of reviewed) {
      const card = item(html, `data-highlight`, slug)
      expect(card).toContain(`<blockquote`)
      expect(card).toContain(`data-review-source`)
    }
    for (const slug of bare) {
      expect(item(html, `data-highlight`, slug)).not.toContain(`<blockquote`)
    }
  })

  it(`marks offline and live products, never by colour alone`, async () => {
    const html = await work()

    expect(strip(item(html, `data-archive-row`, `sogroya`))).toContain(`Offline`)
    expect(strip(item(html, `data-highlight`, `foodrazor`))).toContain(`Live`)
  })

  it(`says "Hired again" on corecircle, foodrazor, microwork and roley only`, async () => {
    const html = await work()
    const slugs = [...attrValues(html, `data-highlight`), ...attrValues(html, `data-archive-row`)]
    const hired = slugs.filter((slug) => {
      const attr = HIGHLIGHT_SLUGS.includes(slug) ? `data-highlight` : `data-archive-row`
      return item(html, attr, slug).includes(`data-hired-again`)
    })

    expect(hired.sort()).toEqual([`corecircle`, `foodrazor`, `microwork`, `roley`])
  })

  it(`links the company's later outcome from Sajari's row only`, async () => {
    const html = await work()

    expect(html.match(/data-company-outcome/g)?.length).toBe(1)
    const row = item(html, `data-archive-row`, `sajari`)
    expect(strip(row.match(/<p[^>]*data-company-outcome[\s\S]*?<\/p>/)![0])).toContain(
      `The company: Later renamed Search.io and acquired by Algolia in 2022`,
    )
  })

  it(`puts the logo plate on roley only`, async () => {
    const html = await work()

    expect(item(html, `data-highlight`, `roley`)).toContain(`rounded bg-white p-1`)
    for (const slug of HIGHLIGHT_SLUGS.filter((s) => s !== `roley`)) {
      expect(item(html, `data-highlight`, slug)).not.toContain(`rounded bg-white p-1`)
    }
  })

  it(`puts a dark plate under the light-theme logos drawn for a dark background`, async () => {
    const html = await work()

    expect(item(html, `data-highlight`, `connectful`)).toContain(`bg-foreground`)
    expect(item(html, `data-highlight`, `roley`)).not.toContain(`bg-foreground`)
  })

  it(`says how many archive projects are no longer online`, async () => {
    const html = await work()
    const frame = strip(html.match(/<p[^>]*data-archive-frame[\s\S]*?<\/p>/)![0])

    expect(frame).toMatch(/^Earlier client work, newest first\. \d+ of these 6 projects are/)
    expect(html).toMatch(/Archive,\s*(<!--.*?-->)?\s*<span>2014–2\d{3}/)
  })

  it(`loads the first card's image eagerly and the rest lazily, with no fetch priority`, async () => {
    const html = await work()
    const imgs = [...html.matchAll(/<img\s[^>]*>/g)].map((m) => m[0])
    const cards = HIGHLIGHT_SLUGS.map((slug) => item(html, `data-highlight`, slug))
    const picture = (card: string) => card.match(/<img\s[^>]*>/)![0]

    expect(picture(cards[0])).toContain(`loading="eager"`)
    for (const card of cards.slice(1)) expect(picture(card)).toContain(`loading="lazy"`)
    expect(html).not.toContain(`fetchpriority`)
    for (const img of imgs) {
      expect(img).toContain(`width=`)
      expect(img).toContain(`height=`)
    }
  })

  it(`closes with Book once and links to services, process and infrastructure, then tools`, async () => {
    const html = await work()
    const band = html.match(/<section[^>]*id="cta-bottom"[\s\S]*?<\/section>/)![0]

    expect(band).toContain(`aria-label="Next step"`)
    expect(band).not.toContain(`<h2`)
    expect(band.match(/data-umami-event="book" data-umami-event-place="band"/g)?.length)
      .toBe(1)
    for (const href of [`/catalog`, `/how-i-work`, `/infrastructure`]) {
      expect(band).toContain(`href="${href}"`)
    }
    expect(band).not.toContain(`data-umami-event="brief"`)
    expect(html.indexOf(`data-tools-line`)).toBeGreaterThan(html.indexOf(`id="cta-bottom"`))
    expect(html).toContain(`href="/tools"`)
  })

  it(`describes itself as a collection page with an item list in page order and no reviews`, async () => {
    const html = await work()
    const nodes = jsonLd(html)
    const canonical = `https://www.example.com/work`
    const page = nodes.find((n) => n[`@type`] === `CollectionPage`)!
    const list = nodes.find((n) => n[`@type`] === `ItemList`)!
    const crumbs = nodes.find((n) => n[`@type`] === `BreadcrumbList`)!
    const items = list.itemListElement as Record<string, unknown>[]
    const slugs = [...HIGHLIGHT_SLUGS, ...archiveProjects().map((p) => p.slug)]

    expect(page[`@id`]).toBe(`${canonical}#page`)
    expect((page.mainEntity as { "@id": string })[`@id`]).toBe(list[`@id`])
    expect((page.breadcrumb as { "@id": string })[`@id`]).toBe(crumbs[`@id`])
    expect(items.map((i) => i.url)).toEqual(slugs.map((s) => `https://antonshubin.com/work/${s}`))
    expect(items.map((i) => i.position)).toEqual(slugs.map((_, i) => i + 1))
    expect(items.map((i) => (i.item as { "@id": string })[`@id`])).toEqual(
      slugs.map((s) => `https://antonshubin.com/work/${s}#project`),
    )
    expect(html).not.toMatch(/"@type":"(Review|AggregateRating)"/)
    const crumbItems = crumbs.itemListElement as Record<string, unknown>[]
    expect(crumbItems.at(-1)?.name).toBe(`Work`)
  })
})
