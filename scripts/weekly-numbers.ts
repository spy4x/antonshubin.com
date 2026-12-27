#!/usr/bin/env -S deno run -A
/**
 * Weekly numbers: visitors, conversions, goals, every event and the top
 * content from Umami, each beside the previous 7 days; stars per repo from
 * GitHub; subscribers and views from YouTube. The event names are the ones in
 * docs/analytics.md (#318).
 *
 * Run locally, it prints one markdown table per source and sends a short
 * summary (visitors, conversions, conversion rate) to NTFY. With `CI` set, it
 * prints one line naming the period and the number of pushes, then one per
 * push with its outcome, and NTFY gets the summary and the whole report, in
 * as many pushes as it takes.
 *
 * Run from a Woodpecker cron on Sunday (see `.woodpecker/woodpecker.yml`, the
 * `weekly-numbers` step).
 *
 * This is a reporting script, so per the repo's fail-open rule for
 * non-critical external calls it never throws for a data source that is
 * unconfigured or unreachable: each source is independent, reports a warning
 * and an empty section instead, and the run still finishes and still tries
 * to send NTFY. Nothing here needs a value that isn't in `.env.example`, apart
 * from the `CI` variable the pipeline sets.
 */

import {
  ONE_DAY_IN_MILLISECONDS,
  ONE_WEEK_IN_MILLISECONDS,
} from "@spy4x/platform/universal/time-constants"

export interface Section {
  title: string
  headers: string[]
  rows: string[][]
  warning?: string
}

/** Splits a comma-separated env value into trimmed, non-empty entries. */
export function parseRepoList(value: string | undefined): string[] {
  if (!value) return []
  return value.split(",").map((s) => s.trim()).filter(Boolean)
}

/**
 * Renders `headers`/`rows` as a GitHub-flavoured markdown table. A `|` inside
 * a value (a visited address or a referrer can hold one) is escaped, so it
 * stays in its cell instead of starting a new column.
 */
export function formatMarkdownTable(
  headers: string[],
  rows: string[][],
): string {
  const line = (cells: string[]) =>
    `| ${cells.map((c) => c.replaceAll("|", "\\|")).join(" | ")} |`
  const headerLine = line(headers)
  const sepLine = `| ${headers.map(() => "---").join(" | ")} |`
  if (rows.length === 0) return [headerLine, sepLine].join("\n")
  const bodyLines = rows.map(line)
  return [headerLine, sepLine, ...bodyLines].join("\n")
}

/** Renders a full report: the notes first, then one heading + table per section, in order. */
export function formatReport(
  sections: Section[],
  notes: string[] = [],
): string {
  const parts = notes.map((n) => `> ${n}`)
  for (const s of sections) {
    const lines = [`## ${s.title}`]
    if (s.warning) lines.push(`_${s.warning}_`)
    if (s.rows.length > 0 || !s.warning) {
      lines.push(formatMarkdownTable(s.headers, s.rows))
    }
    parts.push(lines.join("\n\n"))
  }
  return parts.join("\n\n")
}

/** The day the site's Umami events were renamed to the set in docs/analytics.md (#318). */
export const EVENT_RENAME_DATE = Date.UTC(2026, 8, 30)
/** How long after the rename the report warns that event comparisons span it. */
export const EVENT_RENAME_NOTICE_DAYS = 14

/**
 * The line the report carries while its previous week can still hold the old
 * event names, or undefined once both weeks are past the rename.
 */
export function eventRenameNotice(now: number): string | undefined {
  const end = EVENT_RENAME_DATE +
    EVENT_RENAME_NOTICE_DAYS * ONE_DAY_IN_MILLISECONDS
  if (now >= end) return undefined
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  return `The site's event names changed on ${
    day(EVENT_RENAME_DATE)
  } (#318), so ` +
    `week-over-week event and goal comparisons are not meaningful until ${
      day(end)
    }.`
}

/**
 * Formats the conversion rate as a percent with one decimal, or "—" when
 * there were no visitors to divide by.
 */
export function formatConversionRate(
  conversions: number,
  visitors: number,
): string {
  if (!(visitors > 0)) return "—"
  return `${(conversions / visitors * 100).toFixed(1)}%`
}

