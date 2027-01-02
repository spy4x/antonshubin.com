import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import CaldavMcp from "./routes/tools/caldav-mcp.tsx"
import CaldavTasksWeb from "./routes/tools/caldav-tasks-web.tsx"
import Dotfiles from "./routes/tools/dotfiles.tsx"
import Issuemill from "./routes/tools/issuemill.tsx"
import Mig from "./routes/tools/mig.tsx"
import Oko from "./routes/tools/oko.tsx"
import PreactComponents from "./routes/tools/preact-components.tsx"
import Rostok from "./routes/tools/rostok.tsx"
import Seed from "./routes/tools/seed.tsx"
import TsLibs from "./routes/tools/ts-libs.tsx"
import Zond from "./routes/tools/zond.tsx"
import { handler as toolPage } from "./routes/tools/[slug].tsx"
import { handler as llms } from "./routes/llms.txt.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import { TOOL_PAGES, type ToolSlug } from "./content/tool-page.ts"
import { siteSearchEntries } from "./search.ts"
import type { State } from "./utils.ts"

const origin = "https://www.example.com"
const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: origin,
  apiOrigin: "https://app.example.com",
  scheduleUrl: "https://cal.example.com/book",
}
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

function site(
  overrides: Partial<MpaConfig> = {},
  fetcher: typeof fetch = () => Promise.reject(new Error("No API")),
) {
  const app = new App<State>()
    .use(pageMiddleware({ ...config, ...overrides }, fetcher, () => false))
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/tools/caldav-mcp", { component: view(CaldavMcp) })
    .route("/tools/caldav-tasks-web", { component: view(CaldavTasksWeb) })
    .route("/tools/dotfiles", { component: view(Dotfiles) })
    .route("/tools/issuemill", { component: view(Issuemill) })
    .route("/tools/mig", { component: view(Mig) })
    .route("/tools/oko", { component: view(Oko) })
    .route("/tools/preact-components", { component: view(PreactComponents) })
    .route("/tools/rostok", { component: view(Rostok) })
    .route("/tools/seed", { component: view(Seed) })
    .route("/tools/ts-libs", { component: view(TsLibs) })
    .route("/tools/zond", { component: view(Zond) })
    .route("/tools/:slug", { handler: toolPage })
    .route("/llms.txt", { handler: llms })
    .route("/sitemap.xml", { handler: sitemap })
    .handler()
  return (path: string, method = "GET") => app(new Request(origin + path, { method }), info)
}

const get = site()

/** The page's `<main>`, and every node of its JSON-LD. */
async function page(path: string, serve = get) {
  const response = await serve(path)
  const html = await response.text()
  // Images carry the build's cache-busting query; the addresses under it are what matters.
  const main = html.split("<main")[1].split("</main>")[0].replaceAll("?__v=dev", "")
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
  return { status: response.status, html, main, graph }
}

const text = (html: string) =>
  html.replace(/<[^>]*>/g, "").replaceAll("&amp;", "&").replaceAll("&#39;", "'")
const headings = (main: string, level: number) =>
  [...main.matchAll(new RegExp(`<h${level}\\b[^>]*>(.*?)</h${level}>`, "gs"))].map((m) =>
    text(m[1])
  )
const images = (main: string) => [...main.matchAll(/<img\b[^>]*>/g)].map((match) => match[0])

