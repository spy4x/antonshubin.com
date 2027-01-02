import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App, asset, registerIslands } from "@spy4x/preact-server"
import type { PublicBlogComment, PublicBlogPost, PublicBlogPostSummary } from "@domain/blog"
import Layout from "./routes/_layout.tsx"
import AppWrapper from "./routes/_app.tsx"
import Home from "./routes/index.tsx"
import { handler as blogIndex } from "./routes/[[lang]]/blog/index.tsx"
import { handler as blogPost, POST_NOT_FOUND } from "./routes/[[lang]]/blog/[slug].tsx"
import { handler as rss } from "./routes/rss.xml.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import { handler as llms } from "./routes/llms.txt.ts"
import { blogLinkMiddleware } from "./blog.ts"
import { renderBlogBody } from "@server/blog/render.ts"
import { languageMiddleware, pageMiddleware } from "./middleware.ts"
import { SITE_NAME } from "./brand.ts"
import type { State } from "./utils.ts"
import LinkChipsScroll from "./islands/link-chips-scroll.tsx"
import CodeCopy from "./islands/code-copy.tsx"

// The build registers every island; a test registers the one it looks for.
registerIslands({
  "./islands/link-chips-scroll.tsx": { default: LinkChipsScroll },
  "./islands/code-copy.tsx": { default: CodeCopy },
})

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

const NEWER: PublicBlogPostSummary = {
  slug: `cron-jobs`,
  language: `en`,
  title: `Cron jobs without a cron`,
  description: `How the worker runs repeating jobs.`,
  topic: `Engineering`,
  publishedAt: `2026-10-20T09:00:00.000Z`,
  updatedAt: `2026-10-22T09:00:00.000Z`,
  readingMinutes: 4,
  coverUrl: null,
  coverFile: null,
}
const OLDER: PublicBlogPostSummary = {
  slug: `hello-world`,
  language: `en`,
  title: `Hello, world`,
  description: `Why we built this.`,
  topic: `Product`,
  publishedAt: `2026-10-02T09:00:00.000Z`,
  updatedAt: null,
  readingMinutes: 6,
  coverUrl: null,
  coverFile: null,
}

const FULL_HTML = `<p>The worker <strong>wakes</strong> every second.</p>`

/** The newer post as the API answers it in full, with a cover and an update. */
const FULL: PublicBlogPost = {
  ...NEWER,
  seoTitle: `Cron jobs in Seed`,
  tldr: [`One table holds every job.`, `A failed job is tried again.`],
  coverUrl: `https://images.example.com/cron.png`,
  coverAlt: `A clock over a server rack`,
  relatedFeature: null,
  segments: [{ kind: `html`, html: FULL_HTML }],
  headings: [{ id: `why`, text: `Why`, depth: 2 }],
  authorName: `Ada Lovelace`,
  authorUrl: null,
  translations: [],
}

/** A German post of its own. */
const GERMAN: PublicBlogPostSummary = {
  slug: `hallo-welt`,
  language: `de`,
  title: `Hallo, Welt`,
  description: `Warum wir das gebaut haben.`,
  topic: `Produkt`,
  publishedAt: `2026-10-03T09:00:00.000Z`,
  updatedAt: null,
  readingMinutes: 2,
  coverUrl: null,
  coverFile: null,
}

/** {@link GERMAN} as the API answers it in full. */
const GERMAN_FULL: PublicBlogPost = {
  ...GERMAN,
  seoTitle: null,
  tldr: [],
  coverUrl: null,
  coverAlt: null,
  relatedFeature: null,
  segments: [{ kind: `html`, html: `<p>Hallo.</p>` }],
  headings: [],
  authorName: null,
  authorUrl: null,
  translations: [],
}

/** A long post with two sections: long enough for "On this page". */
const LONG: PublicBlogPost = {
  ...FULL,
  updatedAt: null,
  coverUrl: null,
  coverAlt: null,
  relatedFeature: null,
  authorName: null,
  readingMinutes: 9,
  headings: [
    { id: `first`, text: `First part`, depth: 2 },
    { id: `detail`, text: `A detail`, depth: 3 },
    { id: `second`, text: `Second part`, depth: 2 },
  ],
  segments: [{
    kind: `html`,
    html:
      `<h2 id="first">First part</h2><h3 id="detail">A detail</h3><h2 id="second">Second part</h2>`,
  }],
}

/** What the fake API answers, by path with its query; anything else is a 404. */
type Answers = Record<string, () => Response>

/** A fake API that answers `answers` and records every path it was asked. */
function fakeApi(answers: Answers) {
  const asked: string[] = []
  const fetch = ((input: string | URL | Request) => {
    const url = new URL(new Request(input).url)
    const path = `${url.pathname}${url.search}`
    asked.push(path)
    const answer = answers[path]
    return Promise.resolve(
      answer ? answer() : Response.json({ error: `Not found` }, { status: 404 }),
    )
  }) as typeof globalThis.fetch
  return { asked, fetch }
}

const listing = (posts: PublicBlogPostSummary[]): Answers => ({
  "/api/blog/posts": () => Response.json({ posts }),
})

/** The website's blog routes behind its middleware, the home page beside them for the header. */
async function blogSite(
  answers: Answers,
  { newsletter = true, demoOrigin }: { newsletter?: boolean; demoOrigin?: string } = {},
) {
  const api = fakeApi(answers)
  const handler = new App<State>()
    .use(pageMiddleware({ ...config, demoOrigin }, api.fetch, () => newsletter))
    .use(await blogLinkMiddleware(config, api.fetch))
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/", { component: view(Home) })
    .get("{/:lang}?/blog", languageMiddleware, blogIndex.GET!)
    .get("{/:lang}?/blog/:slug", languageMiddleware, blogPost.GET!)
    .get("/rss.xml", rss.GET!)
    .get("/sitemap.xml", sitemap.GET!)
    .get("/llms.txt", llms.GET!)
    .handler()
  const get = async (path: string, headers?: HeadersInit) => {
    const response = await handler(new Request(`${site}${path}`, { headers }), info)
    return {
      status: response.status,
      type: response.headers.get("content-type"),
      location: response.headers.get("location"),
      body: await response.text(),
    }
  }
  return { get, asked: api.asked }
}

/** Runs `run` with `console.error` silenced: an API failure is logged by design. */
async function quietly<T>(run: () => Promise<T>): Promise<T> {
  const original = console.error
  console.error = () => {}
  try {
    return await run()
  } finally {
    console.error = original
  }
}

function metaContent(html: string, key: string): string | undefined {
  return html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1]
}

function canonical(html: string): string | undefined {
  return html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]
}

function jsonLdGraph(html: string): Record<string, unknown>[] {
  const scripts = [
    ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ]
  return scripts.flatMap((match) => JSON.parse(match[1])["@graph"])
}

/** The opening tag of the `<a>` whose text is `text`, or `undefined`. */
function linkNamed(html: string, text: string): string | undefined {
  return [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)]
    .find((match) => textOf(match[1]).trim() === text)?.[0].match(/<a\b[^>]*>/)?.[0]
}

function textOf(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
}

/** The site header without its language menu, whose links open this page in other languages. */
const header = (html: string) =>
  (html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? ``).replace(/<a [^>]*hreflang=[^>]*>/g, ``)
const footer = (html: string) => html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? ``

