import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Foodrazor from "./routes/work/foodrazor.tsx"
import TruthOrDare from "./routes/work/truth-or-dare.tsx"
import { handler as caseHandler } from "./routes/work/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { CUSTOM_CASE_SLUGS, upperFirst } from "./content/case-page.ts"
import { dareEdges, dareFlows, dareTiers } from "./content/darechat-map.ts"
import { FOODRAZOR_POSTER } from "./content/foodrazor-tour.ts"
import { requireProject } from "./content/projects.ts"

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
    .route("/work/foodrazor", { component: view(Foodrazor) })
    .route("/work/truth-or-dare", { component: view(TruthOrDare) })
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

/** The opening tags of every `<input>` named `name`. */
function inputs(html: string, name: string): string[] {
  return [...html.matchAll(new RegExp(`<input\\b[^>]*name="${name}"[^>]*>`, `g`))].map((m) => m[0])
}

/** Every JSON-LD node on the page. */
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => JSON.parse(m[1])[`@graph`] as Record<string, unknown>[])
}

describe(`a case page with media or a map`, () => {
  for (const slug of [`foodrazor`, `truth-or-dare`]) {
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

    it(`the generic route still answers 404 for /work/${slug}`, async () => {
      const app = new App<State>()
        .use(pageMiddleware(config, () => Promise.reject(new Error(`API`)), () => true))
        .route("/work/:slug", { handler: caseHandler })
        .handler()
      const response = await app(new Request(`${config.webAppOrigin}/work/${slug}`), info)

      expect(CUSTOM_CASE_SLUGS).toContain(slug)
      expect(response.status).toBe(404)
    })
  }

  it(`/work/foodrazor's hero is the self-hosted poster in a link to the video, and nothing loads from YouTube`, async () => {
    const html = await page(`foodrazor`)

    const link = html.match(
      /<a\b[^>]*href="https:\/\/www\.youtube\.com\/watch\?v=IL3M0A7g0SE"[^>]*>[\s\S]*?<\/a>/,
    )![0]
    expect(link).toContain(`aria-label="Play video: FoodRazor video overview"`)
    const poster = link.match(/<img\b[^>]*>/)![0]
    expect(poster).toContain(`src="${FOODRAZOR_POSTER}`)
    expect(poster).toContain(`fetchpriority="high"`)
    expect(poster).not.toContain(`loading="lazy"`)
    expect(html.match(/fetchpriority="high"/g)?.length).toBe(1)
    expect(html).not.toContain(`<iframe`)
    expect(html).not.toMatch(/youtube-nocookie|ytimg|googlevideo/)
  })

  it(`/work/foodrazor counts a press on the video as demo-play through analytics.js, not an event attribute`, async () => {
    const html = await page(`foodrazor`)
    const link = html.match(/<a\b[^>]*href="https:\/\/www\.youtube\.com\/watch[^>]*>/)![0]

    expect(link).toContain(`data-analytics-press="demo-play"`)
    expect(link).not.toContain(`data-umami-event`)
  })

  it(`/work/foodrazor names the description's three verbs in the server HTML, phone first`, async () => {
    const html = await page(`foodrazor`)

    const tabs = [...html.matchAll(/role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => strip(m[1]))
    expect(tabs).toEqual([
      `1 Digitize paper invoices`,
      `2 Automating orders to suppliers`,
      `3 Tracking price fluctuations`,
    ])
    expect(strip(html)).toContain(`From a paper invoice to a price change`)
    expect(html).toContain(`src="/img/projects/foodrazor/9.webp`)
    expect(html).not.toContain(`src="/img/projects/foodrazor/3.webp`)
  })

  it(`/work/foodrazor disables the device switch in the server HTML, until the script runs`, async () => {
    const radios = inputs(await page(`foodrazor`), `foodrazor-device`)

    expect(radios.length).toBe(2)
    for (const radio of radios) expect(radio).toMatch(/\sdisabled/)
  })

  it(`/work/foodrazor numbers the phone captions within its own tour, not among all twelve`, async () => {
    const html = await page(`foodrazor`)

    const tour = html.slice(html.indexOf(`id="fr-tour-heading"`))
    const captions = [...tour.matchAll(/Screenshot (\d+) of (\d+)/g)].map((m) =>
      `${m[1]} of ${m[2]}`
    )
    // The desktop tour's two captions are in the island's props, which the browser test reads.
    expect([...new Set(captions)]).toEqual([`1 of 3`, `2 of 3`, `3 of 3`])
  })

  it(`/work/truth-or-dare has every row, box, arrow and flow sentence of the map in the server HTML`, async () => {
    const html = await page(`truth-or-dare`)
    const text = strip(html)

    expect(text).toContain(`One backend for every app`)
    for (const tier of dareTiers) {
      expect(text).toContain(tier.title)
      for (const node of tier.nodes) {
        expect(html).toContain(`data-dare-node="${node.id}"`)
        expect(text).toContain(node.label)
      }
    }
    for (const edge of dareEdges) {
      const tag = html.match(new RegExp(`<p\\b[^>]*data-dare-edge="${edge.id}"[^>]*>`))![0]
      expect(tag).toContain(`data-flows="${edge.flow}"`)
      expect(text).toContain(`${edge.from} ${edge.verb}`)
    }
    for (const flow of dareFlows) expect(text).toContain(`${flow.label}: ${flow.sentence}.`)
  })

  it(`/work/truth-or-dare picks the first flow, and every flow radio carries the case-try event`, async () => {
    const radios = inputs(await page(`truth-or-dare`), `dare-flow`)

    expect(radios.length).toBe(dareFlows.length)
    const checked = radios.filter((r) => /\schecked(?:=""|\s|>|\/)/.test(r))
    expect(checked.length).toBe(1)
    expect(checked[0]).toContain(`id="dare-flow-requests"`)
    for (const flow of dareFlows) {
      const radio = radios.find((r) => r.includes(`id="dare-flow-${flow.id}"`))!
      expect(radio).toContain(`data-umami-event="case-try"`)
      expect(radio).toContain(`data-umami-event-item="truth-or-dare"`)
      expect(radio).toContain(`data-umami-event-part="map"`)
      expect(radio).toContain(`data-umami-event-step="${flow.id}"`)
    }
  })

  it(`/work/truth-or-dare links the public API docs in a new tab and loads nothing from darechat.me`, async () => {
    const html = await page(`truth-or-dare`)

    const docs = html.match(/<a\b[^>]*data-dare-api-docs[^>]*>/)![0]
    expect(docs).toContain(`href="https://darechat.me/api"`)
    expect(docs).toContain(`target="_blank"`)
    expect(html).not.toMatch(/\b(?:src|action|data|poster)="https?:\/\/darechat\.me/)
  })

  it(`/work/truth-or-dare puts no inline <style> in the map`, async () => {
    const html = await page(`truth-or-dare`)

    const start = html.indexOf(`data-dare-map`)
    expect(start).toBeGreaterThan(0)
    expect(html.slice(start, html.indexOf(`</section>`, start))).not.toContain(`<style`)
  })
})
