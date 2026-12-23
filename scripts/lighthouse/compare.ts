// Whether the base's build serves what this one does, for run.sh when a busy host may have failed
// Lighthouse's performance budget: `deno run ... compare.ts <doubtful.json> <this site's URL>
// <base site's URL> <base sha>`. doubtful.json is runner.ts's list of those pages and the paths
// their runs loaded. Asks both servers for every path, once, one after another, and compares
// status, headers and body bytes. Exits 0 when all are the same, else 1, naming the first that
// differs. No imports: run.sh runs it with --no-config.

/**
 * Headers whose value says when an answer or its file was made: two builds of the same source
 * differ in them, and Deno's file server makes the `etag` from the file's time. Only their
 * presence is compared; the content is compared byte for byte anyway.
 */
const TIMED = [`date`, `etag`, `last-modified`]

/**
 * One answer as comparable text, the body byte for byte (`latin1` maps every byte to its own
 * character), with the response's own CSP nonce, new on every request, replaced.
 */
async function read(
  url: string,
  get: typeof fetch,
): Promise<{ status: string; headers: string; body: string }> {
  const response = await get(url, {
    redirect: `manual`,
    signal: AbortSignal.timeout(30_000),
  })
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
 * Null when both servers answer every path alike, else the first path that differs and how. No
 * path to ask and a request that fails count as different: nothing was shown to be the same.
 */
export async function firstDifference(
  paths: string[],
  head: string,
  base: string,
  get: typeof fetch = fetch,
): Promise<string | null> {
  if (paths.length === 0) return `no path to compare`
  for (const path of paths) {
    try {
      const ours = await read(head + path, get)
      const theirs = await read(base + path, get)
      for (const part of [`status`, `headers`, `body`] as const) {
        if (ours[part] !== theirs[part]) return `${path}: different ${part}`
      }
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
    `Each serves the same bytes as ${sha}, so this change cannot have slowed it.`,
  )
}
