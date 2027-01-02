import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Book from "./routes/[[lang]]/book.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { INVOICE_NOTE } from "./content/about.ts"
import { BOOK_HEADING, BOOK_UPDATED, bookHead } from "./content/book.ts"
import { PROMISES } from "./content/home.ts"
import { SITE_PAGES } from "./pages.ts"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const SCHEDULE_URL = "https://meet.example.com/intro"
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The booking page as served behind the website's middleware, with `scheduleUrl` set or not. */
async function book(
  scheduleUrl?: string,
  path = "/book",
): Promise<{ status: number; html: string; location: string | null }> {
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
    .route("{/:lang}?/book", { component: view(Book) })
    .handler()
  const response = await app(
    new Request(`${config.webAppOrigin}${path}`, { redirect: "manual" }),
    info,
  )
  return {
    status: response.status,
    html: await response.text(),
    location: response.headers.get("location"),
  }
}

/** The text inside the first `<tag>`, tags stripped and white space collapsed. */
function textOf(html: string, tag: string): string {
  const match = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))
  if (!match) throw new Error(`no <${tag}>`)
  return match[0].replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).replace(/\s+/g, ` `).trim()
}

/** The opening tag of the first element carrying `attr`, or a failure that names the hook. */
function tagWith(html: string, attr: string): string {
  const match = html.match(new RegExp(`<[a-z0-9]+\\s[^>]*${attr}[^>]*>`))
  if (!match) throw new Error(`no element has ${attr}`)
  return match[0]
}

/** Every node of the page's JSON-LD graphs, flattened. */
function jsonLdNodes(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => {
      const data = JSON.parse(m[1])
      return data["@graph"] ?? [data]
    })
}

