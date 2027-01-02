import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Issuemill from "./routes/tools/issuemill.tsx"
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
  .route("/tools/issuemill", { component: view(Issuemill) })
  .handler()

async function renderPage() {
  const response = await serve(new Request(`${origin}/tools/issuemill`), info)
  const html = await response.text()
  const main = html.split("<main")[1].split("</main>")[0].replaceAll("?__v=dev", "")
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
  return { html, main, graph }
}

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("\u00a0", " ")
    .replace(/\s+/g, " ")
    .replaceAll(" .", ".")
    .trim()

/** The links of a fragment as `[href, visible text]`. */
const links = (html: string) =>
  [...html.matchAll(/<a\b[^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/gs)]
    .map((match) => [match[1], text(match[2]).replace(" →", "")])

const section = (main: string, id: string) =>
  main.split(`aria-labelledby="${id}"`)[1].split("</section>")[0]

describe("/tools/issuemill", () => {
  it("shows the live hero copy, the link to issuemill.com and the clip without fetching it", async () => {
    const { main } = await renderPage()
    const hero = main.split("</header>")[0]

    expect(text(hero)).toContain(
      "Issuemill · runs AI coding agents on your GitHub issues · In use",
    )
    expect(text(hero)).toContain(
      "AI agents on real GitHub issues, with a reviewer and a daily budget. Issuemill runs Claude Code agents on your GitHub issues, on your own Linux machine. A second agent reviews every change before it merges, and a daily limit caps the spend.",
    )
    expect(text(hero)).toContain(
      "50 s, with captions and music: the reviewer finds a missing case, the first agent fixes it and adds a test, the checks pass and the change merges. The run is sample data.",
    )
    expect(text(hero)).toContain(
      "I run it every day on my own projects. For a team, I set it up on your machine and your subscription.",
    )
    expect(links(hero)).toContainEqual(["https://issuemill.com", "See issuemill.com"])
    expect(hero).toContain(`href="/video/tools/issuemill/demo.webm"`)
    expect(hero).toContain(`src="/video/tools/issuemill/poster.webp"`)
    expect(main).not.toContain("<video")
  })

  it("names the video and the app, and no source code, in JSON-LD", async () => {
    const { graph } = await renderPage()

    expect(graph.find((node) => node["@type"] === "SoftwareSourceCode")).toBeUndefined()
    expect(graph.find((node) => node["@type"] === "SoftwareApplication")).toMatchObject({
      description:
        "Runs Claude Code agents on GitHub issues, on your own Linux machine. It takes the next issue by priority, a second agent reviews every change against written rules, and a daily limit caps the spend. I use it every day on my own projects, and I can set it up and run it for your team.",
      applicationCategory: "DeveloperApplication",
      url: "https://issuemill.com",
      sameAs: ["https://issuemill.com"],
    })
    expect(graph.find((node) => node["@type"] === "VideoObject")).toMatchObject({
      name: "Issuemill: a second agent reviews the change before it merges",
      description:
        "50\u00a0s, with captions and music: the reviewer finds a missing case, the first agent fixes it and adds a test, the checks pass and the change merges. The run is sample data.",
      thumbnailUrl: `${origin}/video/tools/issuemill/poster.webp`,
      contentUrl: `${origin}/video/tools/issuemill/demo.mp4`,
      uploadDate: "2026-12-10",
      duration: "PT50S",
    })
  })

  it("lists the features, what works, what does not yet, and who it is for", async () => {
    const { main } = await renderPage()

    for (
      const line of [
        "Takes the next issue",
        "It picks the next issue by priority from the projects you register and opens a pull request for it.",
        "A reviewer before every merge",
        "A second agent checks every change against your written rules before it merges.",
        "A daily limit",
        "A daily limit caps the spend, and the panel shows what runs, what waits for you and what it cost.",
        "Today",
        "The next issue picked by priority, one per run",
        "A reviewer agent before every merge",
        "A daily limit that caps the spend",
        "A run's page that follows a working agent live",
        "Questions for you in one place, answered in the panel, on a computer or a phone",
        "A daily digest: what merged and what waits for you",
        "A read-only MCP server over the same data",
        "Sign-ups: today I set it up for you",
        "Its source, which will open under AGPL-3.0, free to run on your own server",
        "Your team works from GitHub issues and wants AI agents to take some of them, with a reviewer and a daily budget.",
        "You want me to set up the same workflow on your repositories, with your rules and your budget.",
        "You want to install it yourself today: its source is not public yet.",
        "Your team's work is not tracked in GitHub issues: each run starts from one.",
        "Your own Linux machine, on your own Claude Code subscription",
      ]
    ) expect(text(main)).toContain(line)
    expect(links(section(main, "fits"))).toEqual([[
      "/tools/seed",
      "Built on Seed, my SaaS starter.",
    ]])
  })

  it("links to no repository and no open issues, since the source is not public", async () => {
    const { main } = await renderPage()

    expect(main).not.toContain("github.com")
    expect(text(main)).not.toContain("View on GitHub")
    expect(text(main)).not.toContain("open issues")
  })

  it("links the post about it, as a card", async () => {
    const { main } = await renderPage()

    expect(links(section(main, "posts"))).toEqual([
      ["/blog/background-lead-ai-agents", "How I run my development with a background lead"],
    ])
    expect(section(main, "posts")).toMatch(
      /<div[^>]*data-story[^>]*>\s*<a[^>]*href="\/blog\/background-lead-ai-agents"/,
    )
  })

  it("says when you can run it yourself and offers to set it up", async () => {
    const { main } = await renderPage()

    expect(text(section(main, "use-yourself"))).toContain(
      "Not yet. The source will open under AGPL-3.0, free to run on your own server. It has no date yet.",
    )
    const build = section(main, "have-me-build")
    expect(text(build)).toContain(
      "I set up the same workflow on your team's repositories, with your rules and your budget.",
    )
    expect(links(build)).toEqual([
      ["/book", "Book a free 30-minute call"],
      ["/catalog", "Services"],
      ["/catalog/cto-advisory-retainer", "See the Fractional CTO offer"],
      ["https://issuemill.com", "issuemill.com"],
    ])
    expect(build).toMatch(
      /href="\/catalog\/cto-advisory-retainer"[^>]*data-umami-event="cta"[^>]*data-umami-event-target="\/catalog\/cto-advisory-retainer"/,
    )
    expect(build).toMatch(
      /href="https:\/\/issuemill\.com"[^>]*data-umami-event="outbound"[^>]*data-umami-event-to="live"/,
    )
  })
})
