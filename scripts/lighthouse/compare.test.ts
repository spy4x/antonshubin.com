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
  assertEquals(asked, [
    `${HEAD}/ manual`,
    `${BASE}/ manual`,
    `${HEAD}/a.js?v=1 manual`,
    `${BASE}/a.js?v=1 manual`,
  ])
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
