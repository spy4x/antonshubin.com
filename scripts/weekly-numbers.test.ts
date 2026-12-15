import { assertEquals, assertStringIncludes } from "jsr:@std/assert@^1.0.0"
import {
  answerEngineCounts,
  buildNtfySummary,
  compareRows,
  EVENT_RENAME_DATE,
  eventRenameNotice,
  fetchGithubStarsSection,
  fetchUmamiAnswerEnginesSection,
  fetchUmamiAttributionSection,
  fetchUmamiBookPlacesSection,
  fetchUmamiCampaignsSection,
  fetchUmamiEventsSection,
  fetchUmamiGoalsSection,
  fetchUmamiJourneySection,
  fetchUmamiNotFoundSection,
  fetchUmamiPostReadsSection,
  fetchUmamiStatsSection,
  fetchUmamiTopPagesSection,
  fetchYoutubeSection,
  formatConversionRate,
  formatMarkdownTable,
  formatReport,
  journeyLabel,
  parseRepoList,
  type Section,
  sendNtfy,
  statNumber,
  type UmamiSource,
  umamiSource,
  weekWindows,
} from "./weekly-numbers.ts"

Deno.test("parseRepoList splits, trims and drops empty entries", () => {
  assertEquals(parseRepoList("spy4x/rostok, spy4x/mig ,,spy4x/zond"), [
    "spy4x/rostok",
    "spy4x/mig",
    "spy4x/zond",
  ])
})

Deno.test("parseRepoList returns an empty list for an unset value", () => {
  assertEquals(parseRepoList(undefined), [])
  assertEquals(parseRepoList(""), [])
})

Deno.test("formatMarkdownTable renders a header, separator and one row per entry", () => {
  const table = formatMarkdownTable(["repo", "stars"], [["rostok", "12"], [
    "mig",
    "3",
  ]])
  assertEquals(
    table,
    "| repo | stars |\n| --- | --- |\n| rostok | 12 |\n| mig | 3 |",
  )
})

Deno.test("formatMarkdownTable escapes a pipe inside a header or cell so the columns hold", () => {
  assertEquals(
    formatMarkdownTable(["a|b", "visitors"], [["/search?q=x|y", "3"]]),
    "| a\\|b | visitors |\n| --- | --- |\n| /search?q=x\\|y | 3 |",
  )
})

Deno.test("formatMarkdownTable renders just the header for an empty section", () => {
  assertEquals(
    formatMarkdownTable(["metric", "value"], []),
    "| metric | value |\n| --- | --- |",
  )
})

Deno.test("formatReport includes every section's title and a table or its warning", () => {
  const sections: Section[] = [
    {
      title: "GitHub stars",
      headers: ["repo", "stars"],
      rows: [["rostok", "12"]],
    },
    {
      title: "YouTube",
      headers: ["metric", "value"],
      rows: [],
      warning: "YOUTUBE_API_KEY not set — skipped",
    },
  ]
  const report = formatReport(sections)
  assertStringIncludes(report, "## GitHub stars")
  assertStringIncludes(report, "| rostok | 12 |")
  assertStringIncludes(report, "## YouTube")
  assertStringIncludes(report, "YOUTUBE_API_KEY not set — skipped")
})

Deno.test("buildNtfySummary lists a section's warning instead of an empty table", () => {
  const sections: Section[] = [
    {
      title: "Umami — last 7 days",
      headers: [],
      rows: [],
      warning: "UMAMI_API_URL not set — skipped",
    },
  ]
  assertEquals(
    buildNtfySummary(sections),
    "Umami — last 7 days: UMAMI_API_URL not set — skipped",
  )
})

Deno.test("buildNtfySummary sends visitors, conversions and the conversion rate, previous week first", () => {
  const sections: Section[] = [
    { title: "GitHub stars", headers: ["repo", "stars"], rows: [["a", "1"]] },
    {
      title: "Umami — last 7 days",
      headers: ["metric", "this week", "previous week"],
      rows: [
        ["visitors", "40", "30"],
        ["visits", "45", "33"],
        ["pageviews", "90", "70"],
        ["conversions", "2", "1"],
        ["conversion rate", "5.0%", "3.3%"],
      ],
    },
  ]
  assertEquals(
    buildNtfySummary(sections),
    "Previous week → this week\nVisitors: 30 → 40\nConversions: 1 → 2\n" +
      "Conversion rate: 3.3% → 5.0%",
  )
})

