import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Infrastructure, {
  INFRASTRUCTURE_HEAD,
  INFRASTRUCTURE_UPDATED,
} from "./routes/[[lang]]/infrastructure.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { requireOffer } from "./content/home.ts"
import { requireProject } from "./content/projects.ts"
import {
  INFRA_EDGES,
  INFRA_LANES,
  INFRA_LAYERS,
  INFRA_NODES,
  infraNode,
  INFRASTRUCTURE_H1,
  INFRASTRUCTURE_TITLE,
  laneConnections,
  LIVE_LINKS,
  liveHref,
  mentionedToolIds,
} from "./content/infrastructure.ts"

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

/** The page as served, behind the website's middleware, with `scheduleUrl` set or not. */
async function infra(scheduleUrl?: string): Promise<string> {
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
    .route("{/:lang}?/infrastructure", { component: view(Infrastructure) })
    .handler()
  const response = await app(new Request(`${config.webAppOrigin}/infrastructure`), info)
  expect(response.status).toBe(200)
  return await response.text()
}

/** Tags stripped, the entities the renderer writes decoded and white space collapsed. */
function plain(html: string): string {
  return html.replace(/<[^>]+>/g, ` `).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`)
    .replace(/&quot;/g, `"`).replace(/\s+/g, ` `).trim()
}

/** The text inside the first `<tag>`. */
function textOf(html: string, tag: string): string {
  const match = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))
  if (!match) throw new Error(`no <${tag}>`)
  return plain(match[0])
}

/** The part of the page from `marker` to the next `end`; a missing marker fails by name. */
function slice(html: string, marker: string, end: string): string {
  const start = html.indexOf(marker)
  if (start < 0) throw new Error(`no ${marker}`)
  return html.slice(start, html.indexOf(end, start))
}

/** Every node of the page's JSON-LD graphs, flattened. */
function jsonLdNodes(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => {
      const data = JSON.parse(m[1])
      return data["@graph"] ?? [data]
    })
}

/** The page's `TechArticle` node; a missing one fails by name. */
function article(html: string): {
  "@id": string
  headline: string
  image: string
  author: unknown
  mainEntityOfPage: unknown
  mentions: { "@id": string }[]
} {
  const node = jsonLdNodes(html).find((n) => n["@type"] === `TechArticle`)
  if (!node) throw new Error(`no TechArticle node`)
  return node as ReturnType<typeof article>
}

/** Each `data-umami-event*` set inside `<main>`, as `event key=value ...`, in page order. */
function events(html: string): string[] {
  const main = html.match(/<main[\s\S]*?<\/main>/)![0]
  return [...main.matchAll(/<(?:a|button)\s[^>]*data-umami-event[^>]*>/g)].map((tag) => {
    const attrs = [...tag[0].matchAll(/data-umami-event(?:-([a-z]+))?="([^"]*)"/g)]
    return attrs.map(([, key, value]) => key ? `${key}=${value}` : value).join(` `)
  })
}

/** The list item of the arrow `from`-`to`, up to its closing tag. */
function edgeItem(html: string, from: string, to: string): string {
  return slice(html, `data-infra-edge="${from}-${to}"`, `</li>`)
}

