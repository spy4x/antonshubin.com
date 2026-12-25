import { assertEquals, assertStringIncludes } from "jsr:@std/assert@^1.0.0"
import {
  fetchGithubStarsSection,
  fetchYoutubeSection,
  sendNtfy,
} from "./weekly-numbers.ts"

/**
 * Runs `fn` against a server that never answers: fetch settles only when the
 * request's signal aborts, and `AbortSignal.timeout` aborts after 10 ms,
 * recording what was asked for. A request with no signal gets `unbounded`.
 */
async function againstSilentServer<T>(
  unbounded: unknown,
  fn: () => Promise<T>,
): Promise<{ result: T; asked: number[] }> {
  const fetchBefore = globalThis.fetch
  const timeoutBefore = AbortSignal.timeout
  const asked: number[] = []
  AbortSignal.timeout = (ms) => {
    asked.push(ms)
    return timeoutBefore.call(AbortSignal, 10)
  }
  globalThis.fetch = ((_url: string, init?: RequestInit) => {
    const signal = init?.signal
    if (!signal) return Promise.resolve(Response.json(unbounded))
    return new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason))
    )
  }) as typeof fetch
  try {
    return { result: await fn(), asked }
  } finally {
    globalThis.fetch = fetchBefore
    AbortSignal.timeout = timeoutBefore
  }
}

const NTFY = new Map([
  ["NTFY_URL", "https://ntfy.example.com"],
  ["NTFY_TOPIC", "topic"],
])

Deno.test("a GitHub request that never answers ends after 10 seconds", async () => {
  const { result, asked } = await againstSilentServer(
    { stargazers_count: 1 },
    () => fetchGithubStarsSection(new Map([["GITHUB_REPOS", "a/b"]])),
  )
  assertStringIncludes(result.rows[0][1], "error: ")
  assertEquals(asked, [10_000])
})

Deno.test("a YouTube request that never answers ends after 10 seconds", async () => {
  const { result, asked } = await againstSilentServer(
    { items: [{ statistics: {} }] },
    () =>
      fetchYoutubeSection(
        new Map([["YOUTUBE_API_KEY", "key"], ["YOUTUBE_CHANNEL_ID", "id"]]),
      ),
  )
  assertStringIncludes(result.warning ?? "", "YouTube fetch failed")
  assertEquals(asked, [10_000])
})

Deno.test("an NTFY push that never answers ends after 10 seconds and failed", async () => {
  const { result, asked } = await againstSilentServer(
    {},
    () => sendNtfy("message", NTFY),
  )
  assertEquals(result, false)
  assertEquals(asked, [10_000])
})

/** `sendNtfy` against a fetch that answers with `status`. */
async function pushAnswered(status: number): Promise<unknown> {
  const before = globalThis.fetch
  globalThis.fetch = () => Promise.resolve(new Response("{}", { status }))
  try {
    return await sendNtfy("message", NTFY)
  } finally {
    globalThis.fetch = before
  }
}

Deno.test("sendNtfy returns true for a push the server took", async () => {
  assertEquals(await pushAnswered(200), true)
})

Deno.test("sendNtfy returns false for a push the server refused", async () => {
  assertEquals(await pushAnswered(500), false)
})

Deno.test("sendNtfy returns true where NTFY is not configured", async () => {
  assertEquals(await sendNtfy("message", new Map()), true)
})

/** Runs the report itself, with only NTFY configured, against a local server. */
async function runReport(status: number): Promise<number> {
  const server = Deno.serve(
    { hostname: "127.0.0.1", port: 0, onListen: () => {} },
    () => new Response("{}", { status }),
  )
  try {
    const env: Record<string, string> = {
      NTFY_URL: `http://127.0.0.1:${server.addr.port}`,
      NTFY_TOPIC: "topic",
    }
    for (const name of ["HOME", "DENO_DIR"]) {
      const value = Deno.env.get(name)
      if (value) env[name] = value
    }
    const { code } = await new Deno.Command(Deno.execPath(), {
      args: [
        "run",
        "--allow-env",
        "--allow-net=127.0.0.1",
        "scripts/weekly-numbers.ts",
      ],
      cwd: new URL("../", import.meta.url),
      clearEnv: true,
      env,
      signal: AbortSignal.timeout(60_000),
      stdout: "null",
      stderr: "null",
    }).output()
    return code
  } finally {
    await server.shutdown()
  }
}

Deno.test("the weekly run exits 0 when its push is sent", async () => {
  assertEquals(await runReport(200), 0)
})

Deno.test("the weekly run exits 1 when its push is refused", async () => {
  assertEquals(await runReport(500), 1)
})
