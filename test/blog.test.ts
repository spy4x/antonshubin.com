// Rendered-page guards for the Writing redesign (#274, with #191): the post
// header, contents list, archive, author box, "Read next", feed, redirects
// and structured data, read from the built site. See docs/testing.md
// "Rendered-page tests".
import { assert, assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import { type Site, startSite } from "./harness.ts"
import { count, jsonLd, visibleText } from "./html.ts"
import { blogArticles } from "../lib/data.ts"
import { coverWebp } from "../lib/blog-posts.ts"
import {
  NEWSLETTER_HEADING,
  postDate,
  TOC_MIN_MINUTES,
  TOPIC_INDEX_MIN,
  topicPosts,
  topics,
} from "../lib/blog.ts"
import { BOOK_LABEL } from "../lib/nav.ts"
import { EMAIL_ADDRESS } from "../lib/profiles.ts"
import { findTool } from "../lib/tools.ts"

const SITE = "https://antonshubin.com"

function siteTest(name: string, fn: (site: Site) => Promise<void>) {
  Deno.test(name, async () => {
    // Book only renders with a booking URL (#175); RFC 2606 host.
    const site = await startSite({
      env: { SCHEDULE_URL: "https://meet.example.com" },
    })
    try {
      await fn(site)
    } finally {
      await site.stop()
    }
  })
}

/** The element carrying `marker`, up to its first closing `tag`. */
function block(html: string, marker: string, tag: string): string {
  const start = html.indexOf(marker)
  if (start === -1) return ""
  const end = html.indexOf(`</${tag}>`, start)
  return html.slice(start, end === -1 ? undefined : end)
}

/** The `<section>` that starts at `marker`, including nested elements. */
function section(html: string, marker: string): string {
  const start = html.indexOf(marker)
  if (start === -1) return ""
  return html.slice(start, html.indexOf("</section>", start))
}

const current = blogArticles.filter((a) => !a.archived)
const archived = blogArticles.filter((a) => a.archived)

Deno.test("the fixture posts cover both current and archived posts", () => {
  assert(current.length > 3, "fewer than four current posts")
  assert(archived.length > 3, "fewer than four archived posts")
  assert(
    blogArticles.some((a) => a.readTime >= TOC_MIN_MINUTES) &&
      blogArticles.some((a) => a.readTime < TOC_MIN_MINUTES),
    "no post on one side of the contents threshold",
  )
})

siteTest(
  "every post opens with its topic, H1, byline, dates and read time",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      assertEquals(count(html, /<h1\b/), 1, article.slug)
      const byline = block(html, "data-byline", "p")
      assert(byline, `${article.slug} has no byline`)
      const text = visibleText(byline)
      assert(text.includes("Anton Shubin"), `${article.slug}: ${text}`)
      assert(
        byline.includes(`<time datetime="${article.publishedAt}">`),
        `${article.slug} does not print its published date`,
      )
      assert(text.includes(`${article.readTime} min read`), text)
      assertEquals(
        text.includes("Updated"),
        article.updatedAt !== undefined,
        `${article.slug}: "Updated" must show exactly when updatedAt is set`,
      )
      if (article.updatedAt) {
        assert(byline.includes(`<time datetime="${article.updatedAt}">`))
      }
      // The cover no longer sits above the H1 (UX 1): no image before it
      // but the byline's portrait and the nav's.
      const beforeH1 = html.slice(html.indexOf("<main"), html.indexOf("<h1"))
      assertEquals(
        count(beforeH1, /\/img\/blog\//),
        0,
        `${article.slug} shows a cover above its H1`,
      )
    }
  },
)

siteTest(
  "every heading id on a post is unique and every h2 and h3 has one",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const content = html.slice(html.indexOf('class="blog-content'))
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
      const dupes = ids.filter((id, i) => ids.indexOf(id) !== i)
      assertEquals(dupes, [], `${article.slug} repeats ids`)
      const bare = count(
        content.slice(0, content.indexOf("data-closing-band")),
        /<h[23]>/,
      )
      assertEquals(bare, 0, `${article.slug} has a heading without an id`)
    }
  },
)

