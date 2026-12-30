// #463: /tools/caldav-mcp wears the tool frame and adds its own middle: the
// 13 MCP tools under a permission switch, the answer shape and the Claude
// Desktop config block, with the page's own events.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { count, pageBody, visibleText } from "../html.ts"
import { tool } from "../../lib/tools.ts"
import { readFixture } from "../tool-fixtures.ts"
import {
  CONFIG_VERSION,
  DESKTOP_CONFIG,
  isToolOffered,
  MCP_TOOLS,
} from "../../components/tools/caldav-mcp/data.ts"

/** The 13 tools caldav-mcp 3.1.0's `tools/list` answers, in the page's order. */
const NAMES = [
  "query_todos",
  "get_todo",
  "create_todo",
  "update_todo",
  "delete_todo",
  "query_events",
  "get_event",
  "create_event",
  "update_event",
  "delete_event",
  "list_calendars",
  "make_calendar",
  "delete_calendar",
]

const calendar = tool("caldav-mcp")

Deno.test("web and phone clients can sign in to the remote MCP server with OAuth", () => {
  for (const term of ["remote", "OAuth"]) {
    assert(calendar.job.includes(term), term)
  }
  for (const term of ["Web", "phone", "OAuth"]) {
    assert(calendar.lede?.includes(term), term)
  }
})

Deno.test("the calendar connection needs Basic authentication and cannot use OAuth", () => {
  assert(calendar.lede?.includes("username and password"))
  assert(calendar.useIf?.join(" ").includes("Basic"))
  assert(calendar.dontUseIf?.join(" ").includes("OAuth"))
})

Deno.test("the overview covers cross-calendar search, read-only subscriptions and Docker", () => {
  assert(calendar.summary.includes("all calendars"))
  assert(calendar.summary.includes("subscriptions"))
  assert(calendar.summary.includes("read-only"))
  assert(calendar.runtime?.includes("Docker"))
  assert(calendar.runtime?.includes("no npm install"))
})

Deno.test("the desktop example grants access to the HTTP setting in 3.1.0", () => {
  assertEquals(CONFIG_VERSION, "3.1.0")
  assert(DESKTOP_CONFIG.includes(",CALDAV_ALLOW_HTTP,"))
})

Deno.test("the reference lists caldav-mcp's 13 tools; read-only keeps its five read tools and no-delete drops the three deletes", () => {
  assertEquals(MCP_TOOLS.map((t) => t.name), NAMES)
  const offered = (mode: "all" | "no-delete" | "read-only") =>
    NAMES.filter((n) => isToolOffered(n, mode))
  assertEquals(offered("all"), NAMES)
  assertEquals(
    offered("read-only").sort(),
    ["get_event", "get_todo", "list_calendars", "query_events", "query_todos"],
  )
  assertEquals(
    NAMES.filter((n) => !isToolOffered(n, "no-delete")),
    ["delete_todo", "delete_event", "delete_calendar"],
  )
})