// --- fail-open when a data source's env vars are absent ---
// Each of these hands the section an empty env (a `Map`, never the process
// env, which the test files running beside this one share), then asserts the
// section skips WITHOUT calling fetch — proving it never attempts, and
// never throws, rather than attempting and swallowing a real error.

const NO_ENV = new Map<string, string>()

async function withFetchSpy<T>(
  fn: () => Promise<T>,
): Promise<{ result: T; calls: number }> {
  const original = globalThis.fetch
  let calls = 0
  globalThis.fetch = ((..._args: Parameters<typeof fetch>) => {
    calls++
    return Promise.reject(new Error("fetch should not have been called"))
  }) as typeof fetch
  try {
    const result = await fn()
    return { result, calls }
  } finally {
    globalThis.fetch = original
  }
}

Deno.test("fetchUmamiStatsSection skips without a network call when env vars are missing", async () => {
  const { result, calls } = await withFetchSpy(() =>
    fetchUmamiStatsSection(umamiSource(NOW, NO_ENV))
  )
  assertEquals(calls, 0)
  assertStringIncludes(result.warning ?? "", "not set — skipped")
  assertEquals(result.rows, [])
})

Deno.test("fetchGithubStarsSection skips without a network call when GITHUB_REPOS is unset", async () => {
  const { result, calls } = await withFetchSpy(() =>
    fetchGithubStarsSection(NO_ENV)
  )
  assertEquals(calls, 0)
  assertStringIncludes(result.warning ?? "", "GITHUB_REPOS not set — skipped")
})

Deno.test("fetchYoutubeSection skips without a network call when its env vars are missing", async () => {
  const { result, calls } = await withFetchSpy(() =>
    fetchYoutubeSection(NO_ENV)
  )
  assertEquals(calls, 0)
  assertStringIncludes(result.warning ?? "", "not set — skipped")
})

Deno.test("sendNtfy skips without a network call when NTFY_URL or NTFY_TOPIC is missing", async () => {
  const { calls } = await withFetchSpy(() => sendNtfy("test message", NO_ENV))
  assertEquals(calls, 0)
})

Deno.test("sendNtfy signs the push with NTFY_TOKEN, because the topic refuses anonymous ones", async () => {
  const env = new Map(Object.entries({
    NTFY_URL: "https://ntfy.example.com/",
    NTFY_TOPIC: "topic",
    NTFY_TOKEN: "placeholder",
  }))
  const original = globalThis.fetch
  let auth: string | null = null
  globalThis.fetch = ((_url: string, init?: RequestInit) => {
    auth = new Headers(init?.headers).get("Authorization")
    return Promise.resolve(new Response("{}"))
  }) as typeof fetch
  try {
    await sendNtfy("test message", env)
  } finally {
    globalThis.fetch = original
  }
  assertEquals(auth, "Bearer placeholder")
})

// --- Umami requests, against a stubbed fetch ---
// Each of these sets placeholder Umami env vars (restoring the previous
// values afterwards), builds the run's source at a fixed time, answers every
// fetch through `answer` and records the requested URL, so the test sees
// what was asked for and how the answer is rendered. No network call leaves
// the process.

const NOW = Date.UTC(2026, 9, 18, 9)
const DAY = 24 * 60 * 60 * 1000

async function withUmamiStub<T>(
  answer: (url: URL) => unknown,
  fn: (source: UmamiSource) => Promise<T>,
): Promise<
  { result: T; urls: URL[]; signals: (AbortSignal | null | undefined)[] }
> {
  const env = new Map(Object.entries({
    UMAMI_API_URL: "https://umami.example.com/umami/",
    UMAMI_API_TOKEN: "placeholder-token",
    UMAMI_ID: "site-id",
  }))
  const original = globalThis.fetch
  const urls: URL[] = []
  const signals: (AbortSignal | null | undefined)[] = []
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    signals.push(init?.signal)
    const url = new URL(input instanceof Request ? input.url : String(input))
    urls.push(url)
    return Promise.resolve(Response.json(answer(url)))
  }) as typeof fetch
  try {
    const source = umamiSource(NOW, env)
    if (!source) {
      throw new Error(
        "umamiSource() returned undefined with every env var set",
      )
    }
    return { result: await fn(source), urls, signals }
  } finally {
    globalThis.fetch = original
  }
}

