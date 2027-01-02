import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App, fsRoutes } from "@spy4x/preact-server"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { SITE_PAGES } from "./pages.ts"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
  scheduleUrl: "https://cal.example.com/book",
}
const site = config.webAppOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

/** Every route file of `routes/`, as `main.ts` loads them. */
async function routeFiles(): Promise<Parameters<typeof fsRoutes<State>>[1]> {
  const files: Record<string, () => Promise<unknown>> = {}
  const walk = async (dir: URL, prefix: string) => {
    for await (const entry of Deno.readDir(dir)) {
      if (entry.isDirectory) {
        await walk(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`)
      } else if (/\.tsx?$/.test(entry.name) && !entry.name.includes(`.test.`)) {
        const url = new URL(entry.name, dir).href
        files[`./routes/${prefix}${entry.name}`] = () => import(url)
      }
    }
  }
  await walk(new URL(`./routes/`, import.meta.url), ``)
  return files as Parameters<typeof fsRoutes<State>>[1]
}

const app = new App<State>().use(
  pageMiddleware(config, () => Promise.reject(new Error(`API`)), () => true),
)
await fsRoutes<State>(app, await routeFiles())
const handler = app.handler()

const request = (path: string) => handler(new Request(`${site}${path}`), info)

async function page(path: string): Promise<string> {
  const response = await request(path)
  expect(response.status, path).toBe(200)
  return await response.text()
}

const text = (html: string) =>
  html.replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`)
    .replace(/&quot;/g, `"`).replace(/\s+/g, ` `).trim()

/** Every JSON-LD node on the page. */
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => JSON.parse(m[1])[`@graph`] as Record<string, unknown>[])
}

const ofType = (html: string, type: string) => jsonLd(html).filter((n) => n[`@type`] === type)

const crumbNames = (html: string) =>
  (ofType(html, `BreadcrumbList`)[0].itemListElement as { name: string }[]).map((c) => c.name)

/** `<a … data-…>` opening tags that carry `attribute`. */
const links = (html: string, attribute: string) =>
  [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => a.includes(attribute))

/** The old website's pages: address, `<h1>`, service name and offers as `price` per unit. */
const ITEMS = [
  {
    slug: `strategy-call`,
    h1: `Should I build this? — 60 minutes`,
    short: `Should I build this?`,
    offers: [`150`],
  },
  {
    slug: `codebase-health-audit`,
    h1: `Code & Security Audit, With a Fix Roadmap`,
    short: `Code & security audit`,
    offers: [`1500`],
  },
  {
    slug: `zero-to-production-saas-mvp`,
    h1: `SaaS MVP, From Idea to Production`,
    short: `SaaS MVP`,
    offers: [`8000`],
  },
  {
    slug: `cto-advisory-retainer`,
    h1: `Fractional CTO, Hourly or on Retainer`,
    short: `Fractional CTO`,
    offers: [`150`, `3000`],
  },
]

const h1s = (html: string) => (html.match(/<h1[\s\S]*?<\/h1>/g) ?? []).map(text)

describe(`/catalog`, () => {
  it(`answers with the old heading and one card per service, linked to its page`, async () => {
    const html = await page(`/catalog`)

    expect(h1s(html)).toEqual([`Services`])
    expect(html.match(/<li[^>]*data-catalog-item="[^"]*"/g)?.length).toBe(4)
    for (const { slug } of ITEMS) expect(html).toContain(`href="/catalog/${slug}"`)
  })

  it(`declares the old JSON-LD: the offer catalog of the four services and the trail`, async () => {
    const html = await page(`/catalog`)

    expect(ofType(html, `OfferCatalog`)).toEqual([{
      "@type": `OfferCatalog`,
      "@id": `https://antonshubin.com/catalog#offers`,
      url: `https://antonshubin.com/catalog`,
      name: `Services`,
      provider: { "@id": `https://antonshubin.com/#person` },
      itemListElement: ITEMS.map(({ slug }) => ({
        "@id": `https://antonshubin.com/catalog/${slug}#service`,
      })),
    }])
    expect(crumbNames(html)).toEqual([`Anton Shubin`, `Services`])
  })

  it(`writes the live site's sentence about the refund`, async () => {
    expect(text(await page(`/catalog`))).toContain(`Every service comes with a five-day refund.`)
  })

  it(`closes with the written brief and How I work`, async () => {
    const html = await page(`/catalog`)

    expect(links(html, `data-umami-event="brief"`)[0]).toContain(`href="/book#brief"`)
    expect(html).toContain(`href="/how-i-work"`)
    expect(html).toContain(`data-primary-cta`)
  })
})

describe(`a service page`, () => {
  for (const item of ITEMS) {
    const path = `/catalog/${item.slug}`

    it(`${path} answers with the old heading, Service node, prices and trail`, async () => {
      const html = await page(path)

      expect(h1s(html)).toEqual([item.h1])
      const [service] = ofType(html, `Service`)
      expect(service[`@id`]).toBe(`https://antonshubin.com${path}#service`)
      expect(service.url).toBe(`https://antonshubin.com${path}`)
      expect(service.name).toBe(item.h1)
      expect(service.areaServed).toBe(`Worldwide`)
      expect(service.provider).toEqual([
        { "@id": `https://antonshubin.com/#person` },
        { "@id": `https://neatsoft.dev/#org` },
      ])
      const offers = [service.offers].flat() as {
        price?: string
        priceSpecification?: { price?: number; minPrice?: number }
      }[]
      expect(
        offers.map((o) =>
          String(o.price ?? o.priceSpecification?.price ?? o.priceSpecification?.minPrice)
        ),
      ).toEqual(item.offers)
      expect(crumbNames(html)).toEqual([`Anton Shubin`, `Services`, item.short])
    })

    it(`${path} offers Book and the brief with this service chosen`, async () => {
      const html = await page(path)

      const briefs = links(html, `href="/book?service=${item.slug}#brief"`)
      expect(briefs.length).toBe(2)
      expect(briefs.every((a) => a.includes(`data-umami-event="brief"`))).toBe(true)
      // The page's own: the header's Contact is a `book` click too.
      const body = html.slice(html.indexOf(`<main`), html.indexOf(`</main>`))
      expect(links(body, `data-umami-event="book"`).length).toBe(2)
    })
  }

  it(`declares the FAQ of the questions it prints on the SaaS MVP page only`, async () => {
    const html = await page(`/catalog/zero-to-production-saas-mvp`)

    const [faq] = ofType(html, `FAQPage`)
    const names = (faq.mainEntity as { name: string }[]).map((q) => q.name)
    expect(names.length).toBeGreaterThan(3)
    for (const name of names) expect(text(html)).toContain(name)
    for (const { slug } of ITEMS.filter((i) => i.slug !== `zero-to-production-saas-mvp`)) {
      expect(ofType(await page(`/catalog/${slug}`), `FAQPage`), slug).toEqual([])
    }
  })

  it(`has the anchors other pages link to`, async () => {
    const html = await page(`/catalog/cto-advisory-retainer`)

    expect(html).toMatch(/<h3[^>]* id="ai-development-workflow"/)
    expect(await page(`/catalog/strategy-call`)).toContain(`aria-labelledby="how-it-starts"`)
  })

  it(`names the next step up, where there is one`, async () => {
    expect(await page(`/catalog/strategy-call`)).toContain(`data-service-next`)
    expect(await page(`/catalog/cto-advisory-retainer`)).not.toContain(`data-service-next`)
  })

  it(`starts the review's source with a capital where the client has no name`, async () => {
    const source = async (path: string) =>
      text((await page(path)).match(/<span data-review-source[\s\S]*?<\/figure>/)![0])

    expect(await source(`/catalog/codebase-health-audit`)).toMatch(/^Reviewed on Upwork/)
    expect(await source(`/catalog/zero-to-production-saas-mvp`)).toMatch(
      /^Lila King.* reviewed on Upwork/,
    )
  })

  it(`lists the work done under a service`, async () => {
    const html = await page(`/catalog/codebase-health-audit`)

    expect(html.match(/data-more-work="/g)?.length).toBeGreaterThan(0)
  })

  it(`redirects a renamed address permanently, keeping the query before the fragment`, async () => {
    const { catalogRedirects } = await import(`./content/catalog.ts`)
    const entries = Object.entries(catalogRedirects)
    expect(entries.length).toBeGreaterThan(0)
    for (const [from, to] of entries) {
      const response = await request(`/catalog/${from}?ref=x`)
      const [target, hash] = (to as string).split(`#`)
      expect(response.status, from).toBe(301)
      expect(response.headers.get(`location`), from).toBe(
        `${target}?ref=x${hash ? `#${hash}` : ``}`,
      )
    }
  })

  it(`answers an unknown service with 404 that no cache keeps`, async () => {
    const response = await request(`/catalog/jackets`)

    expect(response.status).toBe(404)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
  })
})

describe(`addresses that answer 404`, () => {
  // The old site has no hackathon to show. The rest are Seed's catalog and product pages.
  for (
    const path of [
      `/hackathons`,
      `/hackathons/some-event`,
      `/de/catalog`,
      `/catalog/photos/01999999-9999-7999-8999-999999999999/960.webp`,
      `/s/abcdefgh`,
      `/jackets/zip-jacket`,
      `/features`,
      `/features/sign-in`,
      `/pricing`,
    ]
  ) {
    it(path, async () => {
      expect((await request(path)).status).toBe(404)
    })
  }
})

describe(`the site's lists of pages`, () => {
  it(`names the catalog and its four services in the sitemap and llms.txt`, async () => {
    const paths = [`/catalog`, ...ITEMS.map(({ slug }) => `/catalog/${slug}`)]
    const sitemap = await (await request(`/sitemap.xml`)).text()
    const llms = await (await request(`/llms.txt`)).text()

    for (const path of paths) {
      expect(SITE_PAGES.map((p) => p.path)).toContain(path)
      expect(sitemap).toContain(`<loc>${site}${path}</loc>`)
      expect(llms).toContain(`(${site}${path})`)
    }
  })
})