describe("the blog index", () => {
  it("lists only the posts written in English, and names no other language (#527, #974)", async () => {
    const { get } = await blogSite(listing([NEWER, GERMAN]))
    const english = (await get("/blog")).body

    expect((await get("/de/blog")).status).toBe(404)
    expect(english).toContain(`href="/blog/cron-jobs"`)
    expect(english).not.toContain(`hallo-welt`)
    expect(english).not.toContain(`hreflang=`)
    expect(jsonLdGraph(english).find((node) => node["@type"] === `Blog`)?.inLanguage).toBe(`en`)
  })

  it("marks each listed post's title and description with the post's language (#215)", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const body = (await get("/blog")).body

    expect(body).toMatch(/<a href="\/blog\/cron-jobs"[^>]* lang="en" dir="auto">\s*Cron jobs/)
    expect(body).toMatch(/ lang="en" dir="auto">How the worker runs repeating jobs\.</)
  })

  it("lists the live posts newest first with their date, reading time and link", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER]))
    const { status, body } = await get("/blog")

    expect(status).toBe(200)
    const text = textOf(body)
    expect(text).toContain(`20 Oct 2026 · 4 min read`)
    expect(text.indexOf(NEWER.title)).toBeLessThan(text.indexOf(OLDER.title))
    expect(body).toContain(`href="/blog/cron-jobs"`)
    expect(body).toContain(`href="/rss.xml"`)
    expect(canonical(body)).toBe(`${site}/blog`)
    expect(metaContent(body, "robots")).toBe("index, follow")
    expect(jsonLdGraph(body).map((node) => node["@type"])).toEqual([`Blog`, `BreadcrumbList`])
  })

  it("draws each listed post's cover, the first one eager, and none for a post without one (#733)", async () => {
    const covered = { ...NEWER, coverUrl: null, coverFile: `cron-jobs.webp` }
    const later = { ...OLDER, coverUrl: null, coverFile: `hello-world.webp` }
    const plain = { ...OLDER, slug: `plain`, title: `Plain`, coverUrl: null, coverFile: null }
    const { body } = await (await blogSite(listing([covered, later, plain]))).get("/blog")

    const images = (body.match(/<ul [^>]*data-e2e="post-list"[\s\S]*?<\/ul>/)?.[0] ?? ``)
      .replace(/\?__v=\w+/g, ``)
      .match(/<img [^>]*>/g) ?? []
    expect(images).toHaveLength(2)
    expect(images[0]).toContain(
      `srcset="/blog/covers/cron-jobs-640.webp 640w, /blog/covers/cron-jobs-960.webp 960w, /blog/covers/cron-jobs.webp 1600w"`,
    )
    expect(images[0]).toContain(`sizes="(min-width: 640px) 224px, calc(100vw - 32px)"`)
    expect(images[0]).toContain(`width="1600" height="900"`)
    expect(images[0]).toMatch(/ alt(="")? /)
    expect(images[0]).toContain(`loading="eager"`)
    expect(images[0]).toContain(`fetchpriority="high"`)
    expect(images[1]).toContain(`src="/blog/covers/hello-world.webp"`)
    expect(images[1]).toContain(`loading="lazy"`)
    expect(images[1]).not.toContain(`fetchpriority`)
  })

  it("filters by topic through a plain link, marks it, and keeps the canonical address", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER]))
    const { body } = await get("/blog?topic=Product")

    expect(body).toContain(`href="/blog/hello-world"`)
    expect(body).not.toContain(`href="/blog/cron-jobs"`)
    expect(body).toMatch(/<a href="\/blog\?topic=Product" aria-current="page"/)
    expect(linkNamed(body, `All topics`)).toContain(`href="/blog"`)
    expect(linkNamed(body, `All topics`)).toContain(`aria-current="false"`)
    expect(canonical(body)).toBe(`${site}/blog`)
  })

  it("renders the topics as the library's link chips, the current one in semibold", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER]))
    const { body } = await get("/blog?topic=Product")

    const nav = body.match(/<nav aria-label="Topics"[\s\S]*?<\/nav>/)?.[0] ?? ``
    expect(nav).toMatch(
      /<a href="\/blog\?topic=Product" aria-current="page" class="[^"]*font-semibold/,
    )
    expect(nav).toMatch(/<a href="\/blog\?topic=Engineering" aria-current="false"/)
    expect(textOf(nav).trim()).toBe(`All topics Engineering Product`)
  })

  it("marks All topics as the current chip when no topic is chosen", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER]))
    const { body } = await get("/blog")

    expect(linkNamed(body, `All topics`)).toContain(`aria-current="page"`)
    expect(linkNamed(body, `Product`)).toContain(`aria-current="false"`)
  })

  it("renders no topic row when no post has a topic", async () => {
    const { get } = await blogSite(listing([{ ...NEWER, topic: null }]))
    const { body } = await get("/blog")

    expect(body).toContain(`href="/blog/cron-jobs"`)
    expect(body).not.toContain(`aria-label="Topics"`)
    expect(body).not.toContain(`<!--island:`)
  })

  it("wires the topic chips with the link chips scroll island, which the page never hydrates otherwise", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER]))
    const { body } = await get("/blog?topic=Product")

    expect(body.match(/<!--island:\d+-->/g)).toHaveLength(1)
  })

  it("shows a feed icon, hidden from screen readers, before the RSS link's text", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const { body } = await get("/blog")

    const rss = body.match(/<a [^>]*data-e2e="blog-rss"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? ``
    expect(rss).toMatch(/^<svg[^>]*aria-hidden="true"/)
    expect(textOf(rss).trim()).toBe(`RSS feed`)
  })

  it("says a topic has no posts yet, links back to all posts and keeps out of search", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const { status, body } = await get("/blog?topic=Nothing")

    expect(status).toBe(200)
    expect(textOf(body)).toContain(`No posts on this topic yet`)
    expect(metaContent(body, "robots")).toBe("noindex, nofollow")
  })

  it("answers 200 with no posts yet, the newsletter form, noindex and no Blog or RSS link", async () => {
    const { get } = await blogSite(listing([]))
    const { status, body } = await get("/blog")

    expect(status).toBe(200)
    expect(textOf(body)).toContain(`No posts yet`)
    expect(textOf(body)).toContain(`The first one is on its way. Get it by email:`)
    expect(body).toContain(`data-e2e="blog-subscribe-email"`)
    // The address "Subscribe" leads to is on the page before the first post too.
    expect(body).toMatch(/<section id="newsletter-heading"[^>]*aria-labelledby="blog-empty"/)
    // The footer's form steps aside for the one in the page.
    expect(body).not.toContain(`data-e2e="footer-subscribe-email"`)
    expect(metaContent(body, "robots")).toBe("noindex, nofollow")
    expect(header(body)).not.toContain(`href="/blog"`)
    expect(body).not.toContain(`application/rss+xml`)
    expect(body).not.toContain(`data-e2e="blog-rss"`)
  })

  it("offers a Subscribe link above the posts, to one signup with the feed, Dev.to and YouTube beside it (#999)", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const { body } = await get("/blog")

    expect(linkNamed(body, `Subscribe`)).toContain(`href="#newsletter"`)
    expect(body.indexOf(`href="#newsletter"`)).toBeLessThan(body.indexOf(`href="/blog/cron-jobs"`))
    // The footer's and the search's "Subscribe" lead here.
    expect(body).toContain(`<h2 id="newsletter-heading"`)
    const signup = body.match(/<section[^>]*id="newsletter"[\s\S]*?<\/section>/)?.[0] ?? ``
    expect(textOf(signup)).toContain(`Get the next post by email`)
    expect(textOf(signup)).toContain(
      `You'll get one email for each new post. I write about decisions for founders, developer craft, AI and MCP, self-hosting, and my own mistakes. Unsubscribe with one click.`,
    )
    expect(signup).toContain(`data-e2e="blog-subscribe-email"`)
    expect(linkNamed(signup, `RSS feed`)).toContain(`href="/rss.xml"`)
    expect(linkNamed(signup, `Follow on Dev.to`)).toContain(
      `href="https://dev.to/anton_shubin_f26b3cb5a572"`,
    )
    expect(linkNamed(signup, `Videos on YouTube`)).toContain(
      `href="https://www.youtube.com/@anton-shubin"`,
    )
    expect(body).not.toContain(`data-e2e="footer-subscribe-email"`)
  })

  it("offers no Subscribe link or signup while the newsletter is off (#999)", async () => {
    const { get } = await blogSite(listing([NEWER]), { newsletter: false })
    const { body } = await get("/blog")

    const main = body.slice(body.indexOf(`<main`), body.indexOf(`</main>`))
    expect(linkNamed(main, `Subscribe`)).toBeUndefined()
    expect(body).not.toContain(`id="newsletter"`)
  })

  it("names the blog and says who writes it, on the page and in its feed (#999)", async () => {
    const { get } = await blogSite({
      ...listing([NEWER]),
      "/api/blog/feed": () => Response.json({ posts: [] }),
    })
    const { body } = await get("/blog")
    const intro =
      `Anton Shubin, Senior Full-Stack Engineer &amp; Tech Lead. Notes from client work and the tools I build.`

    expect(textOf(body)).toContain(intro)
    expect(jsonLdGraph(body).find((node) => node["@type"] === `Blog`)?.name).toBe(
      `Anton Shubin — Writing`,
    )
    const feed = (await get("/rss.xml")).body
    expect(feed).toContain(`<title>Anton Shubin — Writing</title>`)
    expect(feed).toContain(intro)
  })

  it("offers the feed, Dev.to and YouTube on an empty blog, newsletter on or off (#999)", async () => {
    for (const newsletter of [true, false]) {
      const { get } = await blogSite(listing([]), { newsletter })
      const { body } = await get("/blog")
      const empty = body.match(/<section[^>]*data-e2e="blog-empty"[\s\S]*?<\/section>/)?.[0] ?? ``

      expect(linkNamed(empty, `RSS feed`)).toContain(`href="/rss.xml"`)
      expect(linkNamed(empty, `Follow on Dev.to`)).toContain(`href="https://dev.to/`)
      expect(linkNamed(empty, `Videos on YouTube`)).toContain(`href="https://www.youtube.com/`)
    }
  })

  it("calls the blog Writing in its heading and breadcrumb (#999)", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const { body } = await get("/blog")

    expect(body).toMatch(/<h1[^>]*>\s*Writing\s*<\/h1>/)
    expect(JSON.stringify(jsonLdGraph(body).find((node) => node["@type"] === `BreadcrumbList`)))
      .toContain(`"name":"Writing"`)
  })

  it("offers no form on an empty blog while the newsletter is off", async () => {
    const { get } = await blogSite(listing([]), { newsletter: false })
    const { body } = await get("/blog")

    expect(textOf(body)).toContain(`The first one is on its way.`)
    expect(body).not.toContain(`<form`)
  })

  it("answers 502 with the error page when the API cannot list the posts", async () => {
    const { get } = await blogSite({})
    const { status, body } = await quietly(() => get("/blog"))

    expect(status).toBe(502)
    expect(textOf(body)).toContain(`Something went wrong on my end.`)
  })
})