const { current: THIS_WEEK } = weekWindows(NOW)

/** True when `url` asks for the window that ends at `NOW`. */
function isThisWeek(url: URL): boolean {
  return url.searchParams.get("endAt") === String(THIS_WEEK.endAt)
}

Deno.test("weekWindows gives the last 7 days and the 7 days before them, without overlap", () => {
  const { current, previous } = weekWindows(NOW)
  assertEquals(current, { startAt: NOW - 7 * DAY, endAt: NOW })
  assertEquals(previous, { startAt: NOW - 14 * DAY, endAt: NOW - 7 * DAY - 1 })
})

Deno.test("eventRenameNotice shows from the rename day until 14 days after it", () => {
  assertStringIncludes(
    eventRenameNotice(EVENT_RENAME_DATE) ?? "",
    "2026-09-30",
  )
  assertStringIncludes(
    eventRenameNotice(EVENT_RENAME_DATE + 14 * DAY - 1) ?? "",
    "not meaningful",
  )
  assertEquals(eventRenameNotice(EVENT_RENAME_DATE + 14 * DAY), undefined)
})

Deno.test("formatReport prints its notes before the first section", () => {
  const report = formatReport([{ title: "T", headers: ["a"], rows: [["1"]] }], [
    "Heads up",
  ])
  assertEquals(report.startsWith("> Heads up\n\n## T"), true)
})

Deno.test("formatConversionRate shows one decimal, and a dash when there were no visitors", () => {
  assertEquals(formatConversionRate(2, 30), "6.7%")
  assertEquals(formatConversionRate(0, 30), "0.0%")
  assertEquals(formatConversionRate(1, 0), "—")
})

Deno.test("statNumber reads a v3 plain number and a v2 { value } object", () => {
  assertEquals(statNumber(12), 12)
  assertEquals(statNumber({ value: 7, prev: 3 }), 7)
  assertEquals(Number.isNaN(statNumber(undefined)), true)
})

Deno.test("compareRows keeps this week's order and adds labels seen only last week", () => {
  assertEquals(
    compareRows(
      [{ key: "a", count: 5 }, { key: "b", count: 2 }],
      [{ key: "b", count: 4 }, { key: "c", count: 1 }],
    ),
    [["a", "5", "0"], ["b", "2", "4"], ["c", "0", "1"]],
  )
})

Deno.test("fetchUmamiStatsSection shows each figure beside the previous week and the conversion rate", async () => {
  const { result, urls } = await withUmamiStub((url) => {
    if (url.pathname.endsWith("/stats")) {
      return {
        visitors: 40,
        visits: 45,
        pageviews: 90,
        comparison: { visitors: 30, visits: 33, pageviews: 70 },
      }
    }
    return isThisWeek(url)
      ? [{ x: "book", y: 9 }, { x: "brief-sent", y: 1 }, {
        x: "call-booked",
        y: 1,
      }]
      : [{ x: "call-booked", y: 1 }]
  }, fetchUmamiStatsSection)
  assertEquals(result.warning, undefined)
  assertEquals(result.headers, ["metric", "this week", "previous week"])
  assertEquals(result.rows, [
    ["visitors", "40", "30"],
    ["visits", "45", "33"],
    ["pageviews", "90", "70"],
    ["conversions", "2", "1"],
    ["conversion rate", "5.0%", "3.3%"],
  ])
  const stats = urls.filter((u) => u.pathname.endsWith("/stats"))
  assertEquals(stats.length, 1)
  assertEquals(stats[0].searchParams.get("startAt"), String(THIS_WEEK.startAt))
})

Deno.test("fetchUmamiGoalsSection lists every goal, a goal with no events at zero", async () => {
  const { result } = await withUmamiStub(
    (url) =>
      isThisWeek(url) ? [{ x: "book", y: 3 }, { x: "nav-book", y: 8 }] : [],
    fetchUmamiGoalsSection,
  )
  assertEquals(result.rows, [
    ["book", "3", "0"],
    ["brief-sent", "0", "0"],
    ["call-booked", "0", "0"],
    ["newsletter-signup", "0", "0"],
    ["post-read", "0", "0"],
  ])
})

