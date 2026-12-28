import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  checkedLabel,
  committedToolsLive,
  createToolsLive,
  REFRESH_TTL_MS,
  RETRY_MS,
  type ToolsLiveRefresher,
  withLiveVersion,
} from "./tools-live.ts"
import { FETCH_TIMEOUT_MS } from "./snapshot-fetch.ts"
import { tool, tools } from "./tools.ts"
import { githubSnapshot } from "./github-snapshot.ts"
import { rostokCatalog } from "./rostok-catalog.ts"

/** The answer after the refresh started by a first request has finished. */
async function afterRefresh(r: ToolsLiveRefresher) {
  await r.get()
  await r.settled()
  return await r.get()
}

/** A fetch that answers GitHub, Woodpecker and JSR from memory and counts its calls. */
function stubFetch(
  opts: {
    fail?: (url: string) => boolean
    stars?: number
    latest?: string
    pipeline?: number
    noPushRun?: boolean
  } = {},
) {
  const calls: string[] = []
  const signals: (AbortSignal | null | undefined)[] = []
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    calls.push(url)
    signals.push(init?.signal)
    if (opts.fail?.(url)) {
      return Promise.resolve(new Response("no", { status: 500 }))
    }
    if (url.startsWith("https://api.github.com/repos/")) {
      return Promise.resolve(Response.json({
        stargazers_count: opts.stars ?? 99,
        license: { spdx_id: "MIT" },
        pushed_at: "2026-09-30T10:00:00Z",
        default_branch: "main",
      }))
    }
    if (url.includes("/pipelines")) {
      if (opts.noPushRun) return Promise.resolve(Response.json([]))
      return Promise.resolve(Response.json([{
        number: opts.pipeline ?? 777,
        status: "failure",
        event: "push",
        branch: "main",
        started: 1_790_000_000,
        finished: 1_790_000_100,
      }]))
    }
    if (url.startsWith("https://jsr.io/")) {
      return Promise.resolve(Response.json({ latest: opts.latest ?? "9.9.9" }))
    }
    if (url.startsWith("https://hub.docker.com/")) {
      return Promise.resolve(
        Response.json({ results: [{ name: opts.latest ?? "v9.9.9" }] }),
      )
    }
    return Promise.resolve(new Response("?", { status: 404 }))
  }) as typeof fetch
  return { fetcher, calls, signals }
}

Deno.test("a disabled refresh answers from the committed file and calls nothing", async () => {
  const { fetcher, calls } = stubFetch()
  const live = await afterRefresh(
    createToolsLive({ enabled: false, fetch: fetcher }),
  )
  assertEquals(live.source, "committed")
  assertEquals(live.checked, { ci: {}, versions: {} })
  assertEquals(calls.length, 0)
})

Deno.test("an enabled refresh shows the fetched stars, CI status and version", async () => {
  const { fetcher } = stubFetch({ stars: 42, latest: "2.0.0" })
  const live = await afterRefresh(createToolsLive({
    enabled: true,
    fetch: fetcher,
    now: () => Date.parse("2026-09-30T12:00:00Z"),
  }))
  assertEquals(live.source, "live")
  assertEquals(live.checked.ci["spy4x/mig"], "2026-09-30T12:00:00.000Z")
  assertEquals(live.checked.versions["ts-libs"], "2026-09-30T12:00:00.000Z")
  assertEquals(live.snapshot.repos["spy4x/mig"].stars, 42)
  assertEquals(live.snapshot.repos["spy4x/mig"].ci?.status, "failure")
  assertEquals(live.versions["ts-libs"], "2.0.0")
})

Deno.test("the refresh answers from memory for an hour and fetches again after it", async () => {
  const { fetcher, calls } = stubFetch()
  let t = Date.parse("2026-09-30T12:00:00Z")
  const refresher = createToolsLive({
    enabled: true,
    fetch: fetcher,
    now: () => t,
  })
  await afterRefresh(refresher)
  const first = calls.length
  assert(first > 0)
  t += REFRESH_TTL_MS - 1
  await afterRefresh(refresher)
  assertEquals(calls.length, first, "fetched again inside the hour")
  t += 2
  await afterRefresh(refresher)
  assertEquals(calls.length, first * 2, "did not fetch after the hour")
})

