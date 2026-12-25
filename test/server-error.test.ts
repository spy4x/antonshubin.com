// A page that throws (#781). Fresh renders routes/_500.tsx outside every
// app.use middleware, so a thrown route used to answer with no CSP, no
// no-store and no X-Robots-Tag, and with no <title>. routes/_middleware.ts now
// renders the error page itself. routes/__error-probe.ts throws on demand
// when SITE_ERROR_PROBE=1, so these tests hit the built server end to end.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { App, HttpError } from "fresh"
import type { VNode } from "preact"
import { isUuid, uuidV7 } from "@spy4x/platform/universal/uuid"
import { startSite } from "./harness.ts"
import type { State } from "../lib/utils.ts"
import ServerErrorRoute from "../routes/_500.tsx"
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

Deno.test("the error page shows the id its log line names, and neither holds the query", async () => {
  const site = await startSite({ env: { SITE_ERROR_PROBE: "1" } })
  let body = ""
  try {
    body = await (await site.get(`${PROBE}?token=secret`)).text()
  } finally {
    await site.stop()
  }
  const line = site.stderr().split("\n").find((l) => l.startsWith("[error] "))
  assert(line, `no [error] line in:\n${site.stderr()}`)
  const id = line.match(/^\[error\] GET \/__error-probe requestId=(\S+)/)?.[1]
  assert(isUuid(id, 7), line)
  assert(body.includes(`>${id}</code>`), `the page does not show ${id}`)
  assert(!body.includes("secret"), "the page holds the query")
  assert(!site.stderr().includes("token=secret"), "the log holds the query")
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
function throwingCtx(err: unknown, state: State = {}) {
  const rendered: ResponseInit[] = []
  const shown: (string | undefined)[] = []
  const ctx = {
    req: new Request("http://localhost/x", {
      headers: { "x-request-id": "chosen-by-the-client" },
    }),
    url: new URL("http://localhost/x"),
    state,
    error: null as unknown,
    next: () => Promise.reject(err),
    render: (vnode: VNode, init: ResponseInit = {}) => {
      rendered.push(init)
      shown.push((vnode.props as { requestId?: string }).requestId)
      return Promise.resolve(new Response("page", init))
    },
  }
  return { ctx, rendered, shown }
}

/** Runs `run` with console.error captured, one string per call. */
async function logged<T>(run: () => Promise<T>) {
  const original = console.error
  const lines: string[] = []
  console.error = (...args) => void lines.push(args.join(" "))
  try {
    return { result: await run(), lines }
  } finally {
    console.error = original
  }
}

Deno.test("a route that throws HttpError 503 gets a 503 error page with noindex", async () => {
  const err = new HttpError(503)
  const { ctx, rendered, shown } = throwingCtx(err)
  const { result: res, lines } = await logged(() => handler(ctx))
  assertEquals(res.status, 503)
  assertEquals(rendered.length, 1)
  assertEquals(res.headers.get("X-Robots-Tag"), "noindex")
  assertEquals(ctx.error, err)
  assert(isUuid(shown[0], 7), `the page got no v7 id: ${shown[0]}`)
  assert(lines[0].includes(`GET /x requestId=${shown[0]}`), lines[0])
})

Deno.test("a route that throws HttpError 404 passes the error on to Fresh", async () => {
  const { ctx, rendered } = throwingCtx(new HttpError(404))
  const { lines } = await logged(() =>
    assertRejects(() => handler(ctx), HttpError)
  )
  assertEquals(rendered.length, 0)
  assertEquals(lines, [])
})

Deno.test("a failed mail route's error line and page carry its [request] line's id", async () => {
  const requestId = uuidV7()
  const { ctx, shown } = throwingCtx(new Error("boom"), {
    trace: { requestId, ip: "192.0.2.1" },
  })
  const { lines } = await logged(() => handler(ctx))
  assertEquals(shown, [requestId])
  assert(lines[0].includes(`requestId=${requestId}`), lines[0])
})

Deno.test("each failed request gets its own id, never the client's X-Request-Id", async () => {
  const first = throwingCtx(new Error("boom"))
  const second = throwingCtx(new Error("boom"))
  await logged(async () => {
    await handler(first.ctx)
    await handler(second.ctx)
  })
  assert(isUuid(first.shown[0], 7), `not a v7 id: ${first.shown[0]}`)
  assert(first.shown[0] !== second.shown[0], "two requests share an id")
})

/**
 * The real routes/_500.tsx, in an app whose middleware throws `err` before any
 * route: the built server has no such path to hit.
 */
async function failBeforeTheSite(err: unknown) {
  const app = new App<State>()
  app.use(() => {
    throw err
  })
  // fsRoutes() registers the page the same way; define.page's type is wider.
  app.onError("*", { component: ServerErrorRoute as never })
  app.get("/x", () => new Response("never"))
  const { result: res, lines } = await logged(async () =>
    await app.handler()(new Request("http://localhost/x?token=secret"))
  )
  return { status: res.status, body: await res.text(), lines }
}

Deno.test("an error thrown before the site's middleware is logged, and its page shows the id", async () => {
  const { status, body, lines } = await failBeforeTheSite(new Error("early"))
  assertEquals(status, 500)
  assertEquals(lines.length, 1, lines.join("\n"))
  const id = lines[0].match(/\[error\] GET \/x requestId=(\S+)/)?.[1]
  assert(isUuid(id, 7), lines[0])
  assert(lines[0].includes("early"), lines[0])
  assert(!lines[0].includes("secret"), "the log line holds the query")
  assert(body.includes(`>${id}</code>`), "the page does not show the id")
})

Deno.test("a 405 is not logged and its page shows no id", async () => {
  const { status, body, lines } = await failBeforeTheSite(new HttpError(405))
  assertEquals(status, 405)
  assertEquals(lines, [])
  assert(body.includes("Please try again in a minute."), "no retry sentence")
  assert(!body.includes("include this code"), "the page offers a code")
})
