/**
 * The hourly refresh behind `/tools` (#273, option A): the server asks JSR,
 * npm or Docker Hub for each tool's latest version and GitHub and Woodpecker
 * for its stars and CI status, and keeps in memory the last good answer of each
 * call with the time it was fetched. A good answer is asked again after
 * {@link REFRESH_TTL_MS}, a failed call after {@link RETRY_MS}. The committed
 * `lib/github-snapshot.json` and the registry versions in `lib/tools.ts` stand
 * in until a call succeeds once, and while the refresh is off.
 *
 * The refresh is off unless `TOOLS_LIVE_REFRESH=1` (set in `compose.yml`), so
 * `deno task test` and a dev server never call out, and it only ever runs on
 * the server: no browser code imports this file. A test builds its own
 * refresher with a stub `fetch` through {@link createToolsLive}.
 */
import {
  type CiSnapshot,
  type GithubSnapshot,
  githubSnapshot,
  type RepoSnapshot,
} from "./github-snapshot.ts"
import { ONE_HOUR_IN_MILLISECONDS } from "@spy4x/platform/universal/time-constants"
import {
  branchCi,
  type Fetcher,
  type GithubFacts,
  githubFacts,
  latestVersion,
} from "./snapshot-fetch.ts"
import { type Tool, tools } from "./tools.ts"

/** How long a good answer is kept. */
export const REFRESH_TTL_MS = ONE_HOUR_IN_MILLISECONDS

/** How soon a failed call is made again. */
export const RETRY_MS = 5 * 60_000

/** What the tool pages render from. */
export interface ToolsLive {
  snapshot: GithubSnapshot
  /** Latest version per tool slug, only for tools whose registry names a source. */
  versions: Record<string, string>
  /**
   * ISO time each value was fetched: CI status per repository, version per tool
   * slug. No entry means the committed value is shown.
   */
  checked: { ci: Record<string, string>; versions: Record<string, string> }
  /** "live" when any value was ever fetched. */
  source: "live" | "committed"
}

/** The committed snapshot, used when the refresh is off or no call ever succeeded. */
export function committedToolsLive(): ToolsLive {
  return {
    snapshot: githubSnapshot,
    versions: {},
    checked: { ci: {}, versions: {} },
    source: "committed",
  }
}

export interface ToolsLiveOptions {
  enabled: boolean
  fetch?: Fetcher
  now?: () => number
  githubToken?: string
  /** Called with a message when a call fails; the default logs to the console. */
  warn?: (message: string) => void
}

/** A refresher: `get()` never waits on the network; `settled()` waits for the running refresh (tests). */
export interface ToolsLiveRefresher {
  get: () => Promise<ToolsLive>
  settled: () => Promise<void>
}

/** One outbound call's last good answer. */
interface Kept<T> {
  /** Absent until the call has something to show. */
  value?: T
  /** When `value` was fetched, in milliseconds since the epoch. */
  at?: number
  /** When the call is made again. */
  due: number
}

/**
 * A refresher that answers at once, never waiting on the network: from memory,
 * or from the committed file before the first refresh has finished. When a
 * call is due, one refresh makes the due calls in the background (concurrent
 * requests share it). Every outbound call has a timeout, and a failed one
 * keeps the last good answer and never throws.
 */
