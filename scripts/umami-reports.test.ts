import {
  assert,
  assertEquals,
  assertStringIncludes,
  assertThrows,
} from "jsr:@std/assert@^1.0.0"
import {
  MANAGED,
  readConfig,
  REPORTS,
  RETIRED_REPORTS,
  syncReports,
  type UmamiConfig,
} from "./umami-reports.ts"

const TOKEN = "placeholder-token"

const config: UmamiConfig = {
  apiUrl: "https://umami.example.com",
  token: TOKEN,
  websiteId: "0192f3b4-7c1a-7d3e-8a5b-1c2d3e4f5a6b",
}

interface Saved {
  id: string
  name: string
  type: string
  description: string
  parameters: unknown
}

/**
 * An in-memory Umami: `GET /api/reports` pages the list with `{ data, count }`,
 * `POST /api/reports` creates (with a new id), `POST /api/reports/<id>`
 * updates, `DELETE /api/reports/<id>` removes. `failWriteOf` makes the write
 * for that report name answer 500 with a body that echoes the token.
 */
function fakeUmami(
  initial: Omit<Saved, "id">[] = [],
  options: { pageSize?: number; failWriteOf?: string } = {},
) {
  let nextId = 1
  const newId = () => `report-${nextId++}`
  const reports: Saved[] = initial.map((r) => ({ ...r, id: newId() }))
  const writes: string[] = []
  const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = init?.method ?? "GET"
    if (method === "GET") {
      const size = options.pageSize ??
        Number(url.searchParams.get("pageSize"))
      const page = Number(url.searchParams.get("page"))
      return Promise.resolve(Response.json({
        data: reports.slice((page - 1) * size, page * size),
        count: reports.length,
      }))
    }
    writes.push(`${method} ${url.pathname}`)
    const id = url.pathname.split("/")[3]
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (body && body.name === options.failWriteOf) {
      return Promise.resolve(
        Response.json({ error: `denied for ${TOKEN}` }, { status: 500 }),
      )
    }
    if (method === "DELETE") {
      reports.splice(reports.findIndex((r) => r.id === id), 1)
      return Promise.resolve(Response.json({ ok: true }))
    }
    if (id) {
      Object.assign(reports.find((r) => r.id === id)!, body)
      return Promise.resolve(Response.json({ id }))
    }
    const created = { ...body, id: newId() }
    reports.push(created)
    return Promise.resolve(Response.json(created))
  }) as typeof fetch
  return { fetchFn, reports, writes }
}

/** The first word of each line: the action, whatever the dry-run prefix. */
function actions(output: string[]): string[] {
  return output.map((line) =>
    line.replace(/^\[dry-run\] /, "").trim().split(/\s+/)[0]
  )
}

Deno.test("readConfig throws naming every missing Umami variable", () => {
  const err = assertThrows(() => readConfig(() => undefined), Error)
  assertStringIncludes(err.message, "UMAMI_API_URL, UMAMI_API_TOKEN, UMAMI_ID")
})

Deno.test("readConfig trims a trailing slash from the API URL", () => {
  const env: Record<string, string> = {
    UMAMI_API_URL: "https://umami.example.com/",
    UMAMI_API_TOKEN: "t",
    UMAMI_ID: "site-id",
  }
  assertEquals(readConfig((n) => env[n]).apiUrl, "https://umami.example.com")
})

Deno.test("REPORTS holds the five goals and a funnel for each outcome, with unique names", () => {
  const names = REPORTS.map((r) => r.name)
  assertEquals(new Set(names).size, names.length)
  const goals = REPORTS.flatMap((r) =>
    r.type === "goal" ? [r.parameters.value] : []
  )
  assertEquals(goals, [
    "book",
    "brief-sent",
    "call-booked",
    "newsletter-signup",
    "post-read",
  ])
  const funnels = REPORTS.flatMap((r) =>
    r.type === "funnel" ? [r.parameters.steps.map((s) => s.value)] : []
  )
  assertEquals(funnels, [
    ["/*", "/book", "call-booked"],
    ["/book", "call-booked"],
    ["/work/*", "/book", "call-booked"],
    ["/*", "brief-sent"],
    ["/blog", "post-read"],
  ])
})

