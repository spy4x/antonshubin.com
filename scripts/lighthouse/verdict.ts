// The budget logic of the Lighthouse check (scripts/lighthouse/runner.ts): what lighthouserc.json
// asks for, which of its pages to measure, when a page's median verdict is settled, which pages
// get their one retry and still fail, and which of those a busy host alone may have failed (run.sh
// then compares their bytes and response times with the base, compare.ts, and measures in turn
// those whose bytes differ, turns.ts). No imports, so the project's `deno check`
// and `deno test` cover it while runner.ts, which imports Lighthouse from npm, runs outside the
// project config.

/** One `categories:<id>` assertion of lighthouserc.json: the median score must reach `minScore`. */
export interface Budget {
  category: string
  minScore: number
}

/** What the runner needs from lighthouserc.json. */
export interface Plan {
  urls: string[]
  runs: number
  chromeFlags: string[]
  disableFullPageScreenshot: boolean
  blockedUrlPatterns: string[]
  budgets: Budget[]
}

/** The verdict of one category so far: settled either way, or still open. */
export type Verdict = `pass` | `fail` | `open`

/**
 * Reads the parts of a Lighthouse CI config (`ci.collect` and `ci.assert.assertions`) the runner
 * uses. Refuses an even `numberOfRuns`, since the early stop counts on one middle run, and any
 * assertion that is not a median category budget, since the runner would silently skip it.
 */
export function readPlan(config: unknown): Plan {
  // deno-lint-ignore no-explicit-any
  const ci = (config as any)?.ci
  const collect = ci?.collect ?? {}
  const urls = collect.url
  if (!Array.isArray(urls) || urls.length === 0) {
    throw new Error(`lighthouserc.json: ci.collect.url lists no page`)
  }
  const runs = collect.numberOfRuns
  if (!Number.isInteger(runs) || runs < 1 || runs % 2 === 0) {
    throw new Error(
      `lighthouserc.json: ci.collect.numberOfRuns is ${runs}; it must be odd, so one run is the median`,
    )
  }
  const settings = collect.settings ?? {}
  const budgets = Object.entries(ci?.assert?.assertions ?? {}).map(
    ([key, value]) => {
      // deno-lint-ignore no-explicit-any
      const [level, options] = value as [string, any]
      const category = key.match(/^categories:(.+)$/)?.[1]
      if (
        !category || level !== `error` ||
        typeof options?.minScore !== `number` ||
        (options.aggregationMethod ?? `median`) !== `median`
      ) {
        throw new Error(
          `lighthouserc.json: assertion ${key} is not a median category budget`,
        )
      }
      return { category, minScore: options.minScore }
    },
  )
  if (budgets.length === 0) throw new Error(`lighthouserc.json: no assertion`)
  return {
    urls,
    runs,
    chromeFlags: String(settings.chromeFlags ?? ``).split(/\s+/).filter(
      Boolean,
    ),
    disableFullPageScreenshot: settings.disableFullPageScreenshot === true,
    blockedUrlPatterns: settings.blockedUrlPatterns ?? [],
    budgets,
  }
}

/**
 * The verdict of one category after the runs done so far, out of `runs` (odd). The median of all
 * runs reaches `minScore` exactly when at least (runs + 1) / 2 runs reach it, so the verdict is
 * settled once that many runs pass, or that many fail. A missing score (`null`) fails.
 */
export function verdict(
  scores: (number | null)[],
  minScore: number,
  runs: number,
): Verdict {
  const needed = (runs + 1) / 2
  const passed = scores.filter((s) => s !== null && s >= minScore).length
  if (passed >= needed) return `pass`
  if (scores.length - passed >= needed) return `fail`
  return `open`
}

/**
 * Whether a page needs another run: some category's verdict is still open. After all `runs` runs
 * (odd) every verdict is settled, so this never asks for more. `done` holds each run's scores by
 * category id.
 */
export function needsAnotherRun(
  done: Record<string, number | null>[],
  budgets: Budget[],
  runs: number,
): boolean {
  return budgets.some((b) =>
    verdict(done.map((r) => r[b.category] ?? null), b.minScore, runs) === `open`
  )
}

/**
 * The pages to measure: the config's pages moved to `base` (run.sh's nginx on a free port, while
 * lighthouserc.json names a fixed one), all of them, or only `paths` in the order given. A path
 * the config does not list throws, naming the paths it does.
 */
export function selectUrls(
  configUrls: string[],
  base: string,
  paths: string[],
): string[] {
  const known = configUrls.map((u) => {
    const { pathname, search } = new URL(u)
    return pathname + search
  })
  for (const path of paths) {
    if (!known.includes(path)) {
      throw new Error(
        `${path} is not a page of lighthouserc.json; its pages: ${
          known.join(` `)
        }`,
      )
    }
  }
  return (paths.length > 0 ? [...new Set(paths)] : known).map((path) =>
    new URL(path, base).href
  )
}

