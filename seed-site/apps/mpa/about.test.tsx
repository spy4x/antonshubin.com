import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App, asset } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import About, { ABOUT_HEAD, ABOUT_UPDATED } from "./routes/[[lang]]/about.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { ABOUT_NAME, ABOUT_STEPS } from "./content/about.ts"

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

/** The About page as served, behind the website's middleware, with `scheduleUrl` set or not. */
async function about(scheduleUrl?: string): Promise<string> {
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
    .route("{/:lang}?/about", { component: view(About) })
    .handler()
  const response = await app(new Request(`${config.webAppOrigin}/about`), info)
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

/** Every node of the page's JSON-LD graphs, flattened. */
function jsonLdNodes(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => {
      const data = JSON.parse(m[1])
      return data["@graph"] ?? [data]
    })
}

/** The part of the page between the first `id` attribute and the next `</section>`. */
function section(html: string, id: string): string {
  const start = html.indexOf(`aria-labelledby="${id}"`)
  if (start < 0) throw new Error(`no section ${id}`)
  return html.slice(start, html.indexOf(`</section>`, start))
}

/** Each `data-umami-event*` set inside `<main>`, as `event key=value ...`, in page order. */
function events(html: string): string[] {
  const main = html.match(/<main[\s\S]*?<\/main>/)![0]
  return [...main.matchAll(/<(?:a|button)\s[^>]*data-umami-event[^>]*>/g)].map((tag) => {
    const attrs = [...tag[0].matchAll(/data-umami-event(?:-([a-z]+))?="([^"]*)"/g)]
    return attrs.map(([, key, value]) => key ? `${key}=${value}` : value).join(` `)
  })
}