describe("a blog post", () => {
  it("offers a Subscribe link above the title, to the signup with the other ways to follow (#999)", async () => {
    const { get } = await blogSite({
      "/api/blog/posts/cron-jobs": () => Response.json({ post: FULL, readNext: [] }),
    })
    const { body } = await get("/blog/cron-jobs")

    expect(linkNamed(body, `Subscribe`)).toContain(`href="#newsletter"`)
    expect(body.indexOf(`href="#newsletter"`)).toBeLessThan(body.indexOf(`<h1`))
    const signup = body.match(/<section[^>]*id="newsletter"[\s\S]*?<\/section>/)?.[0] ?? ``
    expect(signup).toContain(`data-e2e="post-subscribe-email"`)
    expect(linkNamed(signup, `Follow on Dev.to`)).toBeDefined()
  })

  const answers = (post: PublicBlogPost, readNext = [OLDER]): Answers => ({
    ...listing([NEWER, OLDER]),
    [`/api/blog/posts/${post.slug}`]: () => Response.json({ post, readNext }),
  })

  it("shows the trail, topic, title, dates, reading time, author, cover, key points and body", async () => {
    const { get } = await blogSite(answers(FULL))
    const { status, body } = await get("/blog/cron-jobs")

    expect(status).toBe(200)
    const text = textOf(body)
    expect(body).toMatch(
      /<nav aria-label="Breadcrumb"[\s\S]*?href="\/blog"[\s\S]*?href="\/blog\?topic=Engineering"/,
    )
    expect(body).toMatch(/<h1[^>]*>\s*Cron jobs without a cron\s*<\/h1>/)
    // The description stands under the title, as on the old website.
    expect(body).toMatch(/<\/h1>\s*<p[^>]*>How the worker runs repeating jobs\.<\/p>/)
    expect(text).toContain(
      `Published 20 Oct 2026 · Updated 22 Oct 2026 · 4 min read · Ada Lovelace`,
    )
    expect(body).toMatch(
      /<img src="https:\/\/images\.example\.com\/cron\.png" alt="A clock over a server rack"[^>]*fetchpriority="high"/,
    )
    expect(text).toContain(`In short One table holds every job. A failed job is tried again.`)
    expect(body).toContain(`<p>The worker <strong>wakes</strong> every second.</p>`)
  })

  it("links a body picture from /shots/ to its file (#2322)", async () => {
    const { segments } = renderBlogBody(`![The palette](/shots/palette-dark-800.webp)`)
    const post = { ...FULL, segments }
    const { body } = await blogSite(answers(post)).then(({ get }) => get("/blog/cron-jobs"))

    expect(body).toMatch(
      /<a href="\/shots\/palette-dark-800\.webp"[^>]*><img [^>]*><\/a>/,
    )
  })

  it("edges a body picture in dark mode, as its text chunk is the body's Prose child (#807)", async () => {
    const css = await Deno.readTextFile(new URL(`./styles.css`, import.meta.url))
    const { body } = await blogSite(answers(FULL)).then(({ get }) => get("/blog/cron-jobs"))

    expect(css).toMatch(
      /\.dark \[data-e2e="blog-post-body"\] > \.pc-prose img \{\s*border: 1px solid var\(--color-border-subtle\);/,
    )
    expect(body).toMatch(/data-e2e="blog-post-body"><div class="pc-prose[ "]/)
  })

  it("puts In short before the cover, so a phone shows it on the first screen (#807)", async () => {
    const { body } = await blogSite(answers(FULL)).then(({ get }) => get("/blog/cron-jobs"))
    const inShort = body.search(/>\s*In short\s*</)
    const cover = body.indexOf(`data-e2e="blog-post-cover"`)

    expect(inShort).toBeGreaterThan(0)
    expect(cover).toBeGreaterThan(inShort)
  })

  it("still draws the cover of a post with no key points, and no In short box", async () => {
    const post = { ...FULL, tldr: [] }
    const { body } = await blogSite(answers(post)).then(({ get }) => get("/blog/cron-jobs"))

    expect(body).toContain(`data-e2e="blog-post-cover"`)
    expect(body).not.toMatch(/>\s*In short\s*</)
  })

  it("loads the code-copy island for a real pre block but not for a preview tag", async () => {
    const withCode = {
      ...FULL,
      segments: [{ kind: `html` as const, html: `<pre><code>npm test</code></pre>` }],
    }
    const withPreview = {
      ...FULL,
      segments: [{ kind: `html` as const, html: `<preview>not a code block</preview>` }],
    }

    const code = await blogSite(answers(withCode)).then(({ get }) => get("/blog/cron-jobs"))
    const preview = await blogSite(answers(withPreview)).then(({ get }) => get("/blog/cron-jobs"))

    expect(code.body).toContain(`<!--island:`)
    expect(preview.body).not.toContain(`<!--island:`)
  })

  it("answers 404 for a post written in another language, at its own address and at the English one (#974)", async () => {
    const { get } = await blogSite({
      ...listing([NEWER, GERMAN]),
      [`/api/blog/posts/hallo-welt`]: () => Response.json({ post: GERMAN_FULL, readNext: [] }),
    })

    for (const path of [`/de/blog/hallo-welt`, `/blog/hallo-welt`]) {
      expect((await get(path)).status, path).toBe(404)
    }
  })

  it("names no translation, links none and lists none as a language version (#527, #530, #974)", async () => {
    const english = {
      ...FULL,
      translations: [
        { language: `de` as const, slug: `hallo-welt` },
        { language: `es` as const, slug: `hola-mundo` },
      ],
    }
    const { get } = await blogSite({
      ...listing([NEWER, GERMAN]),
      [`/api/blog/posts/cron-jobs`]: () => Response.json({ post: english, readNext: [] }),
    })
    const { status, body } = await get("/blog/cron-jobs")

    expect(status).toBe(200)
    expect(body).not.toContain(`hreflang=`)
    expect(body).not.toContain(`blog-post-translations`)
    expect(body).not.toContain(`/de/blog`)
  })

  it("leaves a post in another language out of the read-next list (#974)", async () => {
    const { get } = await blogSite({
      ...listing([NEWER, GERMAN]),
      [`/api/blog/posts/cron-jobs`]: () => Response.json({ post: FULL, readNext: [GERMAN, OLDER] }),
    })
    const { body } = await get("/blog/cron-jobs")

    expect(body).toContain(`/blog/hello-world`)
    expect(body).not.toContain(`hallo-welt`)
  })

  it("sends a slug the post moved away from to its current address for good, and 404s a move to another language (#418, #974)", async () => {
    const { get } = await blogSite({
      ...listing([NEWER, GERMAN]),
      [`/api/blog/posts/old-cron`]: () =>
        Response.json({ moved: { language: `en`, slug: `cron-jobs` } }),
      [`/api/blog/posts/old-welt`]: () =>
        Response.json({ moved: { language: `de`, slug: `hallo-welt` } }),
    })

    const moved = await get(`/blog/old-cron`)
    expect(moved.status).toBe(301)
    expect(moved.location).toBe(`/blog/cron-jobs`)
    expect((await get(`/blog/old-welt`)).status).toBe(404)
  })

  it("names no other version for a post without translations (#530)", async () => {
    const { get } = await blogSite(answers(FULL))
    expect((await get("/blog/cron-jobs")).body).not.toContain(`blog-post-translations`)
  })

  it("says Updated only for a post that was updated", async () => {
    const { get } = await blogSite(answers({ ...FULL, updatedAt: null }))
    const { body } = await get("/blog/cron-jobs")

    expect(textOf(body)).not.toContain(`Updated`)
    expect(metaContent(body, "article:modified_time")).toBeUndefined()
  })

  it("describes itself to search engines and link previews as an article", async () => {
    const { get } = await blogSite(answers(FULL))
    const { body } = await get("/blog/cron-jobs")

    // The SEO title does not name the site, so its name is added.
    expect(body).toContain(`<title>Cron jobs in Seed · ${SITE_NAME}</title>`)
    expect(metaContent(body, "description")).toBe(FULL.description)
    expect(canonical(body)).toBe(`${site}/blog/cron-jobs`)
    expect(metaContent(body, "og:type")).toBe(`article`)
    expect(metaContent(body, "og:image")).toBe(FULL.coverUrl!)
    expect(metaContent(body, "og:image:alt")).toBe(FULL.coverAlt!)
    expect(metaContent(body, "article:published_time")).toBe(FULL.publishedAt)
    expect(metaContent(body, "article:modified_time")).toBe(FULL.updatedAt!)
    const [posting, trail] = jsonLdGraph(body)
    expect(posting).toMatchObject({
      "@type": `BlogPosting`,
      headline: FULL.title,
      description: FULL.description,
      image: FULL.coverUrl,
      datePublished: FULL.publishedAt,
      dateModified: FULL.updatedAt,
      author: { "@type": `Person`, name: `Ada Lovelace` },
      publisher: { "@id": `https://antonshubin.com/#person` },
      mainEntityOfPage: { "@id": `${site}/blog/cron-jobs` },
      articleSection: `Engineering`,
      inLanguage: `en`,
      timeRequired: `PT4M`,
      isPartOf: { "@type": `Blog`, "@id": `${site}/blog#blog` },
    })
    expect(trail).toMatchObject({
      "@type": `BreadcrumbList`,
      itemListElement: [
        { position: 1, name: SITE_NAME },
        { position: 2, name: `Writing`, item: `${site}/blog` },
        { position: 3, name: FULL.title },
      ],
    })
  })

  it("links the author's name to their page with rel=author, and shows it plain without one (#730)", async () => {
    const linked = { ...FULL, authorUrl: `https://ada.example.org/about` }
    const { body } = await (await blogSite(answers(linked))).get("/blog/cron-jobs")
    expect(linkNamed(body, `Ada Lovelace`)).toMatch(
      /^<a href="https:\/\/ada\.example\.org\/about" rel="author" class="[^"]*focus-visible:ring-2/,
    )
    expect(textOf(body)).toContain(`4 min read · Ada Lovelace`)

    const plain = await (await blogSite(answers(FULL))).get("/blog/cron-jobs")
    expect(linkNamed(plain.body, `Ada Lovelace`)).toBeUndefined()
    expect(plain.body).not.toContain(`rel="author"`)
    expect(textOf(plain.body)).toContain(`4 min read · Ada Lovelace`)
  })

  it("gives the structured data's author the link, and the site author's @id on their own domain (#730)", async () => {
    const author = async (authorUrl: string | null) => {
      const { body } = await (await blogSite(answers({ ...FULL, authorUrl }))).get(
        "/blog/cron-jobs",
      )
      return jsonLdGraph(body)[0].author
    }
    expect(await author(`https://antonshubin.com/about`)).toEqual({
      "@type": `Person`,
      "@id": `https://antonshubin.com/#person`,
      name: `Ada Lovelace`,
      url: `https://antonshubin.com/about`,
    })
    expect(await author(`https://ada.example.org/about`)).toEqual({
      "@type": `Person`,
      name: `Ada Lovelace`,
      url: `https://ada.example.org/about`,
    })
    // A look-alike host is another site, not the site author's.
    expect(await author(`https://antonshubin.com.example.org/about`)).not.toHaveProperty(`@id`)
    expect(await author(`https://evilantonshubin.com/about`)).not.toHaveProperty(`@id`)
    expect(await author(null)).toEqual({ "@type": `Person`, name: `Ada Lovelace` })
  })

  it("gives a post with no author name no author link or @id in its structured data (#739)", async () => {
    const author = async (authorUrl: string | null) => {
      const { body } = await (await blogSite(answers({ ...FULL, authorUrl, authorName: null })))
        .get(
          "/blog/cron-jobs",
        )
      return jsonLdGraph(body)[0].author
    }
    expect(await author(`https://antonshubin.com/about`)).toEqual({
      "@type": `Person`,
      name: `Anton Shubin`,
    })
    expect(await author(`https://ada.example.org/about`)).toEqual({
      "@type": `Person`,
      name: `Anton Shubin`,
    })
    expect(await author(null)).toEqual({ "@type": `Person`, name: `Anton Shubin` })
  })

  it("draws a cover file in all three widths at its real size, and shares the post's card at its full address (#733)", async () => {
    const post = { ...FULL, coverUrl: null, coverFile: `cron-jobs.webp` }
    const { body } = await (await blogSite(answers(post))).get("/blog/cron-jobs")

    // The renderer adds its build's cache key to a path on the site; the files are the same.
    const img = (body.match(/<img [^>]*data-e2e="blog-post-cover"[^>]*>/)?.[0] ?? ``)
      .replace(/\?__v=\w+/g, ``)
    expect(img).toContain(`src="/blog/covers/cron-jobs.webp"`)
    expect(img).toContain(
      `srcset="/blog/covers/cron-jobs-640.webp 640w, /blog/covers/cron-jobs-960.webp 960w, /blog/covers/cron-jobs.webp 1600w"`,
    )
    expect(img).toContain(`sizes="(min-width: 544px) 512px, calc(100vw - 32px)"`)
    expect(img).toContain(`width="1600" height="900"`)
    expect(img).toContain(`alt="A clock over a server rack"`)
    expect(metaContent(body, "og:image")).toBe(`${site}/blog/og/cron-jobs.jpg`)
    expect(metaContent(body, "og:image:width")).toBe(`1200`)
    expect(metaContent(body, "og:image:height")).toBe(`630`)
    expect(metaContent(body, "og:image:alt")).toBe(FULL.title)
    expect(jsonLdGraph(body)[0].image).toMatchObject({
      url: `${site}/blog/covers/cron-jobs.webp`,
      width: 1600,
      height: 900,
    })
  })

  it("draws an SVG cover file once at its real size, with no srcset or sizes", async () => {
    const post = { ...FULL, coverUrl: null, coverFile: `cron-jobs.svg` }
    const { body } = await (await blogSite(answers(post))).get("/blog/cron-jobs")

    const img = (body.match(/<img [^>]*data-e2e="blog-post-cover"[^>]*>/)?.[0] ?? ``)
      .replace(/\?__v=\w+/g, ``)
    expect(img).toContain(`src="/blog/covers/cron-jobs.svg"`)
    expect(img).toContain(`width="1600" height="900"`)
    expect(img).not.toContain(`srcset`)
    expect(img).not.toContain(`sizes`)
  })

  it("marks the post's cover and every cover list with the classes the dark theme dims (#1483)", async () => {
    const post = { ...FULL, coverUrl: null, coverFile: `cron-jobs.webp` }
    const { get } = await blogSite(answers(post))
    const page = (await get("/blog/cron-jobs")).body
    const list = (await get("/blog")).body

    expect(page).toMatch(/<img [^>]*class="[^"]*\bblog-cover\b[^>]*data-e2e="blog-post-cover"/)
    expect(page).toMatch(/<ul [^>]*class="[^"]*\bblog-covers\b[^>]*data-e2e="post-list"/)
    expect(list).toMatch(/<ul [^>]*class="[^"]*\bblog-covers\b[^>]*data-e2e="post-list"/)
  })

  it("links no feature page, whatever feature the post names", async () => {
    const { body } = await (await blogSite(answers({ ...FULL, relatedFeature: `realtime` }))).get(
      "/blog/cron-jobs",
    )
    expect(body).not.toContain(`data-e2e="blog-post-feature"`)
    expect(body).not.toContain(`/features/`)
  })

  it("shares the site's own image when the post has no cover", async () => {
    const { get } = await blogSite(answers(LONG))
    const { body } = await get("/blog/cron-jobs")

    expect(metaContent(body, "og:image")).toBe(`${site}${asset(`/og/home.png`)}`)
    expect(body).not.toContain(`data-e2e="blog-post-cover"`)
  })

  it("keeps a title that tries to close the script element inside the JSON-LD", async () => {
    const title = `</script><script>alert(1)</script>`
    const { get } = await blogSite(answers({ ...FULL, title }))
    const { body } = await get("/blog/cron-jobs")

    expect(body).not.toContain(`<script>alert(1)`)
    expect(jsonLdGraph(body)[0].headline).toBe(title)
  })

  it("lists its sections in On this page only when it takes eight minutes or more", async () => {
    const long = await (await blogSite(answers(LONG))).get("/blog/cron-jobs")
    const short = await (await blogSite(answers(FULL))).get("/blog/cron-jobs")

    expect(long.body).toContain(`data-e2e="blog-post-toc"`)
    expect(long.body).toContain(`href="#first"`)
    expect(long.body).toContain(`href="#second"`)
    expect(long.body).not.toContain(`href="#detail"`)
    expect(short.body).not.toContain(`data-e2e="blog-post-toc"`)
  })

  it("shows On this page under the post's header below 1280 px, and beside the post from 1280 px", async () => {
    const long = (await (await blogSite(answers(LONG))).get("/blog/cron-jobs")).body
    const short = (await (await blogSite(answers(FULL))).get("/blog/cron-jobs")).body
    const inline = long.match(/<div class="([^"]*)" data-e2e="blog-post-toc-inline"/)?.[1]
    const aside = long.match(/<aside class="([^"]*)" data-e2e="blog-post-toc"/)?.[1]

    expect(inline?.split(` `)).toContain(`xl:hidden`)
    expect(long.indexOf(`data-e2e="blog-post-toc-inline"`)).toBeGreaterThan(long.indexOf(`<h1`))
    expect(long.indexOf(`data-e2e="blog-post-toc-inline"`)).toBeLessThan(long.indexOf(`id="first"`))
    expect(aside?.split(` `)).toEqual(expect.arrayContaining([`hidden`, `xl:block`]))
    expect(long.indexOf(`data-e2e="blog-post-toc"`)).toBeGreaterThan(long.indexOf(`</article>`))
    expect(short).not.toContain(`blog-post-toc`)
  })

  it("ends with the newsletter form while it is on, and the footer leaves its own out", async () => {
    const { get } = await blogSite(answers(FULL))
    const { body } = await get("/blog/cron-jobs")

    expect(body).toContain(`data-e2e="post-subscribe-email"`)
    // A post's text links to the block by this id.
    expect(body).toContain(`<h2 id="post-news"`)
    expect(body).not.toContain(`data-e2e="footer-subscribe-email"`)
  })

  it("puts the page view's form ticket in the post's newsletter form and in the footer's", async () => {
    const { get } = await blogSite({
      ...answers(FULL),
      "/api/subscribers/ticket": () => Response.json({ ticket: `page-ticket` }),
    })
    const html = { accept: `text/html` }
    const hiddenTicket = /<input[^>]*name="ticket"[^>]*value="page-ticket"/g

    expect((await get("/blog/cron-jobs", html)).body.match(hiddenTicket)).toHaveLength(1)
    expect((await get("/", html)).body.match(hiddenTicket)).toHaveLength(1)
  })

  it("puts the newsletter and read next in the post's column, under a heading smaller than the title (#416)", async () => {
    const { get } = await blogSite(answers(FULL))
    const { body } = await get("/blog/cron-jobs")

    // Each block is the same gutter around the same centred 32 rem column, so at any width the
    // article, the newsletter and "Read next" start at one left edge.
    const column = (hook: string) =>
      body.match(new RegExp(`<div class="([^"]*)"[^>]*data-e2e="${hook}"`))?.[1] ??
        body.match(new RegExp(`data-e2e="${hook}"[^>]*>\\s*<div class="([^"]*)"`))?.[1]
    const article = body.match(/<div class="(mx-auto[^"]*)"[^>]*>\s*<article/)?.[1]
    for (const classes of [article, column(`blog-post-newsletter`), column(`blog-read-next`)]) {
      expect(classes?.split(` `)).toEqual(
        expect.arrayContaining([`mx-auto`, `w-full`, `max-w-lg`]),
      )
    }
    const heading = body.match(/<h2 id="post-news" class="([^"]*)"/)?.[1] ?? ``
    expect(heading).toContain(`text-2xl`)
    expect(heading).not.toMatch(/text-[3-9]xl/)
  })

  it("ends with the author, the invitation to reply and then the signup while the newsletter is on", async () => {
    const { get } = await blogSite(answers(FULL))
    const { body } = await get("/blog/cron-jobs")
    const box = body.match(/<section\b[^>]*data-e2e="blog-post-author"[\s\S]*?<\/section>/)?.[0]

    expect(textOf(box ?? ``)).toContain(`Questions, or a different result? Reply by email:`)
    expect(body.indexOf(`data-e2e="blog-post-author"`)).toBeLessThan(
      body.indexOf(`data-e2e="blog-post-newsletter"`),
    )
  })

  it("ends with the author and an invitation to reply while the newsletter is off", async () => {
    const { get } = await blogSite(answers(FULL), { newsletter: false })
    const { body } = await get("/blog/cron-jobs")
    const main = body.slice(body.indexOf(`<main`), body.indexOf(`</main>`))
    const box = main.match(/<section\b[^>]*data-e2e="blog-post-author"[\s\S]*?<\/section>/)?.[0]

    expect(textOf(box ?? ``)).toContain(
      `Anton Shubin Senior Full-Stack Engineer &amp; Tech Lead I build greenfield SaaS`,
    )
    expect(textOf(box ?? ``)).toContain(`Questions, or a different result? Reply by email:`)
    expect(box).toMatch(
      /<a href="mailto:hi@antonshubin\.com"[^>]*data-umami-event="outbound"[^>]*data-umami-event-item="cron-jobs"/,
    )
    expect(main).not.toMatch(/data-umami-event="(try-demo|github)"/)
    expect(body).not.toContain(`<form`)
  })

  it("offers up to three posts to read next, then all posts", async () => {
    const { get } = await blogSite(answers(FULL))
    const { body } = await get("/blog/cron-jobs")

    const readNext = body.match(/data-e2e="blog-read-next"[\s\S]*?<\/section>/)?.[0] ?? ``
    expect(textOf(readNext)).toContain(`Read next`)
    expect(readNext).toMatch(/href="\/blog\/hello-world"[^>]* lang="en" dir="auto"/)
    expect(linkNamed(readNext, `All posts`)).toContain(`href="/blog"`)
  })

  for (const newsletter of [true, false]) {
    it(`leaves one band's bottom padding between the call to action and read next, newsletter ${newsletter ? `on` : `off`} (#759)`, async () => {
      const { get } = await blogSite(answers(FULL), { newsletter })
      const { body } = await get("/blog/cron-jobs")

      const sections = [...body.matchAll(/<section\b[^>]*>/g)].map((match) => match[0])
      const at = sections.findIndex((tag) => tag.includes(`data-e2e="blog-read-next"`))
      const spacing = (tag: string) =>
        (tag.match(/class="([^"]*)"/)?.[1] ?? ``).split(` `).filter((name) =>
          /^(lg:)?p[tby]-/.test(name)
        )
      expect(spacing(sections[at - 1])).toEqual([`py-12`, `lg:py-16`])
      expect(spacing(sections[at])).toEqual([`pb-12`, `lg:pb-16`])
    })
  }

  it("answers 404 This post isn't here for a post that is not live", async () => {
    const { get, asked } = await blogSite(listing([NEWER]))
    const { status, body } = await get("/blog/draft-pricing-notes")

    expect(status).toBe(404)
    expect(asked).toContain(`/api/blog/posts/draft-pricing-notes`)
    expect(body).toMatch(new RegExp(`<h1[^>]*>\\s*${POST_NOT_FOUND.title}\\s*</h1>`))
    expect(textOf(body)).toContain(POST_NOT_FOUND.description)
    expect(body).toContain(`href="/blog"`)
    expect(metaContent(body, "robots")).toBe("noindex, nofollow")
  })

  for (const prefix of [``, `/ru`, `/de`]) {
    it(`names one language prefix in the canonical address, and links no other language, of a missing post at ${prefix}/blog (#759)`, async () => {
      const { get } = await blogSite(listing([NEWER]))
      const { status, body } = await get(`${prefix}/blog/no-such-post-xyz`)

      expect(status).toBe(404)
      expect(canonical(body)).toBe(`${site}${prefix}/blog/no-such-post-xyz`)
      const languageLinks = [...body.matchAll(/<a [^>]*hreflang="([^"]+)"[^>]*>/g)]
      expect(languageLinks).toEqual([])
    })
  }

  it("answers 404 for an address that is no slug without asking the API", async () => {
    const { get, asked } = await blogSite(listing([NEWER]))
    const { status } = await get("/blog/Not%20A%20Slug")

    expect(status).toBe(404)
    expect(asked.filter((path) => path.startsWith(`/api/blog/posts/`))).toEqual([])
  })

  it("answers 502 with the error page when the API fails", async () => {
    const { get } = await blogSite({
      ...listing([NEWER]),
      "/api/blog/posts/cron-jobs": () => new Response(`boom`, { status: 500 }),
    })
    const { status } = await quietly(() => get("/blog/cron-jobs"))

    expect(status).toBe(502)
  })
})