siteTest(
  "a contents list shows on posts of eight minutes or more, and only there",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const long = article.readTime >= TOC_MIN_MINUTES
      assertEquals(html.includes("data-toc"), long, article.slug)
      assertEquals(
        html.includes('aria-label="On this page"'),
        long,
        `${article.slug}: the side column follows the same rule`,
      )
      if (long) {
        const toc = block(html, "data-toc", "details")
        const targets = [...toc.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])
        assert(targets.length > 1, `${article.slug}'s contents list is empty`)
        for (const id of targets) {
          assert(html.includes(`<h2 id="${id}">`), `${article.slug}: #${id}`)
        }
      }
    }
  },
)

siteTest(
  "archived posts carry a dated note, link their successor and never show up under Read next",
  async (site) => {
    const archivedHrefs = archived.map((a) => `href="/blog/${a.slug}"`)
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const note = block(html, "data-archive-note", "p")
      if (article.archived) {
        const year = article.publishedAt.slice(0, 4)
        assert(
          visibleText(note).includes(`Written in`) &&
            visibleText(note).includes(year) &&
            visibleText(note).includes("Kept as written."),
          `${article.slug}'s note: ${visibleText(note)}`,
        )
        if (article.supersededBy) {
          assert(
            note.includes(`href="/blog/${article.supersededBy}"`) &&
              note.includes("data-superseded-by"),
            `${article.slug}'s note does not link ${article.supersededBy}`,
          )
        }
      } else {
        assertEquals(note, "", `${article.slug} is current but has a note`)
      }
      const readNext = section(html, "data-read-next")
      for (const href of archivedHrefs) {
        assert(!readNext.includes(href), `${article.slug} suggests ${href}`)
      }
    }
  },
)

siteTest(
  "Read next lists newer posts of the same topic first",
  async (site) => {
    const html = await site.html("/blog/zond-sso-probe-bridge")
    const readNext = section(html, "data-read-next")
    const slugs = [...readNext.matchAll(/href="\/blog\/([^"]+)"/g)].map((m) =>
      m[1]
    )
    const expected = current
      .filter((a) =>
        a.topic === "self-hosting" && a.slug !== "zond-sso-probe-bridge"
      )
      .slice(0, 3)
      .map((a) => a.slug)
    assertEquals(slugs, expected)
  },
)

/** Button-styled controls in `html`: every `<button>` and every link drawn by `Button`. */
function buttons(html: string): string[] {
  return [...html.matchAll(/<(?:button|a)\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => tag.startsWith("<button") || tag.includes("rounded-lg!"))
}

/**
 * Everything a reader meets after a post's article: the band, "Read next" and
 * the side column. Throws when the band or the footer is missing, so a check
 * on the slice can never pass on an empty string (#646).
 */
function afterArticle(html: string): string {
  const start = html.indexOf("data-closing-band")
  const end = html.indexOf("<footer", start)
  if (start === -1 || end === -1) {
    throw new Error("no closing band followed by a footer on the post page")
  }
  return html.slice(start, end)
}

Deno.test("afterArticle fails on a page without the closing band", () => {
  assertThrows(() => afterArticle("<main><p>Post</p></main><footer>"))
  assert(afterArticle("<section data-closing-band>x</section><footer>"))
})

siteTest(
  "after the article every post has exactly one button, the newsletter form's, under the author and right under the heading that names the band",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const after = afterArticle(html)
      const box = section(html, "data-closing-band")
      assert(box, `${article.slug} has no closing band`)
      const author = block(box, "data-author-box", "div")
      assert(
        visibleText(author).includes("Anton Shubin"),
        `${article.slug}: the band's children slot holds no author`,
      )
      assert(visibleText(box).includes("I build greenfield SaaS"), box)
      assert(visibleText(box).includes(NEWSLETTER_HEADING), box)
      const found = buttons(after)
      assertEquals(found.length, 1, `${article.slug}: ${found.join("\n")}`)
      assert(found[0].includes('type="submit"'), found[0])
      assert(
        block(box, "data-newsletter-ask", "form").includes(found[0]),
        `${article.slug}: the button is not the newsletter form's`,
      )
      assert(
        box.indexOf("data-author-box") < box.indexOf(found[0]),
        `${article.slug}: the author must come before the ask`,
      )
      // #645: the heading names the ask, so it sits right above it, after
      // the author block, and still names the band. Its id is the target of
      // a post's "[subscribed](#newsletter)" link (#784).
      const heading =
        `<h2 id="newsletter" class="text-2xl text-parchment mb-4">${NEWSLETTER_HEADING}</h2>`
      const at = box.indexOf(heading)
      assert(at !== -1, `${article.slug}: no newsletter heading in the band`)
      assert(
        box.indexOf("data-author-box") < at,
        `${article.slug}: the author must come before the newsletter heading`,
      )
      assert(
        box.slice(at + heading.length).trimStart().startsWith(
          "<div data-newsletter-ask",
        ),
        `${article.slug}: something stands between the heading and the ask`,
      )
      assert(
        box.includes(`aria-label="${NEWSLETTER_HEADING}"`),
        `${article.slug}: the band is not named by the newsletter heading`,
      )
      // One set of links after the post, not five (Mkt 1, 8, 9).
      assert(
        !html.includes("data-post-nav"),
        `${article.slug} keeps Prev/Next`,
      )
      assert(
        !html.includes("twitter.com/intent"),
        `${article.slug} keeps Share`,
      )
    }
  },
)