Deno.test("concurrent requests share one refresh", async () => {
  const { fetcher, calls } = stubFetch()
  const refresher = createToolsLive({ enabled: true, fetch: fetcher })
  await Promise.all([refresher.get(), refresher.get(), refresher.get()])
  await refresher.settled()
  const single = calls.length
  const again = stubFetch()
  await afterRefresh(createToolsLive({ enabled: true, fetch: again.fetcher }))
  assertEquals(single, again.calls.length)
})

Deno.test("when every call fails the page shows the committed file and the refresh never throws", async () => {
  const { fetcher } = stubFetch({ fail: () => true })
  const warnings: string[] = []
  const live = await afterRefresh(createToolsLive({
    enabled: true,
    fetch: fetcher,
    warn: (m) => warnings.push(m),
  }))
  assertEquals(live.source, "committed")
  assertEquals(live.snapshot, committedToolsLive().snapshot)
  assert(warnings.length > 0, "a failed call was not reported")
})

Deno.test("a failed repository keeps its committed numbers while the others refresh", async () => {
  const { fetcher } = stubFetch({
    stars: 5,
    fail: (url) => url.includes("spy4x/zond"),
  })
  const live = await afterRefresh(createToolsLive({
    enabled: true,
    fetch: fetcher,
    warn: () => {},
  }))
  assertEquals(live.source, "live")
  assertEquals(live.snapshot.repos["spy4x/mig"].stars, 5)
  assertEquals(
    live.snapshot.repos["spy4x/zond"],
    committedToolsLive().snapshot.repos["spy4x/zond"],
  )
})

Deno.test("a live version replaces the pin in the version and the install command", () => {
  const ts = tool("ts-libs")
  const live = { ...committedToolsLive(), versions: { "ts-libs": "9.9.9" } }
  const got = withLiveVersion(ts, live)
  assertEquals(got.registry?.version, "9.9.9")
  assert(got.registry!.install.endsWith("@9.9.9"), got.registry!.install)
  assertEquals(withLiveVersion(ts, committedToolsLive()), ts)
})

Deno.test("the checked label says whether it is the committed file or a live check", () => {
  assert(checkedLabel(committedToolsLive()).includes("committed snapshot"))
  const at = "2026-09-30T14:05:00.000Z"
  const live = {
    ...committedToolsLive(),
    checked: {
      ci: {},
      versions: Object.fromEntries(tools.map((t) => [t.slug, at])),
    },
    source: "live" as const,
  }
  const label = checkedLabel(live)
  assert(label.includes("14:05 UTC") && label.includes("live"), label)
})

Deno.test("a live registry alone does not make a repository's CI label live when GitHub and Woodpecker answer 503", async () => {
  const { fetcher } = stubFetch({
    fail: (url) =>
      !url.startsWith("https://jsr.io/") &&
      !url.startsWith("https://hub.docker.com/"),
  })
  const live = await afterRefresh(
    createToolsLive({ enabled: true, fetch: fetcher, warn: () => {} }),
  )
  assert(live.versions["ts-libs"], "the registry answer was dropped")
  assert(
    checkedLabel(live, "spy4x/mig").includes("committed snapshot"),
    checkedLabel(live, "spy4x/mig"),
  )
})

Deno.test("a repository's CI label is live only when its own pipeline call succeeded", async () => {
  const { fetcher } = stubFetch({
    fail: (url) => url.includes("/pipelines"),
  })
  const live = await afterRefresh(
    createToolsLive({ enabled: true, fetch: fetcher, warn: () => {} }),
  )
  for (const t of tools.filter((t) => t.ci)) {
    const label = checkedLabel(live, t.repo)
    assert(label.includes("committed snapshot"), `${t.repo}: ${label}`)
  }
})