describe("a figure in a post (#620)", () => {
  const html = (text: string) => ({ kind: `html` as const, html: `<p>${text}</p>\n` })
  const tag = (name: string, props: Record<string, unknown>, line: number) => ({
    kind: `component` as const,
    tag: name,
    props,
    line,
  })
  const withFigures: PublicBlogPost = {
    ...FULL,
    segments: [
      html(`Before.`),
      tag(`CostCalculator`, { members: 6 }, 3),
      html(`Between.`),
      tag(`CostCalculator`, {}, 7),
      tag(`CostCalc`, {}, 9),
      tag(`CostCalculator`, { members: 500 }, 11),
      html(`After.`),
    ],
  }
  const answers: Answers = {
    ...listing([NEWER]),
    [`/api/blog/posts/cron-jobs`]: () => Response.json({ post: withFigures, readNext: [] }),
  }

  /** Runs `run` and returns what it warned, with `console.warn` silenced. */
  async function warnings(run: () => Promise<unknown>): Promise<string[]> {
    const original = console.warn
    const said: string[] = []
    console.warn = (...args: unknown[]) => said.push(args.join(` `))
    try {
      await run()
    } finally {
      console.warn = original
    }
    return said
  }

  it("draws each figure inside Explorable with an id numbered on repeat, in page order", async () => {
    const { get } = await blogSite(answers)
    let body = ``
    await warnings(async () => ({ body } = await get("/blog/cron-jobs")))
    const figures = [...body.matchAll(/<figure id="([^"]+)"[^>]*data-live="false"/g)].map(
      ([, id]) => id,
    )

    expect(figures).toEqual([`cost-calculator`, `cost-calculator-2`])
    const order = [`Before.`, `cost-calculator"`, `Between.`, `cost-calculator-2"`, `After.`]
      .map((text) => body.indexOf(text))
    expect(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]))).toBe(true)
    expect(body).toContain(`Turn on JavaScript to try your own.`)
  })

  it("leaves out an unknown tag and refused props, and warns once with the post, lines and tags", async () => {
    const { get } = await blogSite(answers)
    let body = ``
    const said = await warnings(async () => ({ body } = await get("/blog/cron-jobs")))

    expect(body.match(/<figure /g)?.length).toBe(2)
    expect(body).not.toContain(`CostCalc`)
    expect(said).toEqual([
      `Blog post "cron-jobs": these figures show nothing: line 9 <CostCalc> (unknown); ` +
      `line 11 <CostCalculator> (props)`,
    ])
  })

  it("shows the figure's own text in the RSS feed in its place", async () => {
    const { get } = await blogSite({
      ...listing([]),
      "/api/blog/feed": () => Response.json({ posts: [withFigures] }),
    })
    const { body } = await get("/rss.xml")

    expect(body).toContain(
      `<p>Before.</p>\n<p>Team members: 6. On the demo&#39;s Pro plan they pay €54.00 a month, ` +
        `€9.00 per member.</p>\n<p>Between.</p>`,
    )
    expect(body).not.toContain(`CostCalc`)
  })
})

