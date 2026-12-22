import {
  assertAlmostEquals,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import {
  antigravityCalls,
  antigravityRequests,
  claudeRequest,
  codexRequests,
  findPrice,
  type Price,
  type Request,
  requestCost,
  splitWindows,
  stretchOf,
  summarise,
  type Usage,
} from "./plan-value.ts"

const PRICES: Price[] = [
  {
    model: "claude-opus-5-5",
    input: 4,
    cacheWrite5m: 5,
    cacheWrite1h: 8,
    cacheRead: 0.2,
    output: 20,
  },
  {
    model: "claude-haiku-5-5",
    input: 0.1,
    cacheWrite5m: 0.125,
    cacheWrite1h: 0.2,
    cacheRead: 0.01,
    output: 0.5,
  },
  {
    model: "claude-haiku-5-5",
    promptOver: 100_000,
    input: 0.5,
    cacheWrite5m: 0.625,
    cacheWrite1h: 1,
    cacheRead: 0.05,
    output: 2.5,
  },
  { model: "gemini-4-carbon", input: 2, cacheRead: 0.1, output: 10 },
  {
    model: "gemini-4-carbon",
    from: "2026-12-01",
    input: 4,
    cacheRead: 0.2,
    output: 20,
  },
]

const ZERO: Usage = {
  input: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  cacheRead: 0,
  output: 0,
  thinking: 0,
}

const at = (iso: string) => Date.parse(iso)

Deno.test("prices every token kind at its own per-million rate", () => {
  const usage = {
    input: 1_000_000,
    cacheWrite5m: 1_000_000,
    cacheWrite1h: 1_000_000,
    cacheRead: 1_000_000,
    output: 1_000_000,
    thinking: 400_000,
  }
  const price = findPrice(PRICES, "claude-opus-5-5", usage, 0)!
  assertAlmostEquals(requestCost(usage, price)!, 4 + 5 + 8 + 0.2 + 20)
})

Deno.test("adds thinking at the output rate only when asked to", () => {
  const usage = { ...ZERO, output: 1_000_000, thinking: 500_000 }
  const price = findPrice(PRICES, "claude-opus-5-5", usage, 0)!
  assertAlmostEquals(requestCost(usage, price)!, 20)
  assertAlmostEquals(requestCost(usage, price, true)!, 30)
})

Deno.test("uses the long-prompt price once the whole prompt passes its threshold", () => {
  const short = { ...ZERO, input: 1_000, cacheRead: 99_000 }
  const long = { ...ZERO, input: 1_000, cacheRead: 99_001 }
  assertEquals(findPrice(PRICES, "claude-haiku-5-5", short, 0)!.input, 0.1)
  assertEquals(findPrice(PRICES, "claude-haiku-5-5", long, 0)!.input, 0.5)
})

Deno.test("uses the price in force on the request's date", () => {
  const before = at("2026-11-30T23:59:59Z")
  const after = at("2026-12-01T00:00:00Z")
  assertEquals(findPrice(PRICES, "gemini-4-carbon", ZERO, before)!.input, 2)
  assertEquals(findPrice(PRICES, "gemini-4-carbon", ZERO, after)!.input, 4)
})

Deno.test("matches a model id with a suffix to its priced prefix", () => {
  assertEquals(
    findPrice(PRICES, "gemini-4-carbon-high", ZERO, Date.now())!.input,
    4,
  )
  assertEquals(findPrice(PRICES, "gemini-4-neon", ZERO, 0), undefined)
})

Deno.test("never charges a fast-mode request the ordinary price", () => {
  assertEquals(findPrice(PRICES, "claude-opus-5-5:fast", ZERO, 0), undefined)
})

Deno.test("the committed prices charge a long Codex prompt OpenAI's long rate", async () => {
  const { prices } = JSON.parse(
    await Deno.readTextFile(
      "content/blog/data/claude-codex-antigravity-200-plans.json",
    ),
  )
  const cost = (model: string, usage: Usage) =>
    requestCost(usage, findPrice(prices, model, usage, 0)!)!
  const short = { ...ZERO, input: 272_000 }
  const long = { ...ZERO, input: 100_000, cacheRead: 200_000, output: 10_000 }
  assertAlmostEquals(cost("gpt-6.3-astra", short), 2.176)
  assertAlmostEquals(cost("gpt-6.3-astra", long), 1.6 + 0.16 + 0.6)
  assertAlmostEquals(cost("gpt-6.2-sol", long), 0.4 + 0.04 + 0.15)
  assertAlmostEquals(cost("gpt-6.1-terra", long), 0.2 + 0.02 + 0.075)
})

Deno.test("prints Claude token counts for sessions no plan owns", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.writeTextFile(
      `${dir}/session.jsonl`,
      JSON.stringify({
        type: "assistant",
        timestamp: "2026-12-16T10:00:00Z",
        sessionId: "s1",
        message: {
          id: "m1",
          model: "claude-opus-5-5",
          usage: { input_tokens: 7, output_tokens: 1_000_000 },
        },
      }),
    )
    const { stdout } = await new Deno.Command(Deno.execPath(), {
      args: [
        "run",
        "-A",
        "scripts/plan-value.ts",
        "--only",
        "claude",
        "--claude-projects",
        dir,
        "--claude-plan",
        `mine=${dir}`,
        "--since",
        "2026-12-15T00:00Z",
      ],
    }).output()
    const text = new TextDecoder().decode(stdout)
    assertStringIncludes(text, "matched to no plan: $20.00")
    assertStringIncludes(text, "claude-opus-5-5: input 7, cache write 0")
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("leaves a cost unpriced when a token kind has no published price", () => {
  const carbon = findPrice(PRICES, "gemini-4-carbon", ZERO, Date.now())!
  assertEquals(requestCost({ ...ZERO, cacheWrite5m: 10 }, carbon), undefined)
})

Deno.test("starts a new window where the weekly percentage drops", () => {
  const windows = splitWindows([
    { at: 1, percent: 40 },
    { at: 2, percent: 100 },
    { at: 3, percent: 0 },
    { at: 4, percent: 10 },
  ])
  assertEquals(windows.map((w) => w.map((s) => s.at)), [[1, 2], [3, 4]])
})

Deno.test("keeps samples whose reset time jitters by seconds in one window", () => {
  const windows = splitWindows([
    { at: 1, percent: 0, resetsAt: 1_000_000 },
    { at: 2, percent: 6, resetsAt: 1_000_002 },
    { at: 3, percent: 2, resetsAt: 1_000_001 },
    { at: 4, percent: 0, resetsAt: 1_604_800 },
  ])
  assertEquals(windows.map((w) => w.map((s) => s.at)), [[1, 2, 3], [4]])
})

Deno.test("ends a stretch at the first sample that reads 100%", () => {
  const stretch = stretchOf([
    { at: 10, percent: 0 },
    { at: 20, percent: 100 },
    { at: 30, percent: 100 },
  ])
  assertEquals(stretch, {
    start: 10,
    end: 20,
    startPercent: 0,
    endPercent: 100,
    measured: true,
  })
})

Deno.test("calls a stretch that did not start at 0% a projection", () => {
  const stretch = stretchOf([{ at: 10, percent: 6 }, { at: 20, percent: 100 }])
  assertEquals(stretch.measured, false)
})

Deno.test("divides the stretch's cost by the share of the week it used", () => {
  const request = (iso: string, output: number): Request => ({
    id: iso,
    at: at(iso),
    model: "claude-opus-5-5",
    usage: { ...ZERO, output },
  })
  const summary = summarise(
    [
      request("2026-12-01T00:00:00Z", 9_000_000),
      request("2026-12-02T00:00:00Z", 1_000_000),
      request("2026-12-03T00:00:00Z", 1_000_000),
      request("2026-12-04T00:00:00Z", 7_000_000),
    ],
    {
      start: at("2026-12-01T00:00:00Z"),
      end: at("2026-12-03T00:00:00Z"),
      startPercent: 10,
      endPercent: 30,
      measured: false,
    },
    PRICES,
  )
  assertEquals(summary.requests, 2)
  assertAlmostEquals(summary.cost, 40)
  assertAlmostEquals(summary.share, 0.2)
  assertAlmostEquals(summary.valuePerWeek!, 200)
  assertEquals(summary.outputPerWeek, 10_000_000)
})

Deno.test("reports unpriced models apart and leaves them out of the cost", () => {
  const summary = summarise(
    [
      {
        id: "a",
        at: 5,
        model: "claude-opus-5-5",
        usage: { ...ZERO, output: 1_000_000 },
      },
      { id: "b", at: 6, model: "mystery-1", usage: { ...ZERO, output: 10 } },
    ],
    { start: 0, end: 10, startPercent: 0, endPercent: 50, measured: false },
    PRICES,
  )
  assertAlmostEquals(summary.cost, 20)
  assertEquals(summary.unpriced, ["mystery-1"])
})

Deno.test("reads a Claude Code line with its 5-minute and 1-hour cache writes", () => {
  const line = JSON.stringify({
    type: "assistant",
    sessionId: "s1",
    timestamp: "2026-12-02T10:00:00.000Z",
    message: {
      id: "msg_1",
      model: "claude-opus-5-5",
      usage: {
        input_tokens: 2,
        cache_creation_input_tokens: 300,
        cache_read_input_tokens: 4_000,
        output_tokens: 50,
        output_tokens_details: { thinking_tokens: 20 },
        cache_creation: {
          ephemeral_5m_input_tokens: 100,
          ephemeral_1h_input_tokens: 200,
        },
      },
    },
  })
  assertEquals(claudeRequest(line), {
    id: "msg_1",
    at: at("2026-12-02T10:00:00.000Z"),
    model: "claude-opus-5-5",
    session: "s1",
    usage: {
      input: 2,
      cacheWrite5m: 100,
      cacheWrite1h: 200,
      cacheRead: 4_000,
      output: 50,
      thinking: 20,
    },
  })
})

Deno.test("reads Codex token counts as uncached input and skips repeated totals", () => {
  const event = (iso: string, total: number, percent: number) =>
    JSON.stringify({
      timestamp: iso,
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          total_token_usage: { total_tokens: total },
          last_token_usage: {
            input_tokens: 1_000,
            cached_input_tokens: 800,
            output_tokens: 30,
            reasoning_output_tokens: 10,
          },
        },
        rate_limits: {
          primary: {
            used_percent: percent,
            window_minutes: 10_080,
            resets_at: 1_797_000_000,
          },
        },
      },
    })
  const lines = [
    JSON.stringify({ type: "turn_context", payload: { model: "gpt-6.2-sol" } }),
    event("2026-12-05T00:00:00Z", 1_030, 3),
    event("2026-12-05T00:00:01Z", 1_030, 3),
    event("2026-12-05T00:01:00Z", 2_060, 4),
  ]
  const { requests, samples } = codexRequests("f", lines)
  assertEquals(requests.length, 2)
  assertEquals(requests[0].model, "gpt-6.2-sol")
  assertEquals(requests[0].usage, {
    ...ZERO,
    input: 200,
    cacheRead: 800,
    output: 30,
    thinking: 10,
  })
  assertEquals(samples.map((s) => s.percent), [3, 3, 4])
  assertEquals(samples[0].resetsAt, 1_797_000_000)
})

