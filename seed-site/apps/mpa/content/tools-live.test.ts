import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import snapshot from "./github-snapshot.json" with { type: "json" }
import { checkedLabel, createToolsLive, withLiveVersion } from "./tools-live.ts"
import { TOOLS } from "./tools.ts"

const repo = "spy4x/mig"
const github = "https://api.github.com/repos/spy4x/mig"
const ci = "https://ci.antonshubin.com/api/repos/12/pipelines?perPage=50"
const jsr = "https://jsr.io/@spy4x/server/meta.json"
const docker = "https://hub.docker.com/v2/repositories/antonshubin/mig/tags?page_size=100"
const start = Date.parse("2026-12-31T12:00:00Z")
const hour = 3600000
const retry = 300000
const facts = {
  stargazers_count: 42,
  license: null,
  pushed_at: "2026-12-30T12:00:00Z",
  default_branch: "trunk",
}
const run = {
  number: 50,
  status: "failure",
  event: "push",
  branch: "trunk",
  commit: "abc",
  created: 1,
  started: 2,
  finished: 3,
}

/** Serve every source locally and advance only the refresh clock. */
function setup(enabled = true) {
  const calls: string[] = []
  const logs: string[] = []
  const signals: AbortSignal[] = []
  const replies = new Map<string, (signal?: AbortSignal | null) => Response | Promise<Response>>()
  let now = start
  const live = createToolsLive({
    enabled,
    now: () => now,
    log: (message) => logs.push(message),
    fetch: async (input, init) => {
      const url = String(input)
      calls.push(url)
      if (init?.signal) signals.push(init.signal)
      const reply = replies.get(url)
      if (reply) return await reply(init?.signal)
      if (url.startsWith("https://api.github.com/")) return Response.json(facts)
      if (url.startsWith("https://ci.antonshubin.com/")) return Response.json([run])
      if (url === jsr) return Response.json({ latest: "1.200.0" })
      if (url.startsWith("https://hub.docker.com/")) {
        return Response.json({
          results: ["latest", "v2.9.1", "v2.10.1", "2.10.0", "v3.0.0-beta", "abc"].map((name) => ({
            name,
          })),
        })
      }
      throw new Error("Unexpected source")
    },
  })
  /** Start whatever is due at this time without waiting for it. */
  function begin(elapsed: number) {
    now = start + elapsed
    calls.length = 0
    live.get()
  }
  return {
    calls,
    logs,
    signals,
    replies,
    live,
    begin,
    async step(elapsed = 0) {
      begin(elapsed)
      await live.settled()
      return live.get()
    },
  }
}

it("disabled reads keep the snapshot and registry installs without a check", async () => {
  const { step, calls } = setup(false)
  const answer = await step(hour)
  expect(calls).toEqual([])
  expect(answer).toEqual({
    snapshot,
    versions: {},
    checked: { ci: {}, versions: {} },
    source: "committed",
  })
  expect(checkedLabel(answer)).toContain(snapshot.checkedOn)
  expect(withLiveVersion("mig", TOOLS.mig, answer).install).toBe(
    "docker pull antonshubin/mig:v2.2.2",
  )
  expect(withLiveVersion("ts-libs", TOOLS["ts-libs"], answer).install).toBe(
    "deno add jsr:@spy4x/server@1.174.0",
  )
})

it("concurrent cold reads return immediately and share one bounded refresh", async () => {
  const { calls, replies, signals, live } = setup()
  const pending = Promise.withResolvers<Response>()
  replies.set(github, () => pending.promise)
  const original = AbortSignal.timeout
  const limits: number[] = []
  AbortSignal.timeout = (ms) => {
    limits.push(ms)
    return original.call(AbortSignal, ms)
  }
  try {
    expect(live.get().snapshot).toEqual(snapshot)
    expect(live.get().source).toBe("committed")
    pending.resolve(Response.json(facts))
    await live.settled()
    expect(calls).not.toContain("https://api.github.com/repos/spy4x/clis")
    expect(calls.length).toBe(24)
    expect(new Set(calls).size).toBe(24)
    expect(calls).toContain("https://api.github.com/repos/spy4x/air-quality-sensor")
    expect(calls).toContain(docker)
    expect(calls).toContain(
      "https://hub.docker.com/v2/repositories/antonshubin/caldav-tasks-web/tags?page_size=100",
    )
    expect(signals.length).toBe(calls.length)
    expect(limits).toEqual(calls.map(() => 5000))
  } finally {
    AbortSignal.timeout = original
  }
})