const MIG = "spy4x/mig"
const MIG_PIPELINES = "/api/repos/12/pipelines"
const COMMITTED = committedToolsLive()
const COMMITTED_LABEL = checkedLabel(COMMITTED, MIG)
const AT_NOON = "Checked 12:00 UTC on 2026-12-01 (live, refreshed hourly)"
const AT_1301 = "Checked 13:01 UTC on 2026-12-01 (live, refreshed hourly)"
const AT_1306 = "Checked 13:06 UTC on 2026-12-01 (live, refreshed hourly)"
const MINUTE = 60_000

/** A refresher over a mutable stub, with a clock the test moves by hand. */
function clocked() {
  const opts: Parameters<typeof stubFetch>[0] & object = {}
  const { fetcher, calls } = stubFetch(opts)
  const clock = { t: Date.parse("2026-12-01T12:00:00Z") }
  const refresher = createToolsLive({
    enabled: true,
    fetch: fetcher,
    now: () => clock.t,
    warn: () => {},
  })
  /** Moves the clock, refreshes, and returns the answer and its new calls. */
  async function step(ms = 0) {
    clock.t += ms
    const before = calls.length
    const live = await afterRefresh(refresher)
    return { live, calls: calls.slice(before) }
  }
  return { opts, step }
}

const failMig = (url: string) =>
  url.endsWith(`/repos/${MIG}`) || url.includes(MIG_PIPELINES) ||
  url.includes("@spy4x/server")
const migCalls = (calls: string[]) =>
  calls.filter((u) =>
    u.endsWith(`/repos/${MIG}`) || u.includes(MIG_PIPELINES) ||
    u.includes("@spy4x/server")
  )

Deno.test("a first successful refresh shows its time and is next due in an hour", async () => {
  const { step } = clocked()
  const { live } = await step()
  assertEquals(checkedLabel(live, MIG), AT_NOON)
  assertEquals(live.snapshot.repos[MIG].ci?.pipeline, 777)
  assertEquals((await step(REFRESH_TTL_MS - 1)).calls, [])
  assertEquals(migCalls((await step(1)).calls).length, 3)
})

Deno.test("a call that never succeeded shows the committed value and is retried after five minutes, not before", async () => {
  const { opts, step } = clocked()
  opts.fail = failMig
  const { live } = await step()
  assertEquals(live.snapshot.repos[MIG], COMMITTED.snapshot.repos[MIG])
  assertEquals(live.versions["ts-libs"], undefined)
  assertEquals(checkedLabel(live, MIG), COMMITTED_LABEL)
  assertEquals((await step(RETRY_MS - 1)).calls, [])
  const retried = (await step(1)).calls
  assertEquals(migCalls(retried).length, retried.length)
  // No branch is known yet, so the pipeline list is not asked for.
  assertEquals(retried.length, 2)
})

Deno.test("a failed refresh keeps stars, CI, version and their time, and a successful retry replaces them", async () => {
  const { opts, step } = clocked()
  opts.stars = 5
  opts.latest = "2.0.0"
  await step()
  opts.fail = failMig
  const failed = await step(REFRESH_TTL_MS + MINUTE)
  assertEquals(failed.live.snapshot.repos[MIG].stars, 5)
  assertEquals(failed.live.snapshot.repos[MIG].ci?.pipeline, 777)
  assertEquals(failed.live.versions["ts-libs"], "2.0.0")
  assertEquals(checkedLabel(failed.live, MIG), AT_NOON)
  assert(
    checkedLabel(failed.live).startsWith("Checked 12:00 UTC"),
    checkedLabel(failed.live),
  )
  assertEquals((await step(RETRY_MS - 1)).calls, [])
  opts.fail = undefined
  opts.stars = 6
  opts.latest = "3.0.0"
  opts.pipeline = 778
  const ok = await step(1)
  assertEquals(migCalls(ok.calls).length, 3)
  assertEquals(ok.calls.length, 3, "a retry refetched healthy entries")
  assertEquals(ok.live.snapshot.repos[MIG].stars, 6)
  assertEquals(ok.live.snapshot.repos[MIG].ci?.pipeline, 778)
  assertEquals(ok.live.versions["ts-libs"], "3.0.0")
  assertEquals(checkedLabel(ok.live, MIG), AT_1306)
  assert(!migCalls((await step(RETRY_MS)).calls).length, "retried a success")
})