Deno.test("a Codex reading of a window that is not a week does not split the week", () => {
  const event = (
    iso: string,
    percent: number,
    minutes: number,
    reset: string,
  ) =>
    JSON.stringify({
      timestamp: iso,
      type: "event_msg",
      payload: {
        type: "token_count",
        rate_limits: {
          primary: {
            used_percent: percent,
            window_minutes: minutes,
            resets_at: at(reset) / 1000,
          },
        },
      },
    })
  const { samples } = codexRequests("f", [
    event("2026-12-15T02:00:00Z", 1, 10_080, "2026-12-22T01:18:00Z"),
    event("2026-12-16T06:33:00Z", 0, 0, "2026-12-16T06:33:00Z"),
    event("2026-12-19T21:42:00Z", 32, 10_080, "2026-12-22T01:18:00Z"),
  ])
  assertEquals(splitWindows(samples).length, 1)
  assertEquals(samples.map((s) => s.percent), [1, 32])
})

/** Encodes protobuf fields: numbers as varints, the rest as byte strings. */
function proto(...fields: [number, number | string | Uint8Array][]) {
  const out: number[] = []
  const varint = (n: number) => {
    while (n > 0x7f) {
      out.push((n & 0x7f) | 0x80)
      n = Math.floor(n / 128)
    }
    out.push(n)
  }
  for (const [field, value] of fields) {
    if (typeof value === "number") {
      varint(field << 3)
      varint(value)
    } else {
      const bytes = typeof value === "string"
        ? new TextEncoder().encode(value)
        : value
      varint((field << 3) | 2)
      varint(bytes.length)
      out.push(...bytes)
    }
  }
  return new Uint8Array(out)
}

