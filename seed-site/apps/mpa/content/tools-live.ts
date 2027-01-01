import { readWoodpeckerPipelines } from "@spy4x/integrations/woodpecker"
import { readBoundedJson } from "@spy4x/net/bounded-body"
import { type } from "arktype"
import committed from "./github-snapshot.json" with { type: "json" }
import { TOOLS } from "./tools.ts"

const githubFacts = type({
  stargazers_count: "number.integer >= 0",
  license: type({ spdx_id: "0 < string <= 100 | null" }).or("null"),
  pushed_at: "string.date.iso",
  default_branch: "0 < string <= 255",
})
const jsr = type({ latest: /^\d{1,15}\.\d{1,15}\.\d{1,15}$/ })
const tags = type({ results: type({ name: "0 < string <= 128" }).array().atMostLength(100) })
const status = type.enumerated(
  "success",
  "failure",
  "error",
  "killed",
  "running",
  "pending",
  "blocked",
  "declined",
  "skipped",
  "canceled",
)
const timeout = 5000
const hour = 60 * 60_000
const retry = 5 * 60_000

interface Repo {
  stars: number
  licence: string | null
  pushedAt: string
  ci: { status: string; pipeline: number; at: string | null; url: string } | null
}

export interface ToolsLive {
  snapshot: { checkedOn: string; repos: Record<string, Repo> }
  versions: Record<string, string>
  checked: { ci: Record<string, string>; versions: Record<string, string> }
  source: "committed" | "live"
}

/** The Docker install must keep the tag's spelling, including any v prefix. */
function latestDocker(body: unknown) {
  const { results } = tags.assert(body)
  let best: string | undefined
  let highest = [-1, -1, -1]
  for (const { name } of results) {
    const match = /^v?(\d{1,15})\.(\d{1,15})\.(\d{1,15})$/.exec(name)
    if (!match) continue
    const parts = match.slice(1).map(Number)
    if ((parts[0] - highest[0] || parts[1] - highest[1] || parts[2] - highest[2]) > 0) {
      best = name
      highest = parts
    }
  }
  if (!best) throw new Error("No versioned image")
  return best
}

const packages = Object.entries(TOOLS).flatMap(([slug, tool]) =>
  "latestFrom" in tool ? [{ slug, url: tool.latestFrom }] : []
)

/** Create once per server. Reads return immediately while one refresh updates due sources. */
export function createToolsLive(
  options: {
    enabled: boolean
    fetch?: typeof fetch
    now?: () => number
    log?: (message: string) => void
  },
) {
  const fetcher = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const log = options.log ?? console.warn
  let current: ToolsLive = {
    snapshot: committed,
    versions: {},
    checked: { ci: {}, versions: {} },
    source: "committed",
  }
  let pending: Promise<void> | undefined
  const due = new Map<string, number>()
  const branches = new Map<string, string>()
  let next = 0

  async function read(url: string) {
    const deadline = Date.now() + timeout
    const response = await fetcher(url, { signal: AbortSignal.timeout(timeout), redirect: "error" })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error("Upstream failure")
    }
    return await readBoundedJson(response, {
      maxBytes: 1024 * 1024,
      deadlineMs: deadline - Date.now(),
    })
  }

  /** Publish a whole batch together so readers cannot see half-updated check times. */
  async function refresh(at: number) {
    const answer = structuredClone(current)
    const iso = new Date(at).toISOString()
    async function renew(key: string, call: () => Promise<void>) {
      if (at < (due.get(key) ?? 0)) return
      try {
        await call()
        due.set(key, at + hour)
      } catch (error) {
        log(
          `Tools live refresh failed for ${key}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
        due.set(key, at + retry)
      }
    }
    const jobs = packages.map(({ slug, url }) =>
      renew(url, async () => {
        const body = await read(url)
        answer.versions[slug] = url.startsWith("https://jsr.io/")
          ? jsr.assert(body).latest
          : latestDocker(body)
        answer.checked.versions[slug] = iso
        answer.source = "live"
      })
    )
    for (const [slug, tool] of Object.entries(TOOLS)) {
      const repo = `spy4x/${slug}`
      if (!Object.hasOwn(committed.repos, repo)) continue
      const entry = answer.snapshot.repos[repo]
      const facts = renew(repo, async () => {
        const data = githubFacts.assert(await read(`https://api.github.com/repos/${repo}`))
        entry.stars = data.stargazers_count
        entry.licence = data.license?.spdx_id ?? null
        entry.pushedAt = data.pushed_at
        branches.set(repo, data.default_branch)
        answer.source = "live"
      })
      jobs.push(facts)
      if (!("ciUrl" in tool)) continue
      const url = new URL(tool.ciUrl)
      jobs.push(facts.then(() =>
        renew(tool.ciUrl, async () => {
          const branch = branches.get(repo)
          if (!branch) throw new Error("Unknown default branch")
          const result = await readWoodpeckerPipelines({
            baseUrl: url.origin,
            repoId: Number(url.pathname.split("/").at(-1)),
            token: null,
            perPage: 50,
            retry: false,
            fetch: fetcher,
            requestTimeoutMs: timeout,
          })
          if (!result.success || result.output.length > 50) throw new Error("Invalid pipeline list")
          const pushes = result.output.filter((p) => p.event === "push" && p.branch === branch)
          const run = pushes.find((p) => p.status !== "running" && p.status !== "pending") ??
            pushes[0]
          if (!run && entry.ci) return
          entry.ci = run
            ? {
              status: status.assert(run.status),
              pipeline: run.number,
              at: run.finishedAt ?? run.startedAt,
              url: `${tool.ciUrl}/pipeline/${run.number}`,
            }
            : null
          answer.checked.ci[repo] = iso
          answer.source = "live"
        })
      ))
    }
    await Promise.all(jobs)
    current = answer
    next = Math.min(...due.values())
  }
  return {
    get() {
      const at = now()
      if (options.enabled && at >= next) {
        pending ??= refresh(at).finally(() => {
          pending = undefined
        })
      }
      return current
    },
    async settled() {
      await pending
    },
  }
}

/** Update only commands ending in this tool's exact committed pin. */
export function withLiveVersion<T extends { install: string; version?: string }>(
  slug: keyof typeof TOOLS,
  tool: T,
  live: ToolsLive,
) {
  const version = live.versions[slug]
  if (!("latestFrom" in TOOLS[slug]) || !version || !tool.version) return tool
  const pinned = tool.install.endsWith(`@${tool.version}`) ||
    tool.install.endsWith(`:${tool.version}`)
  return {
    ...tool,
    version,
    install: pinned ? tool.install.slice(0, -tool.version.length) + version : tool.install,
  }
}

/** Date a CI answer independently, or show the oldest checked package on the index. */
export function checkedLabel(live: ToolsLive, repo?: string) {
  const times = repo
    ? [live.checked.ci[repo]]
    : packages.flatMap(({ slug }) => live.checked.versions[slug] ?? []).sort()
  const oldest = times[0]
  if (!oldest) return `Checked ${live.snapshot.checkedOn} (committed snapshot, not a live check)`
  const label = `Checked ${oldest.slice(11, 16)} UTC on ${oldest.slice(0, 10)}`
  return repo || times.length === packages.length
    ? `${label} (live, refreshed hourly)`
    : `${label} (live for ${times.length} of ${packages.length} packages, the rest from the committed snapshot)`
}