Deno.test("a failed pipeline call keeps the fresh GitHub answer and alone is retried", async () => {
  const { opts, step } = clocked()
  opts.stars = 5
  opts.fail = (url) => url.includes(MIG_PIPELINES)
  const { live } = await step()
  assertEquals(live.snapshot.repos[MIG].stars, 5)
  assertEquals(live.snapshot.repos[MIG].ci, COMMITTED.snapshot.repos[MIG].ci)
  assertEquals(checkedLabel(live, MIG), COMMITTED_LABEL)
  const retried = (await step(RETRY_MS)).calls
  assertEquals(retried.length, 1, retried.join())
  assert(retried[0].includes(MIG_PIPELINES), retried[0])
})

Deno.test("a failed GitHub call keeps the kept stars and reads CI on the kept branch", async () => {
  const { opts, step } = clocked()
  opts.stars = 5
  await step()
  opts.fail = (url) => url.endsWith(`/repos/${MIG}`)
  opts.stars = 6
  opts.pipeline = 778
  const { live } = await step(REFRESH_TTL_MS + MINUTE)
  assertEquals(live.snapshot.repos[MIG].stars, 5)
  assertEquals(live.snapshot.repos[MIG].ci?.pipeline, 778)
  assertEquals(checkedLabel(live, MIG), AT_1301)
})

Deno.test("with no default branch known the pipeline list is not asked for", async () => {
  const { opts, step } = clocked()
  opts.fail = (url) => url.endsWith(`/repos/${MIG}`)
  const { live, calls } = await step()
  assert(
    !calls.some((u) => u.includes(MIG_PIPELINES)),
    "asked without a branch",
  )
  assertEquals(live.snapshot.repos[MIG].ci, COMMITTED.snapshot.repos[MIG].ci)
})

Deno.test("a pipeline list with no push run keeps the kept CI with its own time", async () => {
  const { opts, step } = clocked()
  await step()
  opts.noPushRun = true
  const { live } = await step(REFRESH_TTL_MS + MINUTE)
  assertEquals(live.snapshot.repos[MIG].ci?.pipeline, 777)
  assertEquals(checkedLabel(live, MIG), AT_NOON)
  assertEquals((await step(RETRY_MS)).calls, [])
})

Deno.test("a pipeline list with no push run leaves a committed CI marked committed and is not a failure", async () => {
  const { opts, step } = clocked()
  opts.noPushRun = true
  const { live } = await step()
  assertEquals(live.snapshot.repos[MIG].ci, COMMITTED.snapshot.repos[MIG].ci)
  assertEquals(checkedLabel(live, MIG), COMMITTED_LABEL)
  assertEquals((await step(RETRY_MS)).calls, [])
})

Deno.test("with no CI kept or committed, a list with no push run is a live answer of none", async () => {
  const original = githubSnapshot.repos[MIG].ci
  githubSnapshot.repos[MIG].ci = null
  try {
    const { opts, step } = clocked()
    opts.noPushRun = true
    const { live } = await step()
    assertEquals(live.snapshot.repos[MIG].ci, null)
    assertEquals(checkedLabel(live, MIG), AT_NOON)
  } finally {
    githubSnapshot.repos[MIG].ci = original
  }
})