Deno.test("fetchUmamiEventsSection lists every event, not only the top ten", async () => {
  const events = Array.from(
    { length: 12 },
    (_, i) => ({ x: `event-${i}`, y: 12 - i }),
  )
  const { result, urls } = await withUmamiStub(
    (url) => isThisWeek(url) ? events : [{ x: "old-name", y: 4 }],
    fetchUmamiEventsSection,
  )
  assertEquals(result.rows.length, 13)
  assertEquals(result.rows[12], ["old-name", "0", "4"])
  assertEquals(urls.every((u) => u.searchParams.get("type") === "event"), true)
})

Deno.test("fetchUmamiBookPlacesSection breaks book clicks down by their place property", async () => {
  const { result, urls } = await withUmamiStub(
    (url) =>
      isThisWeek(url)
        ? [{ value: "nav", total: 4 }, { value: "hero", total: 2 }]
        : [{ value: "hero", total: 1 }],
    fetchUmamiBookPlacesSection,
  )
  assertEquals(urls.length, 2)
  for (const u of urls) {
    assertEquals(u.pathname, "/umami/api/websites/site-id/event-data/values")
    assertEquals(u.searchParams.get("eventName"), "book")
    assertEquals(u.searchParams.get("propertyName"), "place")
  }
  assertEquals(result.rows, [["nav", "4", "0"], ["hero", "2", "1"]])
})

Deno.test("fetchUmamiPostReadsSection ranks posts by post-read, keyed by the item property", async () => {
  const { result, urls } = await withUmamiStub(
    (url) =>
      isThisWeek(url)
        ? [{ value: "mig", total: 5 }, { value: "zond", total: 2 }]
        : [],
    fetchUmamiPostReadsSection,
  )
  assertEquals(urls[0].searchParams.get("eventName"), "post-read")
  assertEquals(urls[0].searchParams.get("propertyName"), "item")
  assertEquals(result.rows, [["mig", "5", "0"], ["zond", "2", "0"]])
})

Deno.test("fetchUmamiNotFoundSection counts not-found events by address, most hit first", async () => {
  const { result, urls } = await withUmamiStub(
    (url) => ({
      data: isThisWeek(url)
        ? [
          { eventName: "not-found", urlPath: "/works" },
          { eventName: "not-found", urlPath: "/old-post" },
          // A click on a link whose target contains the words is not a miss.
          { eventName: "cta", urlPath: "/blog/not-found-pages" },
          { eventName: "not-found", urlPath: "/old-post" },
        ]
        : [{ eventName: "not-found", urlPath: "/works" }],
    }),
    fetchUmamiNotFoundSection,
  )
  assertEquals(urls.length, 2)
  for (const u of urls) {
    assertEquals(u.pathname, "/umami/api/websites/site-id/events")
    assertEquals(u.searchParams.get("search"), "not-found")
    // Umami's default page is 20 rows; without this a busy week undercounts.
    assertEquals(u.searchParams.get("pageSize"), "100")
  }
  assertEquals(result.rows, [["/old-post", "2", "0"], ["/works", "1", "1"]])
})

Deno.test("fetchUmamiNotFoundSection counts an event without an address as (unknown)", async () => {
  const { result } = await withUmamiStub(
    (url) => ({
      data: isThisWeek(url)
        ? [{ eventName: "not-found" }, { eventName: "not-found" }]
        : [{ eventName: "not-found" }],
    }),
    fetchUmamiNotFoundSection,
  )
  assertEquals(result.rows, [["(unknown)", "2", "1"]])
})

Deno.test("fetchUmamiCampaignsSection asks Umami for utmCampaign metrics in both weeks", async () => {
  const { result, urls } = await withUmamiStub(
    (url) =>
      isThisWeek(url)
        ? [{ x: "opus55-vs-sonnet5", y: 42 }, { x: "mig-launch", y: 7 }]
        : [{ x: "mig-launch", y: 9 }],
    fetchUmamiCampaignsSection,
  )
  assertEquals(urls.length, 2)
  for (const u of urls) {
    assertEquals(u.pathname, "/umami/api/websites/site-id/metrics")
    assertEquals(u.searchParams.get("type"), "utmCampaign")
  }
  assertEquals(result.warning, undefined)
  assertEquals(result.rows, [["opus55-vs-sonnet5", "42", "0"], [
    "mig-launch",
    "7",
    "9",
  ]])
  assertStringIncludes(
    formatReport([result]),
    "## Umami — top campaigns (7 days)\n\n| campaign | this week | previous week |",
  )
})