describe(`the About page`, () => {
  it(`says the name in its one <h1>`, async () => {
    const html = await about()

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(textOf(html, `h1`)).toBe(ABOUT_NAME)
    expect(ABOUT_NAME).toBe(`About Anton Shubin`)
  })

  it(`puts the first screen in reading order: lead, role line, portrait, fact card`, async () => {
    const html = await about()
    const hooks = [
      `<h1`,
      `data-about-lead`,
      `data-about-role`,
      `data-about-portrait`,
      `data-about-facts`,
    ]
    const at = hooks.map((hook) => html.indexOf(hook))

    expect(at.every((index) => index >= 0), hooks.filter((_, i) => at[i] < 0).join()).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(textOf(html.match(/<p[^>]*data-about-lead[^>]*>[\s\S]*?<\/p>/)![0], `p`)).toBe(
      `I'm Anton. I've built software since 2010 and worked with clients directly since 2013. ` +
        `Today I build greenfield SaaS, solo or with a team of senior developers from my own ` +
        `pool, and cover full-stack, DevOps and architecture.`,
    )
    expect(tagWith(html, `data-costs-arrow`)).toBeDefined()
    expect(tagWith(html, `data-about-role`)).toBeDefined()
    expect(html).toContain(`href="/catalog"`)
  })

  it(`shows the portrait as the page's one eager, high-priority image`, async () => {
    const html = await about()
    const main = html.match(/<main[\s\S]*?<\/main>/)![0]
    const img = tagWith(main, `data-about-portrait`)

    expect(main.match(/fetchpriority="high"/g)?.length).toBe(1)
    expect(img).toContain(`fetchpriority="high"`)
    expect(img).toContain(`loading="eager"`)
    expect(img).toContain(`alt="Anton Shubin"`)
    expect(main.match(/loading="lazy"/g)?.length).toBe(1)
  })

  it(`shows Book in the fact card and the closing band, only when SCHEDULE_URL is set`, async () => {
    const set = await about(`https://meet.example.com/intro`)
    const unset = await about()

    expect(events(set).filter((event) => event.startsWith(`book`))).toEqual([
      `book place=card`,
      `book place=band`,
    ])
    expect(tagWith(set, `data-about-book`)).toContain(`href="/book"`)
    expect(events(unset).filter((event) => event.startsWith(`book`))).toEqual([])
    expect(unset).not.toContain(`data-about-book`)
    expect(unset).not.toContain(`data-primary-cta`)
  })

  it(`lists the facts of the card, with Upwork's figures and their note`, async () => {
    const html = await about()
    const facts = html.match(/<aside[^>]*data-about-facts[\s\S]*?<\/aside>/)![0]
    const text = facts.replace(/<[^>]+>/g, ` `).replace(/\s+/g, ` `)

    expect(facts).toContain(`aria-label="About facts"`)
    expect(text).toContain(`Based in Singapore (UTC+8)`)
    expect(text).toContain(`Software since 2010`)
    expect(text).toContain(`Freelance since 2013`)
    expect(text).toContain(`NeatSoft PTE LTD`)
    expect(text).toContain(`Expert-Vetted · 100% Job Success · 80 jobs`)
    expect(facts).toContain(`data-note-ref="upwork-profile"`)
  })

  it(`describes the page as the old site did`, async () => {
    const html = await about()
    const title = textOf(html, `title`)

    expect(title).toBe(`About Anton Shubin — Senior Full-Stack Engineer & Tech Lead`)
    expect(ABOUT_HEAD.title).toBe(title)
    expect(ABOUT_HEAD.description).toBe(
      `Software developer since 2010, freelancing since 2013, co-founder and CEO of NeatSoft PTE LTD in Singapore. Based in Singapore.`,
    )
    expect(html).toContain(`content="${ABOUT_HEAD.description}"`)
    expect(html).toContain(`<meta property="og:type" content="profile"`)
    expect(html).toContain(`content="https://www.example.com${asset(`/og/about.png`)}"`)
    expect(ABOUT_UPDATED).toBe(`2026-12-20`)
  })

  it(`writes the one ProfilePage about the Person, a breadcrumb, and no review or rating`, async () => {
    const html = await about()
    const nodes = jsonLdNodes(html)
    const profile = nodes.find((node) => node["@type"] === `ProfilePage`)!
    const crumbs = nodes.find((node) => node["@type"] === `BreadcrumbList`)!
    const person = nodes.find((node) => node["@type"] === `Person`)!

    expect(nodes.filter((node) => node["@type"] === `ProfilePage`).length).toBe(1)
    expect(profile.mainEntity).toEqual({ "@id": `https://antonshubin.com/#person` })
    expect(profile.name).toBe(ABOUT_NAME)
    expect(profile.breadcrumb).toEqual({ "@id": crumbs["@id"] })
    expect((crumbs.itemListElement as { name: string }[]).map((item) => item.name)).toEqual([
      `Anton Shubin`,
      `About`,
    ])
    expect((person.homeLocation as { name: string }).name).toBe(`Singapore`)
    expect(person.sameAs).toContain(`https://www.youtube.com/@anton-shubin-live`)
    expect(nodes.map((node) => node["@type"]).sort()).toEqual(
      [`BreadcrumbList`, `Organization`, `Person`, `ProfilePage`, `WebSite`],
    )
    for (const type of [`Review`, `AggregateRating`, `WebPage`]) {
      expect(html, type).not.toContain(`"${type}"`)
    }
  })

  it(`tells the story in four dated steps and links the longer story`, async () => {
    const html = await about()

    expect(ABOUT_STEPS.map((step) => step.when)).toEqual([`2010`, `2013`, `Later`, `Today`])
    expect(html.match(/data-about-step/g)?.length).toBe(ABOUT_STEPS.length)
    expect(html).toContain(`href="/blog/from-office-job-to-freelance-to-my-startups"`)
    for (const href of [`/infrastructure`, `/tools`, `/tools/pursekin`, `/pay`, `/how-i-work`]) {
      expect(html, href).toContain(`href="${href}"`)
    }
  })

  it(`shows the two client reviews, and each section by its id`, async () => {
    const html = await about()

    expect(section(html, `about-reviews`).match(/<figure[ >]/g)?.length).toBe(2)
    for (
      const id of [`about-story`, `about-reviews`, `about-run`, `about-outside`, `about-paying`]
    ) {
      expect(html, id).toContain(`id="${id}"`)
    }
  })

  it(`names no income, loan, 80/20 split, exit goal or money amount`, async () => {
    const text = textOf(await about(), `main`).toLowerCase()

    for (const word of [`quit`, `exit`, `loan`, `income`, `salary`]) {
      expect(text, word).not.toMatch(new RegExp(`\\b${word}\\b`))
    }
    for (const phrase of [`80/20`, `80%`, `per month`, `leave freelance`]) {
      expect(text, phrase).not.toContain(phrase)
    }
    expect(text).not.toMatch(/[$€£]\s?\d|\d\s?(usd|eur|dollars?|euros?)\b|\d\s?k\b/)
  })
})

describe(`the About page's analytics events`, () => {
  it(`sets the old About's events on the same links, plus the home band's brief event`, async () => {
    const html = await about(`https://meet.example.com/intro`)

    expect(events(html)).toEqual([
      `cta place=top target=/catalog`,
      `outbound to=neatsoft`,
      `outbound to=upwork`,
      `book place=card`,
      `cta place=card target=/how-i-work`,
      `cta place=body target=/blog/from-office-job-to-freelance-to-my-startups`,
      `cta place=body target=/infrastructure`,
      `cta place=body target=/tools`,
      `cta place=body target=/tools/pursekin`,
      `outbound to=youtube`,
      `cta place=body target=/pay`,
      `book place=band`,
      `brief place=band`,
      `cta place=band target=/how-i-work`,
    ])
  })
})