/** The events that count as a conversion: a brief that was sent, a call that was booked. */
export const CONVERSION_EVENTS = ["brief-sent", "call-booked"]

/** The goals the report counts, in the order docs/analytics.md lists them. */
export const GOAL_EVENTS = [
  "book",
  "brief-sent",
  "call-booked",
  "newsletter-signup",
  "post-read",
]

/** How long one request (Umami, GitHub, YouTube, NTFY) may take, body included. */
export const REQUEST_TIMEOUT_MS = 10_000

/** Title of the section the NTFY summary is built from. */
export const UMAMI_STATS_TITLE = "Umami — last 7 days"

const UMAMI_UNSET =
  "UMAMI_API_URL, UMAMI_API_TOKEN or UMAMI_ID not set — skipped"

/** A time range in epoch milliseconds, as Umami's `startAt`/`endAt`. */
export interface TimeWindow {
  startAt: number
  endAt: number
}

/** The 7 days before `now`, and the 7 days before those. */
export function weekWindows(
  now: number,
): { current: TimeWindow; previous: TimeWindow } {
  const startAt = now - ONE_WEEK_IN_MILLISECONDS
  return {
    current: { startAt, endAt: now },
    previous: {
      startAt: startAt - ONE_WEEK_IN_MILLISECONDS,
      endAt: startAt - 1,
    },
  }
}

/**
 * One run's view of Umami: its settings, the two windows, and a `get` that
 * sends each distinct request once, so sections that need the same numbers
 * share one call.
 */
export interface UmamiSource {
  windows: { current: TimeWindow; previous: TimeWindow }
  get(path: string, params: Record<string, string | number>): Promise<unknown>
}

/** Where the report reads its settings: the process env by default. A test
 * passes a `Map` instead, so it never changes the env of the files that run
 * beside it. */
export interface EnvReader {
  get(name: string): string | undefined
}

/** Builds the run's Umami source from env, or undefined when a setting is missing. */
export function umamiSource(
  now = Date.now(),
  env: EnvReader = Deno.env,
): UmamiSource | undefined {
  const apiUrl = env.get("UMAMI_API_URL")
  const token = env.get("UMAMI_API_TOKEN")
  const siteId = env.get("UMAMI_ID")
  if (!apiUrl || !token || !siteId) return undefined
  const base = `${apiUrl.replace(/\/$/, "")}/api/websites/${siteId}`
  const cache = new Map<string, Promise<unknown>>()
  return {
    windows: weekWindows(now),
    get(path, params) {
      const query = new URLSearchParams(
        Object.entries(params).map(([k, v]) => [k, String(v)]),
      )
      const url = `${base}${path}?${query}`
      let pending = cache.get(url)
      if (!pending) {
        pending = fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }).then(async (res) => {
          if (!res.ok) {
            await res.body?.cancel()
            throw new Error(`${res.status} ${res.statusText}`)
          }
          return res.json()
        })
        cache.set(url, pending)
      }
      return pending
    },
  }
}

/** A label and its count, from a metrics or event-data answer. */
export interface Count {
  key: string
  count: number
}

async function metricCounts(
  source: UmamiSource,
  type: string,
  window: TimeWindow,
): Promise<Count[]> {
  const rows = await source.get("/metrics", { type, ...window }) as {
    x: string
    y: number
  }[]
  return rows.map((r) => ({ key: String(r.x), count: Number(r.y) }))
}

async function propertyCounts(
  source: UmamiSource,
  eventName: string,
  propertyName: string,
  window: TimeWindow,
): Promise<Count[]> {
  const rows = await source.get("/event-data/values", {
    eventName,
    propertyName,
    ...window,
  }) as { value: string; total: number }[]
  return rows.map((r) => ({ key: String(r.value), count: Number(r.total) }))
}

/** Both windows of one kind of count, fetched side by side. */
async function bothWindows(
  source: UmamiSource,
  fetchCounts: (w: TimeWindow) => Promise<Count[]>,
): Promise<{ current: Count[]; previous: Count[] }> {
  const [current, previous] = await Promise.all([
    fetchCounts(source.windows.current),
    fetchCounts(source.windows.previous),
  ])
  return { current, previous }
}

/**
 * Rows of `[label, this week, previous week]`: this week's labels in its
 * order, then any label seen only in the previous week, capped at `limit`.
 */