Deno.test("a run on empty Umami creates every report, and a second run creates none", async () => {
  const umami = fakeUmami()
  const first = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(first.success, true)
  assertEquals(actions(first.output), Array(REPORTS.length).fill("create"))
  assertEquals(umami.reports.length, REPORTS.length)

  umami.writes.length = 0
  const second = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(second.success, true)
  assertEquals(actions(second.output), Array(REPORTS.length).fill("unchanged"))
  assertEquals(umami.writes, [])
  assertEquals(umami.reports.length, REPORTS.length)
})

Deno.test("a saved report with different parameters is updated and the rest are created", async () => {
  const stale = REPORTS[0]
  const umami = fakeUmami([{
    name: stale.name,
    type: stale.type,
    description: stale.description ?? "",
    parameters: { type: "event", value: "old-event" },
  }])
  const result = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(result.success, true)
  assertEquals(actions(result.output), [
    "update",
    ...Array(REPORTS.length - 1).fill("create"),
  ])
  assertEquals(umami.reports.length, REPORTS.length)
  assertEquals(umami.reports[0].parameters, stale.parameters)
})

Deno.test("a report on the second page of the listing is matched, not created again", async () => {
  const last = REPORTS[REPORTS.length - 1]
  const umami = fakeUmami([
    { name: "Hand-made 1", type: "goal", description: "", parameters: {} },
    { name: "Hand-made 2", type: "goal", description: "", parameters: {} },
    {
      name: last.name,
      type: last.type,
      description: last.description ?? "",
      parameters: last.parameters,
    },
  ], { pageSize: 2 })
  const result = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(result.success, true)
  assertEquals(actions(result.output).at(-1), "unchanged")
  assertEquals(umami.writes.length, REPORTS.length - 1)
  assertEquals(umami.reports.filter((r) => r.name === last.name).length, 1)
})

Deno.test("a dry run prefixes each change with [dry-run] and sends no write", async () => {
  const umami = fakeUmami()
  const result = await syncReports(config, {
    dryRun: true,
    fetchFn: umami.fetchFn,
  })
  assertEquals(result.success, true)
  assertEquals(result.output.length, REPORTS.length)
  assert(result.output.every((line) => line.startsWith("[dry-run] create")))
  assertEquals(umami.writes, [])
  assertEquals(umami.reports, [])
})

Deno.test("a retired funnel that carries the managed marker is deleted", async () => {
  const umami = fakeUmami([{
    name: RETIRED_REPORTS[1],
    type: "funnel",
    description: `Old. ${MANAGED}`,
    parameters: {},
  }])
  const result = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(result.success, true)
  assertEquals(actions(result.output).at(-1), "delete")
  assertEquals(
    umami.reports.some((r) => r.name === RETIRED_REPORTS[1]),
    false,
  )
})

Deno.test("a retired name without the marker, made by hand, is kept", async () => {
  const umami = fakeUmami([{
    name: RETIRED_REPORTS[0],
    type: "funnel",
    description: "Made by hand.",
    parameters: {},
  }])
  const result = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(result.success, true)
  assertEquals(actions(result.output).includes("delete"), false)
  assert(umami.reports.some((r) => r.name === RETIRED_REPORTS[0]))
})

Deno.test("an unrelated hand-made report is left untouched", async () => {
  const mine = {
    name: "Anton's own funnel",
    type: "funnel",
    description: "Mine.",
    parameters: { window: 5, steps: [] },
  }
  const umami = fakeUmami([mine])
  const result = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(result.success, true)
  assertEquals(umami.writes.some((w) => w.startsWith("DELETE")), false)
  const { id: _id, ...kept } = umami.reports[0]
  assertEquals(kept, mine)
})

Deno.test("a failed write returns success false naming the report, without the token", async () => {
  const umami = fakeUmami([], { failWriteOf: REPORTS[2].name })
  const result = await syncReports(config, { fetchFn: umami.fetchFn })
  assertEquals(result.success, false)
  assertStringIncludes(result.error ?? "", REPORTS[2].name)
  const everything = `${result.output.join("\n")}\n${result.error}`
  assertEquals(everything.includes(TOKEN), false)
})