describe("the RSS feed", () => {
  const feed = (posts: unknown[]): Answers => ({
    ...listing([]),
    "/api/blog/feed": () => Response.json({ posts }),
  })

  it("carries every post the API gives with its link, date and full HTML", async () => {
    const { get } = await blogSite(feed([FULL]))
    const { status, type, body } = await get("/rss.xml")

    expect(status).toBe(200)
    expect(type).toBe(`application/rss+xml; charset=utf-8`)
    expect(body).toContain(`<atom:link href="${site}/rss.xml" rel="self"`)
    expect(body).toContain(`<link>${site}/blog</link>`)
    expect(body).toContain(`<title>Cron jobs without a cron</title>`)
    expect(body).toContain(`<guid isPermaLink="true">${site}/blog/cron-jobs</guid>`)
    expect(body).toContain(`<pubDate>Tue, 20 Oct 2026 09:00:00 GMT</pubDate>`)
    expect(body).toContain(`<content:encoded><![CDATA[${FULL_HTML}]]></content:encoded>`)
  })

  it("leaves out a post written in a language the site does not serve (#974)", async () => {
    const { get } = await blogSite(feed([FULL, GERMAN_FULL]))
    const { body } = await get("/rss.xml")

    expect(body).toContain(`/blog/cron-jobs`)
    expect(body).not.toContain(`hallo-welt`)
  })

  it("is a valid feed with no items while no post is live", async () => {
    const { get } = await blogSite(feed([]))
    const { status, body } = await get("/rss.xml")

    expect(status).toBe(200)
    expect(body).toContain(`<channel>`)
    expect(body).not.toContain(`<item>`)
  })

  it("answers 502 when the API cannot give the feed", async () => {
    const { get } = await blogSite({})
    const { status } = await quietly(() => get("/rss.xml"))

    expect(status).toBe(502)
  })

  it("answers 429 when the API's read limit refused the reader, for the feed and a post (#416)", async () => {
    const refused = () =>
      Response.json({ error: { code: `rate_limited` } }, {
        status: 429,
        headers: { "retry-after": `30` },
      })
    const { get } = await blogSite({
      ...listing([NEWER]),
      "/api/blog/feed": refused,
      "/api/blog/posts/cron-jobs": refused,
    })

    expect((await get("/rss.xml")).status).toBe(429)
    expect((await get("/blog/cron-jobs")).status).toBe(429)
  })
})

