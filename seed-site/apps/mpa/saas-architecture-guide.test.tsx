import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import type { PublicBlogPostSummary } from "@domain/blog"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as guide } from "./routes/[[lang]]/saas-architecture-guide.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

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

function post(
  slug: string,
  topic: string,
  day: string,
  language: PublicBlogPostSummary["language"] = `en`,
): PublicBlogPostSummary {
  return {
    slug,
    language,
    title: `Title of ${slug}`,
    description: `First sentence of ${slug}. Second sentence.`,
    topic,
    publishedAt: `${day}T12:00:00.000Z`,
    updatedAt: null,
    readingMinutes: 3,
    coverUrl: null,
    coverFile: null,
  }
}

const AI_PICKS = [`mcp-server-for-your-saas`, `building-mcp-servers-with-deno`]

/** What the blog API answers, newest first, ties in no useful order. */
const POSTS = [
  post(`newest`, `For founders`, `2026-12-16`),
  post(`tie-b`, `For founders`, `2026-11-15`),
  post(`tie-a`, `For founders`, `2026-11-15`),
  post(`uebersetzt`, `For founders`, `2026-11-14`, `de`),
  post(AI_PICKS[0], `AI and MCP`, `2026-10-30`),
  post(`not-picked`, `AI and MCP`, `2026-10-29`),
  post(AI_PICKS[1], `AI and MCP`, `2026-06-01`),
  post(`oldest`, `For founders`, `2026-06-01`),
  post(`ship-it-today`, `For founders`, `2022-04-27`),
  post(`a-scar`, `Scars`, `2022-04-01`),
]

/** The guide as served behind the website's middleware, with the blog holding `posts`. */
async function serve(posts = POSTS, scheduleUrl?: string): Promise<Response> {
  const app = new App<State>()
    .use(
      pageMiddleware(
        { ...config, scheduleUrl },
        () => Promise.resolve(Response.json({ posts })),
        () => true,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .get("/saas-architecture-guide", guide.GET!)
    .handler()
  return await app(new Request(`${config.webAppOrigin}/saas-architecture-guide`), info)
}

async function html(posts = POSTS, scheduleUrl?: string): Promise<string> {
  const response = await serve(posts, scheduleUrl)
  expect(response.status).toBe(200)
  return await response.text()
}

const text = (markup: string) => markup.replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).trim()

/** Each step of the reading order: its heading, then `[href, label, why]` per link. */
function steps(page: string): { title: string; links: string[][] }[] {
  return page.split(/data-guide-step="/).slice(1).map((step) => ({
    title: text(step.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)![1]),
    links: [...step.split(`</ul>`)[0].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(([, li]) => [
      li.match(/href="([^"]*)"/)![1],
      text(li.match(/<a\s[^>]*>([\s\S]*?)<\/a>/)![1]),
      text(li.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ``),
    ]),
  }))
}

const hrefs = (page: string) => steps(page).map((step) => step.links.map(([href]) => href))

const WORK = [
  `/work/smartlite`,
  `/work/foodrazor`,
  `/work/corecircle`,
  `/work/truth-or-dare`,
  `/work/roley`,
  `/work/connectful`,
  `/work`,
  `/catalog/zero-to-production-saas-mvp`,
]
const INFRA = [`/infrastructure`, `/tools/rostok`]

describe("the SaaS architecture guide", () => {
  it("has the old page's title, heading, lead and structured data", async () => {
    const page = await html()

    expect(page).toContain(`<title>SaaS Architecture Guide — Anton Shubin</title>`)
    expect(text(page.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1])).toBe(`SaaS Architecture Guide`)
    expect(page).toContain(
      `From idea to production, in reading order: what to read at each step and why, with lessons from 80+ projects.`,
    )
    expect(page).toContain(`content="article"`)
    expect(page).toContain(`${config.webAppOrigin}/img/og/default.png`)
    const nodes = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap((m) => JSON.parse(m[1])["@graph"])
    expect(nodes.map((node) => node["@type"])).toEqual(
      [`Person`, `Organization`, `WebSite`, `BreadcrumbList`],
    )
    const url = `${config.webAppOrigin}/saas-architecture-guide`
    expect(nodes[3]["@id"]).toBe(`${url}#breadcrumb`)
    expect(nodes[3].itemListElement.map((i: { name: string; item: string }) => [i.name, i.item]))
      .toEqual([[`Anton Shubin`, `${config.webAppOrigin}/`], [`SaaS Architecture Guide`, url]])
  })

  it("lists the four steps in the old reading order, posts newest first", async () => {
    const page = await html()

    expect(steps(page).map((step) => step.title)).toEqual([
      `1. Architecture decisions`,
      `2. Building the MVP`,
      `3. Infrastructure and cost`,
      `4. AI integration`,
    ])
    expect(hrefs(page)).toEqual([
      [
        `/blog/newest`,
        `/blog/tie-a`,
        `/blog/tie-b`,
        `/blog/oldest`,
        `/catalog/codebase-health-audit`,
      ],
      WORK,
      INFRA,
      [...AI_PICKS.map((slug) => `/blog/${slug}`), `/catalog/zero-to-production-saas-mvp`],
    ])
  })

  it("says why to read each link in the source's own words", async () => {
    const [decisions, build, infra, ai] = steps(await html())

    expect(decisions.links[0]).toEqual(
      [`/blog/newest`, `Title of newest`, `First sentence of newest.`],
    )
    expect(decisions.links.at(-1)!.slice(1)).toEqual([
      `Code & Security Audit, With a Fix Roadmap (From $1,500)`,
      `I check your app's code and security and say what to fix first, including apps built with Lovable, Supabase, Cursor or Claude Code.`,
    ])
    expect(build.links[0]).toEqual([
      `/work/smartlite`,
      `SmartLite`,
      `Built solo in 3 months; about 200 lamp poles in production since 2024.`,
    ])
    expect(build.links[5]).toEqual(
      [`/work/connectful`, `Connectful`, `The founder hired me again for her next app.`],
    )
    expect(infra.links[1]).toEqual(
      [`/tools/rostok`, `rostok`, `One-command scaffolder for a self-hosted homelab.`],
    )
    expect(ai.links.at(-1)![1]).toBe(
      `AI integration and MCP servers, built under SaaS MVP (From $8,000)`,
    )
    expect(ai.links.at(-1)![2]).toMatch(/^Custom MCP servers that let your AI assistant/)
  })

  it("leaves out a post the blog lacks and keeps the rest", async () => {
    const page = await html(POSTS.filter(({ slug }) => slug !== AI_PICKS[0] && slug !== `newest`))

    expect(hrefs(page)).toEqual([
      [`/blog/tie-a`, `/blog/tie-b`, `/blog/oldest`, `/catalog/codebase-health-audit`],
      WORK,
      INFRA,
      [`/blog/${AI_PICKS[1]}`, `/catalog/zero-to-production-saas-mvp`],
    ])
  })

  it("names each link's click, and offers the call only while booking is on", async () => {
    const off = await html()
    const on = await html(POSTS, `https://cal.example.com/me`)

    expect(off).toContain(
      `href="/work" data-umami-event="cta" data-umami-event-place="body" data-umami-event-target="/work"`,
    )
    expect(off).not.toContain(`Need help with your architecture?`)
    expect(on).toContain(`Need help with your architecture?`)
    expect(on).toContain(`Book a free 30-minute intro call. No pitch, just advice.`)
    expect(on).toContain(`<a data-umami-event="book" data-umami-event-place="end" href="/book"`)
  })
})