export function compareRows(
  current: Count[],
  previous: Count[],
  limit = Infinity,
): string[][] {
  const prev = new Map(previous.map((c) => [c.key, c.count]))
  const seen = new Set(current.map((c) => c.key))
  const rows = current.map((
    c,
  ) => [c.key, String(c.count), String(prev.get(c.key) ?? 0)])
  for (const p of previous) {
    if (!seen.has(p.key)) rows.push([p.key, "0", String(p.count)])
  }
  return rows.slice(0, limit)
}

function countOf(counts: Count[], key: string): number {
  return counts.find((c) => c.key === key)?.count ?? 0
}

function sumOf(counts: Count[], keys: string[]): number {
  return keys.reduce((total, k) => total + countOf(counts, k), 0)
}

/** Reads a `/stats` figure: a plain number in Umami v3, `{ value }` in v2. */
export function statNumber(value: unknown): number {
  if (value && typeof value === "object" && "value" in value) {
    return Number((value as { value: unknown }).value)
  }
  return value === undefined || value === null ? NaN : Number(value)
}

function shown(n: number): string {
  return Number.isFinite(n) ? String(n) : "?"
}

/**
 * A thrown error's message without the request values it may quote: http(s)
 * addresses, a malformed address and a malformed header value. Never print the
 * error itself: Deno's network errors name the address in their `cause`.
 */
export function errorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  return message
    .replace(/https?:\/\/[^\s"<>]*[^\s"<>'):,.;]/gi, "")
    .replace(/(Invalid URL: ')[^']*/, "$1")
    .replace(/(Invalid header value: ").*(?=")/s, "$1")
}

async function umamiSection(
  source: UmamiSource | undefined,
  title: string,
  headers: string[],
  build: (source: UmamiSource) => Promise<string[][]>,
): Promise<Section> {
  if (!source) return { title, headers, rows: [], warning: UMAMI_UNSET }
  try {
    return { title, headers, rows: await build(source) }
  } catch (err) {
    return {
      title,
      headers,
      rows: [],
      warning: `Umami fetch failed: ${errorMessage(err)}`,
    }
  }
}

const WEEK_HEADERS = ["this week", "previous week"]

/**
 * Visitors, visits and pageviews from `/stats` (whose `comparison` holds the
 * previous 7 days), plus conversions and the conversion rate from the events.
 */
export function fetchUmamiStatsSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    UMAMI_STATS_TITLE,
    ["metric", ...WEEK_HEADERS],
    async (s) => {
      const [stats, events] = await Promise.all([
        s.get("/stats", { ...s.windows.current }) as Promise<
          Record<string, unknown>
        >,
        bothWindows(s, (w) => metricCounts(s, "event", w)),
      ])
      const comparison = (stats.comparison ?? {}) as Record<string, unknown>
      const figure = (name: string): [number, number] => {
        const current = stats[name]
        const previous = comparison[name] ??
          (current && typeof current === "object"
            ? (current as { prev?: unknown }).prev
            : undefined)
        return [statNumber(current), statNumber(previous)]
      }
      const [visitors, prevVisitors] = figure("visitors")
      const conversions = sumOf(events.current, CONVERSION_EVENTS)
      const prevConversions = sumOf(events.previous, CONVERSION_EVENTS)
      return [
        ["visitors", shown(visitors), shown(prevVisitors)],
        ["visits", ...figure("visits").map(shown)],
        ["pageviews", ...figure("pageviews").map(shown)],
        ["conversions", String(conversions), String(prevConversions)],
        [
          "conversion rate",
          formatConversionRate(conversions, visitors),
          formatConversionRate(prevConversions, prevVisitors),
        ],
      ]
    },
  )
}

/** The goal events' counts, every goal listed even at zero. */
export function fetchUmamiGoalsSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(source, "Umami — goals (7 days)", [
    "goal",
    ...WEEK_HEADERS,
  ], async (s) => {
    const events = await bothWindows(s, (w) => metricCounts(s, "event", w))
    return GOAL_EVENTS.map((g) => [
      g,
      String(countOf(events.current, g)),
      String(countOf(events.previous, g)),
    ])
  })
}