export function createToolsLive(
  options: ToolsLiveOptions,
): ToolsLiveRefresher {
  const fetcher = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const warn = options.warn ??
    ((m: string) => console.warn(`tools-live: ${m}`))
  const github = new Map<string, Kept<GithubFacts>>()
  const ci = new Map<string, Kept<CiSnapshot | null>>()
  const latest = new Map<string, Kept<string>>()
  let cached: ToolsLive | undefined
  let nextDue = 0
  let inflight: Promise<void> | undefined

  /**
   * Makes the call behind `key` if it is due. `at`, the refresh's start, dates
   * the answer. An answer of undefined has nothing new and keeps what is shown.
   */
  async function renew<T>(
    entries: Map<string, Kept<T>>,
    key: string,
    at: number,
    label: string,
    call: () => Promise<T | undefined>,
  ): Promise<void> {
    const old = entries.get(key)
    if (old && at < old.due) return
    const due = at + REFRESH_TTL_MS
    try {
      const value = await call()
      entries.set(
        key,
        value === undefined ? { ...old, due } : { value, at, due },
      )
    } catch (e) {
      warn(`${label}: ${e instanceof Error ? e.message : e}`)
      entries.set(key, { ...old, due: at + RETRY_MS })
    }
  }

  /** The committed file overlaid with every kept value. */
  function answer(): ToolsLive {
    const repos: Record<string, RepoSnapshot> = { ...githubSnapshot.repos }
    const versions: Record<string, string> = {}
    const checked: ToolsLive["checked"] = { ci: {}, versions: {} }
    let live = false
    for (const [repo, { value }] of github) {
      if (!value) continue
      const { defaultBranch: _, ...facts } = value
      repos[repo] = { ...repos[repo], ...facts }
      live = true
    }
    for (const [repo, { value, at }] of ci) {
      if (value === undefined) continue
      repos[repo] = { ...repos[repo], ci: value }
      checked.ci[repo] = new Date(at!).toISOString()
      live = true
    }
    for (const [slug, { value, at }] of latest) {
      if (value === undefined) continue
      versions[slug] = value
      checked.versions[slug] = new Date(at!).toISOString()
      live = true
    }
    if (!live) return committedToolsLive()
    return {
      snapshot: { checkedOn: githubSnapshot.checkedOn, repos },
      versions,
      checked,
      source: "live",
    }
  }

  async function refresh(): Promise<void> {
    const at = now()
    const jobs: Promise<void>[] = []
    for (const t of tools) {
      const repo = t.repo
      if (repo) {
        const facts = renew(
          github,
          repo,
          at,
          repo,
          () => githubFacts(fetcher, repo, options.githubToken),
        )
        jobs.push(facts)
        if (t.ci) {
          const { repoId } = t.ci
          // After GitHub, which names the default branch.
          jobs.push(
            facts.then(() =>
              renew(ci, repo, at, `${repo} CI`, async () => {
                const branch = github.get(repo)?.value?.defaultBranch
                if (!branch) throw new Error("no default branch known")
                const run = await branchCi(fetcher, repoId, branch)
                // A list with no push run does not erase a status already shown.
                const shown = ci.get(repo)?.value ??
                  githubSnapshot.repos[repo]?.ci
                return run === null && shown ? undefined : run
              })
            ),
          )
        }
      }
      if (t.registry?.latestFrom) {
        const from = t.registry.latestFrom
        jobs.push(
          renew(
            latest,
            t.slug,
            at,
            from.name,
            () => latestVersion(fetcher, from),
          ),
        )
      }
    }
    await Promise.all(jobs)
    cached = answer()
    nextDue = Math.min(
      ...[github, ci, latest].flatMap((m) => [...m.values()].map((k) => k.due)),
    )
  }

  function startRefresh() {
    inflight ??= refresh().catch((e) => warn(String(e))).finally(() => {
      inflight = undefined
    })
  }

  return {
    get() {
      if (!options.enabled) return Promise.resolve(committedToolsLive())
      if (now() >= nextDue) startRefresh()
      return Promise.resolve(cached ?? committedToolsLive())
    },
    async settled() {
      await inflight
    },
  }
}

let shared: ToolsLiveRefresher | undefined

/** The server's one refresher, gated by `TOOLS_LIVE_REFRESH=1`. */
export function toolsLive(): Promise<ToolsLive> {
  shared ??= createToolsLive({
    enabled: Deno.env.get("TOOLS_LIVE_REFRESH") === "1",
    githubToken: Deno.env.get("GITHUB_TOKEN"),
  })
  return shared.get()
}

/**
 * The tool with its live version substituted into `registry.version` and the
 * pinned install command. A tool with no live version comes back unchanged,
 * and so does rostok, which keeps the catalog's release.
 */
export function withLiveVersion(t: Tool, live: ToolsLive): Tool {
  // The install command must match the stacks in the committed catalog.
  if (t.slug === "rostok") return t
  const version = live.versions[t.slug]
  if (!t.registry || !version || version === t.registry.version) return t
  const pinned = [`@${t.registry.version}`, `:${t.registry.version}`].some(
    (suffix) => t.registry!.install.endsWith(suffix),
  )
  const install = pinned
    ? `${t.registry.install.slice(0, -t.registry.version.length)}${version}`
    : t.registry.install
  return { ...t, registry: { ...t.registry, version, install } }
}

/** The repository's snapshot in `live`, or null for a tool without a repository. */
export function liveRepo(t: Tool, live: ToolsLive): RepoSnapshot | null {
  return t.repo ? live.snapshot.repos[t.repo] ?? null : null
}

/**
 * The freshness line, dated by when the value it describes was fetched. With a
 * repository, that is its CI status. Without one (the hub's "Versions:" line),
 * it is the versions: the oldest fetch, and how many packages were fetched
 * when not all were. Never fetched is the committed snapshot.
 */
export function checkedLabel(live: ToolsLive, repo?: string): string {
  const committed =
    `Checked ${live.snapshot.checkedOn} (committed snapshot, not a live check)`
  const when = (iso: string) =>
    `${iso.slice(11, 16)} UTC on ${iso.slice(0, 10)}`
  if (repo) {
    const iso = live.checked.ci[repo]
    return iso ? `Checked ${when(iso)} (live, refreshed hourly)` : committed
  }
  const packages = tools.filter((t) => t.registry?.latestFrom)
  const times = packages.flatMap((t) => live.checked.versions[t.slug] ?? [])
    .sort()
  if (times.length === 0) return committed
  const at = when(times[0])
  if (times.length === packages.length) {
    return `Checked ${at} (live, refreshed hourly)`
  }
  return `Checked ${at} (live for ${times.length} of ${packages.length} packages, the rest from the committed snapshot)`
}
