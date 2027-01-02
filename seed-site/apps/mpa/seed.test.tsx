import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import ToolsIndex from "./routes/tools/index.tsx"
import CaldavMcp from "./routes/tools/caldav-mcp.tsx"
import CaldavTasksWeb from "./routes/tools/caldav-tasks-web.tsx"
import Dotfiles from "./routes/tools/dotfiles.tsx"
import Issuemill from "./routes/tools/issuemill.tsx"
import Mig from "./routes/tools/mig.tsx"
import Oko from "./routes/tools/oko.tsx"
import Rostok from "./routes/tools/rostok.tsx"
import Seed from "./routes/tools/seed.tsx"
import TsLibs from "./routes/tools/ts-libs.tsx"
import Zond from "./routes/tools/zond.tsx"
import { handler as toolPage } from "./routes/tools/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import { TOOLS } from "./content/tools.ts"
import type { State } from "./utils.ts"

const origin = "https://www.example.com"
const author = "https://antonshubin.com"
const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: origin,
  apiOrigin: "https://app.example.com",
  scheduleUrl: "https://meet.example.com",
}
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

const serve = new App<State>()
  .use(pageMiddleware(config, () => Promise.reject(new Error("No API")), () => false))
  .appWrapper(view(AppWrapper))
  .layout("*", view(Layout))
  .route("/tools", { component: view(ToolsIndex) })
  .route("/tools/caldav-mcp", { component: view(CaldavMcp) })
  .route("/tools/caldav-tasks-web", { component: view(CaldavTasksWeb) })
  .route("/tools/dotfiles", { component: view(Dotfiles) })
  .route("/tools/issuemill", { component: view(Issuemill) })
  .route("/tools/mig", { component: view(Mig) })
  .route("/tools/oko", { component: view(Oko) })
  .route("/tools/rostok", { component: view(Rostok) })
  .route("/tools/seed", { component: view(Seed) })
  .route("/tools/ts-libs", { component: view(TsLibs) })
  .route("/tools/zond", { component: view(Zond) })
  .route("/tools/:slug", { handler: toolPage })
  .handler()
const get = (path: string, method = "GET") => serve(new Request(origin + path, { method }), info)

const text = (html: string) =>
  html.replace(/<[^>]*>/g, "").replaceAll("&#39;", "'").replaceAll("\u00a0", " ")
    .replace(/\s+/g, " ").trim()

async function renderPage() {
  const response = await get("/tools/seed")
  const html = await response.text()
  // Images carry the build's cache-busting query; the addresses under it are what matters.
  const main = html.split("<main")[1].split("</main>")[0].replaceAll("?__v=dev", "")
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
  return { status: response.status, html, main, graph }
}

const headings = (html: string, level: number) =>
  [...html.matchAll(new RegExp(`<h${level}\\b[^>]*>(.*?)</h${level}>`, "gs"))]
    .map((m) => text(m[1]))

const SUMMARY =
  "Seed is my MIT-licensed SaaS starter. It includes an API, an offline web app, a public site, a worker and an admin panel. I drew on my experience shipping 80+ projects. I use Seed in production for Pursekin. Seed itself is at the release candidate stage."