/** Every custom event, not only the top ten. */
export function fetchUmamiEventsSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    "Umami — every event (7 days)",
    ["event", ...WEEK_HEADERS],
    async (s) => {
      const { current, previous } = await bothWindows(
        s,
        (w) => metricCounts(s, "event", w),
      )
      return compareRows(current, previous)
    },
  )
}

/** `book` clicks by their `place` property. */
export function fetchUmamiBookPlacesSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    "Umami — book clicks by place (7 days)",
    ["place", ...WEEK_HEADERS],
    async (s) => {
      const { current, previous } = await bothWindows(
        s,
        (w) => propertyCounts(s, "book", "place", w),
      )
      return compareRows(current, previous)
    },
  )
}

/** Posts ranked by `post-read`, the event sent when a post was read to the end. */
export function fetchUmamiPostReadsSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    "Umami — posts read to the end (7 days)",
    ["post", ...WEEK_HEADERS],
    async (s) => {
      const { current, previous } = await bothWindows(
        s,
        (w) => propertyCounts(s, "post-read", "item", w),
      )
      return compareRows(current, previous)
    },
  )
}

/** Rows Umami's event list is asked for: more not-found views than a week has had. */
const NOT_FOUND_PAGE_SIZE = 100

/** How many `not-found` events each address had in `window`, most hit first. */
async function notFoundCounts(
  source: UmamiSource,
  window: TimeWindow,
): Promise<Count[]> {
  const answer = await source.get("/events", {
    search: "not-found",
    pageSize: NOT_FOUND_PAGE_SIZE,
    ...window,
  }) as { data: { eventName: string; urlPath?: string }[] }
  const totals = new Map<string, number>()
  for (const row of answer.data) {
    // `search` also matches an address or a title that contains the words.
    if (row.eventName !== "not-found") continue
    const address = row.urlPath ?? "(unknown)"
    totals.set(address, (totals.get(address) ?? 0) + 1)
  }
  return [...totals]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

/**
 * The addresses that showed the not-found page: a broken link somewhere, or
 * an old URL that needs an entry in `lib/redirects.ts`.
 */
export function fetchUmamiNotFoundSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    "Umami — pages not found (7 days)",
    ["address", ...WEEK_HEADERS],
    async (s) => {
      const { current, previous } = await bothWindows(
        s,
        (w) => notFoundCounts(s, w),
      )
      return compareRows(current, previous)
    },
  )
}

/**
 * Days the attribution and journey sections look back over. A week holds a
 * handful of conversions at most, too few to say where they came from.
 */
export const LONG_WINDOW_DAYS = 30

/** The `LONG_WINDOW_DAYS` before the end of the current week window. */
export function longWindow(source: UmamiSource): TimeWindow {
  const endAt = source.windows.current.endAt
  return { startAt: endAt - LONG_WINDOW_DAYS * ONE_DAY_IN_MILLISECONDS, endAt }
}

/** Rows each attribution breakdown keeps, most visitors first. */
const ATTRIBUTION_LIMIT = 5

interface AttributionAnswer {
  referrer?: { name: string; value: number }[]
  utm_campaign?: { name: string; value: number }[]
  total?: { visitors?: number }
}

/**
 * Umami's Attribution report, which its page cannot save (#318): for each
 * conversion event, how many visitors converted, then the referrers and
 * campaigns that brought them, by first and by last click.
 */
export function fetchUmamiAttributionSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    `Umami — what brought conversions (${LONG_WINDOW_DAYS} days)`,
    ["conversion", "model", "source", "visitors"],
    async (s) => {
      const window = longWindow(s)
      const rows: string[][] = []
      for (const step of CONVERSION_EVENTS) {
        for (const model of ["first-click", "last-click"]) {
          const answer = await s.get("/attribution", {
            model,
            type: "event",
            step,
            ...window,
          }) as AttributionAnswer
          rows.push([
            step,
            model,
            "all",
            String(Number(answer.total?.visitors ?? 0)),
          ])
          const top = (
            label: string,
            list: { name: string; value: number }[] = [],
          ) =>
            [...list].sort((a, b) => b.value - a.value)
              .slice(0, ATTRIBUTION_LIMIT)
              .map((
                r,
              ) => [step, model, `${label}: ${r.name}`, String(r.value)])
          rows.push(
            ...top("referrer", answer.referrer),
            ...top("campaign", answer.utm_campaign),
          )
        }
      }
      return rows
    },
  )
}