/** The content of the `<meta name="...">` or `<meta property="...">` named `name`. */
function metaContent(html: string, name: string): string | undefined {
  return html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`))?.[1]
    ?.replaceAll(`&amp;`, `&`)
}

describe(`the booking page with a scheduler`, () => {
  it(`says the old heading, then the calendar box, the new-tab link and the booking facts`, async () => {
    const { status, html } = await book(SCHEDULE_URL)

    expect(status).toBe(200)
    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(textOf(html, `h1`)).toBe(`Book a free 30-minute intro call`)
    expect(html).toContain(`No pitch, just advice.`)
    const hooks = [
      `<h1`,
      `id="book"`,
      `data-meet-embed="loading"`,
      `data-calendar-newtab`,
      `data-booking-facts`,
    ]
    const at = hooks.map((hook) => html.indexOf(hook))
    expect(at.every((index) => index >= 0), hooks.filter((_, i) => at[i] < 0).join()).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(tagWith(html, `id="book"`)).toContain(`aria-label="Booking calendar"`)
    const link = tagWith(html, `data-calendar-newtab`)
    expect(link).toContain(`href="${SCHEDULE_URL}"`)
    expect(link).toContain(`target="_blank"`)
    expect(link).toContain(`data-umami-event="book"`)
    expect(html).toContain(`Open the calendar in a new tab`)
  })

  it(`names the iframe only after hydration: the server HTML holds none`, async () => {
    const { html } = await book(SCHEDULE_URL)

    expect(html).not.toContain(`<iframe`)
  })

  it(`holds no style attribute, which the page's policy (style-src 'self') refuses`, async () => {
    const { html } = await book(SCHEDULE_URL)

    expect(html).not.toMatch(/<[^>]+ style=/)
  })

  it(`preconnects to the scheduler's origin, and fetches nothing else from it`, async () => {
    const { html } = await book(SCHEDULE_URL)

    expect(html).toContain(`<link rel="preconnect" href="https://meet.example.com"`)
    expect(html.match(/<link\b[^>]*meet\.example\.com[^>]*>/g)?.length).toBe(1)
  })

  it(`shows the contact side panel: photo, name, role, time zone, email, Telegram, Upwork and invoicing`, async () => {
    const { html } = await book(SCHEDULE_URL)
    const panel = html.match(/<aside[^>]*data-contact-facts[\s\S]*?<\/aside>/)![0]

    expect(panel).toContain(`aria-label="Contact details"`)
    expect(panel).toContain(`alt="Photo of Anton Shubin"`)
    // Three times its 64 px box, so a phone screen shows it sharp (Lighthouse "image size").
    expect(tagWith(panel, `alt="Photo of Anton Shubin"`)).toContain(`src="/img/photo-192.webp`)
    expect(textOf(panel, `aside`)).toContain(`Anton ShubinSenior Full-Stack Engineer & Tech Lead`)
    expect(textOf(panel, `aside`)).toContain(`Time zoneUTC+8`)
    expect(panel).toContain(`href="mailto:hi@antonshubin.com"`)
    expect(panel).toContain(`href="https://t.me/spy4x"`)
    expect(panel).toContain(`href="https://www.upwork.com/freelancers/ashubin"`)
    expect(textOf(panel, `aside`)).toContain(INVOICE_NOTE)
  })

  it(`says what follows the call and quotes one client`, async () => {
    const { html } = await book(SCHEDULE_URL)
    const after = html.match(/<ol[^>]*data-after-call[\s\S]*?<\/ol>/)![0]

    expect(html).toContain(`>After the call<`)
    const titles = [...after.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1])
    expect(titles).toEqual([
      `We talk`,
      ...[`first-milestone`, `ownership`].map((id) => PROMISES.find((p) => p.id === id)!.title),
    ])
    const quote = html.match(/<div[^>]*data-contact-quote[\s\S]*?<\/figure>/)![0]
    expect(quote).toContain(`Nastassia Ponomarenko`)
    expect(quote).toContain(`remarkable tech lead for my first app`)
    expect(quote).toContain(`href="/work/connectful"`)
    expect(quote).toContain(`2020–2021`)
  })

  it(`offers the written brief under the calendar, and two links that lead to it`, async () => {
    const { html } = await book(SCHEDULE_URL)

    expect(tagWith(html, `data-umami-event="brief"`)).toContain(`href="#brief"`)
    expect(tagWith(html, `data-contact-skip`)).toContain(`href="#brief"`)
    const brief = html.slice(html.indexOf(`<section id="brief"`))
    expect(textOf(brief, `h2`)).toBe(`Prefer writing?`)
    expect(textOf(brief, `section`)).toContain(
      `I'll write back with 3 concrete architectural improvements`,
    )
    expect(tagWith(brief, `id="lead-stack"`)).toContain(`<textarea`)
    expect(brief).toMatch(/Email me your brief at <a href="mailto:hi@antonshubin\.com"/)
    expect(brief).not.toContain(`About:`)
  })

  it(`starts the brief with the service in the address, and ignores one the site does not sell`, async () => {
    const known = (await book(SCHEDULE_URL, `/book?service=codebase-health-audit`)).html
    expect(known).toMatch(/<textarea[^>]*>About: [^<]+/)

    const unknown = (await book(SCHEDULE_URL, `/book?service=%3Cb%3Efree%3C/b%3E`)).html
    expect(unknown).not.toContain(`About:`)
    expect(unknown).not.toContain(`free</b>`)
  })

  it(`asks for the paid session, with its price, when the address names it`, async () => {
    for (const scheduleUrl of [SCHEDULE_URL, undefined]) {
      const { html } = await book(scheduleUrl, `/book?service=strategy-call`)
      expect(textOf(html, `h1`)).toBe(
        scheduleUrl ? BOOK_HEADING : `Request a strategy session`,
      )
      expect(html).toContain(`Request a strategy session`)
      expect(html).toMatch(/The 60-minute session costs \$\d+\. Tell me what you/)
    }
  })

  it(`has the old title, description, canonical address, and one language at every address`, async () => {
    const { html } = await book(SCHEDULE_URL)

    expect(html).toContain(`<title>Contact Anton Shubin: book a free 30-minute call</title>`)
    expect(metaContent(html, `description`)).toBe(
      `Book a free 30-minute intro call with Anton Shubin, senior full-stack engineer and tech lead, or write by email or Telegram. Invoices via NeatSoft PTE LTD, Singapore.`,
    )
    expect(html).toContain(`<link rel="canonical" href="${config.webAppOrigin}/book"`)
    expect(html).not.toContain(`hreflang=`)
    expect(html).not.toContain(`noindex`)
  })

  it(`describes the site's graph, a contact page about the person and a breadcrumb ending in Contact`, async () => {
    const nodes = jsonLdNodes((await book(SCHEDULE_URL)).html)

    expect(nodes.map((node) => node["@type"])).toEqual(
      expect.arrayContaining([
        `WebSite`,
        `Person`,
        `Organization`,
        `ContactPage`,
        `BreadcrumbList`,
      ]),
    )
    const contact = nodes.find((node) => node["@type"] === `ContactPage`)!
    expect(contact["about"]).toEqual({ "@id": `https://antonshubin.com/#person` })
    expect(contact["name"]).toBe(`Contact Anton Shubin: book a free 30-minute call`)
    const breadcrumb = nodes.find((node) => node["@type"] === `BreadcrumbList`)!
    expect((breadcrumb["itemListElement"] as { name: string }[]).map((item) => item.name).at(-1))
      .toBe(`Contact`)
    expect(contact["breadcrumb"]).toEqual({ "@id": breadcrumb["@id"] })
    expect(nodes.some((node) => [`Review`, `AggregateRating`].includes(String(node["@type"]))))
      .toBe(
        false,
      )
  })

  it(`redirects /book/ to /book`, async () => {
    const { status, location } = await book(SCHEDULE_URL, `/book/`)

    expect(status).toBe(301)
    expect(location).toBe(`/book`)
  })
})

