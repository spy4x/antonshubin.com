import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Mig from "./routes/tools/mig.tsx"
import { composeFile, EMBED_SNIPPET } from "./components/tools/mig-middle.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const origin = "https://www.example.com"
const SCHEDULE = "https://meet.example.com"
const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: origin,
  apiOrigin: "https://app.example.com",
  scheduleUrl: SCHEDULE,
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
    .route("/tools/mig", { component: view(Mig) })
    .handler()
  return (path = "/tools/mig", method = "GET") => app(new Request(origin + path, { method }), info)
}

async function renderMig(overrides: Partial<MpaConfig> = {}, fetcher?: typeof fetch) {
  const response = await site(overrides, fetcher)("/tools/mig")
  const html = await response.text()
  const main = html.split("<main")[1].split("</main>")[0].replaceAll("?__v=dev", "")
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
  return { status: response.status, html, main, graph }
}

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&amp;", "&")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&#x27;", "'")

describe("/tools/mig", () => {
  it("serves the README claim as h1, hero clip poster without video tag, and open issues link", async () => {
    const { status, main } = await renderMig()
    expect(status).toBe(200)
    const h1s = [...main.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gs)].map((m) => text(m[1]))
    expect(h1s).toEqual(["One owner, one link, no database."])
    expect(main).toContain(`src="/video/tools/mig/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
    expect(main).not.toContain("<video")
    expect(main).toContain(`href="https://github.com/spy4x/mig/issues"`)
  })

  it("emits SoftwareSourceCode with version, SoftwareApplication with origin /book, and VideoObject", async () => {
    const { graph } = await renderMig()
    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/mig#tool",
      codeRepository: "https://github.com/spy4x/mig",
      programmingLanguage: "TypeScript",
      license: "https://spdx.org/licenses/AGPL-3.0",
      version: "v2.2.2",
      image: `${origin}/video/tools/mig/poster.webp`,
    })
    const app = graph.find((node) => node["@type"] === "SoftwareApplication")
    expect(app).toMatchObject({
      "@id": "https://antonshubin.com/tools/mig#app",
      applicationCategory: "BusinessApplication",
      url: `${origin}/book`,
    })
    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/mig#demo",
      name: "Booking a meeting with mig",
      thumbnailUrl: `${origin}/video/tools/mig/poster.webp`,
      contentUrl: `${origin}/video/tools/mig/demo.mp4`,
      uploadDate: "2026-10-22",
      duration: "PT49S",
      about: { "@id": "https://antonshubin.com/tools/mig#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
  })

  it("shows the compose file pinned to the version its facts card names", async () => {
    const { main } = await renderMig()
    const at = main.indexOf(`id="mig-compose"`)
    expect(at).toBeGreaterThan(-1)
    const code = text(main.slice(at + `id="mig-compose">`.length, main.indexOf("</code>", at)))
    expect(code).toBe(composeFile("v2.2.2"))
    const facts = main.slice(main.indexOf(`aria-label="Tool facts"`))
    const factsText = text(facts)
    expect(factsText).toContain("v2.2.2 on Docker Hub")
    expect(factsText).toContain("AGPL-3.0")
    expect(factsText).toContain("Deno, in Docker or as a standalone binary")
    expect(facts).toContain(`data-ci-status="Passing"`)
  })

  it("refreshes the compose file, facts version, install line and JSON-LD from live refresh", async () => {
    const fetcher = (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.startsWith("https://hub.docker.com/v2/repositories/antonshubin/mig/tags")) {
        return Promise.resolve(Response.json({ results: [{ name: "v2.9.0" }] }))
      }
      return Promise.reject(new Error("unexpected"))
    }
    const serve = site({ toolsLiveRefresh: true }, fetcher as typeof fetch)
    await (await serve("/tools/mig")).text()
    await new Promise((resolve) => setTimeout(resolve, 50))
    const html = await (await serve("/tools/mig")).text()
    const main = html.split("<main")[1].split("</main>")[0]
    const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
      .flatMap((match) => JSON.parse(match[1])["@graph"])
    expect(main).toContain("antonshubin/mig:v2.9.0")
    expect(text(main)).toContain("v2.9.0 on Docker Hub")
    expect(main).toContain("docker pull antonshubin/mig:v2.9.0")
    expect(graph.find((node) => node["@type"] === "SoftwareSourceCode").version).toBe("v2.9.0")
  })

  it("offers the calendar only as a press-to-load link to /book#book with no iframe before press", async () => {
    const { html, main } = await renderMig()
    expect(text(main)).toContain("Try it here")
    expect(main).toMatch(
      /<a href="\/book#book" data-mig-try="button"[^>]*data-analytics-own[^>]*>Load my calendar here<\/a>/,
    )
    expect(main).not.toContain("<iframe")
    expect(html).not.toMatch(/rel="(preconnect|dns-prefetch)"[^>]*meet\.example\.com/)
  })

  it("has Open my live booking page in hero and no direct link to scheduler", async () => {
    const { main } = await renderMig()
    const hero = main.slice(main.indexOf("data-tool-hero"), main.indexOf("</header>"))
    expect(hero).toMatch(/<a\b[^>]*href="\/book"[^>]*>Open my live booking page/)
    expect(main).not.toMatch(/<a [^>]*href="https:\/\/meet\.example\.com/)
  })

  it("leaves out Try it here and Book when no booking URL is set", async () => {
    const { main } = await renderMig({ scheduleUrl: undefined })
    expect(text(main)).not.toContain("Try it here")
    expect(main).not.toContain("data-mig-try")
    expect(main).not.toContain(`data-umami-event="book"`)
  })

  it("lists six reasons, lazy email screenshot, code words, embed snippet and ToolBand", async () => {
    const { main } = await renderMig()
    const why = main.slice(main.indexOf("data-mig-why"), main.indexOf(`id="embed"`))
    const titles = [...why.matchAll(/<h3 id="why-\d"[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1])
    expect(titles).toEqual([
      "Nothing to operate",
      "Config is code",
      "Both clocks, everywhere",
      "Invite and cancel built in",
      "No stranger's text in the guest's inbox",
      "Embeds anywhere",
    ])
    const shot = why.match(/<img\b[^>]*email-confirmation[^>]*>/)?.[0] ?? ""
    expect(shot).toContain(`loading="lazy"`)
    expect(why).toContain("<code")
    expect(why).toContain(">cat</code>")
    expect(why).toContain(">.ics</code>")
    expect(why).toContain(">/embed</code>")
    expect(main).toContain(`id="mig-embed"`)
    const embedAt = main.indexOf(`id="mig-embed"`)
    const embedCode = text(
      main.slice(embedAt + `id="mig-embed">`.length, main.indexOf("</code>", embedAt)),
    )
    expect(embedCode).toBe(EMBED_SNIPPET)
    expect(text(why)).toContain("You can also have mig add bookings to your CalDAV calendar")
    const full = text(main)
    expect(full).toContain("Skip it if")
    expect(full).toContain("other calendar events to block slots")
    expect(full).not.toMatch(/custom questions|calendar sync|signed cancel link/i)
    const band = main.slice(main.indexOf("Two ways to use it"), main.indexOf(`id="more"`))
    expect(text(band)).toContain("The code is on GitHub under the AGPL-3.0 licence.")
    expect(band).toContain("docker pull antonshubin/mig:v2.2.2")
    expect(band.match(/data-umami-event="book"/g)).toHaveLength(1)
    const more = main.slice(main.indexOf(`id="more"`))
    expect([...more.matchAll(/href="(\/tools\/[^"]+)"/g)].map((m) => m[1])).toEqual([
      "/tools/zond",
      "/tools/caldav-mcp",
      "/tools/rostok",
    ])
  })
})