describe("the blog in the sitemap and llms.txt", () => {
  it("lists the blog and each post, dated by its last update or else its publishing", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER]))
    const { body } = await get("/sitemap.xml")

    expect(body).toContain(
      `<loc>${site}/blog</loc>\n    <lastmod>2026-10-22T09:00:00.000Z</lastmod>`,
    )
    expect(body).toContain(
      `<loc>${site}/blog/cron-jobs</loc>\n    <lastmod>2026-10-22T09:00:00.000Z</lastmod>`,
    )
    expect(body).toContain(
      `<loc>${site}/blog/hello-world</loc>\n    <lastmod>2026-10-02T09:00:00.000Z</lastmod>`,
    )
  })

  it("lists the English blog and each English post once, and no post in another language (#527, #974)", async () => {
    const { get } = await blogSite(listing([NEWER, OLDER, GERMAN]))
    const { body } = await get("/sitemap.xml")
    const blogAddresses = [...body.matchAll(/<loc>([^<]*\/blog[^<]*)<\/loc>/g)].map(([, loc]) =>
      loc
    )

    expect(blogAddresses.sort()).toEqual([
      `${site}/blog`,
      `${site}/blog/cron-jobs`,
      `${site}/blog/hello-world`,
    ])
  })

  it("leaves the blog out of both while no post is live, and while the API cannot answer", async () => {
    for (const answers of [listing([]), {}]) {
      const { get } = await blogSite(answers)
      const map = (await quietly(() => get("/sitemap.xml"))).body
      const text = (await quietly(() => get("/llms.txt"))).body

      expect(map).toContain(`<loc>${site}/</loc>`)
      expect(map).not.toContain(`/blog`)
      expect(text).not.toContain(`## Blog`)
    }
  })

  it("gives llms.txt a Blog section with every post and its description", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const { body } = await get("/llms.txt")

    expect(body).toContain(`## Blog`)
    expect(body).toContain(
      `[Cron jobs without a cron](${site}/blog/cron-jobs): ${NEWER.description}`,
    )
  })
})

