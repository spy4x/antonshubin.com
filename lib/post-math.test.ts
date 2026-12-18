import { assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  AGENT_ARMS,
  armInputs,
  cachedCallRatio,
  cachedShareMarkdown,
  cachedShareSentence,
  formatUsd,
  runsMarkdown,
  stepCost,
  stepCostSentence,
  stepVsRateMarkdown,
  tasksNeeded,
  tasksSentence,
} from "./post-math.ts"

Deno.test("the Opus call costs 2 − share/100 times as much, never less than Sonnet's", () => {
  assertEquals(cachedCallRatio(0), 2)
  assertEquals(cachedCallRatio(75), 1.25)
  assertEquals(cachedCallRatio(68), 1.32)
  assertEquals(cachedCallRatio(100), 1)
  assertEquals(cachedCallRatio(140), 1)
  assertEquals(cachedCallRatio(-5), 2)
})

Deno.test("the cached-share sentence says twice as much at 0%, the same at 100%, the ratio between", () => {
  assertEquals(
    cachedShareSentence(75),
    "At 75% cached reads, the same call costs 1.25× as much on Opus 5.5.",
  )
  assertEquals(
    cachedShareSentence(0),
    "At 0% cached reads, the same call costs twice as much on Opus 5.5 (the list-price ratio).",
  )
  assertEquals(
    cachedShareSentence(100),
    "At 100% cached reads, the same call costs the same on both models.",
  )
})

Deno.test("the cached-share fallback lists 0, 25, 50, 68, 75 and 100% against the ratio", () => {
  const rows = cachedShareMarkdown().split("\n").slice(2)
  assertEquals(rows, [
    "| 0% | 2.00× |",
    "| 25% | 1.75× |",
    "| 50% | 1.50× |",
    "| 68% | 1.32× |",
    "| 75% | 1.25× |",
    "| 100% | 1.00× |",
  ])
})

Deno.test("tasks needed is ⌈(2.8 × noise ÷ saving)² + 2⌉: 16 for the Trail post's 13% noise and 10% saving", () => {
  assertEquals(tasksNeeded(13, 10), 16)
  assertEquals(tasksNeeded(10, 10), 10)
  assertEquals(tasksNeeded(12, 5), 48)
  assertEquals(tasksNeeded(7, 5), 18)
  assertEquals(tasksNeeded(10, 14), 6)
})

Deno.test("tasks needed is never below 3, however small the noise against the saving", () => {
  assertEquals(tasksNeeded(1, 50), 3)
  assertEquals(tasksNeeded(10, 40), 3)
})

Deno.test("above 1,000 tasks the sentence stops giving a number", () => {
  assertEquals(
    tasksSentence(13, 10),
    "With runs that differ by 13%, you need 16 tasks to prove a 10% saving.",
  )
  assertEquals(tasksNeeded(30, 2), 1766)
  assertEquals(
    tasksSentence(30, 2),
    "More than 1,000 tasks. Cut the noise first, or look for a bigger saving.",
  )
})

Deno.test("the calculator's fallback crosses 7, 10 and 12% noise with 5, 10, 20 and 40% savings", () => {
  const table = runsMarkdown().split("\n").filter((l) => l.startsWith("|"))
  assertEquals(table, [
    "| Runs differ by | 5% saving | 10% saving | 20% saving | 40% saving |",
    "| --- | --- | --- | --- | --- |",
    "| 7% | 18 | 6 | 3 | 3 |",
    "| 10% | 34 | 10 | 4 | 3 |",
    "| 12% | 48 | 14 | 5 | 3 |",
  ])
})

const arm = (id: string) => {
  const found = AGENT_ARMS.find((a) => a.id === id)
  if (!found) throw new Error(`no arm ${id}`)
  return armInputs(found)
}
const carbon = arm("carbon")
const carbonCost = (multiplier: number, calls: number, fix: number) =>
  formatUsd(stepCost(carbon.pricePerCall, multiplier, calls, fix))

