import { assertEquals, assertStringIncludes } from "jsr:@std/assert@^1.0.0"
import {
  errorMessage,
  fetchGithubStarsSection,
  fetchUmamiGoalsSection,
  fetchYoutubeSection,
  sendNtfy,
  splitPush,
  umamiSource,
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

/**
 * Runs `fn` with a fetch that rejects with a message naming the address it
 * was asked for.
 */
async function againstBrokenNetwork<T>(fn: () => Promise<T>): Promise<T> {
  const before = globalThis.fetch
  globalThis.fetch = ((url: string) =>
    Promise.reject(
      new TypeError(`error sending request for url (${url}): refused`),
    )) as typeof fetch
  try {
    return await fn()
  } finally {
    globalThis.fetch = before
  }
}

const NETWORK_ERROR = "error sending request for url (): refused"

Deno.test("errorMessage removes every address and keeps the rest", () => {
  assertEquals(
    errorMessage(
      new Error(
        "error sending request for url (https://a.example.com/p(1)?key=k): " +
          "redirect to HTTP://b.example.com/x, refused",
      ),
    ),
    "error sending request for url (): redirect to , refused",
  )
  assertEquals(
    errorMessage(new Error("Invalid URL: 'ntfy.example.com/topic'")),
    "Invalid URL: ''",
  )
  assertEquals(
    errorMessage(new TypeError('Invalid header value: "a\nb"')),
    'Invalid header value: ""',
  )
  assertEquals(errorMessage("403 Forbidden"), "403 Forbidden")
})

Deno.test("a failed Umami section's warning names no address", async () => {
  const env = new Map([
    ["UMAMI_API_URL", "https://umami.example.com"],
    ["UMAMI_API_TOKEN", "placeholder"],
    ["UMAMI_ID", "site"],
  ])
  const section = await againstBrokenNetwork(() =>
    fetchUmamiGoalsSection(umamiSource(Date.now(), env))
  )
  assertEquals(section.warning, `Umami fetch failed: ${NETWORK_ERROR}`)
})

Deno.test("a failed GitHub row names no address", async () => {
  const section = await againstBrokenNetwork(() =>
    fetchGithubStarsSection(new Map([["GITHUB_REPOS", "a/b"]]))
  )
  assertEquals(section.rows, [["a/b", `error: ${NETWORK_ERROR}`]])
})

const YOUTUBE = new Map([
  ["YOUTUBE_API_KEY", "placeholder-key"],
  ["YOUTUBE_CHANNEL_ID", "id"],
])

Deno.test("a YouTube request that fails on the network leaves no key or address in the section", async () => {
  const section = await againstBrokenNetwork(() => fetchYoutubeSection(YOUTUBE))
  assertEquals(section.warning, `YouTube fetch failed: ${NETWORK_ERROR}`)
})

Deno.test("the YouTube key travels in a header, and a refusal keeps its status without it", async () => {
  const before = globalThis.fetch
  let url = ""
  let key: string | null = null
  globalThis.fetch = ((input: string, init?: RequestInit) => {
    url = input
    key = new Headers(init?.headers).get("X-goog-api-key")
    return Promise.resolve(
      new Response("{}", { status: 403, statusText: "Forbidden" }),
    )
  }) as typeof fetch
  try {
    const section = await fetchYoutubeSection(YOUTUBE)
    assertEquals(section.warning, "YouTube fetch failed: 403 Forbidden")
  } finally {
    globalThis.fetch = before
  }
  assertEquals(url.includes("placeholder-key"), false, url)
  assertEquals(key, "placeholder-key")
})

Deno.test("a failed push's printed line names no address", async () => {
  const before = console.warn
  const printed: string[] = []
  console.warn = (line: string) => void printed.push(line)
  try {
    await againstBrokenNetwork(() => sendNtfy("message", NTFY))
  } finally {
    console.warn = before
  }
  assertEquals(printed, [`  ⚠ NTFY push failed: ${NETWORK_ERROR}`])
})

const bytes = (text: string) => new TextEncoder().encode(text).length

Deno.test("a message of 4096 bytes is one push, and one byte more makes two", () => {
  assertEquals(splitPush("short"), ["short"])
  assertEquals(splitPush("a".repeat(4096)), ["a".repeat(4096)])
  assertEquals(splitPush("a".repeat(4097)), ["a".repeat(4096), "a"])
})

Deno.test("a long report breaks before a section heading rather than at a later line", () => {
  const section = (name: string) => `## ${name}\n\n${"row\n".repeat(700)}`
  const parts = [section("one"), section("two"), section("three")]
  assertEquals(splitPush(parts.join("\n")), [
    `${parts[0]}\n`,
    `${parts[1]}\n`,
    parts[2],
  ])
})

Deno.test("a section over the limit breaks at line ends, losing nothing", () => {
  const line = `${"r".repeat(99)}\n`
  const message = `summary\n\n## big\n${line.repeat(100)}`
  assertEquals(splitPush(message), [
    "summary\n\n",
    `## big\n${line.repeat(40)}`,
    line.repeat(40),
    line.repeat(20),
  ])
})

Deno.test("only a line over the limit on its own is cut", () => {
  const long = "l".repeat(5000)
  assertEquals(splitPush(`## t\n${long}\nnext\n`), [
    "## t\n",
    long.slice(0, 4096),
    `${long.slice(4096)}\nnext\n`,
  ])
})

Deno.test("the limit counts bytes and never cuts inside a character", () => {
  for (const char of ["→", "😀"]) {
    const message = `a${char.repeat(3000)}`
    const parts = splitPush(message)
    assertEquals(parts.join(""), message)
    for (const part of parts) {
      assertEquals(bytes(part) <= 4096, true, `${bytes(part)} bytes`)
      assertEquals(part.isWellFormed(), true)
    }
    // Each part is full: one more character would not have fitted.
    assertEquals(bytes(parts[0]) + bytes(char) > 4096, true)
  }
})

/** Figures no date, port or count of pushes can be mistaken for. */
const FIGURES = ["91370", "77170", "65530", "42710"]

/** The Umami answers, with page addresses long enough to need several pushes. */
function umamiAnswer(url: URL): unknown {
  if (url.pathname.endsWith("/stats")) {
    return { visitors: 91370, visits: 77170, pageviews: 65530 }
  }
  if (url.pathname.endsWith("/metrics")) {
    if (url.searchParams.get("type") === "event") {
      return [{ x: "brief-sent", y: 42710 }]
    }
    return Array.from(
      { length: 10 },
      (_, i) => ({ x: `/page-${i}-${"p".repeat(300)}`, y: 1 }),
    )
  }
  if (url.pathname.endsWith("/events")) return { data: [] }
  if (url.pathname.endsWith("/attribution")) return {}
  return []
}

/**
 * Runs the report itself against a local server that is both Umami and NTFY.
 * `ci` is the child's `CI` variable; `status` answers the push at `index`.
 */
async function runReport(
  { ci, status = () => 200 }: {
    ci?: string
    status?: (index: number) => number
  } = {},
) {
  const pushes: { title: string | null; body: string }[] = []
  const server = Deno.serve(
    { hostname: "127.0.0.1", port: 0, onListen: () => {} },
    async (request) => {
      const url = new URL(request.url)
      if (url.pathname !== "/topic") return Response.json(umamiAnswer(url))
      pushes.push({
        title: request.headers.get("Title"),
        body: await request.text(),
      })
      return new Response("{}", { status: status(pushes.length - 1) })
    },
  )
  try {
    const address = `http://127.0.0.1:${server.addr.port}`
    const env: Record<string, string> = {
      NTFY_URL: address,
      NTFY_TOPIC: "topic",
      UMAMI_API_URL: address,
      UMAMI_API_TOKEN: "placeholder",
      UMAMI_ID: "site",
    }
    if (ci !== undefined) env.CI = ci
    for (const name of ["HOME", "DENO_DIR"]) {
      const value = Deno.env.get(name)
      if (value) env[name] = value
    }
    const day = () => new Date().toISOString().slice(0, 10)
    const before = day()
    const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), {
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
    }).output()
    const text = (out: Uint8Array) => new TextDecoder().decode(out)
    return {
      code,
      stdout: text(stdout),
      stderr: text(stderr),
      pushes,
      days: [before, day()],
    }
  } finally {
    await server.shutdown()
  }
}

