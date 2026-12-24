import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { BASE_URL } from "./config.ts"
import { blogArticles } from "./data.ts"
import { indexedTopics } from "./blog.ts"
import { sitemapXml } from "./sitemap.ts"

/** The `<url>` block of one path. */
function entry(xml: string, path: string): string {
  const block = xml.match(
    new RegExp(`<url>\\s*<loc>${BASE_URL}${path}</loc>[\\s\\S]*?</url>`),
  )?.[0]
  assert(block, `${path} is not in the sitemap`)
  return block
}

Deno.test("the sitemap dates a page from the deploy's file when it has one", () => {
  const xml = sitemapXml({
    "/catalog": "2026-11-02",
    "/tools/mig": "2026-10-21",
  })
  assert(entry(xml, "/catalog").includes("<lastmod>2026-11-02</lastmod>"))
  assert(entry(xml, "/tools/mig").includes("<lastmod>2026-10-21</lastmod>"))
  assert(!entry(xml, "/about").includes("<lastmod>"), "/about has no date")
})

Deno.test("without the file only the posts and /blog carry a lastmod", () => {
  const xml = sitemapXml()
  assert(!entry(xml, "/catalog").includes("<lastmod>"))
  const post = blogArticles[0]
  assert(
    entry(xml, `/blog/${post.slug}`).includes(
      `<lastmod>${post.updatedAt ?? post.publishedAt}</lastmod>`,
    ),
  )
  assertEquals(
    [...xml.matchAll(/<lastmod>/g)].length,
    blogArticles.length + indexedTopics().length + 1,
  )
})