/** A link to a priced page (/catalog or /book), relative or on the site's host. */
const PRICED_LINK =
  /href="(?:https:\/\/antonshubin\.com)?\/(?:catalog|book)[/?#"]/

Deno.test("a priced link counts after the article with or without the host, an unpriced one does not", () => {
  const after = `<a href="https://antonshubin.com/book">Talk</a>` +
    `<a href="/catalog/audit">Audit</a><a href="/book#brief">Book</a>` +
    `<a href="https://antonshubin.com/blog/x">Post</a><a href="/bookmarks">B</a>`
  assertEquals(count(after, PRICED_LINK), 3)
})

siteTest(
  "no post page ends in a sales pitch: no Book, no sales heading and no service link after the article, founder posts included",
  async (site) => {
    let founders = 0
    for (const article of blogArticles) {
      if (article.topic === "founders") founders++
      const after = afterArticle(await site.html(`/blog/${article.slug}`))
      assertEquals(count(after, /data-primary-book/), 0, article.slug)
      assertEquals(count(after, PRICED_LINK), 0, article.slug)
      assertEquals(
        count(after, /Need this for your product\?/),
        0,
        article.slug,
      )
      assertEquals(visibleText(after).includes(BOOK_LABEL), false, article.slug)
    }
    assert(founders > 0, "no founder post to check")
  },
)

/** The post's own body: from its first `.blog-content` box to the closing band. */
function articleBody(html: string): string {
  const start = html.indexOf('class="blog-content')
  const end = html.indexOf("data-closing-band")
  return start === -1 || end < start ? "" : html.slice(start, end)
}

/**
 * The post's text blocks in order: paragraphs, list items and quotes (#698).
 * An outer block swallows the ones nested in it, so a quote's paragraph or a
 * loose list item's paragraph counts once.
 */
function textBlocks(body: string): string[] {
  return [...body.matchAll(/<(p|li|blockquote)\b[^>]*>[\s\S]*?<\/\1>/g)]
    .map((m) => m[0])
}

/** Whether `html` links to a priced page, relative or on the site's host. */
function linksPricedPage(html: string): boolean {
  return count(html, PRICED_LINK) > 0
}

/** The last two text blocks of a post body that link to a priced page. */
function pitchesAtEnd(body: string): string[] {
  return textBlocks(body).slice(-2).filter(linksPricedPage)
}

Deno.test("a post ending on a list item that links /catalog is a pitch", () => {
  const body = `<p>Intro.</p><ul><li>One.</li>` +
    `<li>Hire me: <a href="/catalog/audit">audit</a>.</li></ul>`
  assertEquals(pitchesAtEnd(body).length, 1)
})

Deno.test("a post ending on a bare quote that links /book is a pitch", () => {
  const body = `<p>Intro.</p><p>More.</p>` +
    `<blockquote><a href="/book">Talk</a></blockquote>`
  assertEquals(pitchesAtEnd(body).length, 1)
})

Deno.test("a post ending on https://antonshubin.com/book is a pitch", () => {
  const body = `<p>Intro.</p><p>More.</p>` +
    `<p><a href="https://antonshubin.com/book">Talk</a></p>`
  assertEquals(pitchesAtEnd(body).length, 1)
})

Deno.test("a post ending on an unpriced link is no pitch", () => {
  const body = `<p><a href="/book">Talk</a></p><p>One.</p>` +
    `<p><a href="https://antonshubin.com/blog/x">Two</a> and /book.</p>`
  assertEquals(pitchesAtEnd(body), [])
})

