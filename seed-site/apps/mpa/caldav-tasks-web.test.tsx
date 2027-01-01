import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import CaldavTasksWeb from "./routes/tools/caldav-tasks-web.tsx"
import { handler as toolSlug } from "./routes/tools/[slug].tsx"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import { fieldOf, TASK_FIELDS, TASK_FILE } from "./components/tools/caldav-tasks-web-data.ts"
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
    .route("/tools/caldav-tasks-web", { component: view(CaldavTasksWeb) })
    .route("/tools/:slug", { handler: toolSlug })
    .handler()
  return (path = "/tools/caldav-tasks-web", method = "GET") =>
    app(new Request(origin + path, { method }), info)
}

async function renderPage(
  overrides: Partial<MpaConfig> = {},
  serve = site(overrides),
) {
  const response = await serve("/tools/caldav-tasks-web")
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

describe("/tools/caldav-tasks-web", () => {
  it("maps each of the 5 fields in fieldOf to its exact lines in TASK_FILE and leaves others undefined", () => {
    const byField = new Map<string | undefined, string[]>()
    for (const line of TASK_FILE) {
      const id = fieldOf(line)
      byField.set(id, [...(byField.get(id) ?? []), line])
    }
    expect(byField.get("title")).toEqual(["SUMMARY:Buy seeds"])
    expect(byField.get("priority")).toEqual(["PRIORITY:1"])
    expect(byField.get("parent")).toEqual(["RELATED-TO:100200300"])
    expect(byField.get("order")).toEqual(["X-APPLE-SORT-ORDER:792512300"])
    expect(byField.get("reminder")).toEqual([
      "BEGIN:VALARM",
      "TRIGGER;RELATED=END:PT0S",
      "ACTION:DISPLAY",
      "DESCRIPTION:Default Tasks.org description",
      "END:VALARM",
    ])
    expect(byField.get(undefined)).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:+//IDN tasks.org//android-150904//EN",
      "BEGIN:VTODO",
      "DTSTAMP:20261001T080000Z",
      "CREATED:20260930T080000Z",
      "UID:100200301",
      "END:VTODO",
      "END:VCALENDAR",
    ])
  })

  it("answers GET and HEAD 200, redirects trailing slash 301 keeping query, and omits inline <style>, style= and <video>", async () => {
    const serve = site()
    const head = await serve("/tools/caldav-tasks-web", "HEAD")
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve("/tools/caldav-tasks-web/?a=1")
    expect(slash.status).toBe(301)
    expect(slash.headers.get("location")).toBe("/tools/caldav-tasks-web?a=1")

    const { status, html, main } = await renderPage({}, serve)
    expect(status).toBe(200)
    expect(html).not.toContain("<style")
    expect(main).not.toContain(`style="`)
    expect(main).not.toContain("<video")
    expect(main).toContain(`src="/video/tools/caldav-tasks-web/poster.webp"`)
    expect(main).toContain(`loading="eager"`)
    expect(main).toContain(`fetchpriority="high"`)
  })

  it("emits SoftwareSourceCode, SoftwareApplication, VideoObject and BreadcrumbList JSON-LD without offers or ratings", async () => {
    const { graph } = await renderPage()
    const source = graph.find((node) => node["@type"] === "SoftwareSourceCode")
    expect(source).toMatchObject({
      "@id": "https://antonshubin.com/tools/caldav-tasks-web#tool",
      codeRepository: "https://github.com/spy4x/caldav-tasks-web",
      programmingLanguage: "TypeScript",
      image: `${origin}/video/tools/caldav-tasks-web/poster.webp`,
    })
    const app = graph.find((node) => node["@type"] === "SoftwareApplication")
    expect(app).toMatchObject({
      "@id": "https://antonshubin.com/tools/caldav-tasks-web#app",
      applicationCategory: "ProductivityApplication",
    })
    const video = graph.find((node) => node["@type"] === "VideoObject")
    expect(video).toMatchObject({
      "@id": "https://antonshubin.com/tools/caldav-tasks-web#demo",
      name:
        "caldav-tasks-web: quick add, subtasks, keyboard reorder, a repeating task, complete and undo",
      thumbnailUrl: `${origin}/video/tools/caldav-tasks-web/poster.webp`,
      contentUrl: `${origin}/video/tools/caldav-tasks-web/demo.mp4`,
      uploadDate: "2026-11-20",
      duration: "PT46S",
      about: { "@id": "https://antonshubin.com/tools/caldav-tasks-web#tool" },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
    expect(graph.find((node) => node["@type"] === "BreadcrumbList")).toBeDefined()
  })

  it("shows the labelled Install line in the hero and refreshes its version from live state", async () => {
    const { main } = await renderPage()
    const hero = main.split("</header>")[0]
    expect(hero).toContain(`data-install`)
    expect(hero).toContain(`aria-labelledby="install-caldav-tasks-web-label"`)
    expect(hero).toContain(`docker pull antonshubin/caldav-tasks-web:v1.10.0`)
    expect(hero).toContain(`aria-label="Copy the install command for caldav-tasks-web"`)
    expect(hero).toContain(`From Docker Hub, pinned to v1.10.0.`)

    const fetcher = (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.includes("hub.docker.com/v2/repositories/antonshubin/caldav-tasks-web/tags")) {
        return Promise.resolve(Response.json({ results: [{ name: "v1.11.0" }] }))
      }
      return Promise.reject(new Error("unexpected"))
    }
    const serve = site({ toolsLiveRefresh: true }, fetcher as typeof fetch)
    await renderPage({ toolsLiveRefresh: true }, serve)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const refreshed = await renderPage({ toolsLiveRefresh: true }, serve)
    const refreshedHero = refreshed.main.split("</header>")[0]
    expect(refreshedHero).toContain(`docker pull antonshubin/caldav-tasks-web:v1.11.0`)
    expect(refreshedHero).toContain(`From Docker Hub, pinned to v1.11.0.`)
  })

  it("renders SameFile with 5 radios, tool-try events, exact data-line/data-note counts, and focusable <pre>", async () => {
    const { main } = await renderPage()
    const radios = [...main.matchAll(/<input[^>]*name="ctw-field"[^>]*>/g)].map(([tag]) => tag)
    expect(radios).toHaveLength(5)
    for (const f of TASK_FIELDS) {
      const radio = radios.find((tag) => tag.includes(`id="ctw-field-${f.id}"`))
      expect(radio, `no radio for ${f.id}`).toBeDefined()
      expect(radio!.includes("checked"), `${f.id} checked`).toBe(f.id === "title")
      expect(radio).toContain(`data-umami-event="tool-try"`)
      expect(radio).toContain(`data-umami-event-item="caldav-tasks-web"`)
      expect(radio).toContain(`data-umami-event-part="field:${f.id}"`)
    }

    const lineCounts = new Map<string, number>()
    for (const match of main.matchAll(/data-line="([^"]+)"/g)) {
      lineCounts.set(match[1], (lineCounts.get(match[1]) ?? 0) + 1)
    }
    expect(Object.fromEntries(lineCounts)).toEqual({
      title: 1,
      priority: 1,
      parent: 1,
      order: 1,
      reminder: 5,
    })

    const notes = [...main.matchAll(/data-note="([^"]+)"/g)].map((m) => m[1])
    expect(notes).toEqual(TASK_FIELDS.map((f) => f.id))

    const pre = main.match(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/)
    expect(pre).not.toBeNull()
    expect(pre![1]).toContain(`tabindex="0"`)
    expect(pre![1]).toContain(`role="region"`)
    expect(pre![1]).toContain(`aria-label="Buy seeds.ics"`)
    for (const line of TASK_FILE) {
      expect(visibleText(pre![2])).toContain(line)
    }
  })

  it("renders What was tested rows, Where it stands with knownIssue and no Not built yet heading, and outbound links", async () => {
    const { main } = await renderPage()
    const tested = [...main.matchAll(/data-tested="([^"]+)"/g)].map((m) => m[1])
    expect(tested.filter((s) => s === "Tested")).toHaveLength(2)
    expect(tested.filter((s) => s === "In daily use, not in CI")).toHaveLength(1)
    expect(tested.filter((s) => s === "Untested")).toHaveLength(3)

    const standing = (main.split(`id="standing"`)[1] ?? "").split("</section>")[0]
    for (const item of toolEntry("caldav-tasks-web").works ?? []) {
      expect(visibleText(standing)).toContain(item)
    }
    expect(standing).not.toContain("Not built yet")
    expect(visibleText(standing)).toContain("What is not built yet is on the open issues.")
    expect(standing).toContain("data-known-issue")
    expect(visibleText(standing)).toContain("Known issue")
    expect(standing).toContain(`href="https://github.com/spy4x/caldav-tasks-web/issues/119"`)
    expect(visibleText(standing)).toContain("Issue #119")

    for (
      const [label, href] of [
        [
          "Every field",
          "https://github.com/spy4x/caldav-tasks-web/blob/main/docs/compatibility.md#which-tasksorg-fields-round-trip",
        ],
        [
          "The compatibility guide",
          "https://github.com/spy4x/caldav-tasks-web/blob/main/docs/compatibility.md",
        ],
      ]
    ) {
      const link = main.match(
        new RegExp(
          `<a\\b[^>]*href="${href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>${label}</a>`,
        ),
      )?.[0]
      expect(link, label).toBeDefined()
      expect(link).toContain(`data-umami-event="outbound"`)
      expect(link).toContain(`data-umami-event-to="github"`)
      expect(link).toContain(`data-umami-event-item="caldav-tasks-web"`)
      expect(link).toContain(`data-umami-event-place="body"`)
    }
  })

  it("defines CSS :has() switch rules in styles.css for all 5 fields", async () => {
    const css = await Deno.readTextFile(new URL("./styles.css", import.meta.url))
    for (const f of TASK_FIELDS) {
      expect(css).toContain(`#ctw-field-${f.id}:checked`)
    }
  })
})
