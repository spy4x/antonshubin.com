// Rendered-page test harness: boots the production build and hands tests a
// running server to fetch pages from. See docs/testing.md "Rendered-page tests"
// for the design this implements (build-before-test, design A) and why.

/** A running copy of the production server, for guard tests to fetch pages from. */
export interface Site {
  /** Base URL of the running server, for example "http://127.0.0.1:41873". */
  origin: string
  /** Fetches a path with `redirect: "manual"`, so a 301 is visible as a 301. */
  get(path: string, init?: RequestInit): Promise<Response>
  /** Fetches a path, asserts status 200, and returns the body text. */
  html(path: string): Promise<string>
  /** Stops the server process. Safe to call twice. */
  stop(): Promise<void>
}

/** A {@link Site} started by {@link startSite}, which also keeps its log. */
export interface StartedSite extends Site {
  /** Everything the server wrote to stderr; complete once `stop()` resolves. */
  stderr(): string
  /** Everything the server wrote to stdout; complete once `stop()` resolves. */
  stdout(): string
}

const ROOT_URL = new URL("../", import.meta.url)
const SERVER_ENTRY_URL = new URL("_fresh/server.js", ROOT_URL)
const READY_TIMEOUT_MS = 20_000
const READY_POLL_MS = 100

function urlToPath(url: URL): string {
  return decodeURIComponent(url.pathname)
}

/**
 * The permission flags of a `deno serve` task, by default the `start` task in
 * deno.json, which the live container runs. Tests start the server with them,
 * so a feature that needs a new permission fails in CI, not on the live site.
 */
export function startPermissions(
  task: string = JSON.parse(
    Deno.readTextFileSync(new URL("deno.json", ROOT_URL)),
  ).tasks.start,
): string[] {
  const flags = task.split(" ").filter((arg) =>
    /^(-[AENRSW](=|$)|--allow-|--deny-|--no-prompt$)/.test(arg)
  )
  if (flags.length === 0) {
    throw new Error(`no permission flags in the start task: ${task}`)
  }
  return flags
}

/**
 * `startSite()` never builds the site itself — see the design note below —
 * so it fails loudly here rather than booting a server against a stale or
 * absent build.
 */
async function assertBuilt(): Promise<void> {
  try {
    await Deno.stat(SERVER_ENTRY_URL)
  } catch {
    throw new Error(
      `_fresh/server.js not found at ${urlToPath(SERVER_ENTRY_URL)}. ` +
        `startSite() never builds on its own (see docs/testing.md "Rendered-page tests") ` +
        `— run "deno task build" first, or "deno task test"/"deno task check", ` +
        `both of which build before testing.`,
    )
  }
}

/**
 * The port in the `Listening on http://<host>:<port>/` line `deno serve`
 * prints to stderr once it is bound, or `null` before that line is complete.
 */
export function listeningPort(stderr: string): number | null {
  const match = /Listening on https?:\/\/[^\s/]+:(\d+)\//.exec(stderr)
  return match ? Number(match[1]) : null
}

/** Options for {@link startSite}. */
export interface StartSiteOptions {
  /**
   * Env vars to overlay onto the spawned server's inherited environment.
   * `Deno.Command` merges `env` into the current process's environment
   * rather than replacing it (unless `clearEnv` is set, which this call
   * never does), so each key here overrides the parent's value for that
   * var — passing `{ SCHEDULE_URL: "" }` reliably tests the unset case even
   * when the parent shell (local or CI) happens to have `SCHEDULE_URL` set.
   * Omit entirely to keep the previous behavior of inheriting the parent
   * env untouched.
   */
  env?: Record<string, string>
  /**
   * Port to listen on. Omit for a free one. A test that restarts the site
   * passes the stopped one's port, so the browser sees the same origin
   * (a test of a deploy that changes `BUILD_ID` can restart the site that way).
   */
  port?: number
}