siteTest(
  "no post's own last two text blocks (paragraph, list item, quote) link to a priced page (/catalog or /book)",
  async (site) => {
    const pitches: string[] = []
    for (const article of blogArticles) {
      const body = articleBody(await site.html(`/blog/${article.slug}`))
      assert(body, `${article.slug}: no article body found`)
      const blocks = textBlocks(body)
      assert(
        blocks.length >= 2,
        `${article.slug}: ${blocks.length} text blocks, expected two or more`,
      )
      for (const p of pitchesAtEnd(body)) {
        pitches.push(`${article.slug}: ${visibleText(p)}`)
      }
    }
    assertEquals(pitches, [])
  },
)

siteTest(
  "every post invites a reply by email under its ask, at the site's contact address",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const box = section(html, "data-closing-band")
      const line = block(box, "data-reply-line", "p")
      assert(line, `${article.slug} has no reply line`)
      assert(
        line.includes(`href="mailto:${EMAIL_ADDRESS}"`),
        `${article.slug}: ${line}`,
      )
      const text = visibleText(line)
      assert(text.includes(`Reply by email: ${EMAIL_ADDRESS}`), text)
      const ask = box.indexOf("<form")
      assert(
        ask > 0 && ask < box.indexOf("data-reply-line"),
        `${article.slug}: the reply line is not under the ask`,
      )
    }
  },
)

siteTest(
  "every post in the sitemap opens with its TL;DR heading and list before any other heading",
  async (site) => {
    const xml = await site.html("/sitemap.xml")
    const slugs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => new URL(m[1]).pathname)
      .filter((p) => p.startsWith("/blog/") && !p.startsWith("/blog/topic/"))
      .map((p) => p.slice("/blog/".length))
    assertEquals(
      [...slugs].sort(),
      blogArticles.map((a) => a.slug).sort(),
      "the sitemap and content/blog list different posts",
    )
    // Counts the posts whose Markdown was read for an update note, so the
    // check cannot pass on nothing; a post without a note is fine (#586).
    let read = 0
    let notes = 0
    let expectedNotes = 0
    for (const slug of slugs) {
      const article = blogArticles.find((a) => a.slug === slug)!
      const html = await site.html(`/blog/${slug}`)
      const afterTitle = html.slice(html.indexOf("</h1>"))
      const firstHeading = afterTitle.match(/<h[1-6]\b[^>]*>[^<]*/)?.[0] ?? ""
      assert(
        firstHeading.includes('id="tldr"') && firstHeading.endsWith("TL;DR"),
        `${slug}: the first heading after the H1 is ${firstHeading}`,
      )
      const box = section(html, "data-tldr")
      assertEquals(count(box, /<h2\b/), 1, `${slug}: TL;DR heading`)
      assertEquals(count(box, /<li\b/), article.tldr.length, slug)
      const text = visibleText(box)
      for (const line of article.tldr) {
        assert(text.includes(line), `${slug}: no "${line}" in ${text}`)
      }
      // A note at the top of the Markdown (an update) sits directly below
      // the TL;DR, with nothing in between.
      const markdown = await Deno.readTextFile(`content/blog/${slug}.md`)
      const body = markdown.replace(/^---[\s\S]*?---\s*/, "")
      read++
      // A second reading of the raw file, so a broken detection cannot
      // skip every note unseen.
      if (/^---\n[\s\S]*?\n---\s*>/.test(markdown)) expectedNotes++
      if (!body.startsWith(">")) continue
      notes++
      const afterBox = html.slice(
        html.indexOf("</section>", html.indexOf("data-tldr")),
      )
      assert(
        /^<\/section>\s*<div[^>]*class="blog-content[^"]*"[^>]*>\s*<blockquote\b/
          .test(afterBox),
        `${slug}: its update note does not follow the TL;DR`,
      )
    }
    assert(read > 0, "no post was read")
    assertEquals(read, blogArticles.length, "posts read for an update note")
    assertEquals(notes, expectedNotes, "posts whose update note was checked")
  },
)

siteTest(
  "a post with a video shows its TL;DR before the video",
  async (site) => {
    const withVideo = blogArticles.filter((a) => a.youtubeVideoId)
    assert(withVideo.length > 0, "no post has a video to check")
    for (const article of withVideo) {
      const html = await site.html(`/blog/${article.slug}`)
      const video = html.indexOf("youtube.com/embed/")
      assert(video > 0, `${article.slug}: no video`)
      const tldr = html.indexOf('id="tldr"')
      assert(tldr > 0, `${article.slug}: no TL;DR heading`)
      assert(
        tldr < video,
        `${article.slug}: the video comes before the TL;DR`,
      )
    }
  },
)

