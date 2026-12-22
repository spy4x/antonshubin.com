import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { isUuid } from "@spy4x/platform/universal/uuid"
import type { State } from "./utils.ts"
import { traceRequests } from "./request-trace.ts"

const CLOUDFLARE_EDGE = "173.245.48.1"

/**
 * Runs the middleware on one POST from socket address 10.0.0.2, with `route`
 * as the rest of the chain. `lines` and `state` hold what it logged and what
 * the route saw, also when it threw.
 */
function run(
  path: string,
  headers: Record<string, string> = {},
  route = () => Promise.resolve(new Response(null, { status: 200 })),
  trustedProxies?: string[],
) {
  const lines: string[] = []
  const state: State = {}
  const url = new URL(path, "http://127.0.0.1:8000")
  // deno-lint-ignore no-explicit-any
  const ctx: any = {
    req: new Request(url, { method: "POST", headers }),
    url,
    info: { remoteAddr: { transport: "tcp", hostname: "10.0.0.2", port: 1 } },
    state,
    next: route,
  }
  const done = traceRequests((line) => lines.push(line), trustedProxies)(ctx)
  return { done, lines, state }
}

Deno.test("logs one line per mail route with a server-made v7 id, the visitor's exact address behind Cloudflare and the status", async () => {
  for (const path of ["/api/subscribe", "/api/lead", "/subscribe/confirm"]) {
    const { done, lines, state } = run(path, {
      "x-real-ip": CLOUDFLARE_EDGE,
      "cf-connecting-ip": "2001:db8:1:2::5",
      "x-request-id": "chosen-by-the-client",
    })
    await done
    const id = state.trace?.requestId
    assert(isUuid(id, 7), `${path}: the route got no v7 request id: ${id}`)
    assertEquals(state.trace?.ip, "2001:db8:1:2::5")
    assertEquals(lines, [
      `[request] POST ${path} requestId=${id} ip=2001:db8:1:2::5 outcome=200`,
    ])
  }
})

Deno.test("gives every request its own id", async () => {
  const first = run("/api/lead")
  const second = run("/api/lead")
  await Promise.all([first.done, second.done])
  assert(first.state.trace?.requestId !== second.state.trace?.requestId)
})

Deno.test("never takes the address from CF-Connecting-IP or X-Forwarded-For when the connection did not come from Cloudflare", async () => {
  const { done, state } = run("/api/subscribe", {
    "x-real-ip": "198.51.100.7",
    "cf-connecting-ip": "192.0.2.99",
    "x-forwarded-for": "192.0.2.98",
  })
  await done
  assertEquals(state.trace?.ip, "198.51.100.7")
})

Deno.test("logs the socket peer, not a forged X-Real-IP, when the peer is not a trusted proxy", async () => {
  const forged = { "x-real-ip": "192.0.2.1" }
  const ok = () => Promise.resolve(new Response(null, { status: 200 }))
  const other = run("/api/lead", forged, ok, ["10.0.0.99/32"])
  const trusted = run("/api/lead", forged, ok, ["10.0.0.2/32"])
  await Promise.all([other.done, trusted.done])
  assertEquals(other.state.trace?.ip, "10.0.0.2")
  assert(other.lines[0].includes(" ip=10.0.0.2 "), other.lines[0])
  assertEquals(trusted.state.trace?.ip, "192.0.2.1")
})

Deno.test("logs outcome=error when the route throws, and lets the error through", async () => {
  const { done, lines } = run(
    "/api/lead",
    {},
    () => Promise.reject(new Error("boom")),
  )
  await assertRejects(async () => await done, Error, "boom")
  assertEquals(lines.length, 1)
  assert(lines[0].endsWith(" ip=10.0.0.2 outcome=error"), lines[0])
})

Deno.test("neither traces nor logs any other path", async () => {
  for (const path of ["/api/unsubscribe", "/unsubscribe", "/blog"]) {
    const { done, lines, state } = run(path)
    await done
    assertEquals([lines, state.trace], [[], undefined], path)
  }
})