Deno.test("each preset reproduces its arm's measured cost per passed task", () => {
  const costs = AGENT_ARMS.map((a) => {
    const i = armInputs(a)
    return formatUsd(stepCost(i.pricePerCall, 1, i.callsPerRound, i.fixShare))
  })
  assertEquals(costs, ["$0.68", "$1.25", "$5.21", "$1.28", "$1.88", "$2.51"])
})

Deno.test("the arms' constants are the sums of the published raw data", async () => {
  const data = JSON.parse(
    await Deno.readTextFile(
      new URL(
        "../static/data/blog/neon-hydrogen-carbon-fable-agent-costs.json",
        import.meta.url,
      ),
    ),
  ) as {
    trajectories: {
      model: string
      rounds: { calls: number; costUsd: { total: number } }[]
    }[]
  }
  const sums = AGENT_ARMS.map((a) => {
    const rounds = data.trajectories
      .filter((t) => t.model === a.id)
      .flatMap((t) => t.rounds)
    const cost = rounds.reduce((s, r) => s + r.costUsd.total, 0)
    return {
      id: a.id,
      costUsd: Math.round(cost * 1e4) / 1e4,
      calls: rounds.reduce((s, r) => s + r.calls, 0),
      rounds: rounds.length,
    }
  })
  assertEquals(
    sums,
    AGENT_ARMS.map(({ id, costUsd, calls, rounds }) => ({
      id,
      costUsd,
      calls,
      rounds,
    })),
  )
})

Deno.test("the token price multiplier scales the bill at its minimum, default and maximum", () => {
  assertEquals(carbonCost(0.25, carbon.callsPerRound, carbon.fixShare), "$1.30")
  assertEquals(carbonCost(1, carbon.callsPerRound, carbon.fixShare), "$5.21")
  assertEquals(carbonCost(4, carbon.callsPerRound, carbon.fixShare), "$20.86")
})

Deno.test("calls per round scale the bill at their minimum and maximum", () => {
  assertEquals(carbonCost(1, 5, carbon.fixShare), "$0.66")
  assertEquals(carbonCost(1, 100, carbon.fixShare), "$13.20")
})

Deno.test("no failed review means one round; 90% failed means ten", () => {
  assertEquals(carbonCost(1, carbon.callsPerRound, 0), "$2.90")
  assertEquals(carbonCost(1, carbon.callsPerRound, 90), "$28.97")
})

Deno.test("values outside the sliders' ranges are clamped to the nearest end", () => {
  assertEquals(carbonCost(0, 1, -5), carbonCost(0.25, 5, 0))
  assertEquals(carbonCost(10, 500, 100), carbonCost(4, 100, 90))
})

Deno.test("the result names the measured model it matches", () => {
  assertEquals(
    stepCostSentence(5.2139),
    "At these settings a passed task costs $5.21, the same as Carbon's measured bill.",
  )
})

Deno.test("the result names the two measured models it falls between", () => {
  assertEquals(
    stepCostSentence(1.8387),
    "At these settings a passed task costs $1.84, between Opus 5.5 ($1.28) and Fable 5.2 ($1.88).",
  )
})

Deno.test("the result says when it beats or loses to all six models", () => {
  assertEquals(
    stepCostSentence(0.09),
    "At these settings a passed task costs $0.09, less than all six measured models.",
  )
  assertEquals(
    stepCostSentence(293.33),
    "At these settings a passed task costs $293.33, more than all six measured models.",
  )
})

Deno.test("the explorer's fallback lists each arm's inputs and measured bill", () => {
  const table = stepVsRateMarkdown().split("\n").filter((l) =>
    l.startsWith("|")
  )
  assertEquals(table, [
    "| Model | Price per call | Calls per round | Rounds that failed review | Cost per passed task |",
    "| --- | --- | --- | --- | --- |",
    "| Hydrogen | $0.018 | 29.5 | 23% | $0.68 |",
    "| Neon | $0.034 | 26.1 | 29% | $1.25 |",
    "| Carbon | $0.073 | 39.5 | 44% | $5.21 |",
    "| Opus 5.5 | $0.038 | 22.5 | 33% | $1.28 |",
    "| Fable 5.2 | $0.090 | 13.9 | 33% | $1.88 |",
    "| Astra | $0.044 | 38.4 | 33% | $2.51 |",
  ])
})