siteTest(
  "every post about a tool shows its live link and repository above the TL;DR, and no other post has the row",
  async (site) => {
    let lives = 0
    let repos = 0
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      if (!article.relatedTool) {
        assert(
          !html.includes("data-code-link"),
          `${article.slug} has a project row without a project`,
        )
        continue
      }
      const tool = findTool(article.relatedTool)!
      const row = block(html, "data-code-link", "p")
      assert(
        row && html.indexOf("data-code-link") < html.indexOf('id="tldr"'),
        `${article.slug}: no project row above the TL;DR`,
      )
      assert(row.includes(`href="/tools/${tool.slug}"`), row)
      if (tool.live) {
        lives++
        assert(
          row.includes(`href="${tool.live.href}"`),
          `${article.slug}: no live link in ${row}`,
        )
      }
      if (tool.repo) {
        repos++
        assert(
          row.includes(`href="https://github.com/${tool.repo}"`),
          `${article.slug}: no repository link in ${row}`,
        )
      }
    }
    assert(lives > 0 && repos > 0, "no post's tool has a live link or a repo")
  },
)

siteTest(
  "each post's BlogPosting uses its 1200x630 PNG and belongs to the Blog",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const posting = jsonLd(html).find((b) =>
        (b as { "@type"?: string })["@type"] === "BlogPosting"
      ) as Record<string, unknown> | undefined
      assert(posting, `${article.slug} has no BlogPosting`)
      assertEquals(posting.image, {
        "@type": "ImageObject",
        "url": `${SITE}/img/og/blog/${article.slug}.png`,
        "width": 1200,
        "height": 630,
      })
      assertEquals(posting.isPartOf, {
        "@type": "Blog",
        "@id": `${SITE}/blog#blog`,
        "name": "Writing",
        "url": `${SITE}/blog`,
      })
      assertEquals(
        posting.dateModified,
        article.updatedAt ?? article.publishedAt,
      )
    }
  },
)

siteTest(
  "/blog lists every current post newest-first by month and the old ones under Archive",
  async (site) => {
    const html = await site.html("/blog")
    assertEquals(
      visibleText(html.match(/<h1[^>]*>[\s\S]*?<\/h1>/)![0]),
      "Writing",
    )
    const archiveAt = html.indexOf('<h2 id="archive"')
    assert(archiveAt > 0, "no Archive heading")
    let prev = 0
    for (const article of current) {
      const at = html.indexOf(`href="/blog/${article.slug}"`)
      assert(at > 0 && at < archiveAt, `${article.slug} is not above Archive`)
      assert(at > prev, `${article.slug} is out of newest-first order`)
      prev = at
      const monthId = `month-${article.publishedAt.slice(0, 7)}`
      const monthAt = html.lastIndexOf("<h2 id=", at)
      assert(
        html.startsWith(`<h2 id="${monthId}"`, monthAt),
        `${article.slug} is not under its month ${monthId}`,
      )
    }
    for (const article of archived) {
      const at = html.indexOf(`href="/blog/${article.slug}"`)
      assert(at > archiveAt, `${article.slug} is not under Archive`)
    }
    // Real topic filter links, no ?tab= URLs, and exactly one newsletter form.
    assert(html.includes('href="/blog/topic/founders"'), "no topic filter link")
    assert(!html.includes("?tab="), "a ?tab= link is left on /blog")
    assertEquals(count(html, /<form\b/), 1, "/blog has no newsletter form")
    assert(html.includes("Videos on YouTube"), "/blog has no YouTube link")

    const blog = jsonLd(html).find((b) =>
      (b as { "@type"?: string })["@type"] === "Blog"
    ) as { "@id": string; blogPost: { "@id": string }[] } | undefined
    assert(blog, "no Blog JSON-LD")
    assertEquals(blog["@id"], `${SITE}/blog#blog`)
    assertEquals(
      blog.blogPost.map((p) => p["@id"]).sort(),
      blogArticles.map((a) => `${SITE}/blog/${a.slug}#article`).sort(),
    )
  },
)