Deno.test("counts every Antigravity model call of a turn once, by response id", () => {
  const usage = (response: string, output: number) =>
    proto([1, 7], [2, 100], [3, output], [5, 900], [7, response], [9, 4])
  const gen = (turn: string, response: string, model?: string) =>
    proto(
      [
        1,
        proto(
          [3, 7],
          [4, usage(response, 10)],
          ...(model ? [[19, model] as [number, string]] : []),
        ),
      ],
      [4, turn],
    )
  const gens = [
    gen("turn", "r1", "gemini-4-neon"),
    gen("turn", "r1", "gemini-4-neon"),
    gen("turn", "r2"),
  ]
  const steps = [
    proto([1, proto([1, 1_797_000_000])], [9, usage("r1", 10)], [12, "turn"]),
    proto([1, proto([1, 1_797_000_060])], [12, "turn"]),
  ]
  const calls = antigravityCalls(gens, steps, new Map())
  assertEquals(calls.map((c) => [c.id, c.model, c.at]), [
    ["r1", "gemini-4-neon", 1_797_000_000_000],
    ["r2", "gemini-4-neon", 1_797_000_060_000],
  ])
  assertEquals(calls[0].usage, {
    ...ZERO,
    input: 100,
    cacheRead: 900,
    output: 10,
    thinking: 4,
  })
})

