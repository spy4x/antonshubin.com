// Runs the Lighthouse budget of lighthouserc.json:
// `deno run ... runner.ts <config> <report dir> <base URL> <Chrome profile dir> [path...]`, called
// by run.sh with `--no-config --no-lock`, so Lighthouse and chrome-launcher stay out of deno.json
// and deno.lock. Measures the config's pages, or only the paths given, at the base URL. One
// Chrome for every run; Lighthouse mobile with its default config (desktop with its own desktop
// config when LIGHTHOUSE_PROFILE=desktop, else exit 2) and the config's settings; a
// page stops after two runs when they settle every category's median (verdict.ts). A page below
// budget is measured once more, fresh, after the full pass, and fails only if it fails again.
// Writes each run's JSON and HTML report to the report dir, and prints each run's CPU
// benchmarkIndex. Exits 1 when a page fails. Only when LIGHTHOUSE_DOUBTFUL_FILE names a file
// (run.sh does) and every failed page may have failed from host load alone (verdict.ts) does it
// write those pages there, with the paths their runs requested, and exit 3: run.sh then decides.
import {
  type Budget,
  doubtfulPages,
  failedPages,
  median,
  missedBudgets,
  needsAnotherRun,
  type PageRuns,
  pagesToRetry,
  readPlan,
  readProfile,
  selectUrls,
} from "./verdict.ts"

// Imported through variables, so the project's `deno check` checks this file but never resolves
// these packages: under deno.json they would need node_modules entries and deno.lock lines.
const LIGHTHOUSE = `npm:lighthouse@12.6.1`
const DESKTOP_CONFIG = `npm:lighthouse@12.6.1/core/config/desktop-config.js`
const CHROME_LAUNCHER = `npm:chrome-launcher@1.2.0`
const { default: lighthouse } = await import(LIGHTHOUSE)
const { launch } = await import(CHROME_LAUNCHER)

let profile: `mobile` | `desktop`
try {
  profile = readProfile(Deno.env.get(`LIGHTHOUSE_PROFILE`))
} catch (error) {
  console.error((error as Error).message)
  Deno.exit(2)
}
const lighthouseConfig = profile === `desktop`
  ? (await import(DESKTOP_CONFIG)).default
  : undefined

const [configPath, reportDir, base, userDataDir, ...paths] = Deno.args
if (!configPath || !reportDir || !base || !userDataDir) {
  throw new Error(
    `usage: runner.ts <lighthouserc.json> <report dir> <base URL> <Chrome profile dir> [path...]`,
  )
}
const chromePath = Deno.env.get(`CHROME_PATH`)
if (!chromePath) throw new Error(`CHROME_PATH is not set`)

const plan = readPlan(JSON.parse(await Deno.readTextFile(configPath)))
let urls: string[]
try {
  urls = selectUrls(plan.urls, base, paths)
} catch (error) {
  console.error((error as Error).message)
  Deno.exit(2)
}
await Deno.remove(reportDir, { recursive: true }).catch(() => {})
await Deno.mkdir(reportDir, { recursive: true })
await Deno.mkdir(userDataDir, { recursive: true })

const started = Date.now()
// chrome-launcher starts Chrome in its own process group, so a signal to this process does not
// reach it: stop Chrome before exiting on one (run.sh sends TERM on its own exit).
const chrome = await launch({
  chromePath,
  chromeFlags: plan.chromeFlags,
  userDataDir,
})
for (const [signal, code] of [[`SIGTERM`, 143], [`SIGINT`, 130]] as const) {
  Deno.addSignalListener(signal, async () => {
    await chrome.kill()
    Deno.exit(code)
  })
}

/** Every path of the site each page's runs requested, the document included. */
const requested = new Map<string, Set<string>>()