siteTest(
  "/blog/topic/<id> filters posts, sets robots by TOPIC_INDEX_MIN, and 404s unknown ids",
  async (site) => {
    const foundersHtml = await site.html("/blog/topic/founders")
    assertEquals(
      visibleText(foundersHtml.match(/<h1[^>]*>[\s\S]*?<\/h1>/)![0]),
      "For founders",
    )
    assert(
      !foundersHtml.includes("noindex"),
      "founders (>= 5 current posts) must be indexed",
    )
    assertEquals(count(foundersHtml, /<form\b/), 1)
    assert(foundersHtml.includes('aria-current="page"'))
    const collection = jsonLd(foundersHtml).find((b) =>
      (b as { "@type"?: string })["@type"] === "CollectionPage"
    ) as {
      "@id": string
      mainEntity: { "@type": string; numberOfItems: number }
    } | undefined
    assert(collection, "no CollectionPage JSON-LD")
    const foundersCount = current.filter((a) => a.topic === "founders").length
    assertEquals(collection.mainEntity.numberOfItems, foundersCount)
    const nodes = jsonLd(foundersHtml).flatMap((b) => {
      const obj = b as { "@graph"?: unknown[] }
      return Array.isArray(obj["@graph"]) ? obj["@graph"] : [b]
    })
    const crumb = nodes.find((b) =>
      (b as { "@type"?: string })["@type"] === "BreadcrumbList"
    ) as { itemListElement: { name: string; item?: string }[] } | undefined
    assert(crumb, "no BreadcrumbList JSON-LD")
    assertEquals(
      crumb.itemListElement.map((i) => i.name),
      ["Home", "Writing", "For founders"],
    )

    const devHtml = await site.html("/blog/topic/developers")
    assertEquals(
      visibleText(devHtml.match(/<h1[^>]*>[\s\S]*?<\/h1>/)![0]),
      "Developer craft",
    )
    assert(
      !devHtml.includes("noindex"),
      "developers (>= 5 current posts) must be indexed",
    )
    for (const { id } of topics) {
      if (topicPosts(id).length >= TOPIC_INDEX_MIN) continue
      const html = await site.html(`/blog/topic/${id}`)
      assert(
        html.includes('content="noindex, follow"'),
        `${id} (< 5 current posts) must be noindex, follow`,
      )
    }

    const scarsHtml = await site.html("/blog/topic/scars")
    assertEquals(
      visibleText(scarsHtml.match(/<h1[^>]*>[\s\S]*?<\/h1>/)![0]),
      "Scars: my mistakes and what I changed",
    )

    const missing = await site.get("/blog/topic/no-such-topic")
    await missing.body?.cancel()
    assertEquals(missing.status, 404)
    assertEquals(missing.headers.get("cache-control"), "no-store")
  },
)

siteTest(
  "every post links its topic page and long posts link #newsletter in the aside without a form",
  async (site) => {
    const longPost = current.find((a) => a.readTime >= 8)!
    const html = await site.html(`/blog/${longPost.slug}`)
    assert(
      html.includes(`href="/blog/topic/${longPost.topic}"`),
      `${longPost.slug} does not link its topic page`,
    )
    const aside = html.match(/<aside class="post-aside"[\s\S]*?<\/aside>/)?.[0]
    assert(aside, `${longPost.slug} has no post-aside`)
    assert(aside.includes('href="#newsletter"'), "aside lacks #newsletter link")
    assert(!aside.includes("<form"), "aside must not contain a form")
  },
)

siteTest(
  "an old /blog?tab= URL answers one 301 to the topic page or /blog and keeps other parameters",
  async (site) => {
    const cases: [string, string][] = [
      ["/blog?tab=founders", "/blog/topic/founders"],
      ["/blog?tab=ai-mcp&utm_source=x", "/blog/topic/ai-mcp?utm_source=x"],
      ["/blog?tab=startups", "/blog"],
      ["/blog?tab=dev-tips&utm_source=x", "/blog?utm_source=x"],
    ]
    for (const [from, to] of cases) {
      const res = await site.get(from)
      await res.body?.cancel()
      assertEquals(res.status, 301, from)
      assertEquals(res.headers.get("location"), to, from)
    }
    const plain = await site.get("/blog?utm_source=x")
    await plain.body?.cancel()
    assertEquals(
      plain.status,
      200,
      "a /blog URL without tab must not redirect",
    )
  },
)

