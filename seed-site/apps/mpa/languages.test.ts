import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Pricing, { handler as pricing } from "./routes/[[lang]]/pricing.tsx"
import Terms from "./routes/[[lang]]/terms.tsx"
import { languageMiddleware, pageMiddleware } from "./middleware.ts"
import { localePath, pathLanguage, segmentLanguage, SITE_LANGUAGES } from "./languages.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { catalogPrice } from "./components/catalog.tsx"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const site = config.webAppOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

/** A page component, typed for `App.route`. */
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** A page behind the language guard at the address shape `routes/[[lang]]/` gives it. */
const guarded = new App<State>()
  .get("{/:lang}?/pricing", languageMiddleware, (ctx) => ctx.text(`pricing`))
  .handler()

/** Real pages behind the website's middleware, `_app` and root layout, as in production. */
const pages = new App<State>()
  .use(pageMiddleware(config, () => Promise.reject(new Error(`no API`)), () => true))
  .appWrapper(view(AppWrapper))
  .layout("*", view(Layout))
  .route("{/:lang}?/pricing", { component: view(Pricing), handler: pricing })
  .route("{/:lang}?/terms", { component: view(Terms) })
  .handler()

/** The guard behind the website's middleware, with the home page at both its addresses. */
const routed = new App<State>()
  .use(pageMiddleware(config, () => Promise.reject(new Error(`no API`)), () => true))
  .get("/", (ctx) => ctx.text(`home`))
  .get("{/:lang}?/pricing", languageMiddleware, (ctx) => ctx.text(`pricing`))
  .post("{/:lang}?/pricing", languageMiddleware, (ctx) => ctx.text(`posted`))
  .get("/:lang", languageMiddleware, (ctx) => ctx.text(`home`))
  .handler()

async function get(app: typeof guarded, path: string) {
  const response = await app(new Request(`${site}${path}`), info)
  return {
    status: response.status,
    location: response.headers.get(`location`),
    html: await response.text(),
  }
}

describe("the language segment of an address (#276)", () => {
  it("serves the default language without a prefix", () => {
    expect(segmentLanguage(undefined)).toEqual({ kind: `serve`, language: `en` })
  })

  it("redirects the default language's own prefix", () => {
    expect(segmentLanguage(`en`)).toEqual({ kind: `redirect` })
  })

  it("refuses anything that is not exactly a served language", () => {
    for (
      const segment of [
        ``,
        `xx`,
        `..`,
        `.`,
        `%2E%2E`,
        `de%2F..`,
        `de/..`,
        `__proto__`,
        `constructor`,
        `toString`,
        `PT-br`,
        `pt-br`,
        `DE`,
        `de `,
        `en-US`,
      ]
    ) {
      expect(segmentLanguage(segment), segment).toEqual({ kind: `missing` })
    }
  })

  it("reads a page's language and its path from the address alone", () => {
    expect(pathLanguage(`/de/pricing`)).toEqual({ language: `en`, path: `/de/pricing` })
    expect(pathLanguage(`/pricing`)).toEqual({ language: `en`, path: `/pricing` })
    expect(pathLanguage(`/PT-br/pricing`)).toEqual({ language: `en`, path: `/PT-br/pricing` })
    expect(pathLanguage(`/__proto__/pricing`)).toEqual({
      language: `en`,
      path: `/__proto__/pricing`,
    })
  })

  it("builds each language's address of a page, keeping a fragment on the home page", () => {
    expect(localePath(`en`, `/pricing`)).toBe(`/pricing`)
    expect(localePath(`de`, `/pricing`)).toBe(`/de/pricing`)
    expect(localePath(`ar`, `/`)).toBe(`/ar`)
    expect(localePath(`ru`, `/#status`)).toBe(`/ru#status`)
  })
})

