// Whether the base's build serves what this one does, and as fast, for run.sh when a busy host may
// have failed Lighthouse's performance budget: `deno run ... compare.ts <doubtful.json>
// <this site's URL> <base site's URL> <base sha> <changed.json>`. doubtful.json is runner.ts's list
// of those pages and the paths their runs loaded. For every path it asks both servers, one after
// another: once to compare status, headers and body bytes, then, both warm, to time full answers
// when the status is the same. Exits 1 when a path is slower here, a request fails or a page has no
// path; else 3 when some page's paths differ, writing those pages to
// changed.json for turns.ts; else 0. run.sh runs it with --no-config, so it imports only local
// files that need no config.
import { median } from "./verdict.ts"

/**
 * Headers whose value says when an answer or its file was made: two builds of the same source
 * differ in them, and Deno's file server makes the `etag` from the file's time. Only their
 * presence is compared; the content is compared byte for byte anyway.
 */
const TIMED = [`date`, `etag`, `last-modified`]

/** This build's median full response may trail the base's by this much, and no more. */
const SLOWER_MS = 100

/** Timed answers per server and path, after the compared one has warmed it. */
const TIMINGS = 5

const request = (url: string, get: typeof fetch) =>
  get(url, { redirect: `manual`, signal: AbortSignal.timeout(30_000) })

/**
 * One answer as comparable text, the body byte for byte (`latin1` maps every byte to its own
 * character), with the response's own CSP nonce, new on every request, replaced.
 */
async function read(
  url: string,
  get: typeof fetch,
): Promise<{ status: string; headers: string; body: string }> {
  const response = await request(url, get)
  const csp = response.headers.get(`content-security-policy`) ?? ``
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1]
  const plain = (text: string) =>
    nonce ? text.replaceAll(nonce, `<nonce>`) : text
  const headers = [...response.headers].map(([name, value]) => [
    name,
    TIMED.includes(name) ? `` : value,
  ])
  const bytes = await response.arrayBuffer()
  return {
    status: String(response.status),
    headers: plain(JSON.stringify(headers)),
    body: plain(new TextDecoder(`latin1`).decode(bytes)),
  }
}

/**
 * Null unless this build's median time from request to last body byte is over `SLOWER_MS` above
 * the base's. The requests go one at a time and take turns at going first, so what else loads the
 * host falls on both alike.
 */
async function slower(
  head: string,
  base: string,
  get: typeof fetch,
  now: () => number,
): Promise<string | null> {
  const ours: number[] = []
  const theirs: number[] = []
  const sides = [[head, ours], [base, theirs]] as const
  for (let i = 0; i < TIMINGS; i++) {
    for (const [url, times] of i % 2 ? sides.toReversed() : sides) {
      const start = now()
      await (await request(url, get)).arrayBuffer()
      times.push(now() - start)
    }
  }
  const [here, there] = [median(ours), median(theirs)]
  if (here - there <= SLOWER_MS) return null
  return `median response ${Math.round(here)} ms, ${
    Math.round(there)
  } ms on the base`
}

/** A path that does not match the base. `red` fails the check; else only its answer differs. */
export interface Difference {
  red: boolean
  text: string
}

/**
 * Null when both servers answer every path alike and this one no slower. Else the first path that
 * is red (slower with the same status, a failed request, or no path to ask), and with none, the
 * first whose answer differs.
 */
export async function firstDifference(
  paths: string[],
  head: string,
  base: string,
  get: typeof fetch = fetch,
  now: () => number = () => performance.now(),
): Promise<Difference | null> {
  if (paths.length === 0) return { red: true, text: `no path to compare` }
  let differs: Difference | null = null
  for (const path of paths) {
    try {
      const ours = await read(head + path, get)
      const theirs = await read(base + path, get)
      const part = ([`status`, `headers`, `body`] as const).find((p) =>
        ours[p] !== theirs[p]
      )
      if (part) {
        differs ??= { red: false, text: `${path}: different ${part}` }
        // A path the base answers with another status, as a new file's 404, has no time to compare.
        if (part === `status`) continue
      }
      const slow = await slower(head + path, base + path, get, now)
      if (slow) return { red: true, text: `${path}: ${slow}` }
    } catch (error) {
      return { red: true, text: `${path}: ${(error as Error).message}` }
    }
  }
  return differs
}

/** One page of runner.ts's doubtful file. */
export interface DoubtfulPage {
  page: string
  scores: number[]
  benchmarks: number[]
  paths: string[]
}

/**
 * Compares every path of every page. Exit code 1: some page is red. 3: the `changed` pages differ
 * and are to be measured. 0: all are the same. `log` is what to print.
 */
export async function comparePages(
  pages: DoubtfulPage[],
  head: string,
  base: string,
  sha: string,
  get: typeof fetch = fetch,
  now: () => number = () => performance.now(),
): Promise<{ code: 0 | 1 | 3; changed: string[]; log: string[] }> {
  const same: DoubtfulPage[] = []
  const changed: string[] = []
  const log: string[] = []
  for (const page of pages) {
    const found = await firstDifference(page.paths, head, base, get, now)
    if (!found) {
      same.push(page)
      continue
    }
    const line = `${page.page} differs from the base ${sha} at ${found.text}`
    if (found.red) return { code: 1, changed: [], log: [line] }
    changed.push(page.page)
    log.push(`${line}: measuring it on both builds in turn`)
  }
  if (same.length > 0) {
    log.push(
      `Performance budget relaxed, only for:`,
      ...same.map(({ page, scores, benchmarks, paths }) =>
        `${page}  scores [${scores.join(`, `)}]  benchmarkIndex [${
          benchmarks.join(`, `)
        }]  ${paths.length} paths the same`
      ),
      `Each of these serves the same bytes as ${sha}, no path over ${SLOWER_MS} ms ` +
        `slower at the median: nothing measured for them points at this change. Not seen: a ` +
        `smaller slowdown, or one only under parallel requests (lighthouse:live checks the budget after each deploy).`,
    )
  }
  return { code: changed.length > 0 ? 3 : 0, changed, log }
}

if (import.meta.main) {
  const [file, head, base, sha, changedFile] = Deno.args
  const pages: DoubtfulPage[] = JSON.parse(await Deno.readTextFile(file))
  if (pages.length === 0) throw new Error(`${file} names no page`)
  const { code, changed, log } = await comparePages(pages, head, base, sha)
  console.log(log.join(`\n`))
  if (code === 3) {
    await Deno.writeTextFile(changedFile, JSON.stringify(changed))
  }
  Deno.exit(code)
}