Deno.test("a local run prints the whole report and pushes only the summary", async () => {
  const { code, stdout, stderr, pushes } = await runReport()
  assertEquals(code, 0)
  assertStringIncludes(stdout, "## Umami — last 7 days")
  assertStringIncludes(stdout, "| visitors | 91370 |")
  assertStringIncludes(stderr, "GITHUB_REPOS not set — skipped")
  assertEquals(pushes.map((p) => p.title), ["Weekly numbers"])
  assertEquals(pushes[0].body.startsWith("Previous week → this week\n"), true)
  assertEquals(pushes[0].body.includes("## "), false)
})

Deno.test("an empty CI variable counts as a local run", async () => {
  const { stdout, pushes } = await runReport({ ci: "" })
  assertStringIncludes(stdout, "## Umami — last 7 days")
  assertEquals(pushes.length, 1)
})

Deno.test("a CI run prints one line and pushes the summary, then the whole report", async () => {
  const local = await runReport()
  const report = local.stdout.slice(1, local.stdout.indexOf("\n\n  ✓"))
  const { code, stdout, stderr, pushes, days } = await runReport({
    ci: "woodpecker",
  })
  const output = stdout + stderr
  for (const hidden of [...FIGURES, "## ", "Umami", "GitHub", "YouTube"]) {
    assertEquals(output.includes(hidden), false, `${hidden} in:\n${output}`)
  }
  const [line, ...rest] = stdout.trimEnd().split("\n")
  const day = line.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? ""
  assertEquals(days.includes(day), true, line)
  assertEquals(
    line,
    `Weekly report for the 7 days to ${day}: ${pushes.length} pushes`,
  )
  assertEquals(rest, pushes.map(() => "  ✓ NTFY push sent"))
  assertEquals(stderr, "")
  assertEquals(code, 0)
  assertEquals(pushes.length > 1, true)
  assertEquals(
    pushes.map((p) => p.title),
    pushes.map((_, i) => `Weekly numbers (${i + 1}/${pushes.length})`),
  )
  assertEquals(
    pushes.map((p) => p.body).join(""),
    `${local.pushes[0].body}\n\n${report}`,
  )
  for (const p of pushes) assertEquals(bytes(p.body) <= 4096, true)
})

Deno.test("a CI run with one refused push still sends the others and exits 1", async () => {
  const all = await runReport({ ci: "woodpecker" })
  const { code, pushes } = await runReport({
    ci: "woodpecker",
    status: (i) => i === 0 ? 500 : 200,
  })
  assertEquals(all.pushes.length > 1, true)
  assertEquals(pushes.length, all.pushes.length)
  assertEquals(code, 1)
})

Deno.test("the weekly run exits 0 when its push is sent", async () => {
  assertEquals((await runReport()).code, 0)
})

Deno.test("the weekly run exits 1 when its push is refused", async () => {
  assertEquals((await runReport({ status: () => 500 })).code, 1)
})