siteTest(
  "the feed lists current posts only and says when it was last built",
  async (site) => {
    const xml = await site.html("/rss.xml")
    assert(xml.includes("<title>Anton Shubin — Writing</title>"), "feed title")
    for (const article of current) {
      assert(xml.includes(`/blog/${article.slug}</link>`), article.slug)
    }
    for (const article of archived) {
      assert(!xml.includes(`/blog/${article.slug}</link>`), article.slug)
    }
    assertEquals(count(xml, /<lastBuildDate>[^<]+<\/lastBuildDate>/), 1)
  },
)

siteTest(
  "the sitemap dates /blog by its newest post and ranks archived posts lower",
  async (site) => {
    const xml = await site.html("/sitemap.xml")
    const entry = (path: string) =>
      xml.match(
        new RegExp(`<url>\\s*<loc>${SITE}${path}</loc>[\\s\\S]*?</url>`),
      )?.[0] ?? ""
    const newest = current
      .map((a) => a.updatedAt ?? a.publishedAt)
      .sort()
      .at(-1)!
    assert(
      entry("/blog").includes(`<lastmod>${newest}</lastmod>`),
      entry("/blog"),
    )
    for (const article of archived) {
      assert(
        entry(`/blog/${article.slug}`).includes("<priority>0.3</priority>"),
        article.slug,
      )
    }
    for (const article of current) {
      assert(
        entry(`/blog/${article.slug}`).includes("<priority>0.7</priority>"),
        article.slug,
      )
    }
  },
)

/** Every `<img>` tag in `html`. */
function imgTags(html: string): string[] {
  return [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0])
}

/**
 * An attribute's decoded value in one tag, without the `?v=` or `?__frsh_c=`
 * cache-busting query; "" for a bare attribute (Preact prints `alt=""` as
 * `alt`); undefined without it.
 */