Deno.test("the hub line counts the packages fetched and shows the oldest time", async () => {
  const { opts, step } = clocked()
  opts.fail = (url) => url.startsWith("https://hub.docker.com/")
  const { live } = await step()
  assertEquals(
    checkedLabel(live),
    "Checked 12:00 UTC on 2026-12-01 (live for 1 of 3 packages, the rest from the committed snapshot)",
  )
  opts.fail = undefined
  assertEquals(checkedLabel((await step(RETRY_MS)).live), AT_NOON)
})

Deno.test("a request never waits on an upstream that does not answer", async () => {
  const hang = (() => new Promise<Response>(() => {})) as typeof fetch
  const refresher = createToolsLive({
    enabled: true,
    fetch: hang,
    warn: () => {},
  })
  const started = performance.now()
  const live = await refresher.get()
  const again = await refresher.get()
  assert(performance.now() - started < 200, "get() waited on the network")
  assertEquals(live.source, "committed")
  assertEquals(again.source, "committed")
})

Deno.test("every outbound call carries a timeout signal", async () => {
  const { fetcher, calls, signals } = stubFetch()
  await afterRefresh(createToolsLive({ enabled: true, fetch: fetcher }))
  assert(calls.length > 0)
  assertEquals(signals.length, calls.length)
  for (const s of signals) {
    assert(s instanceof AbortSignal, "no timeout signal")
  }
})

Deno.test("a stalled call is dropped after 5 seconds, not longer", async () => {
  const original = AbortSignal.timeout
  const limits: number[] = []
  const controllers: AbortController[] = []
  AbortSignal.timeout = (ms: number) => {
    limits.push(ms)
    const c = new AbortController()
    controllers.push(c)
    return c.signal
  }
  try {
    // Never answers, but rejects when its signal aborts, as a real fetch does.
    const stalled = ((_: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () =>
            reject(new Error("aborted")),
        )
      })) as typeof fetch
    const warnings: string[] = []
    const refresher = createToolsLive({
      enabled: true,
      fetch: stalled,
      warn: (m) => warnings.push(m),
    })
    await refresher.get()
    assert(limits.length > 0, "no call carried a timeout")
    for (const ms of limits) assertEquals(ms, 5000)
    assertEquals(FETCH_TIMEOUT_MS, 5000)
    for (const c of controllers) c.abort()
    await refresher.settled()
    assert(warnings.length > 0, "an aborted call was not reported")
    assertEquals((await refresher.get()).source, "committed")
  } finally {
    AbortSignal.timeout = original
  }
})

Deno.test("a live version replaces the tag in a Docker install line", () => {
  const t = tool("mig")
  const shown = withLiveVersion(t, {
    ...committedToolsLive(),
    versions: { mig: "v9.9.9" },
  })
  assertEquals(shown.registry!.version, "v9.9.9")
  assertEquals(shown.registry!.install, "docker pull antonshubin/mig:v9.9.9")
})

for (
  const [state, versions] of Object.entries<Record<string, string>>({
    newer: { rostok: "99.0.0" },
    older: { rostok: "0.1.0" },
    equal: { rostok: rostokCatalog.version },
    missing: {},
  })
) {
  Deno.test(`rostok installs the catalog release when the live version is ${state} (#1238)`, () => {
    const t = tool("rostok")
    const before = structuredClone(t)
    const shown = withLiveVersion(t, { ...committedToolsLive(), versions })
    assertEquals(shown.registry?.version, rostokCatalog.version)
    assertEquals(
      shown.registry?.install,
      `deno install -g -A -n rostok jsr:@rostok/cli@${rostokCatalog.version}`,
    )
    assertEquals(t, before)
  })
}

Deno.test("a live version leaves an unpinned install command intact", () => {
  const ts = tool("ts-libs")
  const install = "deno add jsr:@spy4x/server"
  const t = { ...ts, registry: { ...ts.registry!, install } }
  const before = structuredClone(t)
  const shown = withLiveVersion(t, {
    ...committedToolsLive(),
    versions: { "ts-libs": "9.9.9" },
  })
  assertEquals(shown.registry?.version, "9.9.9")
  assertEquals(shown.registry?.install, install)
  assertEquals(t, before)
})