describe(`the infrastructure page`, () => {
  it(`has one <h1>, names the page in its title`, async () => {
    const html = await infra()

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(textOf(html, `h1`)).toBe(INFRASTRUCTURE_H1)
    expect(INFRASTRUCTURE_H1).toBe(`How I run production`)
    expect(textOf(html, `title`)).toBe(INFRASTRUCTURE_TITLE)
    expect(INFRASTRUCTURE_HEAD.title).toBe(INFRASTRUCTURE_TITLE)
    expect(INFRASTRUCTURE_UPDATED).toBe(`2026-12-20`)
  })

  it(`shows the three live links, with their note, before the map`, async () => {
    const html = await infra()
    const first = html.slice(html.indexOf(`<h1`), html.indexOf(`data-infra-map`))

    expect(LIVE_LINKS.map((l) => l.id)).toEqual([`dash`, `ci`, `meet`])
    for (const link of LIVE_LINKS) {
      expect(first).toContain(`data-live-link="${link.id}"`)
      expect(first).toContain(`href="${link.href}"`)
    }
    expect(first.match(/data-note-ref="infra-live-checked"/g)?.length).toBe(1)
  })

  it(`draws every box and every arrow of the map, each box a link`, async () => {
    const html = await infra()

    expect(html.match(/data-infra-lane="/g)?.length).toBe(INFRA_LANES.length)
    expect(html.match(/data-infra-node="/g)?.length).toBe(INFRA_NODES.length)
    expect(html.match(/data-infra-edge="/g)?.length).toBe(INFRA_EDGES.length)
    for (const node of INFRA_NODES) {
      const box = slice(html, `data-infra-node="${node.id}"`, `</li>`)
      expect(box).toContain(`href="${node.href}"`)
    }
    for (const edge of INFRA_EDGES) {
      expect(html).toContain(`data-infra-edge="${edge.from}-${edge.to}"`)
    }
  })

  it(`draws every arrow with its verb as text and a decorative arrow`, async () => {
    const html = await infra()

    for (const edge of INFRA_EDGES) {
      const item = edgeItem(html, edge.from, edge.to)
      expect(item).toContain(`>${edge.verb}<`)
      expect(item).toContain(`aria-hidden="true"`)
    }
  })

  it(`points each arrow the way its edge runs`, async () => {
    const html = await infra()
    let backward = 0

    for (const lane of INFRA_LANES) {
      for (const { edge, forward } of laneConnections(lane)) {
        const item = edgeItem(html, edge.from, edge.to)
        expect(item.includes(`flex-col-reverse lg:flex-row-reverse`)).toBe(!forward)
        if (!forward) backward++
      }
    }
    // A map with every arrow forward would pass the loop whatever the markup says.
    expect(backward).toBeGreaterThan(0)
  })

  it(`breaks a box label only after a dot`, async () => {
    const html = await infra()
    const box = slice(html, `data-infra-node="dash"`, `</li>`)

    expect(box.match(/<span data-label-part>/g)?.length).toBe(3)
    expect(box).toContain(`<span data-label-part>dash.</span><wbr`)
    expect(box).toContain(`<span data-label-part>com</span>`)
  })

  it(`mentions in its TechArticle exactly the tool pages the map links`, async () => {
    const html = await infra()
    const map = slice(html, `data-infra-map`, `</section>`)
    const linked = [...new Set([...map.matchAll(/href="\/tools\/([^"]+)"/g)].map((m) => m[1]))]
      .map((slug) => `https://antonshubin.com/tools/${slug}#tool`).sort()

    expect(linked.length).toBeGreaterThan(0)
    expect(article(html).mentions.map((m: { "@id": string }) => m["@id"]).sort()).toEqual(linked)
    expect(mentionedToolIds().sort()).toEqual(linked)
  })

  it(`is a TechArticle by the site's person, on the page's canonical address, with a breadcrumb`, async () => {
    const html = await infra()
    const node = article(html)
    const nodes = jsonLdNodes(html)
    const canonical = `https://antonshubin.com/infrastructure`

    expect(node.author).toEqual({ "@id": `https://antonshubin.com/#person` })
    expect(node.headline).toBe(INFRASTRUCTURE_H1)
    expect(node.mainEntityOfPage).toEqual({ "@type": `WebPage`, "@id": canonical })
    expect(node["@id"]).toBe(`${canonical}#article`)
    expect(node.image).toBe(`https://antonshubin.com/og/infrastructure.png`)
    expect(nodes.some((n) => n["@type"] === `BreadcrumbList`)).toBe(true)
    expect(nodes.filter((n) => n["@type"] === `Review` || n["@type"] === `AggregateRating`))
      .toEqual([])
    expect(html).toContain(`rel="canonical" href="${config.webAppOrigin}/infrastructure"`)
  })

  it(`links the SmartLite case study once, from the managed-cloud row`, async () => {
    const html = await infra()
    const row = slice(html, `data-infra-client`, `</li>`)

    expect(requireProject(`smartlite`).slug).toBe(`smartlite`)
    expect(row).toContain(`href="/work/smartlite"`)
    expect(html.match(/data-infra-client/g)?.length).toBe(1)
  })

  it(`shows the four layers, each with where to check it`, async () => {
    const html = await infra()

    expect(html.match(/data-infra-layer="/g)?.length).toBe(INFRA_LAYERS.length)
    for (const layer of INFRA_LAYERS) {
      const block = slice(html, `data-infra-layer="${layer.id}"`, `</section>`)
      expect(block).toContain(`Where to check:`)
      expect(block).toContain(layer.title)
    }
    expect(slice(html, `data-infra-layer="monitoring"`, `</section>`)).toContain(
      `href="${liveHref(`dash`)}"`,
    )
  })

  it(`ends with one closing band and two service prices`, async () => {
    const html = await infra()
    const services = slice(html, `data-infra-services`, `</ul>`)

    expect(html.match(/id="cta-bottom"/g)?.length).toBe(1)
    expect(services.match(/<li[ >]/g)?.length).toBe(2)
    for (const slug of [`zero-to-production-saas-mvp`, `cto-advisory-retainer`]) {
      const offer = requireOffer(slug)
      expect(services).toContain(offer.shortTitle)
      expect(services).toContain(plain(offer.price))
      expect(services).toContain(`href="/catalog/${slug}"`)
    }
    expect(html).not.toContain(`/#audit-form`)
  })

  it(`shows Book in the card and the band only when SCHEDULE_URL is set, and the brief always`, async () => {
    const without = events(await infra())
    const withBook = events(await infra(`https://meet.example.com`))

    expect(without.filter((e) => e.startsWith(`book`))).toEqual([])
    expect(without).toContain(`brief place=card`)
    expect(without).toContain(`brief place=band`)
    expect(withBook.filter((e) => e.startsWith(`book`))).toEqual([
      `book place=card`,
      `book place=band`,
    ])
  })

  it(`throws on a node, a live link or a lane arrow its data lacks, so no empty box shows`, () => {
    expect(() => infraNode(`no-such-box`)).toThrow(`no node "no-such-box"`)
    expect(() => liveHref(`no-such-link`)).toThrow(`no live link "no-such-link"`)
    expect(() => laneConnections({ id: `x`, title: `X`, nodes: [`site`, `dash`] })).toThrow(
      `lane x has no arrow site - dash`,
    )
    expect(() => requireOffer(`no-such-offer`)).toThrow(`no offer`)
    expect(() => requireProject(`no-such-project`)).toThrow(`no client project`)
  })
})
