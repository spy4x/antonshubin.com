import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Tools from "./routes/tools/index.tsx"
import { pageMiddleware } from "./middleware.ts"
import { SECTIONS, TOOLS } from "./content/tools.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
  scheduleUrl: "https://cal.example.com/book",
}
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

const ORDER = [
  `seed`,
  `pursekin`,
  `issuemill`,
  `caldav-mcp`,
  `mig`,
  `rostok`,
  `oko`,
  `caldav-tasks-web`,
  `zond`,
  `ts-libs`,
  `preact-components`,
  `clis`,
  `dotfiles`,
  `air-quality-sensor`,
  `toread-today`,
]

/** The tools page served behind the website's middleware; `fetch` answers only the live refresh. */
function site(options: Partial<MpaConfig> = {}, upstream?: typeof fetch) {
  const fetcher = upstream ?? (() => Promise.reject(new Error(`no upstream`)))
  const original = globalThis.fetch
  globalThis.fetch = fetcher
  const app = new App<State>()
    .use(pageMiddleware({ ...config, ...options }, fetcher, () => true))
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/tools", { component: view(Tools) })
    .handler()
  globalThis.fetch = original
  return async () => {
    const response = await app(new Request(`${config.webAppOrigin}/tools`), info)
    expect(response.status).toBe(200)
    return await response.text()
  }
}

const page = () => site()()