it("a stalled request aborts at its deadline and only that source retries", async () => {
  const { calls, replies, live, begin, step } = setup()
  await step()
  let stalled: AbortSignal | null | undefined
  replies.set(github, (signal) => {
    stalled = signal
    return new Promise((_, reject) =>
      signal?.addEventListener("abort", () => reject(signal.reason))
    )
  })
  replies.set(jsr, () => Response.json({ latest: "1.201.0" }))
  const original = AbortSignal.timeout
  const deadlines = new Map<AbortSignal, AbortController>()
  AbortSignal.timeout = () => {
    const deadline = new AbortController()
    deadlines.set(deadline.signal, deadline)
    return deadline.signal
  }
  try {
    begin(hour)
    deadlines.get(stalled!)?.abort(new DOMException("Deadline", "TimeoutError"))
    // Asserted before waiting, so a request without its deadline fails instead of hanging.
    expect(stalled?.aborted).toBe(true)
    await live.settled()
  } finally {
    AbortSignal.timeout = original
  }
  expect(live.get().snapshot.repos[repo].stars).toBe(42)
  expect(live.get().versions["ts-libs"]).toBe("1.201.0")
  await step(hour + retry - 1)
  expect(calls).toEqual([])
  replies.set(github, () => Response.json({ ...facts, stargazers_count: 99 }))
  const recovered = await step(hour + retry)
  expect(calls).toEqual([github])
  expect(recovered.snapshot.repos[repo].stars).toBe(99)
})

it("a finished default branch push wins over newer unrelated or unfinished runs", async () => {
  const { step, replies } = setup()
  replies.set(ci, () =>
    Response.json([
      ...["pull_request", "tag", "cron"].map((event) => ({ ...run, event, number: 99 })),
      { ...run, branch: "main", number: 98 },
      { ...run, status: "running", number: 97, finished: 0 },
      { ...run, status: "pending", number: 96, finished: 0 },
      run,
      { ...run, number: 40 },
    ]))
  const answer = await step()
  expect(answer.snapshot.repos[repo]).toEqual({
    stars: 42,
    licence: null,
    pushedAt: facts.pushed_at,
    ci: {
      status: "failure",
      pipeline: 50,
      at: "1970-01-01T00:00:03.000Z",
      url: "https://ci.antonshubin.com/repos/12/pipeline/50",
    },
  })
  expect(answer.versions).toEqual({
    mig: "v2.10.1",
    "ts-libs": "1.200.0",
    "caldav-tasks-web": "v2.10.1",
  })
  expect(checkedLabel(answer, repo)).toBe(
    "Checked 12:00 UTC on 2026-12-31 (live, refreshed hourly)",
  )
  replies.set(
    ci,
    () =>
      Response.json([{ ...run, status: "running", finished: 0 }, {
        ...run,
        status: "pending",
        number: 49,
      }]),
  )
  expect((await step(hour)).snapshot.repos[repo].ci).toMatchObject({
    pipeline: 50,
    status: "running",
    at: "1970-01-01T00:00:02.000Z",
  })
})

