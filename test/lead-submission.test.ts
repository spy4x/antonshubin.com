import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { leadOutbox } from "../lib/site-outbox.ts"
import { handler } from "../routes/api/lead.ts"

const SUBMISSION = "0193cad0-0b00-4132-9480-6c28c72c779e"
const LEAD = { name: "Jane Doe", email: "jane@example.com", techStack: "Deno" }
const BODY = JSON.stringify({ ...LEAD, _website: "" })

/** Exercise the POST handler with a separate client budget and no real mail. */
function client(ip: string) {
  const trace = { requestId: "0193cad0-0b00-7132-9480-6c28c72c779f", ip }
  const calls: Parameters<typeof leadOutbox.deliver>[] = []
  const original = leadOutbox.deliver
  leadOutbox.deliver = (...args) => {
    calls.push(args)
    return Promise.resolve({
      status: 200,
      body: { ok: true },
      done: Promise.resolve(),
    })
  }
  return {
    calls,
    trace,
    post(keys: string[] = [], body = BODY) {
      const headers = new Headers()
      for (const key of keys) headers.append("Idempotency-Key", key)
      const req = new Request("https://example.com/api/lead", {
        method: "POST",
        headers,
        body,
      })
      const info = { remoteAddr: { transport: "tcp", hostname: ip, port: 1 } }
      return (handler.POST as (ctx: unknown) => Promise<Response>)({
        req,
        info,
        state: { trace: { ...trace } },
      })
    },
    [Symbol.dispose]() {
      leadOutbox.deliver = original
    },
  }
}

Deno.test("overlapping and later retries pass the same UUID separately from brief and trace (#1192)", async () => {
  using c = client("192.0.2.1")
  const responses = await Promise.all([
    c.post([SUBMISSION.toUpperCase()]),
    c.post([SUBMISSION]),
  ])
  responses.push(await c.post([SUBMISSION]))
  for (const response of responses) {
    assertEquals(response.status, 200)
    assertEquals(await response.json(), { ok: true })
  }
  for (const call of c.calls) assertEquals(call, [LEAD, c.trace, SUBMISSION])
  assertEquals(c.calls.length, 3)
})

Deno.test("two unkeyed briefs reach delivery independently", async () => {
  using c = client("192.0.2.2")
  assertEquals((await c.post()).status, 200)
  assertEquals((await c.post()).status, 200)
  assertEquals(c.calls.map(([, , key]) => key), [undefined, undefined])
})

Deno.test("body and brief errors take precedence over a bad key", async () => {
  using c = client("192.0.2.3")
  const errors = [
    ["{", "Invalid JSON body"],
    ["{}", "Invalid request"],
  ]
  for (const [body, error] of errors) {
    const response = await c.post(["bad"], body)
    assertEquals(response.status, 400)
    assertEquals(await response.json(), { error })
  }
  assertEquals(c.calls, [])
})

Deno.test("empty, malformed, repeated and oversized keys return a generic 400 without delivery", async () => {
  using c = client("192.0.2.4")
  for (
    const keys of [[""], ["x".repeat(36)], [SUBMISSION, SUBMISSION], [
      "a".repeat(8192),
    ]]
  ) {
    const response = await c.post(keys)
    assertEquals(response.status, 400)
    assertEquals(await response.json(), { error: "Invalid submission ID" })
  }
  assertEquals(c.calls, [])
})

Deno.test("only valid submissions count toward the three tries, including retries", async () => {
  using c = client("192.0.2.5")
  await c.post(["bad"])
  for (let i = 0; i < 3; i++) {
    assertEquals((await c.post([SUBMISSION])).status, 200)
  }
  assertEquals((await c.post([SUBMISSION])).status, 429)
  assertEquals(c.calls.length, 3)
})