describe("the Blog link", () => {
  it("shows in the header and footer, with the RSS link, once a post is live", async () => {
    const { get } = await blogSite(listing([NEWER]))
    const { body } = await get("/")

    expect(header(body)).toContain(`href="/blog"`)
    expect(footer(body)).toContain(`href="/blog"`)
    expect(body).toContain(
      `<link rel="alternate" type="application/rss+xml" title="${SITE_NAME} — Writing" href="${site}/rss.xml"`,
    )
  })

  it("is hidden while no post is live, and while the API has never answered", async () => {
    for (const answers of [listing([]), {}]) {
      const { get } = await blogSite(answers)
      const { body } = await get("/")

      expect(header(body)).not.toContain(`href="/blog"`)
      expect(footer(body)).not.toContain(`href="/blog"`)
      expect(body).not.toContain(`application/rss+xml`)
    }
  })
})

describe("the comments under a post (#1818)", () => {
  const PATH = `/api/blog/posts/cron-jobs/comments`
  const comment = (id: number, extra: Partial<PublicBlogComment> = {}): PublicBlogComment => ({
    id: `00000000-0000-7000-8000-00000000000${id}`,
    authorName: `Grace Hopper`,
    body: `Nice post.`,
    createdAt: `2026-10-23T09:00:00.000Z`,
    ...extra,
  })
  const answers = (comments: () => Response): Answers => ({
    ...listing([NEWER]),
    [`/api/blog/posts/cron-jobs`]: () => Response.json({ post: FULL, readNext: [] }),
    [PATH]: comments,
  })
  const withComments = (list: PublicBlogComment[]) =>
    answers(() => Response.json({ comments: list }))

  /** The page, with what `console.warn` said while it rendered. */
  async function page(blog: Answers) {
    const { get, asked } = await blogSite(blog)
    const original = console.warn
    const warned: string[] = []
    console.warn = (...args: unknown[]) => void warned.push(args.join(` `))
    try {
      return { ...(await get("/blog/cron-jobs")), warned, asked }
    } finally {
      console.warn = original
    }
  }
  const items = (html: string) => html.match(/<article[^>]*data-e2e="blog-comment"/g) ?? []

  /** The addresses of the "Write a comment" links inside the comments section. */
  const writeLinks = (html: string) =>
    [...html.slice(html.indexOf(`data-e2e="blog-comments"`)).matchAll(/<a [^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => tag.includes(`data-umami-event="blog-write-comment"`))
      .map((tag) => tag.match(/href="([^"]*)"/)?.[1])
  const WRITE = `${config.apiOrigin}/blog/cron-jobs/comment`

  it("links to the app's comment page under a post with no comments and with some (#2028)", async () => {
    for (const list of [[], [comment(1)]]) {
      const { status, body } = await page(withComments(list))

      expect(status).toBe(200)
      expect(body).toMatch(/<h2 id="post-comments"[^>]*>\s*Comments\s*<\/h2>/)
      expect(items(body)).toHaveLength(list.length)
      expect(writeLinks(body)).toEqual([WRITE])
    }
  })

  it("writes on the app, never on a demo with a host of its own", async () => {
    const { get } = await blogSite(withComments([]), { demoOrigin: `https://demo.example.com` })

    expect(writeLinks((await get(`/blog/cron-jobs`)).body)).toEqual([WRITE])
  })

  it("lists every comment as given, oldest first, under the post and before the newsletter", async () => {
    const { body } = await page(withComments([
      comment(1, { authorName: `Ada`, body: `First!` }),
      comment(2, { authorName: `Grace`, body: `Second.`, createdAt: `2026-10-24T09:00:00.000Z` }),
    ]))

    expect(body).toMatch(
      /<section[^>]*aria-labelledby="post-comments"[^>]*data-e2e="blog-comments"/,
    )
    expect(body).toMatch(/<h2 id="post-comments"[^>]*>\s*Comments\s*<\/h2>/)
    expect(items(body)[0]).toContain(`rounded-card border border-subtle bg-surface`)
    expect(items(body)).toHaveLength(2)
    expect(textOf(body.slice(body.indexOf(`blog-comments`)))).toMatch(
      /Ada.*First!.*Grace.*Second\./,
    )
    expect(body).toContain(
      `<time datetime="2026-10-24T09:00:00.000Z" class="text-muted">24 Oct 2026</time>`,
    )
    expect(body.indexOf(`blog-comments`)).toBeGreaterThan(body.indexOf(FULL_HTML.slice(0, 20)))
    expect(body.indexOf(`blog-comments`)).toBeLessThan(body.indexOf(`blog-post-newsletter`))
  })

  it("names an author with no name as a reader, never by e-mail or id", async () => {
    const { body } = await page(withComments([comment(1, { authorName: null })]))

    expect(textOf(body)).toContain(`A reader`)
    expect(body).not.toContain(`00000000-0000-7000`)
  })

  it("shows markup in a comment as text, never as HTML", async () => {
    const { body } = await page(
      withComments([comment(1, { body: `<script>alert(1)</script><b>x</b>` })]),
    )

    expect(body).toContain(`&lt;script>alert(1)&lt;/script>&lt;b>x&lt;/b>`)
    expect(body).not.toContain(`<script>alert`)
    expect(body).not.toContain(`<b>x</b>`)
  })

  it("keeps a comment's line breaks and wraps a word too long for the column", async () => {
    const { body } = await page(withComments([comment(1, { body: `One\nTwo` })]))

    expect(body).toMatch(
      /<p dir="auto" class="[^"]*whitespace-pre-line[^"]*">One\nTwo/,
    )
    expect(body).toContain(`[overflow-wrap:anywhere]`)
  })

  it("asks once and renders each of 200 comments of 2000 characters once", async () => {
    const list = Array.from(
      { length: 200 },
      (_, i) =>
        comment(1, {
          id: `00000000-0000-7000-8000-${String(i).padStart(12, `0`)}`,
          body: `x`.repeat(2000),
        }),
    )
    const { body, asked } = await page(withComments(list))

    expect(asked.filter((path) => path === PATH)).toHaveLength(1)
    expect(items(body)).toHaveLength(200)
  })

  it("shows the post, no comment and the link, and warns, when the answer is malformed", async () => {
    const { status, body, warned } = await page(answers(() => Response.json({})))

    expect(status).toBe(200)
    expect(items(body)).toEqual([])
    expect(writeLinks(body)).toEqual([WRITE])
    expect(warned).toHaveLength(1)
    expect(warned[0]).toContain(PATH)
  })

  it("shows the post and no comment, and says nothing, when the post is no longer live (404)", async () => {
    const { status, body, warned } = await page(
      answers(() => Response.json({ error: `gone` }, { status: 404 })),
    )

    expect(status).toBe(200)
    expect(items(body)).toEqual([])
    expect(warned).toEqual([])
  })

  it("shows the post, no comment and the link, and warns with the status, when the API fails", async () => {
    for (const status of [500, 502]) {
      const { status: page200, body, warned } = await page(
        answers(() => Response.json({ error: `boom` }, { status })),
      )

      expect(page200).toBe(200)
      expect(items(body)).toEqual([])
      expect(writeLinks(body)).toEqual([WRITE])
      expect(warned).toHaveLength(1)
      expect(warned[0]).toContain(PATH)
      expect(warned[0]).toContain(String(status))
    }
  })

  it("does not ask for comments when the post redirects", async () => {
    const moved = answers(() => Response.json({ comments: [comment(1)] }))
    const asked = [
      await blogSite({
        ...moved,
        [`/api/blog/posts/old`]: () =>
          Response.json({ moved: { language: `en`, slug: `cron-jobs` } }),
      }).then(async ({ get, asked }) => (await get("/blog/old"), asked)),
      await blogSite({
        ...moved,
        [`/api/blog/posts/cron-jobs`]: () => Response.json({ post: GERMAN_FULL, readNext: [] }),
      })
        .then(async ({ get, asked }) => (await get("/blog/cron-jobs"), asked)),
    ]

    for (const list of asked) expect(list.some((path) => path.endsWith(`/comments`))).toBe(false)
  })
})
