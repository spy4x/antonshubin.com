import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { logPageError } from "./error-log.ts"

/** Runs {@link logPageError} and returns its id and what reached the log. */
function log(method: string, path: string, err: unknown = new Error("boom")) {
  const url = new URL(path, "http://localhost")
  const original = console.error
  const calls: unknown[][] = []
  console.error = (...args) => void calls.push(args)
  try {
    const id = logPageError(
      { req: new Request(url, { method }), url, state: {} },
      err,
    )
    return { id, calls }
  } finally {
    console.error = original
  }
}

Deno.test("the log line names the method, the path without its query, a v7 id and the error", () => {
  const err = new Error("boom")
  const { id, calls } = log("POST", "/subscribe/confirm?token=secret", err)
  assert(isUuid(id, 7), `not a v7 id: ${id}`)
  assertEquals(calls, [[
    "%s",
    `[error] POST /subscribe/confirm requestId=${id}`,
    err,
  ]])
})

Deno.test("a path with an encoded newline or percent code is logged as it is, and keeps the error", () => {
  for (const path of ["/%0a[error]", "/%c3%a9"]) {
    const { calls } = log("GET", path)
    // `%c` or `%s` in console's first argument would consume the error.
    assertEquals(calls[0][0], "%s", path)
    assert(String(calls[0][1]).startsWith(`[error] GET ${path} `), path)
    assertEquals(calls[0].length, 3, path)
  }
})
