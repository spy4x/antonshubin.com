import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { renderToString } from "preact-render-to-string"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Connectful from "./routes/work/connectful.tsx"
import TruthOrDare from "./routes/work/truth-or-dare.tsx"
import { handler as caseHandler } from "./routes/work/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import { define, type State } from "./utils.ts"
import { CaseFrame } from "./components/case-frame/case-frame.tsx"
import { CaseGallery } from "./components/case-frame/case-parts.tsx"
import { BRIEF_LABEL, promise } from "./content/home.ts"
import { projectTestimonials } from "./content/testimonials.ts"
import { PROJECTS, projectShortName, requireProject } from "./content/projects.ts"
import { projectStatus } from "./content/work.ts"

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

/** A project with no review, which no generic page has: the frame's no-review branch. */
const NoReview = define.page(({ state }) => (
  <CaseFrame state={state} project={requireProject(`smartlite`)} />
))

/** `/work/<slug>` as served, behind the website's middleware. */
async function serve(slug: string, scheduleUrl = `https://cal.example.com/book`) {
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
    .route("/work/connectful", { component: view(Connectful) })
    .route("/work/truth-or-dare", { component: view(TruthOrDare) })
    .route("/work/no-review", { component: view(NoReview) })
    .route("/work/:slug", { handler: caseHandler })
    .handler()
  return await app(new Request(`${config.webAppOrigin}/work/${slug}`), info)
}

async function page(slug: string, scheduleUrl?: string): Promise<string> {
  const response = await serve(slug, scheduleUrl)
  expect(response.status).toBe(200)
  return await response.text()
}

const strip = (html: string) =>
  html.replace(/<[^>]+>/g, ``).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`)
    .replace(/&quot;/g, `"`).replace(/\s+/g, ` `).trim()

/** The width of each slide of the strip from 1024px, in rem, from the row's classes. */
function stripWidths(html: string): (number | undefined)[] {
  const row = html.match(/<ul class="([^"]*)" data-gallery-strip/)![1].replaceAll(`&amp;`, `&`)
  // The library's arrows step to each slide's centre, so the row must not snap to a slide's start.
  expect(row).not.toContain(`lg:[&>li]:snap-start`)
  const rem = (selector: string): number | undefined => {
    const size = row.split(` `).find((c) => c.startsWith(`lg:[&>${selector}]:w-`))?.split(`:w-`)[1]
    return size === undefined
      ? undefined
      : size.startsWith(`[`)
      ? Number(size.slice(1, -4))
      : Number(size) / 4
  }
  return html.match(/<li\b/g)!.map((_, i) => rem(`li:nth-child(${i + 1})`) ?? rem(`li`))
}

/** Every JSON-LD node on the page. */
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => JSON.parse(m[1])[`@graph`] as Record<string, unknown>[])
}

/** The old website's `<h1>` of each page, which the old test compares after normalising " :". */
const OLD_H1: Record<string, string> = {
  connectful: `Connectful: Networking app to match like-minded people`,
  gopingu: `GoPingu: Trello-like app for marketing teams`,
  microwork: `Microwork: Classification platform for freelancers`,
  calltrack: `CallTrack: AngularJS call-analytics SaaS`,
  sajari: `Sajari: AngularJS dashboard`,
  "code-review": `Node.js API Code Review: Callbacks and code style report`,
}
const SLUGS = Object.keys(OLD_H1)

/** Words the old website's owner rewrote after these pages were first ported. */
const NEWER_WORDS: Record<string, string[]> = {
  connectful: [
    `When I thought we should build something differently, I told her why.`,
    `The founder hired me again for her next app.`,
  ],
  gopingu: [
    `I helped the client hire a team and led it through development of GoPingu, a Trello-like app for marketing teams.`,
    `Marketing teams could pick a project template from a marketplace and work on tasks together in real time.`,
  ],
  microwork: [
    `I led the frontend work on a team that took Microwork from a broken prototype to a working app.`,
    `The client brought the text classification platform to market and earned revenue.`,
  ],
  "truth-or-dare": [
    `I designed the backend for DareChat, a real-time multiplayer game for Russian speakers.`,
    `The game checked uploaded pictures automatically.`,
  ],
}

