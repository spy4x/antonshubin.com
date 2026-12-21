import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Corecircle from "./routes/work/corecircle.tsx"
import Roley from "./routes/work/roley.tsx"
import Smartlite from "./routes/work/smartlite.tsx"
import Sogroya from "./routes/work/sogroya.tsx"
import { handler as caseHandler } from "./routes/work/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { CUSTOM_CASE_SLUGS, upperFirst } from "./content/case-page.ts"
import { requireProject } from "./content/projects.ts"
import { projectTestimonials } from "./content/testimonials.ts"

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

/** `/work/<slug>` as served by its own route, behind the website's middleware. */
async function serve(slug: string): Promise<Response> {
  const app = new App<State>()
    .use(
      pageMiddleware(
        { ...config, scheduleUrl: `https://cal.example.com/book` },
        () => Promise.reject(new Error(`API`)),
        () => true,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/work/sogroya", { component: view(Sogroya) })
    .route("/work/roley", { component: view(Roley) })
    .route("/work/smartlite", { component: view(Smartlite) })
    .route("/work/corecircle", { component: view(Corecircle) })
    .route("/work/:slug", { handler: caseHandler })
    .handler()
  return await app(new Request(`${config.webAppOrigin}/work/${slug}`), info)
}

async function page(slug: string): Promise<string> {
  const response = await serve(slug)
  expect(response.status).toBe(200)
  return await response.text()
}

const strip = (html: string) =>
  html.replace(/<[^>]+>/g, ` `).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`)
    .replace(/&quot;/g, `"`).replace(/\s+/g, ` `).trim()

/** The markup of the element whose opening tag holds `marker`, up to its first closing `tag`. */
function region(html: string, marker: string, tag: string): string {
  const at = html.indexOf(marker)
  expect(at).toBeGreaterThan(0)
  const start = html.indexOf(`>`, at) + 1
  return html.slice(start, html.indexOf(`</${tag}>`, start))
}

/** The names of the tour's tabs, as a reader sees them. */
function tabs(html: string): string[] {
  return [...html.matchAll(/role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => strip(m[1]))
}

/** Every JSON-LD node on the page. */
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => JSON.parse(m[1])[`@graph`] as Record<string, unknown>[])
}

const SLUGS = [`sogroya`, `roley`, `smartlite`, `corecircle`]

describe(`a screen-tour case page`, () => {
  for (const slug of SLUGS) {
    it(`/work/${slug} answers 200 with the old site's <h1>: the title, then the kind line`, async () => {
      const html = await page(slug)
      const project = requireProject(slug)

      const h1s = html.match(/<h1[\s\S]*?<\/h1>/g) ?? []
      expect(h1s.length).toBe(1)
      expect(strip(h1s[0]!).replace(` :`, `:`)).toBe(
        `${project.title}: ${upperFirst(project.kind!)}`,
      )
    })

    it(`/work/${slug} declares the project's CreativeWork node and no review markup`, async () => {
      const nodes = jsonLd(await page(slug))

      const projects = nodes.filter((n) => n[`@type`] === `CreativeWork`)
      expect(projects.length).toBe(1)
      expect(projects[0][`@id`]).toBe(`https://antonshubin.com/work/${slug}#project`)
      expect(projects[0].name).toBe(requireProject(slug).title)
      expect(nodes.some((n) => n[`@type`] === `Review` || n[`@type`] === `AggregateRating`))
        .toBe(false)
    })

    it(`/work/${slug} offers Book and sets no inline style`, async () => {
      const html = await page(slug)

      expect(html).toContain(`data-primary-cta`)
      expect(html).not.toMatch(/\sstyle=/)
    })

    it(`the generic route still answers 404 for /work/${slug}`, async () => {
      const app = new App<State>()
        .use(
          pageMiddleware(config, () => Promise.reject(new Error(`API`)), () => true),
        )
        .route("/work/:slug", { handler: caseHandler })
        .handler()
      const response = await app(new Request(`${config.webAppOrigin}/work/${slug}`), info)

      expect(CUSTOM_CASE_SLUGS).toContain(slug)
      expect(response.status).toBe(404)
    })
  }

  for (const slug of [`sogroya`, `roley`, `smartlite`]) {
    it(`/work/${slug} shows its tour in the hero's media slot, with the one high-priority image`, async () => {
      const html = await page(slug)

      const media = region(html, `data-case-hero-media`, `header`)
      expect(media).toContain(`role="tablist"`)
      expect(html).not.toMatch(/data-case-hero(?![-\w])/)
      expect(html.match(/fetchpriority="high"/g)?.length).toBe(1)
    })
  }

  it(`/work/sogroya steps through the four screens, each line in the server HTML`, async () => {
    const tour = region(await page(`sogroya`), `aria-labelledby="case-tour"`, `section`)

    expect(strip(tour)).toContain(`The four steps`)
    expect(tabs(tour)).toEqual([`1 Home`, `2 Consent`, `3 Schedule`, `4 Download`])
    for (
      const line of [
        `Five languages: English, French, German, Portuguese and Japanese.`,
        `Privacy consent.`,
        `Dose, day and time selection.`,
        `In-browser ICS generation for mobile and desktop calendars.`,
      ]
    ) {
      expect(strip(tour)).toContain(line)
    }
    expect(tour).toContain(`/img/projects/sogroya/01-home.webp`)
  })

  it(`/work/roley is a numbered phone tour whose lines are in the HTML and whose captions drop (mobile)`, async () => {
    const html = await page(`roley`)
    const tour = region(html, `aria-labelledby="case-tour"`, `section`)

    expect(strip(tour).startsWith(`Make a movie in four steps`)).toBe(true)
    expect(tabs(tour)).toEqual([
      `1 Pick a script`,
      `2 Record scene by scene`,
      `3 Let the app stitch it`,
      `4 Watch the movie`,
    ])
    for (
      const line of [
        `Physical craft boxes of scripts, props and costumes pair with the app.`,
        `The digital recorder films one scene at a time.`,
        `An ffmpeg.wasm video pipeline stitches the clips into a finished movie, with intro and ending credits and 50+ transitions.`,
        `The finished movie.`,
      ]
    ) {
      expect(strip(tour)).toContain(line)
    }
    expect(tour).toContain(`>Scripts<`)
    expect(tour).not.toContain(`(mobile)`)
    expect(html).not.toContain(`data-gallery-strip`)
  })

  it(`/work/roley keeps the ending in the lead and says the disclosure once, above the tabs`, async () => {
    const html = await page(`roley`)
    const disclosure =
      `The screenshots on this page are a portfolio re-imagination I built later; the original client's branding wasn't mine to share.`
    const tour = region(html, `aria-labelledby="case-tour"`, `section`)

    expect(strip(region(html, `data-project-lead`, `p`))).toContain(
      `changed course to an offline business`,
    )
    expect(tour.indexOf(`data-case-disclosure`)).toBeGreaterThan(0)
    expect(tour.indexOf(`data-case-disclosure`)).toBeLessThan(tour.indexOf(`role="tablist"`))
    expect(strip(html.slice(html.indexOf(`<main`))).split(disclosure).length - 1).toBe(1)
  })

  it(`/work/smartlite lists all 12 screens grouped by job, with their lines in the HTML`, async () => {
    const html = await page(`smartlite`)
    const tour = region(html, `aria-labelledby="case-tour"`, `section`)

    expect(tabs(tour)).toEqual([
      `Dashboard`,
      `Alerts`,
      `Lampboxes`,
      `Gateways`,
      `Sensors`,
      `Schedules`,
      `Zones`,
      `Users`,
      `Regions`,
      `Lamp profiles`,
      `Admin settings`,
      `Profile`,
    ])
    const groups = [...tour.matchAll(/id="smartlite-[a-z-]+-group"[^>]*>([^<]*)</g)].map((m) =>
      m[1]
    )
    expect(groups).toEqual([`Monitoring`, `Devices`, `Automation`, `Admin`])
    for (
      const line of [
        `A geographic map of every pole. The poles, their names and the counts shown are invented, over a different park: I'm not allowed to show real items and positions for security reasons. The map is OpenStreetMap, © OpenStreetMap contributors.`,
        `Failure detection with automatic alerts through PWA push, Telegram and WhatsApp.`,
        `Pole state and sensor readings, live over MQTT.`,
        `Motion and ambient-light triggers.`,
        `Scheduled automation: by time of day, triggered by a sensor, or by manual override.`,
        `Four roles (admin, supervisor, operator, viewer) and TOTP 2FA.`,
        `Some details are blacked out in these screenshots.`,
      ]
    ) {
      expect(strip(tour)).toContain(line)
    }
    expect(html).not.toContain(`data-gallery-strip`)
  })

  it(`/work/smartlite explains how a click reaches a pole in four steps, between the tour and What I built`, async () => {
    const html = await page(`smartlite`)
    const flow = region(html, `data-case-flow`, `section`)

    const names = [...region(flow, `<ol`, `ol`).matchAll(/<h3[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(names).toEqual([`Operator web app`, `Backend`, `Lamp pole`, `Every open dashboard`])
    expect(strip(flow)).toContain(`PostgreSQL LISTEN/NOTIFY`)
    expect(html.indexOf(`aria-labelledby="case-tour"`)).toBeLessThan(html.indexOf(`data-case-flow`))
    expect(html.indexOf(`data-case-flow`)).toBeLessThan(html.indexOf(`id="project-built"`))
  })

  it(`/work/corecircle opens on the client's review word for word, once, before What I built`, async () => {
    const html = await page(`corecircle`)
    const review = projectTestimonials(`corecircle`).find((t) => t.id === `corecircle-1`)!
    const story = strip(region(html, `data-case-story`, `section`))

    expect(story).toContain(`When the app broke for its users`)
    for (const para of review.quote.split(/\n+/)) {
      expect(story).toContain(para.replace(/\s+/g, ` `))
    }
    expect(strip(html).split(review.quote.split(/\n+/).at(-1)!.replace(/\s+/g, ` `)).length - 1)
      .toBe(1)
    expect(strip(html)).not.toContain(`What Nastassia Ponomarenko said`)
    expect(html.indexOf(`data-case-story`)).toBeLessThan(html.indexOf(`id="project-built"`))
  })

  it(`/work/corecircle shows its four screens as a plain-frame tour with no hero picture`, async () => {
    const html = await page(`corecircle`)

    expect(tabs(html)).toEqual([`Feed`, `Create workout`, `Profile`, `Discover`])
    expect(html).toContain(`aria-label="Corecircle screens"`)
    expect(html).not.toMatch(/data-case-hero(?![-\w])/)
    expect(html).not.toContain(`fetchpriority="high"`)
    expect(html).not.toContain(`rounded-[2.5rem]`)
  })

  it(`/work/corecircle links Connectful under The same founder, twice`, async () => {
    const part = region(await page(`corecircle`), `data-same-founder`, `section`)

    expect(part).toContain(`href="/work/connectful"`)
    expect(strip(part)).toContain(`The same founder, twice`)
  })
})

describe(`the case frame's hero slot`, () => {
  it(`puts the page's own media in data-case-hero-media and leaves out the hero picture`, async () => {
    const html = await page(`sogroya`)

    expect(html).toContain(`<div data-case-hero-media class="mt-8">`)
    expect(html).not.toMatch(/<img[^>]*data-case-hero[\s>]/)
  })
})
