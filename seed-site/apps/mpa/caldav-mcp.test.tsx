import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import CaldavMcp from "./routes/tools/caldav-mcp.tsx"
import { handler as toolSlug } from "./routes/tools/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import {
  ANSWER_SHAPE,
  CLIENTS_GUIDE,
  CONFIG_VERSION,
  DESKTOP_CONFIG,
  isToolOffered,
  MCP_TOOLS,
  splitDescription,
} from "./components/tools/caldav-mcp-data.ts"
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
    .route("/tools/caldav-mcp", { component: view(CaldavMcp) })
    .route("/tools/:slug", { handler: toolSlug })
    .handler()
  return (path = "/tools/caldav-mcp", method = "GET") =>
    app(new Request(origin + path, { method }), info)
}

async function renderPage(overrides: Partial<MpaConfig> = {}) {
  const response = await site(overrides)("/tools/caldav-mcp")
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

describe("/tools/caldav-mcp", () => {
  it("answers GET and HEAD 200, redirects trailing slash 301 keeping query, and omits inline <style> and <video>", async () => {
    const serve = site()
    const head = await serve("/tools/caldav-mcp", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve("/tools/caldav-mcp/?a=1")
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/caldav-mcp?a=1")

    const { status, html, main } = await renderPage()
    expect(status).toBe(200)
    expect(html).not.toContain("<style")
    expect(main).not.toContain(`style="`)
    expect(main).not.toContain("<video")
    expect(main).toContain(`src="/video/tools/caldav-mcp/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
  })

  it("emits SoftwareSourceCode, SoftwareApplication, VideoObject and BreadcrumbList JSON-LD without offers or ratings", async () => {
    const { graph } = await renderPage()
    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/caldav-mcp#tool",
      codeRepository: "https://github.com/spy4x/caldav-mcp",
      programmingLanguage: "TypeScript",
      image: `${origin}/video/tools/caldav-mcp/poster.webp`,
    })
    const app = graph.find((node) => node["@type"] === "SoftwareApplication")
    expect(app).toMatchObject({
      "@id": "https://antonshubin.com/tools/caldav-mcp#app",
      applicationCategory: "DeveloperApplication",
    })
    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/caldav-mcp#demo",
      name: "caldav-mcp: an assistant answers what is on today's task list",
      thumbnailUrl: `${origin}/video/tools/caldav-mcp/poster.webp`,
      contentUrl: `${origin}/video/tools/caldav-mcp/demo.mp4`,
      uploadDate: "2026-10-22",
      duration: "PT51S",
      about: { "@id": "https://antonshubin.com/tools/caldav-mcp#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
    expect(graph.find((node) => node["@type"] === "BreadcrumbList")).toBeDefined()
  })

  it("renders all 13 MCP tools in order with tool-try events and proper Not offered marks", async () => {
    const { main } = await renderPage()
    const rendered = [...main.matchAll(/data-mcp-tool="([^"]+)"/g)].map((m) => m[1])
    expect(rendered).toEqual(MCP_TOOLS.map((t) => t.name))
    expect(rendered).toHaveLength(13)

    for (const name of rendered) {
      expect(main).toContain(`data-umami-event-part="tool:${name}"`)
    }

    const notOfferedFor = (mode: string) =>
      [...main.matchAll(/data-when="([^"]+)" data-not-offered/g)].filter((m) =>
        m[1].split(" ").includes(mode)
      ).length
    expect(notOfferedFor("all")).toBe(0)
    expect(notOfferedFor("no-delete")).toBe(3)
    expect(notOfferedFor("read-only")).toBe(8)

    // Tools offered in all modes carry no data-off attribute.
    for (const name of ["query_todos", "get_todo", "query_events", "get_event", "list_calendars"]) {
      const row = main.match(
        new RegExp(`data-mcp-tool="${name}"[\\s\\S]*?</details>`),
      )?.[0]
      expect(row, `no row for ${name}`).toBeDefined()
      expect(row).not.toContain("data-off=")
      expect(row).not.toContain("data-not-offered")
    }
  })

  it("offers three permission radios with All checked and tool-try on inputs only", async () => {
    const { main } = await renderPage()
    const radios = [...main.matchAll(/<input[^>]*name="mcp-mode"[^>]*>/g)].map(([tag]) => tag)
    expect(radios).toHaveLength(3)
    expect(main).not.toMatch(/<label[^>]*data-umami-event=/)

    for (const mode of ["all", "no-delete", "read-only"]) {
      const radio = radios.find((tag) => tag.includes(`value="${mode}"`))
      expect(radio, `no ${mode} radio`).toBeDefined()
      expect(radio!.includes("checked"), `${mode} checked`).toBe(mode === "all")
      expect(radio).toContain(`data-umami-event="tool-try"`)
      expect(radio).toContain(`data-umami-event-part="mode:${mode}"`)
      expect(radio).toContain(`data-umami-event-item="caldav-mcp"`)
    }
  })

  it("filters tools accurately in isToolOffered and splits descriptions without empty paragraphs", () => {
    expect(MCP_TOOLS.filter((t) => !isToolOffered(t.name, "all"))).toHaveLength(0)
    expect(MCP_TOOLS.filter((t) => !isToolOffered(t.name, "no-delete")).map((t) => t.name))
      .toEqual(["delete_todo", "delete_event", "delete_calendar"])
    expect(MCP_TOOLS.filter((t) => isToolOffered(t.name, "read-only")).map((t) => t.name))
      .toEqual(["query_todos", "get_todo", "query_events", "get_event", "list_calendars"])

    expect(splitDescription("Delete a task if it has not changed since you read it")).toEqual({
      first: "Delete a task if it has not changed since you read it",
      rest: "",
    })
    expect(splitDescription("First sentence. Second sentence.")).toEqual({
      first: "First sentence.",
      rest: "Second sentence.",
    })
  })

  it("renders AnswerShape closed by default with the query_todos answer JSON", async () => {
    const { main } = await renderPage()
    const match = main.match(/<details[^>]*data-mcp-answer[^>]*>([\s\S]*?)<\/details>/)
    expect(match).not.toBeNull()
    expect(match![0].split(">")[0]).not.toContain("open")
    expect(visibleText(match![1])).toContain(visibleText(ANSWER_SHAPE))
  })

  it("renders DesktopConfig pinned to 3.1.0 with valid JSON, copy button and clients guide link", async () => {
    const { main } = await renderPage()
    const raw = codeText(main, "mcp-desktop-config")
    expect(raw).toBe(visibleText(DESKTOP_CONFIG))
    const parsed = JSON.parse(raw)
    expect(parsed.mcpServers.caldav.args.at(-1)).toBe(`jsr:@spy4x/caldav-mcp@${CONFIG_VERSION}`)
    expect(CONFIG_VERSION).toBe("3.1.0")
    expect(parsed.mcpServers.caldav.args.join(" ")).toContain("CALDAV_ALLOW_HTTP")

    expect(main).toContain(`data-umami-event="tool-install-copy"`)
    expect(main).toContain(`data-umami-event-item="caldav-mcp"`)
    expect(main).toContain(`aria-label="Copy claude_desktop_config.json"`)
    expect(main).toContain(`href="${CLIENTS_GUIDE}"`)
    expect(main).toContain(`data-umami-event="outbound"`)
  })

  it("defines the :has() permission-switch rules in styles.css with semantic muted token", async () => {
    const css = await Deno.readTextFile(new URL("./styles.css", import.meta.url))
    for (const mode of ["all", "no-delete", "read-only"]) {
      expect(css).toContain(
        `[data-mcp-reference]:has(#mcp-mode-${mode}:checked) [data-when]:not([data-when~=${mode}])`,
      )
      expect(css).toContain(
        `[data-mcp-reference]:has(#mcp-mode-${mode}:checked) [data-off~=${mode}]`,
      )
    }
    expect(css).toContain("color: var(--color-muted-foreground)")
  })
})
