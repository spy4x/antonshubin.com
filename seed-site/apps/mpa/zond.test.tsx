import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Zond from "./routes/tools/zond.tsx"
import { handler as toolSlug } from "./routes/tools/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import { toolEntry } from "./content/tool-page.ts"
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

function site(overrides: Partial<MpaConfig> = {}) {
  const app = new App<State>()
    .use(
      pageMiddleware(
        { ...config, ...overrides },
        () => Promise.reject(new Error("No API")),
        () => false,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/tools/zond", { component: view(Zond) })
    .route("/tools/:slug", { handler: toolSlug })
    .handler()
  return (path = "/tools/zond", method = "GET") => app(new Request(origin + path, { method }), info)
}

async function renderZond(overrides: Partial<MpaConfig> = {}) {
  const response = await site(overrides)("/tools/zond")
  const html = await response.text()
  const main = html.split("<main")[1].split("</main>")[0].replaceAll("?__v=dev", "")
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
  return { status: response.status, html, main, graph }
}

const visibleText = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&amp;", "&")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&#x27;", "'")
    .replaceAll("\u00a0", " ")
    .replace(/\s+/g, " ")

const zond = toolEntry("zond")

describe("/tools/zond", () => {
  it("answers GET and HEAD 200, redirects trailing slash 301, and omits inline <style> and <video>", async () => {
    const serve = site()
    const head = await serve("/tools/zond", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve("/tools/zond/?a=1")
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/zond?a=1")

    const { status, html, main } = await renderZond()
    expect(status).toBe(200)
    expect(html).not.toContain("<style")
    expect(main).not.toContain("<video")
    expect(main).toContain(`src="/video/tools/zond/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
  })

  it("emits SoftwareSourceCode, SoftwareApplication without url, and VideoObject", async () => {
    const { graph } = await renderZond()
    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/zond#tool",
      codeRepository: "https://github.com/spy4x/zond",
      programmingLanguage: "Go",
      license: "https://spdx.org/licenses/MIT",
      image: `${origin}/video/tools/zond/poster.webp`,
    })
    const app = graph.find((node) => node["@type"] === "SoftwareApplication")
    expect(app).toMatchObject({
      "@id": "https://antonshubin.com/tools/zond#app",
      applicationCategory: "DeveloperApplication",
    })
    expect("url" in app).toBe(false)
    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/zond#demo",
      name: "zond: add services, start it, ask which ones are up",
      thumbnailUrl: `${origin}/video/tools/zond/poster.webp`,
      contentUrl: `${origin}/video/tools/zond/demo.mp4`,
      uploadDate: "2026-10-22",
      duration: "PT58S",
      about: { "@id": "https://antonshubin.com/tools/zond#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
  })

  it("shows the diagram, Ask zond and quick start in order with lazy diagram and four copy buttons", async () => {
    const { main } = await renderZond()
    const h2s = [...main.matchAll(/<h2 id="(problem|ask-zond|quick-start)"/g)].map((m) => m[1])
    expect(h2s).toEqual(["problem", "ask-zond", "quick-start"])

    const diagram = main.match(/<img[^>]*src="\/img\/tools\/zond\/diagram\.svg[?"][^>]*>/)
    expect(diagram).not.toBeNull()
    expect(diagram![0]).toContain(`loading="lazy"`)
    expect(diagram![0]).not.toContain(`fetchpriority`)
    expect(diagram![0]).toContain(`alt="You reach metube through the SSO proxy.`)
    expect(main).toContain(`srcset="/img/tools/zond/diagram-narrow.svg"`)

    const text = visibleText(main)
    for (
      const line of [
        "image: ghcr.io/spy4x/zond:latest",
        'volumes: ["./zond.yml:/app/zond.yml:ro,z"]',
        "docker compose up -d && curl http://localhost:8080/health/metube",
        'url: "https://zond.example.com/health/metube"',
        '- "[STATUS] == 200"',
      ]
    ) {
      expect(text).toContain(line)
    }
    expect(
      [...main.matchAll(/data-umami-event="tool-install-copy" data-umami-event-item="zond"/g)],
    ).toHaveLength(4)
  })

  it("leaves out Book when no booking URL is set", async () => {
    const { main } = await renderZond({ scheduleUrl: undefined })
    expect(main).not.toContain(`data-umami-event="book"`)
  })

  it("notes the 3 s grafana timeout, never prints an internal URL in output, and puts tool-try on radios only", async () => {
    const { main } = await renderZond()
    const text = visibleText(main)
    expect(text).toContain(
      "zond asks every target at once, so a stopped container can make /health wait out that target's whole timeout: 3 s for grafana.",
    )

    const start = main.indexOf("<output")
    const output = main.slice(start, main.indexOf("</output>", start))
    expect(start).toBeGreaterThan(-1)
    expect(output.length).toBeGreaterThan(0)
    expect(output).not.toMatch(/hl-|:\d{4,5}\/|http:\/\//)

    for (
      const path of [
        "/health/metube",
        "/health/ollama",
        "/health/grafana",
        "/health",
        "/health/jellyfin",
      ]
    ) {
      const radio =
        main.match(new RegExp(`<input[^>]*data-umami-event-part="ask:${path}"[^>]*>`))?.[0] ?? ""
      expect(radio).toContain(`data-umami-event="tool-try" data-umami-event-item="zond"`)
      expect(radio).toContain(`type="radio"`)
    }
    expect(main).not.toMatch(/<label[^>]*data-umami-event=/)
  })

  it("describes JSON probe latency in v1.2.0 and notes the older GHCR latest image", async () => {
    const dontUse = (zond.dontUseIf ?? []).join(" ")
    expect(dontUse.toLowerCase()).not.toContain("response times")
    expect(dontUse).toContain("metrics")
    expect(dontUse).toContain("content checks")
    expect(zond.summary).toContain("Accept: application/json")
    expect(zond.summary).toContain("latency_ms")

    const { main } = await renderZond()
    const text = visibleText(main)
    expect(text).toContain("Accept: application/json")
    expect(text).toContain("latency_ms")
    expect(text).toContain("404")
    expect(text).toContain("plain text")
    expect(text).toContain("internal URLs, response bodies or tokens")
    expect(text).toContain("ghcr.io/spy4x/zond:latest")
    expect(text).toContain("August 2026")
    expect(text).toContain("v1.2.0")
    expect(text).toContain("docker build")
  })
})