const strip = (html: string) =>
  html.replace(/<[^>]+>/g, ` `).replace(/&amp;/g, `&`).replace(/&#39;/g, `'`).replace(/\s+/g, ` `)
    .trim()

/** The markup of the entry `slug`: from its `data-tool` to the next one, or the closing band. */
function entry(html: string, slug: string): string {
  const at = html.indexOf(`data-tool="${slug}"`)
  if (at < 0) throw new Error(`no entry ${slug}`)
  const next = html.slice(at + 1).search(/data-tool="|id="cta-bottom"/)
  return next < 0 ? html.slice(at) : html.slice(at, at + 1 + next)
}

describe(`the tools page`, () => {
  it(`has one <h1>, its title, description, share image and breadcrumb`, async () => {
    const html = await page()

    expect(html.match(/<h1[ >]/g)?.length).toBe(1)
    expect(strip(html.match(/<h1[ >][\s\S]*?<\/h1>/)![0])).toBe(`Tools I build and run myself`)
    expect(html).toContain(`<title>Tools I build and run myself — Anton Shubin</title>`)
    expect(html).toContain(`content="Tools Anton Shubin builds and uses in his own work:`)
    expect(html).toContain(`rel="canonical" href="https://www.example.com/tools"`)
    expect(html).toContain(`https://www.example.com/img/og/tools.png`)
    expect(html).toContain(`https://www.example.com/tools#breadcrumb`)
  })

  it(`shows the fifteen entries in order, each with its status word`, async () => {
    const html = await page()
    const labels: Record<string, string> = {
      "in-use": `In use`,
      beta: `Beta`,
      ready: `Ready`,
      archived: `Archived`,
    }
    const statusOf = new Map<string, string>()
    for (const [slug, tool] of Object.entries(TOOLS)) statusOf.set(slug, tool.status)
    for (const section of SECTIONS) {
      if (`rows` in section) {
        for (const row of section.rows) statusOf.set(row.slug, row.status)
      }
    }

    expect([...html.matchAll(/data-tool="([^"]+)"/g)].map((m) => m[1])).toEqual(ORDER)
    for (const slug of ORDER) {
      const status = statusOf.get(slug)!
      expect(strip(`<i ${entry(html, slug)}`), slug).toContain(labels[status])
    }
  })

  it(`keeps the section headings in order`, async () => {
    const html = await page()

    const main = html.slice(html.indexOf(`<main`), html.indexOf(`</main>`))

    expect([...main.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => strip(m[1]))).toEqual([
      `The groundwork every SaaS needs, already built.`,
      `Products`,
      `Self-hosted tools`,
      `Libraries`,
      `Small CLIs`,
      `Workflow`,
    ])
  })

  it(`lists the fifteen entries as a CollectionPage, with no VideoObject`, async () => {
    const html = await page()
    const graph = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap((m) => JSON.parse(m[1])[`@graph`] as Record<string, unknown>[])
    const list = graph.find((node) => node[`@type`] === `CollectionPage`)!.mainEntity as {
      numberOfItems: number
      itemListElement: { url: string }[]
    }

    expect(list.numberOfItems).toBe(15)
    expect(list.itemListElement.map((e) => e.url)).toEqual(
      ORDER.map((slug) =>
        slug === `clis` ? `https://github.com/spy4x/clis` : `https://antonshubin.com/tools/${slug}`
      ),
    )
    expect(html).not.toContain(`VideoObject`)
  })

  it(`explains only the statuses shown, in a closed key after the closing band`, async () => {
    const html = await page()
    const key = html.slice(html.indexOf(`<details data-status-key`))

    expect(html.indexOf(`<details data-status-key`)).toBeGreaterThan(html.indexOf(`cta-bottom`))
    expect(key).not.toMatch(/^<details[^>]* open/)
    expect([...key.slice(0, key.indexOf(`</details>`)).matchAll(/<dd[^>]*>(.*?)<\/dd>/g)].length)
      .toBe(4)
  })

  it(`links each entry's name to its own page, and shows a proof line in full`, async () => {
    const html = await page()

    for (const slug of ORDER) {
      const href = slug === `clis` ? `https://github.com/spy4x/clis` : `/tools/${slug}`
      expect(entry(html, slug), slug).toContain(`href="${href}"`)
    }
    expect(strip(entry(html, `caldav-tasks-web`))).toContain(
      `Tested against Radicale 3.5.4 and in Chromium. Stalwart 0.16 is in daily use, not in CI; other servers are untested.`,
    )
  })

  it(`keeps the accent fill for Book: the spotlight's button is outlined`, async () => {
    const html = await page()
    const main = html.slice(html.indexOf(`<main`), html.indexOf(`</main>`))
    const filled = [...main.matchAll(/<a [^>]*>/g)].map(([a]) => a)
      .filter((a) => /bg-primary-fill[" ]/.test(a))
      .map((a) => /href="([^"]*)"/.exec(a)![1])

    expect(filled).toEqual([`/book`])
  })

  it(`gives each card one action: live link, else install and Copy, else GitHub`, async () => {
    const html = await page()

    expect(entry(html, `pursekin`)).toContain(`href="https://pursekin.com"`)
    expect(entry(html, `mig`)).toContain(`href="/book"`)
    expect(entry(html, `mig`)).toContain(`data-umami-event="book"`)
    expect(entry(html, `mig`)).not.toContain(`data-install`)
    for (const slug of [`rostok`, `caldav-tasks-web`, `ts-libs`]) {
      expect(entry(html, slug), slug).toContain(`aria-label="Copy the install command for ${slug}"`)
      expect(entry(html, slug), slug).not.toContain(`View on GitHub`)
    }
    for (const slug of [`caldav-mcp`, `zond`]) {
      expect(entry(html, slug), slug).toContain(`View on GitHub`)
    }
    expect(entry(html, `dotfiles`)).not.toContain(`View on GitHub`)
  })

  it(`shows the committed versions while the refresh is off or fails`, async () => {
    const failing = site({ toolsLiveRefresh: true })
    await failing()
    await new Promise((resolve) => setTimeout(resolve, 20))
    for (const html of [await page(), await failing()]) {
      expect(strip(`<i ${entry(html, `ts-libs`)}`)).toContain(`From JSR, pinned to 1.174.0.`)
      expect(strip(`<i ${entry(html, `rostok`)}`)).toContain(`From JSR, pinned to 1.37.0.`)
      expect(strip(`<i ${entry(html, `caldav-tasks-web`)}`)).toContain(
        `From Docker Hub, pinned to v1.10.0.`,
      )
      expect(strip(html)).toMatch(
        /Versions: Checked \S+ \(committed snapshot, not a live check\)\./,
      )
    }
  })

  it(`shows a refreshed version and says when it was checked`, async () => {
    const answered = Promise.withResolvers<void>()
    const render = site({ toolsLiveRefresh: true }, (input) => {
      const url = String(input)
      if (url.startsWith(`https://jsr.io/`)) {
        answered.resolve()
        return Promise.resolve(Response.json({ latest: `9.9.9` }))
      }
      return Promise.reject(new Error(`down`))
    })
    await render()
    await answered.promise
    let html = await render()
    for (let i = 0; i < 100 && !html.includes(`9.9.9`); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10))
      html = await render()
    }

    expect(strip(`<i ${entry(html, `ts-libs`)}`)).toContain(`deno add jsr:@spy4x/server@9.9.9`)
    expect(strip(html)).toMatch(/Versions: Checked \d\d:\d\d UTC on .* \(live for 1 of/)
  })

  it(`credits Eirene with both links under preact-components`, async () => {
    const card = entry(await page(), `preact-components`)

    expect(card).toContain(`original markup are by Eirene.`)
    expect(card).toContain(`href="https://github.com/Eirene"`)
    expect(card).toContain(`href="https://isorokina.com/"`)
  })

  it(`loads only Seed's poster eagerly and gives cards the small poster, with no video`, async () => {
    const html = await page()
    const eager = [...html.matchAll(/<img\b[^>]*fetchpriority="high"[^>]*>/gi)].map((m) => m[0])

    expect(eager.length).toBe(1)
    expect(eager[0]).toContain(`/video/tools/seed/poster.webp`)
    expect(eager[0]).toContain(
      `sizes="(min-width: 1024px) 40rem, (min-width: 640px) calc(100vw - 4rem), 320px"`,
    )
    expect(entry(html, `mig`)).toContain(`/video/tools/mig/poster-640.webp`)
    expect(entry(html, `mig`)).not.toContain(`srcset`)
    expect(entry(html, `mig`)).toContain(`href="/video/tools/mig/demo.webm"`)
    expect(html).not.toContain(`<video`)
  })

  it(`gives archive and status-key summaries vertical padding and focus rings`, async () => {
    const html = await page()
    const archiveSummary = html.match(/<details data-hub-archive[^>]*>\s*<summary[^>]*>/)?.[0]
    const keySummary = html.match(/<details data-status-key[^>]*>\s*<summary[^>]*>/)?.[0]

    for (const [name, tag] of [[`archive`, archiveSummary], [`status-key`, keySummary]] as const) {
      expect(tag, name).toBeDefined()
      expect(tag, name).toContain(`py-2.5`)
      expect(tag, name).toContain(`sm:py-1.5`)
      expect(tag, name).toContain(`focus-visible:ring-2`)
    }
  })

  it(`shows Pursekin as a still picture with no video address`, async () => {
    const card = entry(await page(), `pursekin`)

    expect(card).toContain(`alt="Pursekin`)
    expect(card).not.toContain(`demo.`)
    expect(card).not.toContain(`Play`)
  })
})

describe(`Link header modulepreload stripping on /tools`, () => {
  function linkApp(linkValue?: string) {
    const fetcher: typeof fetch = () => Promise.reject(new Error(`no upstream`))
    return new App<State>()
      .use(pageMiddleware(config, fetcher, () => true))
      .get(`*`, () => {
        const headers = new Headers({ "content-type": `text/html; charset=utf-8` })
        if (linkValue !== undefined) headers.set(`link`, linkValue)
        return new Response(`<p>ok</p>`, { headers })
      })
      .handler()
  }

  const preload =
    `</assets/a.js>; rel="modulepreload"; as="script", </assets/b.js>; rel=modulepreload`

  it(`removes the Link header on /tools when it holds only modulepreload entries`, async () => {
    const res = await linkApp(preload)(new Request(`${config.webAppOrigin}/tools`), info)
    expect(res.headers.get(`link`)).toBeNull()
  })

  it(`strips only modulepreload on /tools/pursekin and keeps other Link entries`, async () => {
    const preconnect = `<https://cdn.example.com>; rel="preconnect"`
    const res = await linkApp(`${preload}, ${preconnect}`)(
      new Request(`${config.webAppOrigin}/tools/pursekin`),
      info,
    )
    expect(res.headers.get(`link`)).toBe(preconnect)
  })

  it(`does not error or add a Link header on /tools when none is present`, async () => {
    const res = await linkApp(undefined)(new Request(`${config.webAppOrigin}/tools`), info)
    expect(res.status).toBe(200)
    expect(res.headers.get(`link`)).toBeNull()
  })

  it(`preserves modulepreload Link headers on non-tools routes like /`, async () => {
    const res = await linkApp(preload)(new Request(`${config.webAppOrigin}/`), info)
    expect(res.headers.get(`link`)).toBe(preload)
  })

  it(`preserves modulepreload Link headers on /tools-other`, async () => {
    const res = await linkApp(preload)(new Request(`${config.webAppOrigin}/tools-other`), info)
    expect(res.headers.get(`link`)).toBe(preload)
  })
})
