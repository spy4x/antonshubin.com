// Whether the base's build serves what this one does, and as fast, for run.sh when a busy host may have failed
// Lighthouse's performance budget: `deno run ... compare.ts <doubtful.json> <this site's URL>
// <base site's URL> <base sha>`. doubtful.json is runner.ts's list of those pages and the paths
// their runs loaded. For every path it asks both servers, one after another: once to compare
// status, headers and body bytes, then, both warm, to time full answers. Exits 0 when all are the
// same and none is slower here, else 1, naming the first that differs. run.sh runs it with
// --no-config, so it imports only local files that need no config.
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

/**
 * Null when both servers answer every path alike and this one no slower, else the first path that differs and how. No
 * path to ask and a request that fails count as different: nothing was shown to be the same.
 */
export async function firstDifference(
  paths: string[],
  head: string,
  base: string,
  get: typeof fetch = fetch,
  now: () => number = () => performance.now(),
): Promise<string | null> {
  if (paths.length === 0) return `no path to compare`
  for (const path of paths) {
    try {
      const ours = await read(head + path, get)
      const theirs = await read(base + path, get)
      for (const part of [`status`, `headers`, `body`] as const) {
        if (ours[part] !== theirs[part]) return `${path}: different ${part}`
      }
      const slow = await slower(head + path, base + path, get, now)
      if (slow) return `${path}: ${slow}`
    } catch (error) {
      return `${path}: ${(error as Error).message}`
    }
  }
  return null
}

if (import.meta.main) {
  const [file, head, base, sha] = Deno.args
  const pages: {
    page: string
    scores: number[]
    benchmarks: number[]
    paths: string[]
  }[] = JSON.parse(await Deno.readTextFile(file))
  if (pages.length === 0) throw new Error(`${file} names no page`)
  for (const { page, paths } of pages) {
    const difference = await firstDifference(paths, head, base)
    if (difference) {
      console.log(`${page} differs from the base ${sha} at ${difference}`)
      Deno.exit(1)
    }
  }
  console.log(`Performance budget relaxed, only for:`)
  for (const { page, scores, benchmarks, paths } of pages) {
    console.log(
      `${page}  scores [${scores.join(`, `)}]  benchmarkIndex [${
        benchmarks.join(`, `)
      }]  ${paths.length} paths the same`,
    )
  }
  console.log(
    `Each serves the same bytes as ${sha}, no path over ${SLOWER_MS} ms ` +
      `slower at the median: nothing measured here points at this change. Not seen: a smaller ` +
      `slowdown, or one only under parallel requests (the nightly run covers both).`,
  )
}
