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

/** Each `data-umami-event*` set inside `<main>`, as `event key=value ...`, in page order. */
function events(html: string): string[] {
  const main = html.match(/<main[\s\S]*?<\/main>/)![0]
  return [...main.matchAll(/<(?:a|button)\s[^>]*data-umami-event[^>]*>/g)].map((tag) => {
    const attrs = [...tag[0].matchAll(/data-umami-event(?:-([a-z]+))?="([^"]*)"/g)]
    return attrs.map(([, key, value]) => key ? `${key}=${value}` : value).join(` `)
  })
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

  it(`puts the first screen in reading order, the video after the actions and before the proof`, async () => {
    const html = await home()
    const hooks = [
      `data-home-h1`,
      `data-home-lead`,
      `data-home-actions`,
      `data-home-video`,
      `data-home-proof`,
      `data-home-direct`,
      `data-home-promises`,
      `data-home-upwork`,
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

  it(`shows the Book buttons, linking /book, only when SCHEDULE_URL is set`, async () => {
    const href = (html: string, hook: string) => tagWith(html, hook).match(/href="([^"]*)"/)![1]
    const unset = await home()
    const set = await home(`https://meet.example.com/intro`)

    expect(href(set, `data-e2e="hero-book-call"`)).toBe(`/book`)
    expect(href(set, `data-primary-cta`)).toBe(`/book`)
    expect(unset).not.toContain(`data-e2e="hero-book-call"`)
    expect(unset).not.toContain(`data-primary-cta`)
  })

  it(`points the brief button at the form on the page, which posts nothing without JavaScript`, async () => {
    const html = await home()

    expect(BRIEF_HREF).toBe(`/book#brief`)
    // The header and the footer link to the form on `/book`, as on every page.
    const main = html.match(/<main[\s\S]*<\/main>/)![0]
    expect(tagWith(main, `data-umami-event="brief"`)).toContain(`href="#audit-form"`)
    expect(main).not.toContain(`href="/book#brief"`)
    const form = html.slice(html.indexOf(`id="audit-form"`))
    expect(form).toContain(`<h3`)
    expect(form).toContain(`Send a written brief`)
    // The button wakes with the page's code: a submit before that would put the draft in the URL.
    expect(tagWith(form, `type="submit"`)).toContain(`disabled`)
    expect(form).toMatch(/Email me your brief at <a href="mailto:hi@antonshubin\.com"/)
  })

  it(`describes the page as the old site did, with a title of at most 60 characters`, async () => {
    const html = await home()
    const title = textOf(html, `title`)

    expect(title).toBe(`Anton Shubin | Senior Full-Stack Engineer & Tech Lead`)
    expect(title.length).toBeLessThanOrEqual(60)
    expect(HOME_HEAD.title).toBe(title)
    expect(html).toContain(`content="${HOME_HEAD.description.replace(/&/g, `&amp;`)}"`)
    expect(HOME_UPDATED).toBe(`2027-01-02`)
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

  it(`lists both NeatSoft founders in the Organization, as neatsoft.dev does`, async () => {
    const html = await home()
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    const nodes = scripts.flatMap((m) => {
      const data = JSON.parse(m[1])
      return data[`@graph`] ?? [data]
    })
    const organization = nodes.find((node) => node[`@type`] === `Organization`)

    expect(organization.founder).toEqual([
      { "@id": `https://antonshubin.com/#person` },
      { "@type": `Person`, name: `Michael Distel`, url: `https://michaeldistel.com/` },
    ])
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

describe(`the home page's analytics events`, () => {
  it(`sets the events the old home set, on the same links`, async () => {
    const html = await home(`https://meet.example.com/intro`)

    // The old home's events (routes/index.tsx and the live page), in this page's source order:
    // a section's "All ..." link follows its content.
    expect(events(html)).toEqual([
      `book place=hero`,
      `brief place=hero`,
      `outbound to=youtube place=hero`,
      `cta place=hero target=/how-i-work`,
      `outbound to=upwork place=hero`,
      `outbound to=upwork`,
      `brief place=body`,
      `cta place=body target=/why-not-just-ai`,
      `cta place=body target=/work/smartlite`,
      `cta place=body target=/work/foodrazor`,
      `cta place=body target=/work/corecircle`,
      `cta place=body target=/work/sogroya`,
      `cta place=body target=/work/truth-or-dare`,
      `cta place=body target=/work`,
      `cta place=body target=/how-i-work#ownership`,
      `cta place=body target=/how-i-work#refund`,
      `cta place=body target=/how-i-work#first-milestone`,
      `cta place=body target=/how-i-work#weekly-software`,
      `cta place=body target=/how-i-work#free-bugfixes`,
      `cta place=body target=/how-i-work`,
      `cta place=card target=/catalog/strategy-call`,
      `cta place=card target=/catalog/codebase-health-audit`,
      `cta place=card target=/catalog/zero-to-production-saas-mvp`,
      `cta place=card target=/catalog/cto-advisory-retainer`,
      `cta place=body target=/catalog`,
      `book place=band`,
    ])
  })
})