/** Journeys the journey section lists, most common first. */
const JOURNEY_LIMIT = 10
/**
 * Steps Umami returns per journey: its maximum. Umami pads every journey with
 * `null` up to seven slots whatever step count is asked for, so only at seven
 * does a `null` always mean the visit ended there.
 */
export const JOURNEY_STEPS = 7
/** Steps a journey shows, the home page included; a longer one ends in "…". */
export const JOURNEY_SHOWN = 5

/**
 * One journey as text: its steps (pages, or events a page sent) joined by
 * arrows, cut to `JOURNEY_SHOWN` with "…" when it goes on, or ending in
 * "(left)" where Umami marks the visit's end with `null`.
 */
export function journeyLabel(items: (string | null)[]): string {
  const end = items.indexOf(null)
  const steps = end === -1 ? items : items.slice(0, end)
  if (steps.length > JOURNEY_SHOWN) {
    return [...steps.slice(0, JOURNEY_SHOWN), "…"].join(" → ")
  }
  return [...steps, ...(end === -1 ? [] : ["(left)"])].join(" → ")
}

/**
 * Umami's Journeys report from the home page, which its page cannot save
 * (#318). Journeys that read the same once cut are merged.
 */
export function fetchUmamiJourneySection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    `Umami — journeys from the home page (${LONG_WINDOW_DAYS} days)`,
    ["journey", "visits"],
    async (s) => {
      const answer = await s.get("/journeys", {
        steps: JOURNEY_STEPS,
        startStep: "/",
        ...longWindow(s),
      }) as { items: (string | null)[]; count: number }[]
      const merged = new Map<string, number>()
      for (const j of answer) {
        const label = journeyLabel(j.items)
        merged.set(label, (merged.get(label) ?? 0) + Number(j.count))
      }
      return [...merged].sort((a, b) => b[1] - a[1]).slice(0, JOURNEY_LIMIT)
        .map(([label, count]) => [label, String(count)])
    },
  )
}

function topMetricSection(
  source: UmamiSource | undefined,
  title: string,
  type: string,
  label: string,
): Promise<Section> {
  return umamiSection(source, title, [label, ...WEEK_HEADERS], async (s) => {
    const { current, previous } = await bothWindows(
      s,
      (w) => metricCounts(s, type, w),
    )
    return compareRows(current, previous, 10)
  })
}

export const fetchUmamiTopPagesSection = (source = umamiSource()) =>
  topMetricSection(source, "Umami — top pages (7 days)", "path", "page")

export const fetchUmamiReferrersSection = (source = umamiSource()) =>
  topMetricSection(
    source,
    "Umami — top referrers (7 days)",
    "referrer",
    "referrer",
  )

// `utmCampaign` is a metrics type since Umami v3 (the instance pins `:latest`).
// Its count is distinct sessions per campaign, which Umami's UI calls
// visitors: the campaign rows count visitors, not events.
export const fetchUmamiCampaignsSection = (source = umamiSource()) =>
  topMetricSection(
    source,
    "Umami — top campaigns (7 days)",
    "utmCampaign",
    "campaign",
  )

/**
 * Answer engines that send a referrer, ChatGPT first (the global
 * `marketing-seo` agent's "Measure" list). Umami stores a referrer's host
 * without `www.`, so each entry also matches its subdomains.
 */
export const ANSWER_ENGINE_HOSTS = [
  "chatgpt.com",
  "perplexity.ai",
  "claude.ai",
  "gemini.google.com",
  "copilot.microsoft.com",
]

/** The `utm_source` ChatGPT adds to the links it cites. */
export const CHATGPT_UTM_SOURCE = "chatgpt.com"

/** One week of answer-engine visitors. */
export interface AnswerEngineCounts {
  /** Visitors per `ANSWER_ENGINE_HOSTS` entry, in its order. */
  hosts: number[]
  /** Visitors tagged `utm_source=chatgpt.com`. */
  chatgptUtm: number
  /**
   * All engines together. A visit from a cited ChatGPT link can carry both
   * ChatGPT's referrer and its `utm_source`, so ChatGPT adds the larger of
   * the two, never their sum. Engines that send no referrer are missing, so
   * this is a floor.
   */
  total: number
}