function attr(tag: string, name: string): string | undefined {
  const value = tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]
  if (value === undefined) {
    return new RegExp(`\\s${name}(?=[\\s/>])`).test(tag) ? "" : undefined
  }
  return visibleText(value.replace(/\?(__frsh_c|v)=[^\s"]*/g, ""))
}

/** `html` without `?v=` and `?__frsh_c=` cache-busting queries. */
function unbusted(html: string): string {
  return html.replace(/\?(__frsh_c|v)=[^\s"]*/g, "")
}

/** Every `<li>` row inside a `PostList` (`data-e2e="post-list"`). */
function postRows(html: string): string[] {
  const rows: string[] = []
  for (
    const match of html.matchAll(
      /<ul[^>]*data-e2e="post-list"[^>]*>([\s\S]*?)<\/ul>/g,
    )
  ) {
    for (const li of match[1].matchAll(/<li\b[\s\S]*?<\/li>/g)) {
      rows.push(li[0])
    }
  }
  return rows
}

siteTest(
  "every current /blog row carries its decorative cover with its 480, 720 and 1000px copies, lazy except the first, and archive rows are text-only",
  async (site) => {
    const html = await site.html("/blog")
    const rows = postRows(html)
    assertEquals(rows.length, blogArticles.length, "one row per post")
    const first = rows[0]
    for (const article of current) {
      const row = rows.find((r) => r.includes(`href="/blog/${article.slug}"`))
      assert(row, `${article.slug} has no row`)
      const imgs = imgTags(row)
      assertEquals(imgs.length, 1, `${article.slug}: one cover per row`)
      const base = article.coverImage.replace(/\.png$/, "")
      assertEquals(
        unbusted(attr(imgs[0], "src") ?? ""),
        `${base}.webp`,
        article.slug,
      )
      assertEquals(attr(imgs[0], "alt"), "", article.slug)
      assertEquals(
        attr(imgs[0], "loading"),
        row === first ? "eager" : "lazy",
        article.slug,
      )
      assert(
        unbusted(row).includes(
          `srcset="${base}-480.webp 480w, ${base}-720.webp 720w, ${base}.webp 1000w" sizes="(min-width: 1024px) and (max-width: 1101px) calc(100vw - 33rem), (min-width: 608px) 224px, calc(100vw - 2rem)"`,
        ),
        `${article.slug}: the row's srcset must offer the 480, 720 and 1000px WebP copies, sized to the drawn width`,
      )
      assertEquals(
        count(row, /<a\b/g),
        1,
        `${article.slug}: the cover must not be a second link`,
      )
    }
    for (const article of archived) {
      const row = rows.find((r) => r.includes(`href="/blog/${article.slug}"`))
      assert(row, `${article.slug} has no row`)
      assertEquals(
        imgTags(row).length,
        0,
        `${article.slug}: archive row is text-only`,
      )
      assertEquals(count(row, /<a\b/g), 1, `${article.slug}: one link per row`)
    }
    const main = html.slice(html.indexOf("<main"))
    assertEquals(
      count(main, /fetchpriority="high"/g),
      1,
      "/blog priority images",
    )
    assertEquals(count(main, /loading="eager"/g), 1, "/blog eager images")
    assert(
      first.includes('fetchpriority="high"'),
      "the first row's cover leads",
    )
  },
)

siteTest(
  "each post's one eager, high-priority image is its whole cover, under the header, with its alt and size, opening in the lightbox",
  async (site) => {
    for (const article of blogArticles) {
      const html = await site.html(`/blog/${article.slug}`)
      const priority = imgTags(html).filter((t) => t.includes("fetchpriority"))
      assertEquals(priority.length, 1, `${article.slug}: priority images`)
      const [cover] = priority
      const { whole, wholeSmall } = coverWebp(article.coverImage)
      assertEquals(attr(cover, "fetchpriority"), "high", article.slug)
      assertEquals(unbusted(attr(cover, "src") ?? ""), whole, article.slug)
      assertEquals(attr(cover, "alt"), article.coverAlt, article.slug)
      assertEquals(
        [attr(cover, "width"), attr(cover, "height")],
        [`${article.coverSize.width}`, `${article.coverSize.height}`],
        `${article.slug}: size`,
      )
      assertEquals(count(html, /loading="eager"/g), 1, `${article.slug} eager`)
      const at = html.indexOf(cover)
      assert(
        html.indexOf("</header>", html.indexOf("<h1")) < at &&
          at < html.indexOf("data-tldr"),
        `${article.slug}: the cover must sit between the header and the TL;DR`,
      )
      assert(
        unbusted(cover).includes(
          article.coverSize.width > 480
            ? `srcset="${wholeSmall} 480w, ${whole} ${article.coverSize.width}w"`
            : `srcset="${whole} ${article.coverSize.width}w"`,
        ),
        `${article.slug}: webp`,
      )
      const figure = html.slice(html.lastIndexOf("<figure", at), at)
      assert(
        figure.includes("data-post-cover") && figure.includes("data-lightbox"),
        `${article.slug}: the cover must be a lightbox button`,
      )
    }
  },
)

siteTest(
  "a /blog row says With video in its meta line only when its post has a video",
  async (site) => {
    const html = await site.html("/blog")
    const rows = postRows(html)
    let videos = 0
    for (const article of blogArticles) {
      const row = rows.find((r) => r.includes(`href="/blog/${article.slug}"`))
      assert(row, `${article.slug} has no row`)
      const meta = visibleText(block(row, "<p", "p"))
      assert(meta.includes("min read"), `${article.slug}: no meta line`)
      if (article.youtubeVideoId) videos++
      assertEquals(
        meta.includes("With video"),
        Boolean(article.youtubeVideoId),
        `${article.slug}: meta line "${meta}"`,
      )
    }
    assert(videos > 0, "no post has a video to check")
    assert(videos < blogArticles.length, "no post without a video to check")
  },
)

siteTest(
  "a /blog row shows its update date only when its post was updated (#587)",
  async (site) => {
    const html = await site.html("/blog")
    const rows = postRows(html)
    let updated = 0
    for (const article of blogArticles) {
      const row = rows.find((r) => r.includes(`href="/blog/${article.slug}"`))
      assert(row, `${article.slug} has no row`)
      const metaHtml = block(row, "<p", "p")
      const meta = visibleText(metaHtml)
      assertEquals(
        meta.includes("Updated"),
        Boolean(article.updatedAt),
        `${article.slug}: meta line "${meta}"`,
      )
      if (!article.updatedAt) continue
      updated++
      assert(
        meta.startsWith(
          `${
            postDate(article.publishedAt)
          } · ${article.readTime} min read · Updated ${
            postDate(article.updatedAt)
          }`,
        ),
        `${article.slug}: meta line "${meta}"`,
      )
    }
    assert(updated > 0, "no updated post to check")
    assert(updated < blogArticles.length, "no post without an update to check")
  },
)