Deno.test("an Antigravity database that reads slowly does not change the result", async () => {
  const call = (response: string, model?: string) =>
    proto([
      1,
      proto(
        [3, 7],
        [4, proto([2, 100], [3, 10], [7, response])],
        ...(model ? [[19, model] as [number, string]] : []),
      ),
    ])
  // Enum 7 is Neon in the first database and Hydrogen in the third.
  const databases: Record<string, Uint8Array[]> = {
    a: [call("r1", "gemini-4-neon")],
    b: [call("r2")],
    c: [call("r3", "gemini-4-hydrogen")],
    d: [call("r3", "gemini-4-carbon")],
    e: [call("r4")],
  }
  const read = (slow: string) =>
    antigravityRequests(Object.keys(databases), async (file) => {
      for (let i = 0; i < (file === slow ? 50 : 0); i++) await null
      return { gens: databases[file], steps: [] }
    })
  const expected = [
    ["r1", "gemini-4-neon"],
    ["r2", "gemini-4-neon"],
    ["r3", "gemini-4-hydrogen"],
    ["r4", "gemini-4-carbon"],
  ]
  for (const slow of Object.keys(databases)) {
    const requests = await read(slow)
    assertEquals(requests.map((r) => [r.id, r.model]), expected, slow)
  }
})

/** Runs the script as a command and returns what it printed. */
async function runScript(args: string[], env: Record<string, string> = {}) {
  const { stdout, stderr, success } = await new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", "scripts/plan-value.ts", ...args],
    env,
  }).output()
  const decode = (b: Uint8Array) => new TextDecoder().decode(b)
  assertEquals(success, true, decode(stderr))
  return { stdout: decode(stdout), stderr: decode(stderr) }
}