/** Sums the referrer and `utm_source` metrics into answer-engine visitors. */
export function answerEngineCounts(
  referrers: Count[],
  utmSources: Count[],
): AnswerEngineCounts {
  const hosts = ANSWER_ENGINE_HOSTS.map((host) =>
    referrers
      .filter((r) => r.key === host || r.key.endsWith(`.${host}`))
      .reduce((total, r) => total + r.count, 0)
  )
  const chatgptUtm = countOf(utmSources, CHATGPT_UTM_SOURCE)
  const [chatgpt, ...others] = hosts
  const total = Math.max(chatgpt, chatgptUtm) +
    others.reduce((sum, n) => sum + n, 0)
  return { hosts, chatgptUtm, total }
}

/** Visitors from answer engines: the total first, then each engine. */
export function fetchUmamiAnswerEnginesSection(
  source = umamiSource(),
): Promise<Section> {
  return umamiSection(
    source,
    "Umami — answer engines (7 days)",
    ["source", ...WEEK_HEADERS],
    async (s) => {
      const week = async (w: TimeWindow) => {
        const [referrers, utmSources] = await Promise.all([
          metricCounts(s, "referrer", w),
          metricCounts(s, "utmSource", w),
        ])
        return answerEngineCounts(referrers, utmSources)
      }
      const [current, previous] = await Promise.all([
        week(s.windows.current),
        week(s.windows.previous),
      ])
      return [
        [
          "answer engines (at least)",
          String(current.total),
          String(previous.total),
        ],
        ...ANSWER_ENGINE_HOSTS.map((host, i) => [
          host,
          String(current.hosts[i]),
          String(previous.hosts[i]),
        ]),
        [
          `utm_source=${CHATGPT_UTM_SOURCE}`,
          String(current.chatgptUtm),
          String(previous.chatgptUtm),
        ],
      ]
    },
  )
}

/**
 * The NTFY push: visitors, conversions and the conversion rate, each as
 * "previous week → this week", read from the stats section. A skipped or
 * failed Umami section sends its warning instead.
 */
export function buildNtfySummary(sections: Section[]): string {
  const stats = sections.find((s) => s.title === UMAMI_STATS_TITLE)
  if (!stats) return `${UMAMI_STATS_TITLE}: no data`
  if (stats.warning) return `${stats.title}: ${stats.warning}`
  const lines = ["Previous week → this week"]
  for (
    const [label, name] of [
      ["Visitors", "visitors"],
      ["Conversions", "conversions"],
      ["Conversion rate", "conversion rate"],
    ]
  ) {
    const row = stats.rows.find((r) => r[0] === name)
    if (row) lines.push(`${label}: ${row[2]} → ${row[1]}`)
  }
  return lines.join("\n")
}

/** Stargazer counts for each `owner/repo` in `GITHUB_REPOS`. */
export async function fetchGithubStarsSection(
  env: EnvReader = Deno.env,
): Promise<Section> {
  const title = "GitHub stars"
  const headers = ["repo", "stars"]
  const repos = parseRepoList(env.get("GITHUB_REPOS"))
  if (repos.length === 0) {
    return {
      title,
      headers,
      rows: [],
      warning: "GITHUB_REPOS not set — skipped",
    }
  }
  const rows: string[][] = []
  for (const repo of repos) {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "antonshubin.com-weekly-numbers",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      const data = await res.json()
      rows.push([repo, String(data.stargazers_count ?? "?")])
    } catch (err) {
      rows.push([repo, `error: ${errorMessage(err)}`])
    }
  }
  return { title, headers, rows }
}