describe("/tools/seed", () => {
  it("keeps today's H1, title, description, H2s and More tools", async () => {
    const { status, html, main } = await renderPage()
    expect(status).toBe(200)
    expect(headings(main, 1)).toEqual(["The groundwork every SaaS needs, already built."])
    expect(headings(main, 2)).toEqual([
      "See it running",
      "What you get",
      "Where it stands",
      "Facts",
      "Use it if",
      "Skip it if",
      "Posts about it",
      "Two ways to use it",
      "More tools",
    ])
    expect(html).toContain("<title>Seed, my open-source SaaS starter — Anton Shubin</title>")
    expect(html).toContain(
      `name="description" content="Seed is my MIT-licensed SaaS starter with teams, billing per member and an offline web app. I use it in production for Pursekin, my finance tracker. Seed…"`,
    )
    expect(html).toContain(`property="og:image" content="${origin}/img/og/tools/seed.png"`)
    const more = main.split(`id="more"`)[1] ?? ""
    expect([...more.matchAll(/href="(\/tools\/[^"]+)"/g)].map((m) => m[1]))
      .toEqual(["/tools/issuemill", "/tools/pursekin", "/tools/preact-components"])
  })

  it("carries today's code, application and video JSON-LD", async () => {
    const { graph } = await renderPage()
    const url = `${origin}/tools/seed`
    const node = (type: string) => {
      const { "@context": _, ...rest } = graph.find((n) => n["@type"] === type) ?? {}
      return rest
    }
    const shared = {
      name: "Seed",
      description: SUMMARY,
      author: { "@id": `${author}/#person` },
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
    }
    expect(node("SoftwareSourceCode")).toEqual({
      ...shared,
      "@type": "SoftwareSourceCode",
      "@id": `${author}/tools/seed#tool`,
      url,
      codeRepository: "https://github.com/spy4x/seed",
      programmingLanguage: "TypeScript",
      license: "https://spdx.org/licenses/MIT",
      image: `${origin}/video/tools/seed/poster.webp`,
      sameAs: ["https://github.com/spy4x/seed", "https://seedsaas.com"],
      subjectOf: [
        "seed-saas-starter",
        "saas-boilerplate-for-your-mvp",
        "migrate-from-deno-to-node-and-bun",
        "trail-code-claude-code-test",
        "passkey-autofill-bitwarden-tab-focus",
        "one-editor-per-entity",
        "preserve-unsaved-edits",
      ].map((slug) => ({ "@id": `${author}/blog/${slug}#article` })),
    })
    expect(node("SoftwareApplication")).toEqual({
      ...shared,
      "@type": "SoftwareApplication",
      "@id": `${author}/tools/seed#app`,
      applicationCategory: "DeveloperApplication",
      url: "https://app.seedsaas.com",
      sameAs: ["https://seedsaas.com"],
    })
    expect(node("VideoObject")).toEqual({
      "@type": "VideoObject",
      "@id": `${author}/tools/seed#demo`,
      name: "Seed, from cloning the repository to the app and the admin panel",
      description:
        "57\u00a0s, with captions and music: clone Seed, write the env file with one command, start every service, write a note the whole team can read, then find a teammate in the admin panel on its own host.",
      thumbnailUrl: `${origin}/video/tools/seed/poster.webp`,
      contentUrl: `${origin}/video/tools/seed/demo.mp4`,
      uploadDate: "2026-12-15",
      duration: "PT57S",
      about: { "@id": `${author}/tools/seed#tool` },
    })
    const crumbs = graph.find((n) => n["@type"] === "BreadcrumbList").itemListElement
    expect(crumbs.map((c: { name: string }) => c.name)).toEqual(["Anton Shubin", "Tools", "Seed"])
  })

  it("keeps the quick start, the next commands split at init, and the website link", async () => {
    const { main } = await renderPage()
    const create = "gh repo create my-product --template spy4x/seed --private --clone"
    const blocks = [...main.matchAll(/<code\b[^>]*>(.*?)<\/code>/gs)]
      .map((m) => m[1].replace(/<[^>]*>/g, ""))
    expect(blocks).toEqual([
      create,
      "cd my-product\ndeno task init",
      "init",
      "infra/envs/.env",
      "deno task dev",
      "http://app.localhost",
      create,
    ])
    expect(text(main)).toContain(
      "init generates the secrets in infra/envs/.env and asks for the project name. Answer it, then run:",
    )
    expect(main).toMatch(/<details\b[^>]*><summary\b[^>]*>The next commands<\/summary>/)
    expect(main).toContain(`href="https://github.com/spy4x/seed#quick-start"`)
    expect(main).toContain(`href="https://seedsaas.com"`)
    expect(main.match(/data-umami-event="tool-install-copy"/g)).toHaveLength(4)
  })

  it("shows the app, the website, the captioned admin clip and the demo note", async () => {
    const { main } = await renderPage()
    const running = main.split(`id="running"`)[1].split(`id="features"`)[0]
    expect(headings(running, 3)).toEqual(["The app", "The public website", "Seed's admin panel"])
    expect(running).toContain(`src="/img/tools/seed/running-app-720.webp"`)
    expect(running).toContain(`src="/img/tools/seed/running-site-720.webp"`)
    expect(running).toContain(`href="/video/tools/seed/admin-panel.webm"`)
    expect(running).toContain(`src="/video/tools/seed/admin-panel-poster-1920.webp"`)
    expect(running).toContain(`data-analytics-place="body"`)
    expect(text(running)).toContain("The SPA, which works offline.")
    expect(text(running)).toContain(
      "Sample data, 54 s, with captions and music.",
    )
    expect(text(running)).toContain(
      "Try the sample data as a guest. The public admin panel shows other visitors your IP address and any email address you sign up with. The demo resets every night at midnight Pacific time.",
    )
  })

  it("keeps six features with their pictures and four links into the demo", async () => {
    const { main } = await renderPage()
    const features = main.split(`id="features"`)[1].split(`id="standing"`)[0]
    expect(headings(features, 3)).toEqual([
      "Teams from the first sign-up",
      "Realtime by default",
      "Works offline",
      "Billing per member",
      "Sign-in done properly",
      "An admin area",
    ])
    expect([...features.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "members-352",
      "realtime-a-640",
      "realtime-pair-1296",
      "conflict-phone-386",
      "conflict-802",
      "plan-382",
      "security-462",
      "users-phone-352",
      "users-647",
    ].map((name) => `/img/tools/seed/${name}.webp`))
    const links = [...features.matchAll(/<a\b[^>]*data-umami-event-place="card"[^>]*>(.*?)<\/a>/gs)]
    expect(links.map((m) => text(m[1]))).toEqual([
      "Try it in the demo (opens in a new tab)",
      "Try it: open the demo in two windows (opens in a new tab)",
      "Try it: open the demo, then go offline (opens in a new tab)",
      "Open the sign-in screen (opens in a new tab)",
    ])
  })
})

describe("the addresses under /tools", () => {
  // `preact-components` is ported elsewhere and has no page here yet.
  const slugs = Object.keys(TOOLS).filter((slug) => slug !== "preact-components")

  it("answer 200 for the index and every ported tool", async () => {
    for (const path of ["/tools", ...slugs.map((slug) => `/tools/${slug}`)]) {
      const response = await get(path)
      await response.body?.cancel()
      expect([path, response.status]).toEqual([path, 200])
    }
  })

  for (
    const [old, now] of [["template", "seed"], ["financy", "pursekin"], ["ringmaster", "issuemill"]]
  ) {
    it(`sends /tools/${old} once, for good, to /tools/${now} with the query`, async () => {
      for (const path of [`/tools/${old}`, `/tools/${old}/`]) {
        const moved = await get(`${path}?utm_source=x`)
        await moved.body?.cancel()
        expect(moved.status).toBe(301)
        expect(moved.headers.get("location")).toBe(`/tools/${now}?utm_source=x`)
        const end = await get(moved.headers.get("location")!)
        await end.body?.cancel()
        expect(end.status).toBe(200)
      }
    })
  }
})
