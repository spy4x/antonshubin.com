import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { loadIndex } from "@spy4x/search"
import { FORM_ACTIONS } from "@ui/progressive.tsx"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as searchPage } from "./routes/[[lang]]/search.tsx"
import { handler as searchJson } from "./routes/[[lang]]/search.json.ts"
import { API_DOCS_PATH } from "./api-docs.ts"
import { localePath, SITE_LANGUAGES } from "./languages.ts"
import { languageMiddleware, pageMiddleware } from "./middleware.ts"
import { SITE_PAGES } from "./pages.ts"
import {
  markupText,
  MAX_QUERY_LENGTH,
  SEARCH_ALIASES,
  searchQuery,
  siteSearchEntries,
} from "./search.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const config = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const site = config.webAppOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The pages the search covers and its own routes, behind the site's middleware, as served. */
function siteWith(newsletter: boolean, siteConfig: MpaConfig = config) {
  return new App<State>()
    .use(pageMiddleware(siteConfig, () => Promise.reject(new Error("api")), () => newsletter))
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .get("{/:lang}?/search", languageMiddleware, searchPage.GET!)
    .get("{/:lang}?/search.json", languageMiddleware, searchJson.GET!)
    .handler()
}
const handler = siteWith(true)

async function get(path: string, app = handler) {
  const response = await app(new Request(`${site}${path}`), info)
  return { status: response.status, headers: response.headers, body: await response.text() }
}

const everything = { language: `en`, newsletter: true, notes: true } as const

/** The links of `html`'s results list on `/search`. */
function results(html: string): string[] {
  const list = html.match(/<ul[^>]*data-e2e="search-page-results"[\s\S]*?<\/ul>/)?.[0] ?? ``
  return [...list.matchAll(/href="([^"]+)"/g)].map((match) => match[1])
}

describe("the site search index", () => {
  it("lists every page of SITE_PAGES in every language", () => {
    for (const language of SITE_LANGUAGES) {
      const hrefs = siteSearchEntries({ ...everything, language }).map((entry) => entry.href)
      for (const page of SITE_PAGES) {
        const href = page.oneLanguage ? page.path : localePath(language, page.path)
        expect(hrefs, `${language} ${href}`).toContain(href)
      }
    }
  })

  it("has no index in another language (#974)", async () => {
    expect((await get(`/de/search.json`)).status).toBe(404)
  })

  it("titles a page that is English everywhere in English", () => {
    const labels = new Map(siteSearchEntries(everything).map((entry) => [entry.href, entry]))
    const privacy = SITE_PAGES.find((page) => page.path === `/privacy`)!
    expect(privacy.oneLanguage).toBe(true)
    expect(labels.get(`/privacy`)?.label).toBe(privacy.title)
    expect(labels.get(`/privacy`)?.detail).toBe(privacy.description)
  })

  it("puts every alias on an entry that exists", () => {
    const hrefs = siteSearchEntries(everything).map((entry) => entry.href)
    for (const key of Object.keys(SEARCH_ALIASES)) expect(hrefs, key).toContain(key)
  })

  it("leaves out the newsletter page while subscriptions are off, and the API reference while the notes are off", () => {
    const hrefs = (newsletter: boolean, notes: boolean) =>
      siteSearchEntries({ language: `en`, newsletter, notes }).map((entry) => entry.href)
    expect(hrefs(true, true)).toContain(FORM_ACTIONS.subscribe)
    expect(hrefs(false, true)).not.toContain(FORM_ACTIONS.subscribe)
    expect(hrefs(true, true)).toContain(API_DOCS_PATH)
    expect(hrefs(true, false)).not.toContain(API_DOCS_PATH)
  })
})

describe("markupText", () => {
  it("drops tags and drawings and reads entities", () => {
    expect(markupText(`<p>A &amp; B&#39;s <svg><title>x</title></svg><b>&lt;C&gt;</b></p>`))
      .toBe(`A & B's <C>`)
  })
})

describe("searchQuery", () => {
  it("trims the query and cuts it to MAX_QUERY_LENGTH characters without splitting one", () => {
    expect(searchQuery(null)).toBe(``)
    expect(searchQuery(`  privacy  `)).toBe(`privacy`)
    expect([...searchQuery(`😀`.repeat(500))]).toHaveLength(MAX_QUERY_LENGTH)
  })
})

describe("/search.json", () => {
  it("serves an index the browser can load, cacheable", async () => {
    const { status, headers, body } = await get(`/search.json`)
    expect(status).toBe(200)
    expect(headers.get(`content-type`)).toContain(`application/json`)
    expect(headers.get(`cache-control`)).toBe(`public, max-age=3600`)
    const hits = loadIndex(body).search(`privacy`, { limit: 1 }).hits
    expect(hits[0]?.entry.href).toBe(`/privacy`)
  })

  it("leaves the newsletter page out while subscriptions are off", async () => {
    const { body } = await get(`/search.json`, siteWith(false))
    expect(JSON.parse(body).entries.map((entry: { href: string }) => entry.href))
      .not.toContain(FORM_ACTIONS.subscribe)
  })
})

describe("/search", () => {
  it("lists the results as links, for a visitor without JavaScript, and keeps out of search engines", async () => {
    const { status, body } = await get(`/search?q=privacy`)
    expect(status).toBe(200)
    expect(results(body)[0]).toBe(`/privacy`)
    expect(body).toContain(`name="robots" content="noindex`)
    expect(body).toMatch(/<form method="get" action="\/search" role="search"/)
    expect(body).toContain(`value="privacy"`)
  })

  it("asks for a query when there is none", async () => {
    const { status, body } = await get(`/search`)
    expect(status).toBe(200)
    expect(results(body)).toEqual([])
    expect(body).toContain(`Type what you are looking for`)
  })

  it("offers the work and how I work when nothing matches", async () => {
    const { body } = await get(`/search?q=zzqqxx`)
    const none = body.match(/data-e2e="search-page-none"[\s\S]*?<\/section>/)?.[0] ?? ``
    const links = [...none.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)]
    expect(links.map(([, href, text]) => [href, text])).toEqual([
      [`/work`, `Work`],
      [`/how-i-work`, `How I work`],
    ])
  })

  it("searches only the first MAX_QUERY_LENGTH characters of a long query", async () => {
    const { status, body } = await get(`/search?q=${`privacy `.repeat(2000)}`)
    expect(status).toBe(200)
    const value = body.match(/name="q"[^>]*value="([^"]*)"|value="([^"]*)"[^>]*name="q"/)
    expect((value?.[1] ?? value?.[2] ?? ``).length).toBeLessThanOrEqual(MAX_QUERY_LENGTH)
    expect(results(body)[0]).toBe(`/privacy`)
  })

  it("answers 404 at another language's address (#974)", async () => {
    expect((await get(`/de/search?q=privacy`)).status).toBe(404)
  })
})