/** Subscriber and view counts for `YOUTUBE_CHANNEL_ID`. */
export async function fetchYoutubeSection(
  env: EnvReader = Deno.env,
): Promise<Section> {
  const title = "YouTube"
  const headers = ["metric", "value"]
  const apiKey = env.get("YOUTUBE_API_KEY")
  const channelId = env.get("YOUTUBE_CHANNEL_ID")
  if (!apiKey || !channelId) {
    return {
      title,
      headers,
      rows: [],
      warning: "YOUTUBE_API_KEY or YOUTUBE_CHANNEL_ID not set — skipped",
    }
  }
  try {
    const url = `https://www.googleapis.com/youtube/v3/channels` +
      `?part=statistics&id=${channelId}`
    const res = await fetch(url, {
      headers: { "X-goog-api-key": apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    const data = await res.json()
    const stats = data.items?.[0]?.statistics
    if (!stats) throw new Error("no channel in response")
    return {
      title,
      headers,
      rows: [
        ["subscribers", String(stats.subscriberCount ?? "?")],
        ["views", String(stats.viewCount ?? "?")],
      ],
    }
  } catch (err) {
    return {
      title,
      headers,
      rows: [],
      warning: `YouTube fetch failed: ${errorMessage(err)}`,
    }
  }
}

/**
 * Sends `message` to the configured NTFY topic. Fails open: never throws.
 * Returns false only when a configured push failed.
 */
export async function sendNtfy(
  message: string,
  env: EnvReader = Deno.env,
  title = "Weekly numbers",
): Promise<boolean> {
  const url = env.get("NTFY_URL")
  const topic = env.get("NTFY_TOPIC")
  const token = env.get("NTFY_TOKEN")
  if (!url || !topic) {
    console.warn("  ⚠ NTFY_URL or NTFY_TOPIC not set — skipped the push")
    return true
  }
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/${topic}`, {
      method: "POST",
      headers: {
        Title: title,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: message,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    console.log("  ✓ NTFY push sent")
    return true
  } catch (err) {
    console.warn(`  ⚠ NTFY push failed: ${errorMessage(err)}`)
    return false
  }
}

/** ntfy's default largest message, in UTF-8 bytes. */
const NTFY_MAX_BYTES = 4096

/**
 * Cuts `message` into parts of at most `NTFY_MAX_BYTES` that join back into
 * it. A part ends before the last `## ` heading that fits, else at the last
 * line end; only a line too long for one push is cut, between characters.
 */
export function splitPush(message: string): string[] {
  const buffer = new Uint8Array(NTFY_MAX_BYTES)
  const parts: string[] = []
  let rest = message
  while (rest) {
    // `read` counts what fits in the buffer and never splits a surrogate pair.
    const { read } = new TextEncoder().encodeInto(rest, buffer)
    let cut = read
    if (read < rest.length) {
      const heading = rest.lastIndexOf("\n## ", read - 1)
      const end = heading === -1 ? rest.lastIndexOf("\n", read - 1) : heading
      if (end !== -1) cut = end + 1
    }
    parts.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  return parts
}

async function main() {
  const now = Date.now()
  const umami = umamiSource(now)
  const sections = await Promise.all([
    fetchUmamiStatsSection(umami),
    fetchUmamiGoalsSection(umami),
    fetchUmamiEventsSection(umami),
    fetchUmamiBookPlacesSection(umami),
    fetchUmamiPostReadsSection(umami),
    fetchUmamiNotFoundSection(umami),
    fetchUmamiTopPagesSection(umami),
    fetchUmamiReferrersSection(umami),
    fetchUmamiCampaignsSection(umami),
    fetchUmamiAnswerEnginesSection(umami),
    fetchUmamiAttributionSection(umami),
    fetchUmamiJourneySection(umami),
    fetchGithubStarsSection(),
    fetchYoutubeSection(),
  ])
  const notice = eventRenameNotice(now)
  const report = formatReport(sections, notice ? [notice] : [])
  let pushes = [buildNtfySummary(sections)]

  // In CI the report goes out in the pushes, and the log leaves it out.
  if (Deno.env.get("CI")) {
    pushes = splitPush(`${pushes[0]}\n\n${report}`)
    const day = new Date(now).toISOString().slice(0, 10)
    console.log(
      `Weekly report for the 7 days to ${day}: ${pushes.length} pushes`,
    )
  } else {
    console.log(`\n${report}\n`)
    for (const s of sections) {
      if (s.warning) console.warn(`  ⚠ ${s.title}: ${s.warning}`)
    }
  }

  for (const [i, message] of pushes.entries()) {
    const title = pushes.length === 1
      ? "Weekly numbers"
      : `Weekly numbers (${i + 1}/${pushes.length})`
    // A red step starts the CI notifier; the remaining parts are still sent.
    if (!await sendNtfy(message, Deno.env, title)) Deno.exitCode = 1
  }
}

if (import.meta.main) {
  await main()
}
