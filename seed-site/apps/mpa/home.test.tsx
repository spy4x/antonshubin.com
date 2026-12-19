import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Home, { HOME_HEAD, HOME_UPDATED } from "./routes/index.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { BRIEF_HREF, HOME_H1_CLAIM, HOME_H1_NAME, homeProofLine } from "./content/home.ts"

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

/** The home page as served, behind the website's middleware, with `scheduleUrl` set or not. */
async function home(scheduleUrl?: string): Promise<string> {
  const app = new App<State>()
    .use(
      pageMiddleware(
        { ...config, scheduleUrl },
        () => Promise.reject(new Error(`API`)),
        () => true,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/", { component: view(Home) })
    .handler()
  const response = await app(new Request(`${config.webAppOrigin}/`), info)
  expect(response.status).toBe(200)
  return await response.text()
}

/** The opening tag of the first element carrying `attr`, or a failure that names the hook. */
function tagWith(html: string, attr: string): string {
  const match = html.match(new RegExp(`<[a-z0-9]+\\s[^>]*${attr}[^>]*>`))
  if (!match) throw new Error(`no element has ${attr}`)
  return match[0]
}

/** The text inside the first `<tag>`, tags stripped and white space collapsed. */
function textOf(html: string, tag: string): string {
  const match = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))
  if (!match) throw new Error(`no <${tag}>`)
  return match[0].replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).replace(/\s+/g, ` `).trim()
}

/** Every distinct `@type` in the page's JSON-LD, nested ones included, sorted. */
function jsonLdTypes(html: string): string[] {
  const types = new Set<string>()
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk)
    else if (node && typeof node === `object`) {
      for (const [key, value] of Object.entries(node)) {
        if (key === `@type`) [value].flat().forEach((type) => types.add(String(type)))
        else walk(value)
      }
    }
  }
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    walk(JSON.parse(m[1]))
  }
  return [...types].sort()
}

describe(`the home page`, () => {
  it(`says its claim in the one <h1>, in two spans`, async () => {
    const html = await home()

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    const h1 = html.match(/<h1[ >][\s\S]*?<\/h1>/)![0]
    expect(h1).toContain(`data-home-h1-name`)
    expect(h1).toContain(`data-home-h1-claim`)
    expect(h1.match(/<span[^>]*data-home-h1-name[^>]*>([\s\S]*?)<\/span>/)![1]).toBe(
      HOME_H1_NAME,
    )
    expect(h1.match(/<span[^>]*data-home-h1-claim[^>]*>([\s\S]*?)<\/span>/)![1]).toBe(
      HOME_H1_CLAIM,
    )
    expect(HOME_H1_NAME).toBe(`Anton Shubin, senior full-stack engineer and tech lead`)
    expect(HOME_H1_CLAIM).toBe(`I take the whole software side off your plate.`)
  })

  it(`puts the first screen in reading order`, async () => {
    const html = await home()
    const hooks = [
      `data-home-h1`,
      `data-home-lead`,
      `data-home-actions`,
      `data-home-proof`,
      `data-home-direct`,
      `data-home-promises`,
      `data-home-upwork`,
      `data-home-video`,
    ]
    const at = hooks.map((hook) => html.indexOf(hook))

    expect(at.every((index) => index >= 0), hooks.filter((_, i) => at[i] < 0).join()).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })

  it(`keeps each proof figure on one line`, async () => {
    const html = await home()
    const line = html.match(/<p[^>]*data-home-proof-line[^>]*>([\s\S]*?)<\/p>/)![1]
    const parts = [...line.matchAll(/<span class="[^"]*whitespace-nowrap[^"]*">([^<]*)<\/span>/g)]
      .map((m) => m[1])

    expect(parts.join(` · `)).toBe(homeProofLine())
    expect(homeProofLine()).toBe(
      `Upwork Expert-Vetted · 100% Job Success · 80 jobs · $300K+ earned`,
    )
  })

  it(`links the Book buttons to the scheduler when SCHEDULE_URL is set, else to /book`, async () => {
    const href = (html: string, hook: string) => tagWith(html, hook).match(/href="([^"]*)"/)![1]
    const unset = await home()
    const set = await home(`https://meet.example.com/intro`)

    expect(href(unset, `data-e2e="hero-book-call"`)).toBe(`/book`)
    expect(href(set, `data-e2e="hero-book-call"`)).toBe(`https://meet.example.com/intro`)
    expect(href(unset, `data-primary-cta`)).toBe(`/book`)
    expect(href(set, `data-primary-cta`)).toBe(`https://meet.example.com/intro`)
  })

  it(`points the brief button at /book#brief, not at the unported form`, async () => {
    const html = await home()

    expect(BRIEF_HREF).toBe(`/book#brief`)
    expect(tagWith(html, `data-umami-event="brief"`)).toContain(`href="/book#brief"`)
    expect(html).not.toContain(`#audit-form`)
  })

  it(`describes the page as the old site did, with a title of at most 60 characters`, async () => {
    const html = await home()
    const title = textOf(html, `title`)

    expect(title).toBe(`Anton Shubin | Senior Full-Stack Engineer & Tech Lead`)
    expect(title.length).toBeLessThanOrEqual(60)
    expect(HOME_HEAD.title).toBe(title)
    expect(html).toContain(`content="${HOME_HEAD.description.replace(/&/g, `&amp;`)}"`)
    expect(HOME_UPDATED).toBe(`2026-12-19`)
  })

  it(`writes exactly the old structured data: no software, FAQ or review types`, async () => {
    const html = await home()

    expect(jsonLdTypes(html)).toEqual(
      [
        `ContactPoint`,
        `Organization`,
        `Person`,
        `Place`,
        `PropertyValue`,
        `Role`,
        `WebPage`,
        `WebSite`,
      ].sort(),
    )
    for (const type of [`SoftwareApplication`, `FAQPage`, `Review`, `AggregateRating`]) {
      expect(html, type).not.toContain(`"${type}"`)
    }
  })

  it(`renders every section on the server, and the video as a link that works without scripts`, async () => {
    const html = await home()

    expect(tagWith(html, `data-home-video-play`)).toContain(
      `href="https://www.youtube.com/shorts/Mnj1t6mfqvc"`,
    )
    for (const section of [`testimonials`, `why-ai`, `work`, `how-it-works`, `services`, `cta`]) {
      expect(html, section).toContain(`data-home-section="${section}"`)
    }
  })
})