it("missing branches skip CI and only failed sources retry at five minutes", async () => {
  const { calls, step, replies } = setup()
  replies.set(github, () => new Response(null, { status: 503 }))
  replies.set(jsr, () => Response.json({}))
  const first = await step()
  expect(calls).not.toContain(ci)
  expect(first.snapshot.repos[repo]).toEqual(snapshot.repos[repo])
  expect(checkedLabel(first, repo)).toContain("committed snapshot")
  expect(checkedLabel(first, "spy4x/seed")).toContain("12:00 UTC")
  expect(checkedLabel(first)).toContain("2 of 3 packages")
  await step(retry - 1)
  expect(calls).toEqual([])
  replies.clear()
  const next = await step(retry)
  expect(calls.sort()).toEqual([github, ci, jsr].sort())
  expect(checkedLabel(next, repo)).toContain("12:05 UTC")
  expect(checkedLabel(next)).toBe("Checked 12:00 UTC on 2026-12-31 (live, refreshed hourly)")
  await step(hour)
  expect(calls.length).toBe(21)
  expect(calls).not.toContain(jsr)
})

it("hourly errors keep prior checks and the known branch until each source recovers", async () => {
  const { calls, step, replies } = setup()
  const first = await step()
  await step(hour - 1)
  expect(calls).toEqual([])
  replies.set(github, () => {
    throw new Error("offline")
  })
  replies.set(docker, () => Response.json({ results: [{ name: "latest" }] }))
  replies.set(jsr, () => Response.json({ latest: "1.2.3 && echo unsafe" }))
  replies.set(ci, () => Response.json([{ ...run, number: 51 }]))
  const stale = await step(hour)
  expect(stale.snapshot.repos[repo].stars).toBe(42)
  expect(stale.snapshot.repos[repo].ci?.pipeline).toBe(51)
  expect(stale.versions).toEqual(first.versions)
  expect(checkedLabel(stale)).toContain("12:00 UTC")
  replies.clear()
  replies.set(github, () => Response.json({ ...facts, license: { spdx_id: "MIT" } }))
  replies.set(docker, () => Response.json({ results: [{ name: "3.0.0" }] }))
  const recovered = await step(hour + retry)
  expect(calls.sort()).toEqual([github, docker, jsr].sort())
  expect(recovered.snapshot.repos[repo].licence).toBe("MIT")
  expect(recovered.versions.mig).toBe("3.0.0")
  expect(checkedLabel(recovered)).toContain("13:00 UTC")
})

it("an outage leaves all checks committed until the five-minute retry", async () => {
  let now = start
  let calls = 0
  const live = createToolsLive({
    enabled: true,
    now: () => now,
    log: () => {},
    fetch: () => {
      calls++
      return Promise.resolve(new Response(null, { status: 503 }))
    },
  })
  const cold = live.get()
  await live.settled()
  now += retry - 1
  expect(live.get()).toEqual(cold)
  expect(calls).toBe(14)
  now++
  live.get()
  await live.settled()
  expect(calls).toBe(28)
})

it("a failed CI request retries alone and keeps its own time", async () => {
  const { step, replies, calls } = setup()
  await step()
  replies.set(ci, () => new Response(null, { status: 503 }))
  replies.set(github, () => Response.json({ ...facts, stargazers_count: 99 }))
  const answer = await step(hour)
  expect(answer.snapshot.repos[repo].stars).toBe(99)
  expect(checkedLabel(answer, repo)).toContain("12:00 UTC")
  expect(calls.filter((url) => url === ci)).toEqual([ci])
  replies.clear()
  expect(checkedLabel(await step(hour + retry), repo)).toContain("13:05 UTC")
  expect(calls).toEqual([ci])
})

it("a missing push preserves committed and live times and waits an hour", async () => {
  const { calls, step, replies } = setup()
  replies.set(ci, () => Response.json([]))
  expect(checkedLabel(await step(), repo)).toContain("committed snapshot")
  await step(retry)
  expect(calls).toEqual([])
  replies.clear()
  const good = await step(hour)
  replies.set(ci, () => Response.json([{ ...run, event: "tag" }]))
  const kept = await step(2 * hour)
  expect(kept.snapshot.repos[repo].ci).toEqual(good.snapshot.repos[repo].ci)
  expect(checkedLabel(kept, repo)).toContain("13:00 UTC")
})