/** One page's measurement: each run's scores by category id. */
export interface PageRuns {
  url: string
  runs: Record<string, number | null>[]
  /** Lighthouse's `environment.benchmarkIndex` of each run: how fast the CPU was then. */
  benchmarks?: (number | undefined)[]
}

/** The budgets a page's runs miss, by median verdict. */
export function missedBudgets(
  page: PageRuns,
  budgets: Budget[],
  runs: number,
): Budget[] {
  return budgets.filter((b) =>
    verdict(page.runs.map((r) => r[b.category] ?? null), b.minScore, runs) !==
      `pass`
  )
}

/**
 * The pages of the first pass to measure once more: those below some budget. Under a loaded CI
 * host a page the diff never touched can drop just under the line, so a page gets one fresh
 * measurement before it fails the step.
 */
export function pagesToRetry(
  first: PageRuns[],
  budgets: Budget[],
  runs: number,
): string[] {
  return first.filter((p) => missedBudgets(p, budgets, runs).length > 0)
    .map((p) => p.url)
}

/**
 * The pages that fail the step: below budget in the first pass and again in their retry. A page
 * whose retry is missing fails too, so a retry that never ran cannot pass a page.
 */
export function failedPages(
  first: PageRuns[],
  retried: PageRuns[],
  budgets: Budget[],
  runs: number,
): string[] {
  return pagesToRetry(first, budgets, runs).filter((url) => {
    const again = retried.find((p) => p.url === url)
    return !again || missedBudgets(again, budgets, runs).length > 0
  })
}

/**
 * A run with a `benchmarkIndex` from here up had a quiet CPU, so its score counts. The idle CI
 * host reads about 2600 to 3000; the low scores a busy host gave came with 130 to 1900.
 */
export const QUIET_BENCHMARK_INDEX = 2000

/**
 * The failed pages that host load alone may have failed: in both passes only `performance` is
 * missed, every run has a performance score, and the failing runs on a quiet CPU (a missing index
 * counts as quiet) are too few to decide a median. Every other failed page is a real failure.
 */
export function doubtfulPages(
  first: PageRuns[],
  retried: PageRuns[],
  budgets: Budget[],
  runs: number,
): string[] {
  const needed = (runs + 1) / 2
  const minScore = budgets.find((b) => b.category === `performance`)?.minScore
  return failedPages(first, retried, budgets, runs).filter((url) => {
    const passes = [first, retried].map((pass) =>
      pass.find((p) => p.url === url)
    )
    let quietFailures = 0
    for (const page of passes) {
      if (!page || minScore === undefined) return false
      const missed = missedBudgets(page, budgets, runs)
      if (missed.some((b) => b.category !== `performance`)) return false
      for (const [i, run] of page.runs.entries()) {
        const score = run.performance ?? null
        if (score === null) return false
        const busy = (page.benchmarks?.[i] ?? NaN) < QUIET_BENCHMARK_INDEX
        if (score < minScore && !busy) quietFailures++
      }
    }
    return quietFailures < needed
  })
}

/** The median of the scores done, a missing score counted as 0. */
export function median(scores: (number | null)[]): number {
  const sorted = scores.map((s) => s ?? 0).toSorted((a, b) => a - b)
  const mid = sorted.length / 2
  return Number.isInteger(mid)
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[Math.floor(mid)]
}

/** Runs per build when a page whose bytes differ from the base's is measured on both in turn. */
export const TURNS = 5

/**
 * How far this build's median may trail the base's then. From the scores in issue 1074, five runs
 * each fail an equal page about 3% of the time and catch an 8-point slowdown about 99% of it.
 */
export const TURN_MARGIN = 0.03

/**
 * Whether this build's median performance is at most `TURN_MARGIN` below the base's, compared in
 * whole points (0.95 - 0.92 in floats is over 0.03). A run without a score fails.
 */
export function keepsUpWithBase(
  here: (number | null)[],
  base: (number | null)[],
): boolean {
  if ([...here, ...base].includes(null)) return false
  const points = (score: number) => Math.round(score * 100)
  return points(median(here)) >= points(median(base)) - points(TURN_MARGIN)
}

/** The Lighthouse profile of `LIGHTHOUSE_PROFILE`: unset means mobile; anything else is refused. */
export function readProfile(value: string | undefined): `mobile` | `desktop` {
  if (value === undefined || value === `mobile`) return `mobile`
  if (value === `desktop`) return `desktop`
  throw new Error(
    `LIGHTHOUSE_PROFILE is "${value}"; it must be mobile or desktop`,
  )
}
