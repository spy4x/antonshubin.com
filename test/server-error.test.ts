// A page that throws (#781). Fresh renders routes/_500.tsx outside every
// app.use middleware, so a thrown route used to answer with no CSP, no
// no-store and no X-Robots-Tag, and with no <title>. routes/_middleware.ts now
// renders the error page itself. routes/__error-probe.ts throws on demand
// when SITE_ERROR_PROBE=1, so these tests hit the built server end to end.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { HttpError } from "fresh"
import { startSite } from "./harness.ts"
import { handler } from "../routes/_middleware.ts"

const PROBE = "/__error-probe"

Deno.test("a page that throws answers 500 with the site's headers, a title and a log line", async () => {
  const site = await startSite({ env: { SITE_ERROR_PROBE: "1" } })
  try {
    const res = await site.get(PROBE)
    const body = await res.text()
    assertEquals(res.status, 500)
    assert(
      res.headers.get("Content-Security-Policy"),
      "the 500 page has no Content-Security-Policy",
    )
    assert(
      res.headers.get("Cache-Control")?.includes("no-store"),
      `Cache-Control is ${res.headers.get("Cache-Control")}, not no-store`,
    )
    assert(
      res.headers.get("X-Robots-Tag")?.includes("noindex"),
      `X-Robots-Tag is ${res.headers.get("X-Robots-Tag")}, not noindex`,
    )
    assert(
      body.includes("<title>Server error — Anton Shubin</title>"),
      "the 500 page has no title",
    )
    assert(
      /<meta name="robots" content="noindex, nofollow"\s*\/?>/.test(body),
      "the 500 page has no robots meta",
    )
    assert(body.includes("my end"), "the 500 page lost its copy")
  } finally {
    await site.stop()
  }
  assert(
    site.stderr().includes("error probe"),
    "the thrown error was not logged",
  )
})

Deno.test("the error probe without its env answers 404 like an unmatched URL", async () => {
  const site = await startSite({ env: { SITE_ERROR_PROBE: "" } })
  try {
    for (const path of [PROBE, "/no-such-page"]) {
      const res = await site.get(path)
      const body = await res.text()
      assertEquals(res.status, 404, path)
      assertEquals(res.headers.get("X-Robots-Tag"), "noindex", path)
      assert(body.includes("<title>Page not found"), path)
    }
  } finally {
    await site.stop()
  }
})

/** A stand-in for Fresh's context whose route throws `err`. */
function throwingCtx(err: unknown) {
  const rendered: ResponseInit[] = []
  const ctx = {
    req: new Request("http://localhost/x"),
    url: new URL("http://localhost/x"),
    error: null as unknown,
    next: () => Promise.reject(err),
    render: (_vnode: unknown, init: ResponseInit = {}) => {
      rendered.push(init)
      return Promise.resolve(new Response("page", init))
    },
  }
  return { ctx, rendered }
}

Deno.test("a route that throws HttpError 503 gets a 503 error page with noindex", async () => {
  const err = new HttpError(503)
  const { ctx, rendered } = throwingCtx(err)
  const original = console.error
  console.error = () => {}
  try {
    const res = await handler(ctx)
    assertEquals(res.status, 503)
    assertEquals(rendered.length, 1)
    assertEquals(res.headers.get("X-Robots-Tag"), "noindex")
    assertEquals(ctx.error, err)
  } finally {
    console.error = original
  }
})

Deno.test("a route that throws HttpError 404 passes the error on to Fresh", async () => {
  const { ctx, rendered } = throwingCtx(new HttpError(404))
  await assertRejects(() => handler(ctx), HttpError)
  assertEquals(rendered.length, 0)
})