/**
 * Boots the already-built production server (`deno serve _fresh/server.js`,
 * with the `start` task's permissions plus the OS temp directory) on a free port and waits until it answers, for a guard test to fetch pages
 * from.
 *
 * Design choice (A — see docs/testing.md "Rendered-page tests" for the full
 * reasoning): the build step lives in the `test` task
 * (`deno task build && deno test ...`), not in this function, so the site is
 * built once per `deno task check` run no matter how many test files call
 * `startSite()`. This function only checks the build exists; running
 * `deno test` directly, bypassing the `test` task, is the one way to reach
 * this function without a build, and `assertBuilt()` above turns that into a
 * loud failure instead of a silent skip.
 */
export async function startSite(
  options: StartSiteOptions = {},
): Promise<StartedSite> {
  await assertBuilt()

  // Port 0 lets the server's own bind pick a free port, which no other test
  // file can take first; a port picked here and passed on could be (#943).
  let origin = ""

  const get = (path: string, init?: RequestInit): Promise<Response> =>
    fetch(new URL(path, origin), { redirect: "manual", ...init })

  const html = async (path: string): Promise<string> => {
    const res = await get(path)
    if (res.status !== 200) {
      await res.body?.cancel()
      throw new Error(`GET ${path} returned ${res.status}, expected 200`)
    }
    return await res.text()
  }

  // A valid brief is written to disk, so each site gets its own directory,
  // never the checkout's `data/`. No NTFY_URL: a test never pushes an alert.
  const scratch = await Deno.makeTempDir()
  // Tests keep the list and the briefs in temp directories of their own.
  const temp = scratch.slice(0, scratch.lastIndexOf("/"))

  const command = new Deno.Command(Deno.execPath(), {
    args: [
      "serve",
      ...startPermissions(),
      `--allow-read=${temp}`,
      `--allow-write=${temp}`,
      "--port",
      String(options.port ?? 0),
      urlToPath(SERVER_ENTRY_URL),
    ],
    cwd: urlToPath(ROOT_URL),
    env: { LEADS_DIR: scratch, NTFY_URL: "", ...options.env },
    stdin: "null",
    stdout: "piped",
    stderr: "piped",
  })
  const child = command.spawn()

  let stderrText = ""
  let stdoutText = ""
  const drain = (
    stream: ReadableStream<Uint8Array>,
    add: (s: string) => void,
  ) => {
    const decoder = new TextDecoder()
    return stream
      .pipeTo(
        new WritableStream<Uint8Array>({
          write(chunk) {
            add(decoder.decode(chunk, { stream: true }))
          },
        }),
      )
      .catch(() => {})
  }
  const stderrDrain = drain(child.stderr, (s) => stderrText += s)
  const stdoutDrain = drain(child.stdout, (s) => stdoutText += s)

  let stopped = false
  const stop = async (): Promise<void> => {
    if (stopped) return
    stopped = true
    try {
      child.kill("SIGTERM")
    } catch {
      // Already exited — nothing to kill.
    }
    await Promise.all([child.status, stderrDrain, stdoutDrain])
    await Deno.remove(scratch, { recursive: true })
  }

  let hasExited = false
  child.status.then(() => {
    hasExited = true
  })

  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (hasExited) break
    const port = listeningPort(stderrText)
    if (port === null) {
      await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS))
      continue
    }
    origin = `http://127.0.0.1:${port}`
    try {
      const res = await fetch(`${origin}/`, {
        signal: AbortSignal.timeout(1000),
      })
      await res.body?.cancel()
      return {
        origin,
        get,
        html,
        stop,
        stderr: () => stderrText,
        stdout: () => stdoutText,
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS))
    }
  }

  const reason = hasExited
    ? "the server process exited before it answered any request"
    : `the server did not answer within ${READY_TIMEOUT_MS}ms`
  await stop()
  throw new Error(
    `startSite(): ${reason} (tried ${origin || "no port yet"}).\nstderr:\n${
      stderrText.trim() || "(empty)"
    }`,
  )
}
