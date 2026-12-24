// Guards for #485: prebuilt `/search.json` index, < 100 KB gzipped budget,
// core-page cache header, no-JS `/search` page, and 404 closest matches.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { loadIndex } from "@spy4x/search"
import { buildSearchEntries, getSearchIndexJson } from "../lib/search-index.ts"
import { corePages } from "../lib/pages.ts"
import { blogArticles, hackathons } from "../lib/data.ts"
import { workHref, workProjects } from "../lib/work.ts"
import { catalogItems } from "../lib/catalog.ts"
import { tools } from "../lib/tools.ts"
import { startSite } from "./harness.ts"

async function gzipSize(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(
    new CompressionStream("gzip"),
  )
  const buf = await new Response(stream).arrayBuffer()
  return buf.byteLength
}

Deno.test("search index covers all public sections and stays under 100 KB gzipped", async () => {
  const entries = buildSearchEntries()
  const hrefs = new Set(entries.map((e) => e.href))

  for (const page of corePages) {
    if (
      page.path === "/privacy" ||
      page.path === "/pay" ||
      (page.path === "/hackathons" && hackathons.length === 0)
    ) {
      assert(!hrefs.has(page.path), `${page.path} should not be indexed`)
      continue
    }
    assert(hrefs.has(page.path), `missing core page ${page.path}`)
  }

  for (const article of blogArticles) {
    assert(hrefs.has(`/blog/${article.slug}`), `missing post ${article.slug}`)
  }
  for (const project of workProjects()) {
    assert(hrefs.has(workHref(project.slug!)), `missing work ${project.slug}`)
  }
  for (const item of catalogItems) {
    assert(hrefs.has(`/catalog/${item.slug}`), `missing service ${item.slug}`)
  }
  for (const tool of tools) {
    assert(hrefs.has(`/tools/${tool.slug}`), `missing tool ${tool.slug}`)
  }

  const json = getSearchIndexJson()
  const gz = await gzipSize(json)
  assert(
    gz < 102400,
    `gzipped /search.json is ${gz} bytes, over 100 KB (102400 bytes) budget`,
  )
})

Deno.test("search index answers core queries, aliases and typos with marked parts", () => {
  const index = loadIndex(getSearchIndexJson())

  const cases: { query: string; expectedHref: string }[] = [
    { query: "saas", expectedHref: "/catalog/zero-to-production-saas-mvp" },
    { query: "self-hosting", expectedHref: "/infrastructure" },
    {
      query: "аудит кода",
      expectedHref: "/catalog/codebase-health-audit",
    },
    {
      query: "mvp cost",
      expectedHref: "/catalog/zero-to-production-saas-mvp",
    },
    { query: "CTO", expectedHref: "/catalog/cto-advisory-retainer" },
    { query: "smatlite", expectedHref: "/work/smartlite" },
  ]

  for (const { query, expectedHref } of cases) {
    const result = index.search(query, { limit: 10 })
    assert(result.hits.length > 0, `no hits for "${query}"`)
    assert(
      result.hits.some((h) => h.entry.href === expectedHref),
      `query "${query}" did not return ${expectedHref}; got: ${
        result.hits.slice(0, 5).map((h) => h.entry.href).join(", ")
      }`,
    )
    const first = result.hits[0]
    assert(first.labelParts.length > 0, `no labelParts for "${query}"`)
  }
})

Deno.test("/search.json, /search and 404 closest matches work with JS off", async () => {
  const site = await startSite()
  try {
    const jsonRes = await site.get("/search.json")
    assertEquals(jsonRes.status, 200)
    assert(
      jsonRes.headers.get("content-type")?.includes("application/json"),
      "wrong content-type",
    )
    assertEquals(
      jsonRes.headers.get("cache-control"),
      "public, max-age=300, stale-while-revalidate=60",
    )
    const payload = await jsonRes.text()
    const gz = await gzipSize(payload)
    assert(gz < 102400, `/search.json gzipped size ${gz} >= 102400`)

    const searchHtml = await site.html("/search?q=saas")
    assert(searchHtml.includes(`<meta name="robots" content="noindex, follow"`))
    assert(searchHtml.includes("<h1"))
    assert(searchHtml.includes("/catalog/zero-to-production-saas-mvp"))

    const emptyHtml = await site.html("/search?q=zzzzznonexistent999")
    assert(emptyHtml.includes("Try instead"))
    assert(emptyHtml.includes("No results for"))

    const res404 = await site.get("/blog/smartlite-iot")
    assertEquals(res404.status, 404)
    const html404 = await res404.text()
    assert(html404.includes("Closest matches"))
    assert(html404.includes("data-search-trigger"))
  } finally {
    await site.stop()
  }
})