Deno.test("fetchUmamiTopPagesSection asks for the path metric and keeps the top ten", async () => {
  const pages = Array.from(
    { length: 12 },
    (_, i) => ({ x: `/p${i}`, y: 12 - i }),
  )
  const { result, urls } = await withUmamiStub(
    () => pages,
    fetchUmamiTopPagesSection,
  )
  assertEquals(urls[0].searchParams.get("type"), "path")
  assertEquals(result.rows.length, 10)
  assertEquals(result.rows[0], ["/p0", "12", "12"])
})

Deno.test("an Umami section that fails reports a warning instead of throwing", async () => {
  const original = globalThis.fetch
  const env = new Map(
    ["UMAMI_API_URL", "UMAMI_API_TOKEN", "UMAMI_ID"].map((
      n,
    ) => [n, "https://umami.example.com"]),
  )
  globalThis.fetch =
    (() => Promise.resolve(new Response("", { status: 500 }))) as typeof fetch
  try {
    const section = await fetchUmamiGoalsSection(umamiSource(NOW, env))
    assertStringIncludes(section.warning ?? "", "Umami fetch failed: 500")
    assertEquals(section.rows, [])
  } finally {
    globalThis.fetch = original
  }
})

Deno.test("every Umami call carries a 10-second timeout, so a stalled server cannot hang the report", async () => {
  const timeout = AbortSignal.timeout
  const timeouts: number[] = []
  AbortSignal.timeout = (ms: number) => (timeouts.push(ms), timeout(ms))
  let signals: (AbortSignal | null | undefined)[]
  try {
    ;({ signals } = await withUmamiStub(() => [], fetchUmamiEventsSection))
  } finally {
    AbortSignal.timeout = timeout
  }
  assertEquals(timeouts, [10_000, 10_000])
  assertEquals(signals.length, 2)
  for (const signal of signals) {
    assertEquals(signal instanceof AbortSignal, true)
  }
})

Deno.test("sections that need the same numbers share one Umami call per URL", async () => {
  const { urls } = await withUmamiStub(
    (url) =>
      url.pathname.endsWith("/stats") ? { visitors: 1, comparison: {} } : [],
    (source) =>
      Promise.all([
        fetchUmamiStatsSection(source),
        fetchUmamiGoalsSection(source),
        fetchUmamiEventsSection(source),
      ]),
  )
  const eventCalls = urls.filter((u) => u.searchParams.get("type") === "event")
  assertEquals(eventCalls.length, 2)
})

Deno.test("attribution asks for both conversions by first and last click over 30 days, and lists what brought them", async () => {
  const { result, urls } = await withUmamiStub((url) => ({
    referrer: [
      { name: "upwork.com", value: 1 },
      { name: "github.com", value: 2 },
    ],
    utm_campaign: [{ name: "launch-mig", value: 1 }],
    total: { visitors: url.searchParams.get("step") === "call-booked" ? 3 : 0 },
  }), fetchUmamiAttributionSection)
  assertEquals(result.warning, undefined)
  assertEquals(
    urls.map((u) => {
      const p = u.searchParams
      return `${u.pathname.split("/").pop()} ${p.get("step")} ${
        p.get("model")
      } ${p.get("type")}`
    }),
    [
      "attribution brief-sent first-click event",
      "attribution brief-sent last-click event",
      "attribution call-booked first-click event",
      "attribution call-booked last-click event",
    ],
  )
  for (const u of urls) {
    const p = u.searchParams
    assertEquals(Number(p.get("endAt")), NOW)
    assertEquals(NOW - Number(p.get("startAt")), 30 * 24 * 60 * 60 * 1000)
  }
  assertEquals(result.rows.slice(8, 12), [
    ["call-booked", "first-click", "all", "3"],
    ["call-booked", "first-click", "referrer: github.com", "2"],
    ["call-booked", "first-click", "referrer: upwork.com", "1"],
    ["call-booked", "first-click", "campaign: launch-mig", "1"],
  ])
})

