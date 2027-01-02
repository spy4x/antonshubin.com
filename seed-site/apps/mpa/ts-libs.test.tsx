import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import TsLibs from "./routes/tools/ts-libs.tsx"
import { handler as toolSlug } from "./routes/tools/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import {
  TS_LIBS_QUICK_START,
  tsLibsPackages,
  tsLibsReasons,
} from "./components/tools/ts-libs-data.ts"
import { ToolBand } from "./components/tool-frame/tool-band.tsx"
import { ToolHero } from "./components/tool-frame/tool-hero.tsx"
import { toolEntry } from "./content/tool-page.ts"
import type { State } from "./utils.ts"
import { renderToString } from "preact-render-to-string"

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
    .route("/tools/ts-libs", { component: view(TsLibs) })
    .route("/tools/:slug", { handler: toolSlug })
    .handler()
  return (path = "/tools/ts-libs", method = "GET") =>
    app(new Request(origin + path, { method }), info)
}

async function renderPage(serve = site()) {
  const response = await serve("/tools/ts-libs")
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

describe("/tools/ts-libs", () => {
  it("answers GET and HEAD 200, redirects trailing slash 301 keeping query, and omits inline <style>, style= and <video>", async () => {
    const serve = site()
    const head = await serve("/tools/ts-libs", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve("/tools/ts-libs/?a=1")
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/ts-libs?a=1")

    const { status, html, main } = await renderPage(serve)
    expect(status).toBe(200)
    expect(html).not.toContain("<style")
    expect(main).not.toContain(`style="`)
    expect(main).not.toContain("<video")
    expect(main).toContain(`src="/video/tools/ts-libs/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
  })

  it("renders exact H1, <title>, meta description, and SoftwareSourceCode, VideoObject and BreadcrumbList JSON-LD without SoftwareApplication", async () => {
    const { html, main, graph } = await renderPage()
    expect(html).toContain(
      `<title>ts-libs: TypeScript libraries for servers and browsers — Anton Shubin</title>`,
    )
    expect(html.replaceAll("&amp;", "&")).toContain(
      `name="description" content="Pick one of thirteen packages to validate a form, search a site, read a bank statement or handle sign-in. Each has its own install command and example."`,
    )
    const h1 = main.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1]
    expect(visibleText(h1 ?? "").trim()).toBe(
      "Small TypeScript libraries on web standards, for the server and the browser.",
    )

    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/ts-libs#tool",
      codeRepository: "https://github.com/spy4x/ts-libs",
      license: "https://spdx.org/licenses/MIT",
      version: "1.174.0",
      image: `${origin}/video/tools/ts-libs/poster.webp`,
    })
    expect(source.programmingLanguage).toBeUndefined()
    expect(source.offers).toBeUndefined()
    expect(source.aggregateRating).toBeUndefined()

    expect(graph.find((node) => node["@type"] === "SoftwareApplication")).toBeUndefined()

    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/ts-libs#demo",
      name: "ts-libs: time zones, money and form input",
      thumbnailUrl: `${origin}/video/tools/ts-libs/poster.webp`,
      contentUrl: `${origin}/video/tools/ts-libs/demo.mp4`,
      uploadDate: "2026-10-22",
      duration: "PT52S",
      about: { "@id": "https://antonshubin.com/tools/ts-libs#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
    expect(graph.find((node) => node["@type"] === "BreadcrumbList")).toBeDefined()
  })

  it("shows the hero JSR action button and two Run the example blocks (hero and band)", async () => {
    const { main } = await renderPage()
    const hero = main.split("</header>")[0]
    expect(hero).toContain(`href="https://jsr.io/@spy4x"`)
    expect(hero).toContain(`See the packages on JSR`)
    expect(hero).toContain(`data-umami-event-to="registry"`)
    expect(hero).toContain(`data-umami-event-place="hero"`)

    const runExamples = [...main.matchAll(/data-run-example/g)]
    expect(runExamples).toHaveLength(2)
    expect(main).toContain(`id="run-example-hero"`)
    expect(main).toContain(`id="run-example-band"`)
    expect(main).toContain(`https://github.com/spy4x/ts-libs#readme`)

    const band = main.slice(main.indexOf(`id="cta-bottom"`))
    expect(band).toContain(`The code is on GitHub under the MIT licence.`)
    expect(band).toContain(`id="run-example-band"`)
    expect(band).toContain(`View on GitHub`)
    expect(band).not.toContain(`id="band-install-ts-libs"`)

    for (const id of ["run-example-hero", "run-example-band"]) {
      const code = main.match(new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`))?.[1] ?? ""
      expect(visibleText(code)).toBe(visibleText(TS_LIBS_QUICK_START))
    }
  })

  it("renders all 13 exclusive package disclosures with only validation open, notes, JSR links and tool-try attrs", async () => {
    const { main } = await renderPage()
    expect(visibleText(main)).toContain("13 packages on JSR")

    const details = [...main.matchAll(/<details\b[^>]*data-package="([^"]+)"[^>]*>/g)]
    expect(details).toHaveLength(13)
    expect(details.map((m) => m[1])).toEqual(tsLibsPackages.map((p) => p.name))

    const openDetails = details.filter((m) => /\bopen\b/.test(m[0])).map((m) => m[1])
    expect(openDetails).toEqual(["validation"])

    for (const [tag, name] of details) {
      expect(tag).toContain(`name="ts-libs-package"`)
      expect(tag).toContain(`id="package-${name}"`)
      expect(main).toContain(
        `data-umami-event="tool-try" data-umami-event-item="ts-libs" data-umami-event-part="${name}"`,
      )
      expect(main).toContain(`href="https://jsr.io/@spy4x/${name}"`)
      expect(main).toContain(`aria-label="Copy the install command for @spy4x/${name}"`)
    }

    expect(visibleText(main)).toContain(
      "Import createFilePushSubscriptionStore from @spy4x/integrations/push-file-store.",
    )
    expect(visibleText(main)).toContain(
      "Import extractPdfLines from @spy4x/bank-statements/pdf and pass the PDF bytes as upload.",
    )
  })

  it("renders 4 reasons and 3 uses with proof links", async () => {
    const { main } = await renderPage()
    const reasons = [...main.matchAll(/data-reason/g)]
    expect(reasons).toHaveLength(tsLibsReasons.length)
    expect(reasons).toHaveLength(4)
    for (const r of tsLibsReasons) {
      expect(visibleText(main)).toContain(r.title)
    }

    const useSection = main.slice(
      main.indexOf(`id="use"`),
      main.indexOf(`</section>`, main.indexOf(`id="use"`)),
    )
    expect(visibleText(useSection)).toContain("Seed, my SaaS starter, imports ten of the packages.")
    expect(visibleText(useSection)).toContain("My meeting scheduler mig imports seven of them.")
    expect(visibleText(useSection)).toContain("This site imports seven of them.")
    expect(useSection).toContain(`https://github.com/spy4x/seed/blob/main/deno.jsonc`)
    expect(useSection).toContain(`https://github.com/spy4x/mig/blob/main/deno.json`)
    expect(useSection).toContain(`https://github.com/spy4x/antonshubin.com/blob/main/deno.json`)
    expect(useSection).toContain(`border-strong`)
    expect(useSection).not.toContain(`border-border-strong`)
  })

  it("supports ToolHero action override/null suppression and ToolBand bandInstall override without affecting defaults", () => {
    const pursekin = toolEntry("pursekin")
    const defaultHero = renderToString(<ToolHero slug="pursekin" tool={pursekin} />)
    expect(defaultHero).toContain(pursekin.live!.label)
    expect(defaultHero).toContain(`data-umami-event-to="live"`)

    const suppressedHero = renderToString(
      <ToolHero slug="pursekin" tool={pursekin} action={null} />,
    )
    expect(suppressedHero).not.toContain(pursekin.live!.label)

    const customHero = renderToString(
      <ToolHero
        slug="ts-libs"
        tool={toolEntry("ts-libs")}
        action={{ label: "Browse JSR", href: "https://jsr.io/@spy4x", to: "registry" }}
      />,
    )
    expect(customHero).toContain("Browse JSR")
    expect(customHero).toContain(`data-umami-event-to="registry"`)

    const defaultBand = renderToString(
      <ToolBand slug="ts-libs" tool={toolEntry("ts-libs")} licence="MIT" />,
    )
    expect(defaultBand).toContain(`id="band-install-ts-libs"`)

    const customBand = renderToString(
      <ToolBand
        slug="ts-libs"
        tool={toolEntry("ts-libs")}
        licence="MIT"
        bandInstall={<div data-custom-install />}
      />,
    )
    expect(customBand).toContain("data-custom-install")
    expect(customBand).not.toContain(`id="band-install-ts-libs"`)
    expect(customBand).toContain("The code is on GitHub under the MIT licence.")
    expect(customBand).toContain("View on GitHub")
  })
})