Deno.test("warns how many Antigravity databases could not be read, not about empty ones", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const gen = proto([
      1,
      proto(
        [3, 7],
        [4, proto([2, 100], [3, 10], [7, "r1"])],
        [19, "gemini-4-carbon"],
      ),
    ]).toHex()
    const step = proto(
      [1, proto([1, at("2026-12-16T10:00:00Z") / 1000])],
      [9, proto([7, "r1"])],
    ).toHex()
    // What sqlite3 printed for each kind of database, recorded from the real
    // one. The fake answers only a query that counts the tables first.
    await Deno.writeTextFile(
      `${dir}/sqlite3`,
      `#!/bin/sh
case "$3" in "select 't', count(*) from sqlite_master;"*) ;; *) exit 9 ;; esac
case "\${2##*/}" in
good.db) echo 't|2'; echo 'g|${gen}'; echo 's|${step}' ;;
empty.db) echo 't|0'; exit 1 ;;
corrupt.db) exit 1 ;;
partial.db) echo 't|1'; exit 1 ;;
esac
`,
    )
    await Deno.chmod(`${dir}/sqlite3`, 0o755)
    const run = async (names: string[]) => {
      const databases = await Deno.makeTempDir({ dir })
      for (const name of names) {
        await Deno.writeTextFile(`${databases}/${name}.db`, "")
      }
      return await runScript([
        "--json",
        "--only",
        "antigravity",
        "--antigravity",
        databases,
        "--since",
        "2026-12-01T00:00Z",
        "--agy-reading",
        "gemini-weekly@2026-12-17T00:00:00Z=0.5/2026-12-22T00:00:00Z",
      ], { PATH: `${dir}:${Deno.env.get("PATH")}` })
    }

    const bad = await run(["good", "empty", "corrupt", "partial"])
    assertStringIncludes(
      bad.stderr,
      "2 of 4 databases could not be read; the Antigravity numbers are too small",
    )
    assertEquals(JSON.parse(bad.stdout).windows[0].requests, 1)

    const clean = await run(["good", "empty"])
    assertEquals(
      clean.stderr.includes("could not be read"),
      false,
      clean.stderr,
    )
    assertEquals(JSON.parse(clean.stdout).windows[0].requests, 1)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("uses the longer of two copies of one Codex log, whichever folder comes first", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const event = (second: number, output: number) =>
      JSON.stringify({
        timestamp: `2026-12-16T10:00:0${second}Z`,
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: { total_tokens: second },
            last_token_usage: { input_tokens: 10, output_tokens: output },
          },
          rate_limits: {
            primary: {
              used_percent: second,
              window_minutes: 10_080,
              resets_at: 1_797_000_000,
            },
          },
        },
      })
    /** Writes one copy of the log into its own Codex folder. */
    const home = async (name: string, lines: string[]) => {
      await Deno.mkdir(`${dir}/${name}`)
      await Deno.writeTextFile(
        `${dir}/${name}/rollout-a.jsonl`,
        lines.join("\n"),
      )
      return `${dir}/${name}`
    }
    const full = [event(1, 30), event(2, 30), event(3, 30)]
    const whole = await home("whole", full)
    const cut = await home("cut", full.slice(0, 2))
    // Same size as `whole`, other token counts.
    const twin = await home("twin", [event(1, 70), event(2, 70), event(3, 70)])
    const window = async (first: string, second: string) => {
      const { stdout } = await runScript([
        "--json",
        "--only",
        "codex",
        "--codex",
        first,
        "--codex",
        second,
        "--since",
        "2026-12-15T00:00Z",
      ])
      const [w] = JSON.parse(stdout).windows
      return [w.requests, w.models.unknown.output]
    }

    // The first event opens the window, so two of the three requests count.
    assertEquals(await window(whole, cut), [2, 60])
    assertEquals(await window(cut, whole), [2, 60])
    // Equally long copies: the first folder's is used.
    assertEquals(await window(whole, twin), [2, 60])
    assertEquals(await window(twin, whole), [2, 140])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

/** A Claude Code transcript line of one model reply. */
function reply(session: string, id: string, output: number) {
  return JSON.stringify({
    type: "assistant",
    timestamp: "2026-12-16T10:00:00Z",
    sessionId: session,
    message: {
      id,
      model: "claude-opus-5-5",
      usage: { input_tokens: 7, output_tokens: output },
    },
  })
}

Deno.test("counts a Claude message copied into a second file once, at its larger output", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.writeTextFile(`${dir}/first.jsonl`, reply("s1", "m1", 10))
    await Deno.writeTextFile(`${dir}/second.jsonl`, reply("s1", "m1", 500))
    const { stdout } = await runScript([
      "--json",
      "--only",
      "claude",
      "--claude-projects",
      dir,
      "--claude-plan",
      `mine=${dir}`,
      "--since",
      "2026-12-15T00:00Z",
    ])
    const model = JSON.parse(stdout).unmatchedClaude.models["claude-opus-5-5"]
    assertEquals([model.requests, model.output], [1, 500])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("adds up every Claude request of one plan in its window", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.writeTextFile(
      `${dir}/session.jsonl`,
      [reply("s1", "m1", 10), reply("s1", "m2", 20), reply("s1", "m3", 40)]
        .join("\n"),
    )
    await Deno.writeTextFile(`${dir}/sessions.json`, `{"s1":"mine"}`)
    await Deno.writeTextFile(
      `${dir}/plan-usage-history.json`,
      JSON.stringify({
        samples: [
          { t: at("2026-12-16T09:00:00Z"), u: { sd: 0 } },
          { t: at("2026-12-16T11:00:00Z"), u: { sd: 50 } },
        ],
      }),
    )
    const { stdout } = await runScript([
      "--json",
      "--only",
      "claude",
      "--claude-projects",
      dir,
      "--claude-plan",
      `mine=${dir}`,
      "--claude-sessions",
      `${dir}/sessions.json`,
      "--since",
      "2026-12-15T00:00Z",
    ])
    const [w] = JSON.parse(stdout).windows
    assertEquals([w.requests, w.models["claude-opus-5-5"].output], [3, 70])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})