Deno.test("a journey reads as steps joined by arrows, ending in (left) only where the visit ended", () => {
  // Umami's shape: seven slots, padded with null after the visit's last step.
  assertEquals(
    journeyLabel(["/", "/work", null, null, null, null, null]),
    "/ → /work → (left)",
  )
  assertEquals(
    journeyLabel(["/", "/a", "/b", "/c", "/d", null, null]),
    "/ → /a → /b → /c → /d → (left)",
  )
  assertEquals(
    journeyLabel(["/", "/a", "/b", "/c", "/d", "/e", null]),
    "/ → /a → /b → /c → /d → …",
  )
  assertEquals(
    journeyLabel(["/", "/a", "/b", "/c", "/d", "/e", "/f"]),
    "/ → /a → /b → /c → /d → …",
  )
  // Umami merged the repeats of /a: the visit stayed there, it did not end.
  assertEquals(journeyLabel(["/", "/a"]), "/ → /a")
})

Deno.test("journeys start at the home page, merge ones that read the same, and list the most common first", async () => {
  const { result, urls } = await withUmamiStub(() => [
    { items: ["/", "/blog", null, null, null, null, null], count: 3 },
    { items: ["/", null, null, null, null, null, null], count: 2 },
    { items: ["/", "/a", "/b", "/c", "/d", "/e", null], count: 1 },
    { items: ["/", "/a", "/b", "/c", "/d", "/f", "/g"], count: 1 },
    { items: ["/", null, null, null, null, null, null], count: 4 },
  ], fetchUmamiJourneySection)
  assertEquals(urls[0].searchParams.get("startStep"), "/")
  assertEquals(urls[0].searchParams.get("steps"), "7")
  assertEquals(result.rows, [
    ["/ → (left)", "6"],
    ["/ → /blog → (left)", "3"],
    ["/ → /a → /b → /c → /d → …", "2"],
  ])
})

Deno.test("answerEngineCounts counts each engine's host and subdomains, never a look-alike", () => {
  const counts = answerEngineCounts(
    [
      { key: "chatgpt.com", count: 5 },
      { key: "labs.perplexity.ai", count: 2 },
      { key: "perplexity.ai", count: 1 },
      { key: "notchatgpt.com", count: 40 },
      { key: "claude.ai.example.com", count: 30 },
      { key: "google.com", count: 20 },
    ],
    [{ key: "chatgpt.com", count: 3 }, { key: "newsletter", count: 9 }],
  )
  assertEquals(counts, {
    hosts: [5, 3, 0, 0, 0],
    chatgptUtm: 3,
    // ChatGPT tags the links it cites, so one visit can carry both its
    // referrer and its utm_source: the larger of the two, never their sum.
    total: 8,
  })
})

Deno.test("answerEngineCounts takes ChatGPT's utm_source when it outnumbers its referrer", () => {
  const counts = answerEngineCounts(
    [{ key: "chatgpt.com", count: 2 }, { key: "claude.ai", count: 4 }],
    [{ key: "chatgpt.com", count: 7 }],
  )
  assertEquals(counts.total, 11)
})

Deno.test("fetchUmamiAnswerEnginesSection lists each engine and the total beside the previous week", async () => {
  const { result, urls } = await withUmamiStub((url) => {
    const type = url.searchParams.get("type")
    if (type === "referrer") {
      return isThisWeek(url)
        ? [{ x: "google.com", y: 50 }, { x: "chatgpt.com", y: 4 }, {
          x: "gemini.google.com",
          y: 2,
        }]
        : [{ x: "copilot.microsoft.com", y: 1 }]
    }
    if (type === "utmSource") {
      return isThisWeek(url) ? [{ x: "chatgpt.com", y: 6 }] : []
    }
    throw new Error(`unexpected metrics type ${type}`)
  }, fetchUmamiAnswerEnginesSection)
  assertEquals(urls.length, 4)
  assertEquals(result.warning, undefined)
  assertEquals(result.rows, [
    ["answer engines (at least)", "8", "1"],
    ["chatgpt.com", "4", "0"],
    ["perplexity.ai", "0", "0"],
    ["claude.ai", "0", "0"],
    ["gemini.google.com", "2", "0"],
    ["copilot.microsoft.com", "0", "1"],
    ["utm_source=chatgpt.com", "6", "0"],
  ])
  assertStringIncludes(
    formatReport([result]),
    "## Umami — answer engines (7 days)\n\n| source | this week | previous week |",
  )
})

Deno.test("fetchUmamiAnswerEnginesSection shows every engine at zero when no engine sent anyone", async () => {
  const { result } = await withUmamiStub(
    () => [],
    fetchUmamiAnswerEnginesSection,
  )
  assertEquals(result.rows.length, 7)
  for (const row of result.rows) assertEquals(row.slice(1), ["0", "0"])
})
