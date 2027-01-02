import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Oko from "./routes/tools/oko.tsx"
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
    .route("/tools/oko", { component: view(Oko) })
    .route("/tools/:slug", { handler: toolSlug })
    .handler()
  return (path = "/tools/oko", method = "GET") => app(new Request(origin + path, { method }), info)
}

async function renderOko(overrides: Partial<MpaConfig> = {}) {
  const response = await site(overrides)("/tools/oko")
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

function codeText(html: string, id: string): string {
  const match = html.match(new RegExp(`<code id="${id}">([\\s\\S]*?)</code>`))
  expect(match, `no <code id="${id}">`).not.toBeNull()
  return visibleText(match![1])
}

const oko = toolEntry("oko")

describe("/tools/oko", () => {
  it("answers GET and HEAD 200, redirects trailing slash 301, and omits inline <style> and <video>", async () => {
    const serve = site()
    const head = await serve("/tools/oko", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve("/tools/oko/?a=1")
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/oko?a=1")

    const { status, html, main } = await renderOko()
    expect(status).toBe(200)
    expect(html).not.toContain("<style")
    expect(main).not.toContain(`style="`)
    expect(main).not.toContain("<video")
    expect(main).toContain(`src="/video/tools/oko/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
  })

  it("emits SoftwareSourceCode, SoftwareApplication with dash URL, and VideoObject without offers or ratings", async () => {
    const { graph } = await renderOko()
    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/oko#tool",
      codeRepository: "https://github.com/spy4x/oko",
      programmingLanguage: "Go",
      license: "https://spdx.org/licenses/MIT",
      image: `${origin}/video/tools/oko/poster.webp`,
    })
    const app = graph.find((node) => node["@type"] === "SoftwareApplication")
    expect(app).toMatchObject({
      "@id": "https://antonshubin.com/tools/oko#app",
      applicationCategory: "DeveloperApplication",
      url: "https://dash.antonshubin.com",
    })
    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/oko#demo",
      name: "oko: add a service to config.json, reload, search the dashboard",
      thumbnailUrl: `${origin}/video/tools/oko/poster.webp`,
      contentUrl: `${origin}/video/tools/oko/demo.mp4`,
      uploadDate: "2026-10-22",
      duration: "PT44S",
      about: { "@id": "https://antonshubin.com/tools/oko#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
  })

  it("renders From config to card, What it is not and Quick start in order with three copy buttons", async () => {
    const { main } = await renderOko()
    const h2s = [...main.matchAll(/<h2 id="(config-to-card|not|quick-start)"/g)].map((m) => m[1])
    expect(h2s).toEqual(["config-to-card", "not", "quick-start"])
    expect(
      [...main.matchAll(/data-umami-event="tool-install-copy" data-umami-event-item="oko"/g)],
    ).toHaveLength(3)
  })

  it("offers up, down and unknown radios with Up checked, lazy card images and tool-try on radios only", async () => {
    const { main } = await renderOko()
    const radios = [...main.matchAll(/<input[^>]*name="oko-card-state"[^>]*>/g)].map(([tag]) => tag)
    expect(radios).toHaveLength(3)
    expect(main).not.toMatch(/<label[^>]*data-umami-event=/)

    for (const state of ["up", "down", "unknown"]) {
      const radio = radios.find((tag) => tag.includes(`value="${state}"`))
      expect(radio, `no ${state} radio`).toBeDefined()
      expect(radio!.includes("checked"), `${state} checked`).toBe(state === "up")
      expect(radio).toContain(`data-umami-event="tool-try"`)
      expect(radio).toContain(`data-umami-event-part="state:${state}"`)
      expect(radio).toContain(`data-umami-event-item="oko"`)

      const wrapper = main.match(
        new RegExp(
          `<div[^>]*data-oko-state="${state}"[^>]*>\\s*<img[^>]*card-${state}\\.webp[^>]*>`,
        ),
      )?.[0]
      expect(wrapper, `no ${state} picture wrapper`).toBeDefined()
      expect(wrapper).toContain(`loading="lazy"`)
      expect(wrapper).not.toContain(`fetchpriority`)
      expect(main).toMatch(new RegExp(`<p[^>]*data-oko-state="${state}"`))
    }
  })

  it("shows the focus hint immediately above #oko-config-entry and keeps valid JSON", async () => {
    const { main } = await renderOko()
    const hint = main.match(
      /<p id="oko-config-hint"[^>]*>([\s\S]*?)<\/p>\s*<div[^>]*role="group"[^>]*aria-labelledby="oko-config-entry-file"/,
    )
    expect(hint, "no #oko-config-hint immediately above #oko-config-entry").not.toBeNull()
    expect(visibleText(hint![1]).trim()).toBe(
      "Hover or focus a line to see its field on the card.",
    )
    expect(main.indexOf(`id="oko-config-hint"`)).toBeLessThan(
      main.indexOf(`id="oko-config-entry"`),
    )
    const entry = JSON.parse(codeText(main, "oko-config-entry"))
    expect(entry.name).toBe("Audiobooks")
  })

  it("keeps valid JSON in the config entry and quick start config, and matches 6 markers to 6 legend items", async () => {
    const { main } = await renderOko()
    const entry = JSON.parse(codeText(main, "oko-config-entry"))
    expect(entry.name).toBe("Audiobooks")
    expect(entry.icon).toBe("\u{1F4DA}")
    const quick = JSON.parse(codeText(main, "oko-config"))
    expect(quick.servers[0].services[0].endpoint).toBe("home_photos")

    const fields = new Set([...main.matchAll(/data-line="(\d)"/g)].map(([, n]) => Number(n)))
    expect([...fields].sort()).toEqual([1, 2, 3, 4, 5, 6])
    const markers = [...main.matchAll(/data-oko-marker="(\d)"/g)].map(([, n]) => Number(n))
    expect(markers.sort()).toEqual([1, 2, 3, 4, 5, 6])
    const legend = main.slice(main.indexOf("<ol", main.indexOf("config-to-card")))
    expect([...legend.slice(0, legend.indexOf("</ol>")).matchAll(/<li/g)]).toHaveLength(6)
  })

  it("says what search and theme do today and notes older demo cards, clip and v1.0.0 image", async () => {
    const launcher =
      /In oko, press Ctrl\+K \(Cmd\+K on a Mac\), type part of a name and press Enter to open/
    const theme = /The dashboard follows your system's light or dark theme/
    expect(oko.summary).toMatch(launcher)
    expect(oko.summary).toMatch(theme)

    const { main } = await renderOko()
    const text = visibleText(main)
    expect(text).toMatch(launcher)
    expect(text).toMatch(theme)
    expect(text).toMatch(/servers, recorded in October 2026/)
    expect(text).toMatch(/Opening a service from the search and the light theme came later/)
    expect(text).toMatch(
      /pictures come from the October 2026 demo.*a down card now also says “down”/,
    )
    expect(text).toMatch(
      /older 1\.0\.0 image, the search only filters the cards and the page is always dark/,
    )
  })

  it("leaves out Book when no booking URL is set", async () => {
    const { main } = await renderOko({ scheduleUrl: undefined })
    expect(main).not.toContain(`data-umami-event="book"`)
  })
})
