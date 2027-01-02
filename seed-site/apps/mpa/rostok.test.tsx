import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Rostok from "./routes/tools/rostok.tsx"
import { handler as toolSlug } from "./routes/tools/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import { catalogGroups, CATEGORY_LABELS, rostokCatalog } from "./components/tools/rostok-catalog.ts"
import { toolEntry } from "./content/tool-page.ts"
import { TOOLS } from "./content/tools.ts"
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
    .use(
      pageMiddleware(
        { ...config, ...overrides },
        fetcher,
        () => false,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/tools/rostok", { component: view(Rostok) })
    .route("/tools/:slug", { handler: toolSlug })
    .handler()
  return (path = "/tools/rostok", method = "GET") =>
    app(new Request(origin + path, { method }), info)
}

async function renderPage(serve = site()) {
  const response = await serve("/tools/rostok")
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

describe("/tools/rostok", () => {
  it("groups all 56 catalog stacks in CATEGORY_LABELS order sorted by name, matches pinned version, and throws on unknown category", () => {
    const rostok = toolEntry("rostok")
    expect(rostokCatalog.version).toBe(rostok.version)
    expect(rostokCatalog.stacks).toHaveLength(56)

    const groups = catalogGroups()
    expect(groups.map((g) => g.id)).toEqual(Object.keys(CATEGORY_LABELS))
    for (const g of groups) {
      const names = g.stacks.map((s) => s.name)
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
    }

    expect(() =>
      catalogGroups({
        version: "0.0.0",
        stacks: [{
          name: "x",
          description: "",
          category: "new",
          required: [],
          secret: [],
        }],
      })
    ).toThrow(`category "new"`)
  })

  it("answers GET and HEAD 200, redirects trailing slash 301 keeping query, and omits inline <style>, style= and <video>", async () => {
    const serve = site()
    const head = await serve("/tools/rostok", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve("/tools/rostok/?a=1")
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/rostok?a=1")

    const { status, html, main } = await renderPage(serve)
    expect(status).toBe(200)
    expect(html).not.toContain("<style")
    expect(main).not.toContain(`style="`)
    expect(main).not.toContain("<video")
    expect(main).toContain(`src="/video/tools/rostok/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
  })

  it("renders exact H1, <title>, and SoftwareSourceCode, SoftwareApplication, VideoObject and BreadcrumbList JSON-LD", async () => {
    const { html, main, graph } = await renderPage()
    expect(html).toContain(
      `<title>rostok: one-command self-hosted homelab scaffolder — Anton Shubin</title>`,
    )
    const h1 = main.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1]
    expect(visibleText(h1 ?? "").trim()).toBe(
      "Scaffold a self-hosted homelab from a curated catalog.",
    )

    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/rostok#tool",
      codeRepository: "https://github.com/spy4x/rostok",
      programmingLanguage: "TypeScript",
      version: "1.37.0",
      image: `${origin}/video/tools/rostok/poster.webp`,
    })
    const app = graph.find((node) => node["@type"] === "SoftwareApplication")
    expect(app).toMatchObject({
      "@id": "https://antonshubin.com/tools/rostok#app",
      applicationCategory: "DeveloperApplication",
    })
    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/rostok#demo",
      name: "rostok: install, run the wizard, deploy, open the service",
      thumbnailUrl: `${origin}/video/tools/rostok/poster.webp`,
      contentUrl: `${origin}/video/tools/rostok/demo.mp4`,
      uploadDate: "2026-10-22",
      duration: "PT1M28S",
      about: { "@id": "https://antonshubin.com/tools/rostok#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
    expect(graph.find((node) => node["@type"] === "BreadcrumbList")).toBeDefined()
  })

  it("places the binary installer line before data-tool-media in the hero and labels both copy buttons with their method", async () => {
    const { main } = await renderPage()
    const hero = main.split("</header>")[0]
    const installIdx = hero.indexOf(`id="install-rostok"`)
    const mediaIdx = hero.indexOf(`data-tool-media`)
    expect(installIdx).toBeGreaterThan(-1)
    expect(mediaIdx).toBeGreaterThan(installIdx)
    expect(hero).toContain(
      `curl -fsSL https://raw.githubusercontent.com/spy4x/rostok/main/install.sh | sh -s -- ${rostokCatalog.version}`,
    )
    expect(visibleText(hero)).toMatch(/Linux.*macOS.*no Deno/i)
    expect(hero).toMatch(/<p id="install-rostok-label"[^>]*>Install<\/p>/)
    expect(hero).toContain(`aria-labelledby="install-rostok-label"`)
    expect(hero).toContain(
      `aria-label="Copy the install command for rostok using the binary installer"`,
    )

    const band = main.slice(main.indexOf(`id="cta-bottom"`))
    expect(band).toContain(toolEntry("rostok").install!)
    expect(band).toContain(`aria-label="Copy the install command for rostok using Deno"`)
  })

  it("renders ThreeCommands, all 56 catalog stacks under their categories, own-tool links for the 5 tools, and WhatYouGet", async () => {
    const { main } = await renderPage()
    const text = visibleText(main)
    for (
      const command of ["rostok stack list", "rostok deploy home", "rostok upgrade", "rostok llms"]
    ) {
      expect(text).toContain(command)
    }
    expect(text).toContain(`${rostokCatalog.stacks.length} stacks.`)

    const rendered = [...main.matchAll(/<details data-stack="([^"]+)"/g)].map((m) => m[1])
    expect(rendered.toSorted()).toEqual(rostokCatalog.stacks.map((s) => s.name).toSorted())

    for (const g of catalogGroups()) {
      const start = main.indexOf(`id="stacks-${g.id}"`)
      expect(start, `no section for ${g.id}`).toBeGreaterThan(-1)
      expect(main).toContain(`href="#stacks-${g.id}"`)
      const next = main.indexOf(`aria-labelledby="stacks-`, start)
      const section = main.slice(start, next === -1 ? undefined : next)
      expect([...section.matchAll(/<details data-stack="([^"]+)"/g)].map((m) => m[1])).toEqual(
        g.stacks.map((s) => s.name),
      )
    }

    for (const s of rostokCatalog.stacks) {
      const addIdx = main.indexOf(`id="add-${s.name}"`)
      expect(addIdx, `id="add-${s.name}"`).toBeGreaterThan(-1)
      expect(
        visibleText(`<x ${main.slice(addIdx)}`).startsWith(
          `rostok stack add ${s.name} --server=home`,
        ),
      )
        .toBe(true)
      expect(main).toContain(`aria-label="Copy the command to add ${s.name}"`)
      expect(main).toContain(
        `data-umami-event="tool-try" data-umami-event-item="rostok" data-umami-event-part="stack:${s.name}"`,
      )
    }

    // Check required/secret empty vs populated rendering
    const emptyStack = rostokCatalog.stacks.find((s) => s.required.length === 0)
    const noSecretStack = rostokCatalog.stacks.find((s) => s.secret.length === 0)
    const popStack = rostokCatalog.stacks.find((s) => s.required.length > 0 && s.secret.length > 0)
    expect(emptyStack).toBeDefined()
    expect(noSecretStack).toBeDefined()
    expect(popStack).toBeDefined()
    const emptySection =
      main.slice(main.indexOf(`data-stack="${emptyStack!.name}"`)).split("</details>")[0]
    expect(visibleText(emptySection)).toContain("Asks for: none")
    const noSecretSection =
      main.slice(main.indexOf(`data-stack="${noSecretStack!.name}"`)).split("</details>")[0]
    expect(visibleText(noSecretSection)).toContain("Secrets: none")
    const popSection =
      main.slice(main.indexOf(`data-stack="${popStack!.name}"`)).split("</details>")[0]
    for (const key of [...popStack!.required, ...popStack!.secret]) {
      expect(popSection).toContain(`>${key}</code>`)
    }

    const own = rostokCatalog.stacks.filter((s) => Object.hasOwn(TOOLS, s.name)).map((s) => s.name)
      .toSorted()
    expect(own).toEqual(["caldav-mcp", "caldav-tasks-web", "mig", "oko", "zond"])
    const ownLinks = [
      ...main.matchAll(/This tool(?:'|&#39;)s page<span class="sr-only"> \(([^)]+)\)<\/span>/g),
    ]
      .map((m) => m[1])
      .toSorted()
    expect(ownLinks).toEqual(own)
    for (const name of own) {
      expect(main).toContain(`href="/tools/${name}"`)
    }

    const pre = main.match(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/)
    expect(pre).not.toBeNull()
    expect(pre![1]).toContain(`tabindex="0"`)
    expect(pre![1]).toContain(`role="region"`)
    expect(pre![1]).toContain(`aria-label="The project folder"`)
    expect(visibleText(pre![2])).toContain(".env.root.age # encrypted — safe to commit")
    expect(text).toContain("rostok env setup")
  })
})