const EXPECTED = {
  "air-quality-sensor": {
    name: "Air Quality Sensor",
    h1: "Air Quality Sensor: DIY ESP32-based air quality monitoring system",
    title: "Air Quality Sensor: DIY ESP32 air quality monitor — Anton Shubin",
    description:
      "DIY ESP32-based air quality monitoring system measuring PM1.0, PM2.5, PM10 particles, CO2, temperature, and humidity. Integrates with Home Assistant for…",
    h2: ["Facts", "Two ways to use it", "More tools"],
    nodes: ["SoftwareSourceCode"],
    more: ["/tools/oko", "/tools/zond", "/tools/rostok"],
  },
  "caldav-mcp": {
    name: "caldav-mcp",
    h1: "Ask your AI assistant what’s due across your calendars.",
    title: "caldav-mcp: MCP server for CalDAV events and tasks — Anton Shubin",
    description:
      "Web, phone and desktop clients can sign in to caldav-mcp with OAuth. It connects to your CalDAV server with a username and password.",
    h2: [
      "What the assistant can do",
      "Add it to Claude Desktop",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/caldav-tasks-web", "/tools/mig", "/tools/dotfiles"],
  },
  "caldav-tasks-web": {
    name: "caldav-tasks-web",
    h1: "A web companion to Tasks.org for your own CalDAV server.",
    title: "caldav-tasks-web: web UI for CalDAV VTODO tasks — Anton Shubin",
    description:
      "Open your task lists in a browser, on the same server your phone syncs with. One install serves one person.",
    h2: [
      "Same file, two apps",
      "What was tested",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/caldav-mcp", "/tools/mig", "/tools/preact-components"],
  },
  dotfiles: {
    name: "My AI agent workflow",
    h1: "My AI agent workflow",
    title: "My AI agent workflow — Anton Shubin",
    description: "How I check the code AI agents write and limit what they spend.",
    h2: ["How a change gets through", "Where my rules came from", "What I check every week"],
    nodes: [],
    more: [],
  },
  issuemill: {
    name: "Issuemill",
    h1: "AI agents on real GitHub issues, with a reviewer and a daily budget.",
    title: "Issuemill: AI coding agents on GitHub issues — Anton Shubin",
    description:
      "Issuemill runs Claude Code agents on your GitHub issues, on your own Linux machine. A second agent reviews every change before it merges, and a daily…",
    h2: [
      "What you get",
      "How it fits with my other repos",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Posts about it",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareApplication"],
    more: ["/tools/dotfiles", "/tools/seed", "/tools/pursekin"],
  },
  mig: {
    name: "mig",
    h1: "One owner, one link, no database.",
    title: "mig: tiny self-hosted meeting scheduler — Anton Shubin",
    description:
      "A visitor picks a free slot, and you both get an email with a calendar invite and a cancel link.",
    h2: [
      "Try it here",
      "Why mig",
      "Embed it",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/zond", "/tools/caldav-mcp", "/tools/rostok"],
  },
  oko: {
    name: "oko",
    h1: "One page for every self-hosted service, with its status and 30-day uptime from gatus.",
    title: "oko: self-hosted status dashboard with Gatus uptime — Anton Shubin",
    description:
      "You list your services in one JSON file. oko renders them as one searchable page, and for each service that gatus watches, it shows whether it is up and…",
    h2: [
      "From config to card",
      "What it is not",
      "Quick start",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/zond", "/tools/rostok", "/tools/dotfiles"],
  },
  "preact-components": {
    name: "preact-components",
    h1: "Server-rendered Preact and Tailwind components, with a live guide that runs every one.",
    title: "preact-components: Preact and Tailwind UI components — Anton Shubin",
    description:
      "Start with @spy4x/preact-ui for buttons, tables and forms. Add charts, routing or browser layout checks from separate packages.",
    h2: [
      "Search the library from the keyboard",
      "Twelve packages, one version",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode"],
    more: ["/tools/ts-libs", "/tools/seed", "/tools/caldav-tasks-web"],
  },
  pursekin: {
    name: "Pursekin",
    h1: "Every currency, one total, for the whole household.",
    title: "Pursekin: a budget app for many currencies — Anton Shubin",
    description:
      "Pursekin is an open-source finance tracker for a person or a family, in any mix of currencies. Sign-up is open. Use the paid cloud or run it free on your…",
    h2: [
      "What you get",
      "Live proof",
      "How it fits with my other repos",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/seed", "/tools/issuemill", "/tools/preact-components"],
  },
  rostok: {
    name: "rostok",
    h1: "Scaffold a self-hosted homelab from a curated catalog.",
    title: "rostok: one-command self-hosted homelab scaffolder — Anton Shubin",
    description:
      "Run rostok in an empty folder and answer a few questions: the server's name, its SSH address, your domain and email. The wizard turns that into a Git…",
    h2: [
      "Three commands",
      "The catalog",
      "What you get",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/oko", "/tools/zond", "/tools/seed"],
  },
  seed: {
    name: "Seed",
    h1: "The groundwork every SaaS needs, already built.",
    title: "Seed, my open-source SaaS starter — Anton Shubin",
    description:
      "Seed is my MIT-licensed SaaS starter with teams, billing per member and an offline web app. I use it in production for Pursekin, my finance tracker. Seed…",
    h2: [
      "See it running",
      "What you get",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Posts about it",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/issuemill", "/tools/pursekin", "/tools/preact-components"],
  },
  "toread-today": {
    name: "Toread.Today",
    h1: "Toread.Today: a cloud tool to organise things to read or watch later",
    title: "Toread.Today: organise things to read or watch later — Anton Shubin",
    description:
      "A cloud tool to organise things to read/watch later. Priorities, tags, statuses and other fancy stuff. Web, Desktop & Mobile app, Google Chrome extension.",
    h2: ["What it is", "Screenshots", "Facts", "Two ways to use it", "More tools"],
    nodes: ["SoftwareApplication"],
    more: ["/tools/preact-components", "/tools/ts-libs", "/tools/caldav-tasks-web"],
  },
  "ts-libs": {
    name: "ts-libs",
    h1: "Small TypeScript libraries on web standards, for the server and the browser.",
    title: "ts-libs: TypeScript libraries for servers and browsers — Anton Shubin",
    description:
      "Pick one of thirteen packages to validate a form, search a site, read a bank statement or handle sign-in. Each has its own install command and example.",
    h2: [
      "Pick a package",
      "Why ts-libs",
      "Where I use it",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode"],
    more: ["/tools/preact-components", "/tools/mig", "/tools/seed"],
  },
  zond: {
    name: "zond",
    h1: "Health checks for self-hosted services behind an SSO proxy, without a monitoring login.",
    title: "zond: health probe bridge for services behind SSO — Anton Shubin",
    description:
      "Your monitor asks https://zond.example.com/health/metube. zond, running on the same Docker network as metube, sends metube a plain HTTP GET and answers…",
    h2: [
      "The problem, in one picture",
      "Ask zond",
      "Quick start",
      "Facts",
      "Use it if",
      "Skip it if",
      "Two ways to use it",
      "More tools",
    ],
    nodes: ["SoftwareSourceCode", "SoftwareApplication"],
    more: ["/tools/oko", "/tools/rostok", "/tools/dotfiles"],
  },
} satisfies Record<ToolSlug, unknown>

describe("the tool pages", () => {
  for (const slug of TOOL_PAGES) {
    const expected = EXPECTED[slug]
    const url = `${origin}/tools/${slug}`

    it(`${slug} serves the live page's head, H1, headings and More tools`, async () => {
      const { status, html, main } = await page(`/tools/${slug}`)
      expect(status).toBe(200)
      expect(headings(main, 1)).toEqual([expected.h1])
      expect(headings(main, 2)).toEqual(expected.h2)
      expect(html).toContain(`<title>${expected.title}</title>`)
      expect(html.replaceAll("&amp;", "&")).toContain(
        `name="description" content="${expected.description}"`,
      )
      expect(html).toContain(`rel="canonical" href="${url}"`)
      expect(html).toContain(`property="og:url" content="${url}"`)
      expect(html).toContain(`property="og:type" content="article"`)
      expect(html).toContain(`property="og:image" content="${origin}/img/og/tools/${slug}.png"`)
      const more = main.split(`id="more"`)[1] ?? ""
      expect([...more.matchAll(/href="(\/tools\/[^"]+)"/g)].map((m) => m[1])).toEqual(expected.more)
      expect(main).not.toContain("<video")
    })

    it(`${slug} names its JSON-LD nodes on the author's origin and its address on this one`, async () => {
      const { graph } = await page(`/tools/${slug}`)
      const nodes = graph.filter((node) => String(node["@type"]).startsWith("Software"))
      expect(nodes.map((node) => node["@type"])).toEqual(expected.nodes)
      for (const node of nodes) {
        const fragment = node["@type"] === "SoftwareSourceCode" ? "tool" : "app"
        expect(node["@id"]).toBe(`https://antonshubin.com/tools/${slug}#${fragment}`)
        expect(node.mainEntityOfPage["@id"]).toBe(url)
        expect(node.author["@id"]).toBe("https://antonshubin.com/#person")
        expect(node.name).toBe(expected.name)
        expect(node.offers).toBeUndefined()
        expect(node.aggregateRating).toBeUndefined()
      }
      const crumbs = graph.find((node) => node["@type"] === "BreadcrumbList").itemListElement
      expect(crumbs.map((crumb: { name: string }) => crumb.name))
        .toEqual(["Anton Shubin", "Tools", expected.name])
    })

    it(`${slug} answers HEAD as GET`, async () => {
      const head = await get(`/tools/${slug}`, "HEAD")
      await head.body?.cancel()
      expect(head.status).toBe(200)
    })

    it(`${slug} is listed once in the sitemap, llms.txt and the search`, async () => {
      const xml = await (await get("/sitemap.xml")).text()
      expect(xml.split(`<loc>${url}</loc>`)).toHaveLength(2)
      const list = await (await get("/llms.txt")).text()
      expect(list.split(`](${url})`)).toHaveLength(2)
      const hrefs = siteSearchEntries({ language: "en", newsletter: true })
        .map((entry) => entry.href)
      expect(hrefs.filter((href) => href === `/tools/${slug}`)).toHaveLength(1)
    })

    // A workflow page has no closing band, so no Book.
    if (slug === "dotfiles") continue

    it(`${slug} has one Book only with a booking address, and none without it`, async () => {
      const book = /data-umami-event="book"/g
      const { main } = await page(`/tools/${slug}`)
      expect(main.match(book)).toHaveLength(1)
      expect(main).toContain(`data-umami-event-item="${slug}"`)
      const without = await page(`/tools/${slug}`, site({ scheduleUrl: undefined }))
      expect(without.status).toBe(200)
      expect(without.main.match(book)).toBeNull()
    })
  }

  it("puts Book in the Have me build it column, before the way to the offer", async () => {
    const { main } = await page("/tools/pursekin")
    const build = (main.split(`aria-labelledby="have-me-build"`)[1] ?? "").split("</section>")[0]

    expect(text(build)).toMatch(/Have me build it.*Book a free 30-minute call.*See the MVP offer/s)
  })

  it("keeps the status on the line of the job's last word above the headline", async () => {
    const { main } = await page("/tools/pursekin")
    const last = (main.split("whitespace-nowrap")[1] ?? "").split("</p>")[0]

    expect(text(`<span class="${last}`)).toMatch(/^\s*currencies\s*·\s*Beta\s*$/)
  })

  it("gives pursekin the licence, the repository, the live app and the poster in JSON-LD", async () => {
    const { graph } = await page("/tools/pursekin")
    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      codeRepository: "https://github.com/spy4x/pursekin",
      programmingLanguage: "TypeScript",
      license: "https://spdx.org/licenses/AGPL-3.0",
      image: `${origin}/video/tools/pursekin/poster.webp`,
      sameAs: ["https://github.com/spy4x/pursekin", "https://pursekin.com"],
    })
    expect(graph.find((node) => node["@type"] === "SoftwareApplication")).toMatchObject({
      applicationCategory: "FinanceApplication",
      url: "https://pursekin.com",
      sameAs: ["https://pursekin.com"],
    })
  })

  it("shows pursekin's poster with its caption, its actions and no price above the closing band", async () => {
    const { main } = await page("/tools/pursekin")
    const [hero] = images(main)
    expect(hero).toContain(`src="/video/tools/pursekin/poster.webp"`)
    expect(images(main)).toHaveLength(1)
    expect(hero).toContain(`loading="eager"`)
    expect(hero).toContain(`fetchpriority="high"`)
    expect(hero).toContain("poster-640.webp 640w")
    expect(hero).toContain("sizes=")
    expect(main).toMatch(/<figcaption[^>]*>One household with accounts in baht/)
    expect(text(main.split("</header>")[0])).toMatch(/Open pursekin.com.*Try the demo.*GitHub/s)
    expect(main).toContain(`href="https://pursekin.com/pricing"`)
    const [above, band] = main.split("Two ways to use it")
    expect(text(above)).not.toMatch(/\$\d/)
    expect(text(band)).toContain("From $8,000 · From 3 weeks")
    expect(band).toContain(`href="/catalog/zero-to-production-saas-mvp"`)
    expect(band).toContain(`href="https://pursekin.com/docs/self-host"`)
  })

  it("draws the first of toread's screenshots eagerly and the other two lazily", async () => {
    const { main } = await page("/tools/toread-today")
    const pictures = images(main)
    expect(pictures.map((img) => img.match(/src="([^"]+)"/)![1])).toEqual([
      "/img/tools/toread-today/1.webp",
      "/img/tools/toread-today/2.webp",
      "/img/tools/toread-today/3.webp",
    ])
    expect(pictures.map((img) => img.match(/loading="(\w+)"/)![1])).toEqual([
      "eager",
      "lazy",
      "lazy",
    ])
    expect(pictures.filter((img) => img.includes("fetchpriority"))).toHaveLength(1)
    for (const img of pictures) {
      expect(img).toContain("-720.webp 720w")
      expect(img).toContain("sizes=")
    }
  })

  it("draws no picture for the sensor", async () => {
    expect(images((await page("/tools/air-quality-sensor")).main)).toEqual([])
  })

  it("shows CI with the committed snapshot's date, and no CI row for a tool without a pipeline", async () => {
    const { main } = await page("/tools/pursekin")
    expect(main).toContain(`data-ci-status="Passing"`)
    expect(main).toContain("committed snapshot, not a live check")
    expect((await page("/tools/air-quality-sensor")).main).not.toContain("data-ci-status")
  })

  it("sends no request while live refresh is off", async () => {
    let calls = 0
    const fetcher = () => {
      calls++
      return Promise.reject(new Error("offline"))
    }
    await page("/tools/pursekin", site({ toolsLiveRefresh: false }, fetcher))
    await page("/tools/pursekin", site({}, fetcher))
    expect(calls).toBe(0)
  })

  it("shows the refreshed CI answer and its time once live refresh has read it", async () => {
    const fetcher = (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.startsWith("https://api.github.com/repos/")) {
        return Promise.resolve(Response.json({
          stargazers_count: 30,
          license: { spdx_id: "MIT" },
          pushed_at: "2026-12-30T10:00:00Z",
          default_branch: "main",
        }))
      }
      if (url.includes("/api/repos/1/pipelines")) {
        return Promise.resolve(Response.json([
          {
            number: 9,
            status: "failure",
            event: "push",
            branch: "main",
            commit: "abc",
            created: 1,
            started: 2,
            finished: 3,
          },
        ]))
      }
      return Promise.reject(new Error("unexpected"))
    }
    const serve = site({ toolsLiveRefresh: true }, fetcher as typeof fetch)
    await page("/tools/pursekin", serve)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const { main } = await page("/tools/pursekin", serve)
    expect(main).toContain(`data-ci-status="Failing"`)
    expect(text(main)).toMatch(/Checked \d\d:\d\d UTC on [\d-]+ \(live, refreshed hourly\)/)
    expect(text(main)).toContain("spy4x/pursekin, 30 stars")
    expect(text(main)).toContain("LicenceMIT")
  })

  for (
    const [path, slug] of [
      ["/tools/financy", "pursekin"],
      ["/tools/financy/", "pursekin"],
      ["/tools/ringmaster", "issuemill"],
      ["/tools/ringmaster/", "issuemill"],
    ]
  ) {
    it(`${path} moves to ${slug} in one permanent hop that keeps the query`, async () => {
      for (const method of ["GET", "HEAD"]) {
        const response = await get(`${path}?a=1&a=%2F`, method)
        expect(response.status).toBe(301)
        expect(new URL(response.headers.get("location")!, origin).href)
          .toBe(`${origin}/tools/${slug}?a=1&a=%2F`)
      }
    })
  }

  it("moves a trailing slash away in one permanent hop", async () => {
    const response = await get("/tools/pursekin/?a=1")
    expect(response.status).toBe(301)
    expect(response.headers.get("location")).toBe("/tools/pursekin?a=1")
  })

  for (
    const slug of [
      "unknown",
      "PURSEKIN",
      "constructor",
      "__proto__",
      "%E0%A4%A",
      "financy/extra",
    ]
  ) {
    it(`/tools/${slug} is a missing page no cache keeps`, async () => {
      for (const method of ["GET", "HEAD"]) {
        const response = await get(`/tools/${slug}`, method)
        await response.body?.cancel()
        expect(response.status).toBe(404)
        expect(response.headers.get("cache-control")).toBe("no-store")
      }
    })
  }
})
