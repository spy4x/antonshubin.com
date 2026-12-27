import { assert, assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  archiveNoteText,
  groupByMonth,
  indexedTopics,
  latestPostDate,
  llmsBlogSections,
  postDate,
  postTitleTag,
  readNext,
  relatedService,
  relatedToolLink,
  supersedingPost,
  TOPIC_INDEX_MIN,
  topicPosts,
} from "./blog.ts"
import type { BlogArticle } from "./blog-posts.ts"
import { blogArticles } from "./data.ts"
import { findTool, toolsForPost } from "./tools.ts"

function post(slug: string, extra: Partial<BlogArticle> = {}): BlogArticle {
  return {
    slug,
    title: `Post ${slug}`,
    description: "About it",
    tldr: ["One point.", "Another point."],
    readTime: 5,
    publishedAt: "2026-01-01",
    topic: "self-hosting",
    coverImage: `/img/blog/${slug}/cover.png`,
    coverAlt: "A cover",
    coverSize: { width: 1000, height: 420 },
    ...extra,
  }
}

Deno.test("every post's relatedTool and catalogSlug resolve", () => {
  for (const article of blogArticles) {
    relatedToolLink(article)
    relatedService(article)
  }
})

Deno.test("an unknown relatedTool or catalogSlug throws", () => {
  assertThrows(
    () => relatedToolLink(post("x", { relatedTool: "no-such-tool" })),
    Error,
    'relatedTool "no-such-tool"',
  )
  assertThrows(
    () => relatedService(post("x", { catalogSlug: "no-such-item" })),
    Error,
    'no catalog item "no-such-item"',
  )
})

Deno.test("a relatedTool links its /tools page in one hop, its live instance and its repository, from lib/tools.ts", () => {
  assertEquals(relatedToolLink(post("x", { relatedTool: "mig" })), {
    slug: "mig",
    name: "mig",
    href: "/tools/mig",
    repoUrl: "https://github.com/spy4x/mig",
    live: findTool("mig")!.live,
  })
  assert(findTool("mig")!.live, "mig lost its live link; pick another tool")
  const libs = relatedToolLink(post("x", { relatedTool: "ts-libs" }))
  assertEquals(libs?.href, "/tools/ts-libs")
  assertEquals(libs?.live, undefined, "ts-libs has no live instance")
})

Deno.test("read next is the same topic, current posts only, newest first", () => {
  const list = [
    post("old", { publishedAt: "2026-01-01" }),
    post("self", { publishedAt: "2026-02-01" }),
    post("new", { publishedAt: "2026-03-01" }),
    post("archived", { publishedAt: "2026-04-01", archived: true }),
    post("other-topic", { publishedAt: "2026-05-01", topic: "ai-mcp" }),
    post("newest", { publishedAt: "2026-06-01" }),
  ]
  assertEquals(readNext(list[1], 3, list).map((a) => a.slug), [
    "newest",
    "new",
    "old",
  ])
  assertEquals(readNext(list[1], 2, list).map((a) => a.slug), [
    "newest",
    "new",
  ])
})

Deno.test("no post suggests an archived post under Read next", () => {
  for (const article of blogArticles) {
    for (const next of readNext(article)) {
      assertEquals(
        next.archived ?? false,
        false,
        `${article.slug} -> ${next.slug}`,
      )
    }
  }
})

Deno.test("an archived post's note names the month and year it was written", () => {
  assertEquals(
    archiveNoteText(post("x", { publishedAt: "2022-04-27", archived: true })),
    "Written in April 2022. Kept as written.",
  )
  assertEquals(
    archiveNoteText(
      post("x", {
        publishedAt: "2023-02-12",
        archived: true,
        archiveNote: "I now use Woodpecker.",
      }),
    ),
    "Written in February 2023. Kept as written. I now use Woodpecker.",
  )
})

Deno.test("an archived post links the current post that replaces it, and a typo throws", () => {
  const current = post("new-post")
  const old = post("old-post", { archived: true, supersededBy: "new-post" })
  assertEquals(supersedingPost(old, [current, old]), current)
  assertEquals(supersedingPost(current, [current, old]), undefined)
  const typo = post("old-post", { archived: true, supersededBy: "nope" })
  assertThrows(() => supersedingPost(typo, [current]), Error, '"nope"')
  const toArchived = post("older", { archived: true, supersededBy: "old-post" })
  assertThrows(() => supersedingPost(toArchived, [old]), Error, '"old-post"')
})