describe(`a client case page`, () => {
  for (const [slug, sentences] of Object.entries(NEWER_WORDS)) {
    it(`/work/${slug} says the old site's current words`, async () => {
      const words = strip(await page(slug))

      for (const sentence of sentences) expect(words).toContain(sentence)
    })
  }

  for (const slug of SLUGS) {
    it(`/work/${slug} has one <h1> equal to the old site's`, async () => {
      const html = await page(slug)

      const h1s = html.match(/<h1[\s\S]*?<\/h1>/g) ?? []
      expect(h1s.length).toBe(1)
      expect(strip(h1s[0]!).replace(` :`, `:`)).toBe(OLD_H1[slug])
    })

    it(`/work/${slug} declares the old JSON-LD: one project node, the person, the site, the trail`, async () => {
      const html = await page(slug)
      const nodes = jsonLd(html)

      const project = nodes.filter((n) => n[`@type`] === `CreativeWork`)
      expect(project.length).toBe(1)
      expect(project[0][`@id`]).toBe(`https://antonshubin.com/work/${slug}#project`)
      expect(project[0].author).toEqual({ "@id": `https://antonshubin.com/#person` })
      expect(project[0].creator).toEqual({ "@id": `https://antonshubin.com/#person` })
      expect(project[0].isPartOf).toEqual({ "@id": `https://antonshubin.com/#website` })
      expect(project[0].sourceOrganization).toBeUndefined()
      expect(project[0].codeRepository).toBeUndefined()
      for (const image of project[0].image as string[]) {
        expect(image.startsWith(`https://`)).toBe(true)
      }
      const crumbs = nodes.find((n) => n[`@type`] === `BreadcrumbList`)!
      const names = (crumbs.itemListElement as { name: string }[]).map((c) => c.name)
      expect(names).toEqual([`Anton Shubin`, `Work`, requireProject(slug).title])
      expect(nodes.some((n) => n[`@type`] === `Review` || n[`@type`] === `AggregateRating`))
        .toBe(false)
    })

    it(`/work/${slug} has one eager high-priority image, the hero`, async () => {
      const html = await page(slug)

      expect(html.match(/fetchpriority="high"/g)?.length).toBe(1)
      expect(html).toMatch(/<img[^>]*data-case-hero[^>]*>/)
      const hero = html.match(/<img[^>]*fetchpriority="high"[^>]*>/)![0]
      expect(hero).toContain(`data-case-hero`)
      expect(hero).toContain(`loading="eager"`)
    })

    it(`/work/${slug} says its status exactly when the project has one`, async () => {
      const html = await page(slug)

      expect(html.includes(`data-case-status`)).toBe(projectStatus(requireProject(slug)) !== null)
    })

    it(`/work/${slug} links the matching service and the brief, as the old site did`, async () => {
      const html = await page(slug)
      const service = requireProject(slug).catalogSlug
      const anchors = [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0])

      expect(html).toContain(`data-primary-cta`)
      // The fact card and the closing band each link the service; a project without one neither.
      expect(anchors.filter((a) => a.includes(`data-catalog-link="${service}"`)).length)
        .toBe(service ? 2 : 0)
      expect(strip(html).match(/Similar work today: /g)?.length ?? 0).toBe(service ? 2 : 0)
      const brief = service ? `/book?service=${service}#brief` : `/book#brief`
      expect(anchors.filter((a) => a.includes(`href="${brief}"`)).length).toBe(1)
      expect(strip(html)).toContain(BRIEF_LABEL)
    })
  }

  it(`sets the hero's srcset and sizes on code-review, gopingu, microwork and sajari only`, async () => {
    const sized = [`code-review`, `gopingu`, `microwork`, `sajari`]
    for (const slug of SLUGS) {
      const hero = (await page(slug)).match(/<img[^>]*data-case-hero[^>]*>/)![0]

      expect(hero.includes(`srcset=`)).toBe(sized.includes(slug))
      expect(hero.includes(`sizes=`)).toBe(sized.includes(slug))
    }
  })

  it(`sets no inline style, which the CSP blocks`, async () => {
    for (const slug of SLUGS) expect(await page(slug)).not.toMatch(/\sstyle=/)
  })

  it(`draws every project's strip slides at the old site's picture widths`, () => {
    const widths: Record<string, number[]> = {
      smartlite: Array(11).fill(33),
      "truth-or-dare": [32.21, 9.39, 9.39, 9.39],
      corecircle: [16, 16, 16],
      roley: Array(8).fill(16),
      sogroya: [16, 16, 16],
      connectful: [16, 16],
      gopingu: [33, 11.74, 11.75, 25.87],
      microwork: Array(6).fill(33),
      calltrack: [33, 33, 24.58, 27.42, 33, 33],
      sajari: [32.94, 32.94, 32.94, 32.94],
      "code-review": [32.8, 32.8],
    }
    // FoodRazor's page shows its pictures in a tour, never in a strip.
    for (const project of PROJECTS.filter((p) => p.slug !== `foodrazor`)) {
      const drawn = stripWidths(renderToString(<CaseGallery project={project} />))

      const hint = `${project.slug}: add the missing width class to case-parts.tsx`
      expect(drawn, hint).toEqual(widths[project.slug])
    }
  })

  it(`draws a logo made for a dark background on a dark plate in the light theme`, async () => {
    for (const slug of SLUGS) {
      const logo = (await page(slug)).match(/<img[^>]*logo\.svg[^>]*>/)![0]

      expect(logo.includes(`bg-foreground`)).toBe(
        [`connectful`, `microwork`, `code-review`].includes(slug),
      )
    }
  })

  it(`gives a project no sameAs when its link is dead, and one when it is live`, async () => {
    for (const slug of SLUGS) {
      const project = requireProject(slug)
      const node = jsonLd(await page(slug)).find((n) => n[`@type`] === `CreativeWork`)!
      expect(node.sameAs).toEqual(project.externalURLDead ? undefined : [project.externalURL])
    }
    expect(requireProject(`connectful`).externalURLDead).toBe(true)
    expect(requireProject(`code-review`).externalURLDead).toBeFalsy()
  })

  it(`leaves the closing band's heading out for the audit and names the project elsewhere`, async () => {
    const audit = strip(await page(`code-review`))
    const gopingu = strip(await page(`gopingu`))

    expect(audit).not.toContain(`Building something like`)
    expect(gopingu).toContain(
      `Building something like ${projectShortName(requireProject(`gopingu`))}?`,
    )
  })

  it(`omits Book from the closing band without a schedule URL`, async () => {
    const html = await page(`gopingu`, ``)

    expect(html).not.toContain(`data-primary-cta`)
  })

  it(`answers an unknown slug with 404 and no-store`, async () => {
    const response = await serve(`nope`)

    expect(response.status).toBe(404)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
  })

  it(`answers a slug that has a page of its own with 404 on the generic route`, async () => {
    const response = await serve(`corecircle`)

    expect(response.status).toBe(404)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
  })

  it(`lets a browser keep a project page but revalidate it`, async () => {
    const response = await serve(`gopingu`)

    expect(response.headers.get(`cache-control`)).toBe(`no-cache`)
  })
})