it("a missing push with no previous status is a checked absence", async () => {
  const saved = snapshot.repos[repo].ci
  try {
    Object.assign(snapshot.repos[repo], { ci: null })
    const { step, replies } = setup()
    replies.set(ci, () => Response.json([]))
    const answer = await step()
    expect(answer.snapshot.repos[repo].ci).toBeNull()
    expect(checkedLabel(answer, repo)).toContain("12:00 UTC")
  } finally {
    snapshot.repos[repo].ci = saved
  }
})

it("malformed and oversized replies cannot overwrite good values or advance their times", async () => {
  const { calls, step, replies } = setup()
  const good = await step()
  replies.set(github, () => Response.json({ ...facts, stargazers_count: -1 }))
  replies.set(ci, () => Response.json([{ ...run, status: "bogus" }]))
  replies.set(jsr, () => Response.json({ latest: "2.0.0", padding: "x".repeat(1024 * 1024) }))
  replies.set(docker, () => Response.json({ results: Array(101).fill({ name: "v8.0.0" }) }))
  const answer = await step(hour)
  expect(answer.snapshot.repos[repo]).toEqual(good.snapshot.repos[repo])
  expect(checkedLabel(answer, repo)).toContain("12:00 UTC")
  expect(answer.versions).toEqual(good.versions)
  await step(hour + retry)
  expect(calls.sort()).toEqual([github, ci, jsr, docker].sort())
})

it("only matching registry pins change and rostok stays on its catalog release", async () => {
  const { step } = setup()
  const live = await step()
  expect(withLiveVersion("mig", TOOLS.mig, live).install).toBe(
    "docker pull antonshubin/mig:v2.10.1",
  )
  expect(withLiveVersion("ts-libs", TOOLS["ts-libs"], live).install).toBe(
    "deno add jsr:@spy4x/server@1.200.0",
  )
  for (const install of ["docker pull example", "docker pull example:v1.0.0"]) {
    expect(withLiveVersion("mig", { ...TOOLS.mig, install }, live)).toEqual({
      ...TOOLS.mig,
      install,
      version: "v2.10.1",
    })
  }
  live.versions.rostok = "2.0.0"
  expect(withLiveVersion("rostok", TOOLS.rostok, live)).toEqual(TOOLS.rostok)
})

it("logs one line per failed refresh naming the source key and reason", async () => {
  const { step, replies, logs } = setup()
  replies.set(github, () => new Response(null, { status: 503 }))
  replies.set(jsr, () => {
    throw new Error("network down")
  })
  replies.set(docker, () => {
    throw "raw failure"
  })
  await step()
  expect(logs.some((line) => line.includes(repo) && line.includes("Upstream failure"))).toBe(true)
  expect(
    logs.some((line) =>
      line.includes("https://ci.antonshubin.com/repos/12") &&
      line.includes("Unknown default branch")
    ),
  ).toBe(true)
  expect(logs.some((line) => line.includes(jsr) && line.includes("network down"))).toBe(true)
  expect(logs.some((line) => line.includes(docker) && line.includes("raw failure"))).toBe(true)
  expect(logs).toHaveLength(4)
})

it("logs nothing when a refresh succeeds", async () => {
  const { step, logs } = setup()
  await step()
  expect(logs).toEqual([])
})

it("defaults the logger to console.warn", async () => {
  const warned: unknown[][] = []
  const original = console.warn
  console.warn = (...args: unknown[]) => {
    warned.push(args)
  }
  try {
    const live = createToolsLive({
      enabled: true,
      now: () => start,
      fetch: () => Promise.resolve(new Response(null, { status: 503 })),
    })
    live.get()
    await live.settled()
  } finally {
    console.warn = original
  }
  expect(warned.length).toBeGreaterThan(0)
  expect(String(warned[0][0])).toContain("Tools live refresh failed")
})