describe(`the booking page without a scheduler`, () => {
  it(`leads with the written brief and shows the contact panel`, async () => {
    const { status, html } = await book()

    expect(status).toBe(200)
    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(textOf(html, `h1`)).toBe(`Send a written brief`)
    expect(tagWith(html, `id="brief"`)).toContain(`aria-label="Written brief"`)
    expect(tagWith(html, `id="lead-stack"`)).toContain(`<textarea`)
    expect(html).toMatch(/Email me your brief at <a href="mailto:hi@antonshubin\.com"/)
    const panel = html.match(/<aside[^>]*data-contact-facts[\s\S]*?<\/aside>/)![0]
    expect(panel).toContain(`href="mailto:hi@antonshubin.com"`)
    expect(panel).toContain(`href="https://t.me/spy4x"`)
  })

  it(`renders no calendar, no iframe, no new-tab link, no "After the call", no quote and no preconnect`, async () => {
    const { html } = await book()

    for (
      const gone of [
        `data-meet-embed`,
        `<iframe`,
        `data-calendar-newtab`,
        `id="book"`,
        `data-booking-facts`,
        `After the call`,
        `data-contact-quote`,
        `rel="preconnect"`,
        `No pitch, just advice.`,
      ]
    ) expect(html, gone).not.toContain(gone)
  })

  it(`has the no-booking title and description`, async () => {
    const { html } = await book()

    expect(html).toContain(`<title>Contact Anton Shubin</title>`)
    expect(metaContent(html, `description`)).toBe(
      `Send a written brief to Anton Shubin, senior full-stack engineer and tech lead, or write by email or Telegram. Invoices via NeatSoft PTE LTD, Singapore.`,
    )
  })

  it(`still ends its breadcrumb in Contact`, async () => {
    const nodes = jsonLdNodes((await book()).html)
    const breadcrumb = nodes.find((node) => node["@type"] === `BreadcrumbList`)!

    expect((breadcrumb["itemListElement"] as { name: string }[]).at(-1)?.name).toBe(`Contact`)
  })
})

describe(`the booking page's place in the site`, () => {
  it(`is listed once, in English only, with the booking head and its update date`, () => {
    const entries = SITE_PAGES.filter(({ path }) => path === `/book`)

    expect(entries.length).toBe(1)
    expect(entries[0].oneLanguage).toBe(true)
    expect(entries[0].title).toBe(bookHead(true).title)
    expect(entries[0].description).toBe(bookHead(true).description)
    expect(entries[0].updated).toBe(BOOK_UPDATED)
  })
})