describe(`a case page's reviews`, () => {
  it(`shows both of Connectful's reviews in full and links the founder's other product`, async () => {
    const html = await page(`connectful`)

    const reviews = projectTestimonials(`connectful`)
    expect(reviews.length).toBe(2)
    const text = strip(html)
    for (const review of reviews) {
      for (const paragraph of review.quote.split(/\n+/)) expect(text).toContain(paragraph)
    }
    expect(html.match(/data-same-founder[\s\S]*?<\/section>/)![0]).toContain(
      `href="/work/corecircle"`,
    )
  })

  it(`shows a project's review once, then its excerpt as the pull quote`, async () => {
    const html = await page(`gopingu`)

    const [review] = projectTestimonials(`gopingu`)
    expect(html.match(/data-project-reviews/g)?.length).toBe(1)
    expect(html.match(/data-pull-quote/g)?.length).toBe(1)
    expect(strip(html)).toContain(review.excerpt)
  })

  it(`has no quote and no review markup on a project without a review`, async () => {
    // Every project with a generic page has a review, so the frame is rendered for SmartLite.
    expect(projectTestimonials(`smartlite`)).toEqual([])
    const html = await page(`no-review`)

    expect(html).not.toContain(`<blockquote`)
    expect(html).not.toContain(`data-project-reviews`)
    expect(html).not.toContain(`data-pull-quote`)
    expect(html).not.toContain(`"Review"`)
    expect(strip(html)).toContain(`Building something like SmartLite?`)
    expect(strip(html)).toContain(promise(`refund`).title)
  })

  it(`does not link a project to a same-founder page when it has none`, async () => {
    const html = await page(`gopingu`)

    expect(html).not.toContain(`data-same-founder`)
  })
})