Deno.test("a title tag drops the name suffix past 55 characters, or uses seoTitle", () => {
  assertEquals(
    postTitleTag(post("x", { title: "Short title" })),
    "Short title — Anton Shubin",
  )
  const long = "A title that is long enough to be cut off by a search result"
  assertEquals(postTitleTag(post("x", { title: long })), long)
  assertEquals(
    postTitleTag(post("x", { title: long, seoTitle: "Short" })),
    "Short",
  )
})

Deno.test("the latest post date skips archived posts and counts updates", () => {
  assertEquals(
    latestPostDate([
      post("a", { publishedAt: "2026-01-01", updatedAt: "2026-05-01" }),
      post("b", { publishedAt: "2026-03-01" }),
      post("c", { publishedAt: "2026-09-01", archived: true }),
    ]),
    "2026-05-01",
  )
})

Deno.test("a post's relatedTool is the tool whose posts list names it, and only that one", () => {
  // lib/tools.ts lists each tool's posts (#273) and a post's front matter
  // names its tool: the two must never disagree.
  for (const article of blogArticles) {
    assertEquals(
      article.relatedTool,
      toolsForPost(article.slug)[0]?.slug,
      article.slug,
    )
    assertEquals(toolsForPost(article.slug).length <= 1, true, article.slug)
  }
})

Deno.test("a post date reads as day, month name and year", () => {
  assertEquals(postDate("2026-06-15"), "15 June 2026")
  assertEquals(postDate("2026-01-01"), "1 January 2026")
})

Deno.test("a post date does not move to the previous day west of UTC", async () => {
  const blog = import.meta.resolve("./blog.ts")
  const { stdout, stderr, success } = await new Deno.Command("deno", {
    args: [
      "eval",
      `import { postDate } from "${blog}"; console.log(postDate("2026-01-01"))`,
    ],
    env: { TZ: "America/Los_Angeles" },
  }).output()
  assert(success, new TextDecoder().decode(stderr))
  assertEquals(new TextDecoder().decode(stdout).trim(), "1 January 2026")
})

Deno.test("the full llms list carries every post's TL;DR, the short list none", () => {
  const full = llmsBlogSections("https://example.com", true)
  const short = llmsBlogSections("https://example.com", false)
  assertEquals(short.includes("TL;DR"), false)
  for (const article of blogArticles) {
    const at = full.indexOf(`(https://example.com/blog/${article.slug})`)
    assert(at !== -1, `${article.slug} is not in the list`)
    // The entry runs to the next post's line, or to the end of the list.
    const next = full.indexOf("\n- [", at)
    const entry = full.slice(at, next === -1 ? undefined : next)
    for (const line of article.tldr) {
      assert(entry.includes(`  - ${line}`), `${article.slug}: no "${line}"`)
    }
  }
})

Deno.test("groupByMonth groups consecutive same-month posts preserving input order", () => {
  const groups = groupByMonth([
    post("a", { publishedAt: "2026-11-20" }),
    post("b", { publishedAt: "2026-11-05" }),
    post("c", { publishedAt: "2026-10-12" }),
  ])
  assertEquals(
    groups.map((g) => [g.key, g.label, g.posts.map((p) => p.slug)]),
    [
      ["2026-11", "November 2026", ["a", "b"]],
      ["2026-10", "October 2026", ["c"]],
    ],
  )
})

Deno.test("indexedTopics keeps only topics with at least TOPIC_INDEX_MIN current posts", () => {
  const indexed = indexedTopics()
  for (const t of indexed) {
    assert(topicPosts(t.id).length >= TOPIC_INDEX_MIN, t.id)
  }
  const developers = topicPosts("developers")
  assertEquals(indexedTopics(developers.slice(0, 4)), [])
  assertEquals(indexedTopics(developers.slice(0, 5)).map((t) => t.id), [
    "developers",
  ])
})
