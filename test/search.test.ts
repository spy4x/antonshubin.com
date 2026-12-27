// Guards for #485: prebuilt `/search.json` index, < 100 KB gzipped budget,
// core-page cache header, no-JS `/search` page, and 404 closest matches.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { loadIndex, type SearchHit } from "@spy4x/search"
import { buildSearchEntries, getSearchIndexJson } from "../lib/search-index.ts"
import { postBody, renderBlogMarkdown } from "../lib/markdown.ts"
import { sitemapEntries } from "../lib/sitemap.ts"
import { corePages } from "../lib/pages.ts"
import { CONTACT_LABEL } from "../lib/nav.ts"
import { startSite } from "./harness.ts"

const BUDGET = 102400
const BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 Safari/537.36"

/**
 * Sitemap pages that are deliberately not search results, each with its reason.
 * A key ending in `/` covers every page under it.
 */
const NOT_SEARCHABLE: Record<string, string> = {
  "/privacy": "legal page",
  "/blog/topic/":
    "a filtered view of /blog; each of its posts is its own result",
}

async function gzipSize(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(
    new CompressionStream("gzip"),
  )
  const buf = await new Response(stream).arrayBuffer()
  return buf.byteLength
}

/** Whether the result shows the reader why it matched. */
function isMarked(hit: SearchHit): boolean {
  return hit.alias !== undefined ||
    [...hit.labelParts, ...hit.detailParts, ...(hit.snippet ?? [])].some((p) =>
      p.match
    )
}

function decodeEntities(text: string): string {
  return text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll(
    "&lt;",
    "<",
  )
    .replaceAll("&gt;", ">").replaceAll("&amp;", "&")
}

Deno.test("search index covers every sitemap URL and stays under 100 KB gzipped", async () => {
  const hrefs = new Set(buildSearchEntries().map((e) => e.href))
  const skipped = (loc: string) =>
    Object.keys(NOT_SEARCHABLE).some((key) =>
      key.endsWith("/") && key !== "/" ? loc.startsWith(key) : loc === key
    )

  const missing = sitemapEntries().map((e) => e.loc).filter((loc) =>
    !skipped(loc) && !hrefs.has(loc)
  )
  assertEquals(missing, [], "sitemap URLs that search cannot find")
  assert(!hrefs.has("/privacy"), "/privacy should not be indexed")
  assert(!hrefs.has("/pay"), "/pay should not be indexed")

  const gz = await gzipSize(getSearchIndexJson())
  assert(
    gz < BUDGET,
    `gzipped /search.json is ${gz} bytes, over the ${BUDGET} byte budget`,
  )
})

Deno.test("search finds a post by a phrase from inside its body", () => {
  const index = loadIndex(getSearchIndexJson())
  const phrases: [phrase: string, slug: string][] = [
    [
      "This site's tests drive a real Chromium",
      "self-hosted-ci-with-woodpecker",
    ],
    // The second to last section of its post.
    ["Woodpecker serves a status badge", "self-hosted-ci-with-woodpecker"],
    ["Most MVP budgets don't blow up", "how-much-does-a-saas-mvp-cost"],
    ["The scanner is the cheap part", "code-audit-ai-built-app"],
    ["two forms for one thing drift", "one-editor-per-entity"],
  ]
  for (const [phrase, slug] of phrases) {
    const top = index.search(phrase, { limit: 3 }).hits.map((h) =>
      h.entry.href!
    )
    assert(
      top.some((href) => href.startsWith(`/blog/${slug}`)),
      `"${phrase}" did not find ${slug} in the first three; got: ${
        top.join(", ") || "nothing"
      }`,
    )
  }
})