Deno.test("the caldav-mcp page renders the frame, the 13 tool rows with their Not offered marks, and the config block", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    const html = await site.html("/tools/caldav-mcp")
    assertToolFrame(tool("caldav-mcp"), html)
    const page = pageBody(html)
    assert(visibleText(page).includes(calendar.summary), "missing overview")

    // One row per tool, in order, each a <details> whose summary sends tool-try.
    const rows = [...page.matchAll(/data-mcp-tool="([^"]+)"/g)].map((m) => m[1])
    assertEquals(rows, NAMES)
    for (const name of NAMES) {
      assert(
        page.includes(`data-umami-event-part="tool:${name}"`),
        `${name}: no tool-try on its summary`,
      )
    }

    // The switch: three radios, All checked, each radio (never its label,
    // whose click reaches the radio as a second click) sending its mode.
    assertEquals(count(page, /name="mcp-mode"/g), 3)
    assert(/id="mcp-mode-all"[^>]*checked/.test(page), "All is not checked")
    for (const mode of ["all", "no-delete", "read-only"]) {
      assert(
        new RegExp(`<input[^>]*data-umami-event-part="mode:${mode}"`).test(
          page,
        ),
        `mode ${mode}: no tool-try on its radio`,
      )
    }
    assertEquals(
      count(page, /<label[^>]*data-umami-event/g),
      0,
      "a label sends an event, which counts twice per click",
    )

    // A Not offered mark lists the modes that leave its tool out.
    const marks = [...page.matchAll(/data-when="([^"]+)"\s+data-not-offered/g)]
      .map((m) => m[1].split(" "))
    assertEquals(marks.filter((m) => m.includes("read-only")).length, 8)
    assertEquals(marks.filter((m) => m.includes("no-delete")).length, 3)
    assertEquals(marks.filter((m) => m.includes("all")).length, 0)

    // The config block is the README's JSON, pinned, with a copy button.
    const block = page.match(
      /<code id="mcp-desktop-config">([\s\S]*?)<\/code>/,
    )
    assert(block, "no config block")
    const config = JSON.parse(visibleText(block[1]))
    assertEquals(config, JSON.parse(DESKTOP_CONFIG))
    assert(
      config.mcpServers.caldav.args.includes(
        `jsr:@spy4x/caldav-mcp@${CONFIG_VERSION}`,
      ),
    )
    assert(
      /data-umami-event="tool-install-copy"[^>]*data-umami-event-item="caldav-mcp"/
        .test(page),
      "the config block's copy sends no tool-install-copy",
    )
    assert(
      page.includes('aria-label="Copy claude_desktop_config.json"'),
      "the copy button is not named after the file it copies",
    )

    // The clip's caption says it has captions and music and is a real exchange.
    assert(
      visibleText(page).includes(
        "with captions and music: a real exchange between an assistant and a demo calendar",
      ),
      "clip caption",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("the switch's CSS stays on its page: the stylesheet every page loads has no mcp-mode rule", async () => {
  const site = await startSite()
  try {
    const home = await site.html("/")
    const href = home.match(/href="(\/assets\/client-entry-[^"?]+\.css)/)?.[1]
    assert(href, "no shared stylesheet linked from /")
    const shared = await site.html(href)
    assert(shared.length > 1000, "the shared stylesheet looks empty")
    assert(
      !shared.includes("mcp-mode"),
      "the switch's rules are in the stylesheet every page loads",
    )

    // The page carries them itself, in a <style> with the render's nonce.
    const page = await site.html("/tools/caldav-mcp")
    assert(
      /<style nonce="[^"]+">[^<]*#mcp-mode-read-only:checked/.test(page),
      "the page has no nonce'd <style> with the switch's rules",
    )
  } finally {
    await site.stop()
  }
})

/** One quoted string, single or double, with its escapes. */
const QUOTED = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")`

/**
 * Every `registerTool` call's `name` and `description` in a caldav-mcp tool file: a
 * description is quoted strings joined by `+`. A tool whose description has another shape
 * is not found, so the comparison below fails on it.
 */
function registered(source: string, deletes: string): [string, string][] {
  const call = new RegExp(
    `name: '([^']+)',[^]*?description:\\s*((?:${QUOTED}\\s*\\+?\\s*)+),`,
    "g",
  )
  const tools = [...source.matchAll(call)].map<[string, string]>((
    [, name, expression],
  ) => [
    name,
    [...expression.matchAll(new RegExp(QUOTED, "g"))]
      .map(([q]) => q.slice(1, -1).replace(/\\(.)/g, "$1")).join(""),
  ])
  // Event and task deletes share a registration template keyed by item kind.
  for (
    const [, kind] of source.matchAll(
      /registerDeleteTool\(mcp, engine, '(\w+)'\)/g,
    )
  ) {
    const entry = deletes.match(
      new RegExp(kind + String.raw`: \{\s*tool: '([^']+)',\s*item: '([^']+)'`),
    )
    const template = deletes.match(/name: tool,[^]*?description: `([^`]+)`/)
    assert(entry && template, kind)
    tools.push([entry[1], template[1].replace("${item}", entry[2])])
  }
  return tools
}

Deno.test("the page's 13 MCP tools carry the names and descriptions caldav-mcp registers at the pinned version", async () => {
  const deletes = await readFixture("caldav-mcp", "tools/delete.ts")
  const upstream = (await Promise.all(
    [`todos`, `events`, `calendars`].map(async (file) =>
      registered(await readFixture(`caldav-mcp`, `tools/${file}.ts`), deletes)
    ),
  )).flat()
  assertEquals(upstream.length, 13)
  assertEquals(
    Object.fromEntries(MCP_TOOLS.map((t) => [t.name, t.description])),
    Object.fromEntries(upstream),
  )
})
