import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Dotfiles from "./routes/tools/dotfiles.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const origin = "https://www.example.com"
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
  .route("/tools/dotfiles", { component: view(Dotfiles) })
  .handler()
const get = (path: string, method = "GET") => serve(new Request(origin + path, { method }), info)

async function renderPage() {
  const response = await get("/tools/dotfiles")
  const html = await response.text()
  const main = html.split("<main")[1].split("</main>")[0]
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
  return { status: response.status, html, main, graph }
}

const text = (html: string) =>
  html.replace(/<[^>]*>/g, "").replaceAll("&#39;", "'").replace(/\s+/g, " ").trim()

describe("/tools/dotfiles", () => {
  it("answers HEAD 200 and redirects a trailing slash, keeping the query", async () => {
    const head = await get("/tools/dotfiles", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await get("/tools/dotfiles/?a=1")
    await slash.body?.cancel()
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/dotfiles?a=1")
  })

  it("keeps the live page's H1, title, description and JSON-LD", async () => {
    const { status, html, main, graph } = await renderPage()
    expect(status).toBe(200)
    expect([...main.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gs)].map((m) => text(m[1])))
      .toEqual(["My AI agent workflow"])
    expect(html).toContain(`<title>My AI agent workflow — Anton Shubin</title>`)
    expect(html).toContain(
      `name="description" content="How I check the code AI agents write and limit what they spend."`,
    )
    expect(html).toContain(`property="og:image" content="${origin}/img/og/tools/dotfiles.png"`)
    for (const type of ["SoftwareSourceCode", "SoftwareApplication", "VideoObject"]) {
      expect(graph.map((node) => node["@type"])).not.toContain(type)
    }
    const crumbs = graph.find((node) => node["@type"] === "BreadcrumbList").itemListElement
    expect(crumbs.map((crumb: { name: string }) => crumb.name))
      .toEqual(["Anton Shubin", "Tools", "My AI agent workflow"])
  })

  it("keeps the intro, the four checks in order, the incident, the budget and the weekly audit", async () => {
    const { main } = await renderPage()
    expect(text(main)).toContain(
      "AI agents write most of my code. A separate agent reviews every change. I set a daily budget and review the work myself every week.",
    )
    const list = main.match(/<ol\b[^>]*>(.*?)<\/ol>/s)?.[1] ?? ""
    expect([...list.matchAll(/<li\b[^>]*>(.*?)<\/li>/gs)].map((m) => text(m[1]))).toEqual([
      "Written issue. I start with what needs to change and how we’ll know it works.",
      "Failing test. For a bug fix, the coding agent first writes a test and watches it fail. That tells me the test can catch the bug.",
      "Independent review. A separate reviewer agent checks the change against the issue. Once, an agent said its tests covered every case. The reviewer found two missing cases and rejected the change.",
      "Automated checks. The project’s checks have to pass before the change can merge.",
    ])
    expect([...main.matchAll(/<h2\b[^>]*>(.*?)<\/h2>/gs)].map((m) => text(m[1]))).toEqual([
      "How a change gets through",
      "Where my rules came from",
      "What I check every week",
    ])
    for (
      const paragraph of [
        "One of my agents merged a stranger’s contribution under my name. I’d told it when to merge, but I’d left out whose work it could merge. Now it has to check the author and wait for my permission before acting on someone else’s contribution.",
        "When the daily budget runs out, new runs stop. Agents already working finish their tasks.",
        "Every week I read the code and go through the agents’ sessions. I look for where they got stuck, what it cost and which rule or check I need to change.",
      ]
    ) expect(text(main)).toContain(paragraph)
  })

  it("shows the Tools link, the status and one team offer, and no clip, repository or closing band", async () => {
    const { main } = await renderPage()
    expect(main).toContain(`href="/tools"`)
    expect(text(main)).toContain("In use")
    const offer = main.match(/<a\b[^>]*href="\/catalog\/[^>]*>.*?<\/a>/gs) ?? []
    expect(offer).toHaveLength(1)
    expect(text(offer[0]!)).toBe("See how I set this up for your team")
    const target = "/catalog/cto-advisory-retainer#ai-development-workflow"
    expect(offer[0]).toContain(`href="${target}"`)
    expect(offer[0]).toContain(`data-umami-event="cta"`)
    expect(offer[0]).toContain(`data-umami-event-place="body"`)
    expect(offer[0]).toContain(`data-umami-event-target="${target}"`)
    expect(offer[0]).toContain(`data-umami-event-item="dotfiles"`)
    expect(main).not.toMatch(/<video|\/video\/tools|github\.com|cta-bottom|id="more"|"book"/)
  })
})