/** Measures one page until its medians settle; `label` names its report files. */
async function measure(url: string, label: string): Promise<PageRuns> {
  const runs: Record<string, number | null>[] = []
  const benchmarks: (number | undefined)[] = []
  const paths = requested.get(url) ?? new Set<string>()
  requested.set(url, paths)
  const slug = new URL(url).pathname.replaceAll(`/`, `_`)
  do {
    const result = await lighthouse(url, {
      port: chrome.port,
      output: [`json`, `html`],
      logLevel: `error`,
      disableFullPageScreenshot: plan.disableFullPageScreenshot,
      blockedUrlPatterns: plan.blockedUrlPatterns,
    }, lighthouseConfig)
    if (!result) throw new Error(`Lighthouse returned no result for ${url}`)
    const { lhr, report } = result
    if (lhr.runtimeError) console.error(`${url}: ${lhr.runtimeError.message}`)
    const name = `${reportDir}/${slug}-${label}${runs.length + 1}.report`
    const [json, html] = report as string[]
    await Deno.writeTextFile(`${name}.json`, json)
    await Deno.writeTextFile(`${name}.html`, html)
    const score = (id: string) => lhr.categories[id]?.score ?? null
    runs.push(
      Object.fromEntries(
        plan.budgets.map((b) => [b.category, score(b.category)]),
      ),
    )
    benchmarks.push(lhr.environment?.benchmarkIndex)
    for (const item of lhr.audits[`network-requests`]?.details?.items ?? []) {
      const { origin, pathname, search } = new URL(item.url)
      if (origin === new URL(base).origin) paths.add(pathname + search)
    }
  } while (needsAnotherRun(runs, plan.budgets, plan.runs))
  const page = { url, runs, benchmarks }
  const missed = missedBudgets(page, plan.budgets, plan.runs)
  const parts = plan.budgets.map((b) =>
    `${b.category} ${median(runs.map((r) => r[b.category]))} ${
      missed.includes(b) ? `FAIL` : `pass`
    }`
  )
  console.log(
    `${url}  ${parts.join(`  `)}  (${runs.length} runs, benchmarkIndex ${
      benchmarks.join(` `)
    })`,
  )
  return page
}

/** One line per missed budget: the median, every run's score, the budget and CPU indexes. */
function describe(page: PageRuns, missed: Budget[]): string[] {
  return missed.map((b) => {
    const scores = page.runs.map((r) => r[b.category])
    return `${page.url} ${b.category} ${median(scores)} [${
      scores.join(`, `)
    }], budget ${b.minScore}, benchmarkIndex [${page.benchmarks?.join(`, `)}]`
  })
}

const first: PageRuns[] = []
const retried: PageRuns[] = []
try {
  for (const url of urls) first.push(await measure(url, `run`))
  const again = pagesToRetry(first, plan.budgets, plan.runs)
  if (again.length > 0) {
    console.log(`Below the budget, measuring once more: ${again.join(` `)}`)
  }
  for (const url of again) retried.push(await measure(url, `retry`))
} finally {
  await chrome.kill()
}

const seconds = Math.round((Date.now() - started) / 1000)
console.log(
  `Lighthouse: ${urls.length} pages, ${retried.length} retried, in ${seconds} s`,
)
const failed = failedPages(first, retried, plan.budgets, plan.runs)
if (failed.length > 0) {
  const lines = failed.flatMap((url) =>
    [first, retried].flatMap((pass, i) => {
      const page = pass.find((p) => p.url === url)
      if (!page) return [`retry: ${url} not measured`]
      const missed = missedBudgets(page, plan.budgets, plan.runs)
      return describe(page, missed).map((l) =>
        `${i === 0 ? `first` : `retry`}: ${l}`
      )
    })
  )
  console.error(`Below the Lighthouse budget twice:\n${lines.join(`\n`)}`)
  const doubtfulFile = Deno.env.get(`LIGHTHOUSE_DOUBTFUL_FILE`)
  const doubtful = doubtfulPages(first, retried, plan.budgets, plan.runs)
  if (!doubtfulFile || doubtful.length < failed.length) Deno.exit(1)
  const pages = doubtful.map((url) => {
    const passes = [...first, ...retried].filter((p) => p.url === url)
    return {
      page: new URL(url).pathname,
      scores: passes.flatMap((p) => p.runs.map((r) => r.performance)),
      benchmarks: passes.flatMap((p) => p.benchmarks),
      paths: [...requested.get(url) ?? []],
    }
  })
  await Deno.writeTextFile(doubtfulFile, JSON.stringify(pages))
  Deno.exit(3)
}