describe("languageMiddleware", () => {
  it("lets the default language and every served language through", async () => {
    for (const language of SITE_LANGUAGES) {
      const { status } = await get(guarded, localePath(language, `/pricing`))
      expect(status, language).toBe(200)
    }
  })

  it("answers /en/… with a 301 to the address without the prefix, keeping the query", async () => {
    const { status, location } = await get(guarded, `/en/pricing?plan=team`)

    expect(status).toBe(301)
    expect(location).toBe(`/pricing?plan=team`)
  })

  it("answers 404 for an unknown or wrongly written language, and for an empty segment", async () => {
    for (
      const path of [
        `/xx/pricing`,
        `/PT-br/pricing`,
        `/__proto__/pricing`,
        `/constructor/pricing`,
        `/de%2F..%2Fadmin/pricing`,
        `/%2E%2E%2Fde/pricing`,
      ]
    ) {
      const { status } = await get(guarded, path)
      expect(status, path).toBe(404)
    }
  })

  it("serves //pricing as /pricing, since the server collapses repeated slashes before it routes", async () => {
    expect((await get(guarded, `//pricing`)).status).toBe(200)
    expect((await get(pages, `//pricing`)).html).toContain(
      `<link rel="canonical" href="${site}/pricing"`,
    )
  })

  it("serves /../pricing as /pricing, since the URL parser resolves the dot segment first", async () => {
    expect(new URL(`${site}/%2E%2E/pricing`).pathname).toBe(`/pricing`)
    expect((await get(guarded, `/%2E%2E/pricing`)).status).toBe(200)
  })
})

describe("an address that ends in a slash", () => {
  it("answers 301 to the address without the slash, keeping the query, and that address answers 200", async () => {
    for (
      const [path, target] of [
        [`/pricing/`, `/pricing`],
        [`/pricing/?plan=team`, `/pricing?plan=team`],
      ]
    ) {
      const { status, location } = await get(routed, path)
      expect(status, path).toBe(301)
      expect(location, path).toBe(target)
      expect((await get(routed, target)).status, target).toBe(200)
    }
  })

  it("keeps the redirect on this site when the address starts with two slashes", async () => {
    const { status, location } = await get(routed, `//evil.com/`)

    expect(status).toBe(301)
    expect(location).toBe(`/evil.com`)
  })

  it("leaves a POST alone, since a 301 would turn it into a GET", async () => {
    const post = new Request(`${site}/pricing/`, {
      method: `POST`,
      headers: { origin: site, "sec-fetch-site": `same-origin` },
    })

    const response = await routed(post, info)

    expect(response.status).not.toBe(403)
    expect(response.status).not.toBe(301)
  })
})

describe("a page's head in each language", () => {
  it("names the page's language and direction on <html>", async () => {
    expect((await get(pages, `/pricing`)).html).toContain(`<html lang="en" dir="ltr"`)
  })

  it("points the canonical at the page, names no other version and keeps the English title", async () => {
    const { html } = await get(pages, `/pricing`)

    expect(html).toContain(`<link rel="canonical" href="${site}/pricing"`)
    expect(html).toContain(`<meta property="og:locale" content="en_US"`)
    expect(html).toContain(`<title>Seed pricing: free and MIT-licensed`)
  })

  it("writes the free card's zero the way English writes money", async () => {
    expect((await get(pages, `/pricing`)).html).toContain(`>US$0</span>`)
  })

  it("ends only a right-to-left price with a left-to-right mark", () => {
    expect(catalogPrice(8000, `EUR`, `ar`, { decimals: 0 })).toBe(`\u200f8,000\u00a0\u20ac\u200e`)
  })
})

describe("the site is English only (#974)", () => {
  it("answers 404 for every other language's prefix, with or without a path", async () => {
    for (
      const path of [
        `/de`,
        `/de/pricing`,
        `/zh-CN/pricing`,
        `/ar/pricing`,
        `/de/blog/hallo`,
      ]
    ) {
      expect((await get(routed, path)).status, path).toBe(404)
    }
    // `/de/` first drops its slash, then `/de` answers 404.
    expect((await get(routed, `/de/`)).location).toBe(`/de`)
  })

  it("serves English at its own address and sends /en/… there", async () => {
    expect((await get(routed, `/pricing`)).status).toBe(200)
    expect((await get(routed, `/en/pricing`)).location).toBe(`/pricing`)
  })

  it("draws no language menu, no language links and no hreflang or og:locale:alternate", async () => {
    const { html } = await get(pages, `/pricing`)

    expect(SITE_LANGUAGES).toEqual([`en`])
    expect(html).not.toContain(`data-e2e="site-header-languages"`)
    expect(html).not.toContain(`data-e2e="site-languages"`)
    expect(html).not.toContain(`hreflang=`)
    expect(html).not.toContain(`og:locale:alternate`)
  })
})