Deno.test("every section result links to a heading its post has", async () => {
  const sections = new Map<string, string[]>()
  for (const { href } of buildSearchEntries()) {
    const [, slug, id] = href?.match(/^\/blog\/([^#]+)#(.+)$/) ?? []
    if (slug) sections.set(slug, [...(sections.get(slug) ?? []), id])
  }
  assert(sections.size > 0, "search has no section results")
  for (const [slug, ids] of sections) {
    const html = await renderBlogMarkdown(
      postBody(Deno.readTextFileSync(`content/blog/${slug}.md`)),
    )
    assertEquals(
      ids.filter((id) => !html.includes(`id="${id}"`)),
      [],
      `/blog/${slug} lacks these headings`,
    )
  }
})

Deno.test("search puts the right page in the first three results and marks why", () => {
  const index = loadIndex(getSearchIndexJson())
  const cases: [query: string, href: string][] = [
    ["react native", "/how-i-work"],
    ["mvp cost", "/catalog/zero-to-production-saas-mvp"],
    ["fixed price or horly", "/blog/fixed-price-or-hourly"],
    ["аудит кода", "/catalog/codebase-health-audit"],
    ["saas", "/catalog/zero-to-production-saas-mvp"],
    ["CTO", "/catalog/cto-advisory-retainer"],
    ["smatlite", "/work/smartlite"],
  ]
  for (const [query, href] of cases) {
    const top = index.search(query, { limit: 3 }).hits
    const hit = top.find((h) => h.entry.href === href)
    assert(
      hit,
      `"${query}" did not return ${href} in the first three; got: ${
        top.map((h) => h.entry.href).join(", ") || "nothing"
      }`,
    )
    assert(isMarked(hit), `"${query}" returned ${href} with nothing marked`)
  }
  // A broad word: the posts about self-hosting rank first, the page is still listed.
  const broad = index.search("self-hosting", { limit: 10 }).hits.map((h) =>
    h.entry.href
  )
  assert(
    broad.includes("/infrastructure"),
    `"self-hosting" lost /infrastructure: ${broad}`,
  )
})

Deno.test("the booking page is listed in search as a place, under its own name", () => {
  const entry = buildSearchEntries().find((e) => e.href === "/book")
  assertEquals(entry?.label, CONTACT_LABEL)
})

Deno.test("search describes each core page with the page's own description", async () => {
  const site = await startSite()
  try {
    const { entries } = JSON.parse(await site.html("/search.json"))
    for (const page of corePages.filter((p) => p.search)) {
      const meta = (await site.html(page.path)).match(
        /<meta name="description" content="([^"]*)"/,
      )
      assert(meta, `${page.path} has no meta description`)
      const entry = (entries as { href: string; detail: string }[])
        .find((e) => e.href === page.path)
      assertEquals(
        entry?.detail,
        decodeEntities(meta[1]),
        `${page.path} description differs`,
      )
    }
  } finally {
    await site.stop()
  }
})

Deno.test("/search.json answers 304 to a browser that already has the index", async () => {
  const site = await startSite()
  try {
    const first = await site.get("/search.json")
    assertEquals(first.status, 200)
    const tag = first.headers.get("etag")
    assert(tag && tag.startsWith('W/"'), `not a weak ETag: ${tag}`)
    const body = await first.text()
    const ask = (ifNoneMatch: string) =>
      site.get("/search.json", { headers: { "if-none-match": ifNoneMatch } })

    for (const same of [tag, tag.slice(2), `"other", ${tag}`, "*"]) {
      const res = await ask(same)
      assertEquals(res.status, 304, same)
      assertEquals(await res.text(), "", same)
      assertEquals(res.headers.get("etag"), tag, same)
      assertEquals(
        res.headers.get("cache-control"),
        "public, max-age=300, stale-while-revalidate=60",
        same,
      )
    }

    const other = await ask('W/"other"')
    assertEquals(other.status, 200)
    assertEquals(await other.text(), body)
  } finally {
    await site.stop()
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
    const gz = await gzipSize(await jsonRes.text())
    assert(gz < BUDGET, `/search.json gzipped size ${gz} >= ${BUDGET}`)

    const searchHtml = await site.html("/search?q=saas")
    assert(searchHtml.includes(`<meta name="robots" content="noindex, follow"`))
    assert(searchHtml.includes("<h1"))
    assert(searchHtml.includes("/catalog/zero-to-production-saas-mvp"))

    const emptyHtml = await site.html("/search?q=zzzzznonexistent999")
    assert(emptyHtml.includes("Try instead"))
    assert(emptyHtml.includes("No results for"))

    for (const query of ["", "%20%20%20", "a".repeat(300)]) {
      assert(
        (await site.html(`/search?q=${query}`)).includes(`action="/search"`),
      )
    }
    const injected = await site.html(
      `/search?q=${encodeURIComponent(`"><img src=x onerror=alert(1)>`)}`,
    )
    assert(
      !injected.includes("<img src=x"),
      "query HTML reached the page unescaped",
    )

    const res404 = await site.get("/blog/smartlite-iot")
    assertEquals(res404.status, 404)
    const html404 = await res404.text()
    assert(html404.includes("Closest matches"))
    assert(html404.includes("data-search-trigger"))
    // Its search button searches for something the site has, not for the section name too.
    const words = html404.match(/data-search-query="([^"]*)"/)?.[1]
    assertEquals(words, "smartlite iot")
    assert(
      !(await site.html(`/search?q=${encodeURIComponent(words!)}`)).includes(
        "No results for",
      ),
    )
  } finally {
    await site.stop()
  }
})

Deno.test("what was typed on /search is kept out of analytics page addresses", async () => {
  const site = await startSite({
    env: {
      UMAMI_URL: "https://stats.example.com/script.js",
      UMAMI_ID: "test-site",
    },
  })
  try {
    const html = async (path: string) =>
      await (await site.get(path, { headers: { "user-agent": BROWSER_UA } }))
        .text()
    const search = await html("/search?q=private+words")
    assert(
      /<script[^>]*data-exclude-search="true"/.test(search),
      "query is sent with the view",
    )
    // The same page answers with a trailing slash.
    assert(
      (await html("/search/?q=private+words")).includes("data-exclude-search"),
      "query is sent with the view of /search/",
    )
    // Or the next page's view would carry the query as its referrer.
    assert(search.includes(`<meta name="referrer" content="strict-origin"`))
    // Elsewhere the query stays: campaign tags arrive in it.
    assert(!(await html("/blog")).includes("data-exclude-search"))
  } finally {
    await site.stop()
  }
})
