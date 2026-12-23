import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { firstDifference } from "./compare.ts"

const HEAD = `http://head.test`
const BASE = `http://base.test`

/** One server's answer: a body, a status and headers, with a fresh CSP nonce. */
function answer(
  nonce: string,
  { body = `<p>hi</p>`, status = 200, cache = `max-age=300`, date = `Mon` } =
    {},
): Response {
  return new Response(`<script nonce="${nonce}"></script>${body}`, {
    status,
    headers: {
      "cache-control": cache,
      "content-security-policy": `script-src 'self' 'nonce-${nonce}'`,
      date,
    },
  })
}

/** A fetch that answers the head server with `head` and the base server with `base`. */
function servers(head: () => Response, base: () => Response): typeof fetch {
  return (input) =>
    Promise.resolve(String(input).startsWith(HEAD) ? head() : base())
}

const compare = (get: typeof fetch, paths = [`/`, `/a.js?v=1`]) =>
  firstDifference(paths, HEAD, BASE, get)

Deno.test("two servers answering alike, but for the nonce and the date, show no difference", async () => {
  const get = servers(
    () => answer(`aaaa`),
    () => answer(`bbbb`, { date: `Tue` }),
  )
  assertEquals(await compare(get), null)
})

Deno.test("a different body, status or header names the first differing path", async () => {
  for (
    const change of [{ body: `<p>ho</p>` }, { status: 404 }, {
      cache: `no-store`,
    }]
  ) {
    const get = servers(() => answer(`aaaa`, change), () => answer(`bbbb`))
    assert((await compare(get))?.startsWith(`/:`), JSON.stringify(change))
  }
})

Deno.test("a difference in bytes that are not UTF-8 is seen", async () => {
  const bytes = (b: number) => () => new Response(new Uint8Array([b]))
  const get = servers(bytes(0x81), bytes(0x8d))
  assert(await compare(get))
})

Deno.test("an empty path list counts as different", async () => {
  const get = servers(() => answer(`aaaa`), () => answer(`bbbb`))
  assert(await compare(get, []))
})

Deno.test("a request that fails counts as different", async () => {
  const get: typeof fetch = () => Promise.reject(new TypeError(`refused`))
  assertEquals(await compare(get), `/: refused`)
})

Deno.test("every path is asked of both servers, without following redirects", async () => {
  const asked: string[] = []
  const get: typeof fetch = (input, init) => {
    asked.push(`${input} ${init?.redirect}`)
    return Promise.resolve(answer(`aaaa`))
  }
  await compare(get)
  // Per path: one request each to compare, then five timed pairs whose first
  // server alternates.
  const order = [`hb`, `hb`, `bh`, `hb`, `bh`, `hb`].join(``)
  assertEquals(
    asked,
    [`/`, `/a.js?v=1`].flatMap((path) =>
      [...order].map((s) => `${s === `h` ? HEAD : BASE}${path} manual`)
    ),
  )
})

Deno.test("a file's time, and the etag made from it, are not a difference, a missing one is", async () => {
  const file = (etag?: string) => () =>
    new Response(`x`, {
      headers: {
        ...(etag && { etag }),
        "last-modified": `Wed, ${etag}`,
      },
    })
  assertEquals(await compare(servers(file(`a`), file(`b`))), null)
  assert(await compare(servers(file(`a`), file())))
})

/**
 * Compares one path of two servers on a clock only they move: each answer's
 * body arrives after the given milliseconds. The first answer of each, the one
 * compared, takes 5 s, as a cold server's does.
 */
function timed(head: number[], base: number[]) {
  let clock = 0
  const times: Record<string, number[]> = {
    [HEAD]: [5000, ...head],
    [BASE]: [5000, ...base],
  }
  const get: typeof fetch = (input) => {
    const ms = times[new URL(String(input)).origin].shift()!
    const body = new ReadableStream({
      pull(controller) {
        clock += ms
        controller.close()
      },
    }, { highWaterMark: 0 })
    return Promise.resolve(new Response(body))
  }
  return firstDifference([`/`], HEAD, BASE, get, () => clock)
}

const five = (ms: number) => Array<number>(5).fill(ms)

Deno.test("a server slower than the base is a difference naming both medians", async () => {
  assertEquals(
    await timed(five(1508), five(8)),
    `/: median response 1508 ms, 8 ms on the base`,
  )
})

Deno.test("two equally slow servers show no difference", async () => {
  assertEquals(await timed(five(1500), five(1500)), null)
})

Deno.test("one slow answer out of five is not a difference", async () => {
  assertEquals(await timed([10, 10, 3000, 10, 10], five(10)), null)
})

Deno.test("a median exactly 100 ms above the base's passes, 101 ms does not", async () => {
  assertEquals(await timed(five(110), five(10)), null)
  assert(await timed(five(111), five(10)))
})

Deno.test("a base slower than this build is not a difference", async () => {
  assertEquals(await timed(five(10), five(500)), null)
})
