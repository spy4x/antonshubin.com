import {
  assertAlmostEquals,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1"
import file from "../content/blog/data/claude-codex-antigravity-200-plans.json" with {
  type: "json",
}
import tasks from "../content/blog/data/claude-code-vs-antigravity-vs-codex.json" with {
  type: "json",
}
import { PLAN_WEEK_DATA } from "./plan-week-data.ts"
import {
  limitText,
  NEEDS_FIX,
  parseMillions,
  planWeekMarkdown,
  type PlanWeekModel,
  shareText,
  tokenKinds,
  weekAnnouncement,
  weekCost,
  weekSentence,
} from "./plan-week.ts"

const model = (id: string): PlanWeekModel =>
  PLAN_WEEK_DATA.models.find((m) => m.id === id)!
const plan = (id: string) => PLAN_WEEK_DATA.plans.find((p) => p.id === id)!
const ONE = { input: 1, cacheWrite: 1, cacheRead: 1, output: 1 }

Deno.test("a week costs each token kind at the model's own list price", () => {
  // Opus 5.5: $4 in, $8 for a one-hour cache write, $0.20 cached, $20 out.
  assertAlmostEquals(weekCost(model("claude-opus-5-5"), ONE), 32.2)
  assertAlmostEquals(
    weekCost(model("claude-opus-5-5"), { ...ONE, cacheRead: 1_000 }),
    232,
  )
})

Deno.test("a model that logs no cache writes has no field for them and charges none", () => {
  assertEquals(tokenKinds(model("gpt-6.3-astra")), [
    "input",
    "cacheRead",
    "output",
  ])
  assertAlmostEquals(
    weekCost(model("gpt-6.3-astra"), { ...ONE, cacheWrite: 500 }),
    48.4,
  )
})

Deno.test("Gemini 4 Carbon takes the price in force since 1 December", () => {
  assertEquals(model("gemini-4-carbon").price.output, 20)
})

Deno.test("Opus 5.6 and Sonnet 5.6 cost what 5.5 costs, as the calculator says", () => {
  const price = (id: string) => {
    const p = file.prices.find((x) => x.model === id)!
    return [p.input, p.cacheWrite5m, p.cacheWrite1h, p.cacheRead, p.output]
  }
  assertEquals(price("claude-opus-5-6"), price("claude-opus-5-5"))
  assertEquals(price("claude-sonnet-5-6"), price("claude-sonnet-5-5"))
})

Deno.test("each plan's weekly limit is the average, the projection or the floor of its windows", () => {
  assertEquals(PLAN_WEEK_DATA.plans.map(limitText), [
    "about $2,334",
    "a projected $2,227",
    "at least $2,236",
  ])
})

Deno.test("a share is worded by how its plan was measured, a floor as at most", () => {
  assertEquals(
    shareText({ ...plan("claude"), weeklyUsd: 2_000 }, 1_000),
    "about 50%",
  )
  assertEquals(
    shareText({ ...plan("codex"), weeklyUsd: 2_000 }, 1_000),
    "a projected 50%",
  )
  assertEquals(
    shareText({ ...plan("antigravity"), weeklyUsd: 2_000 }, 1_000),
    "at most 50%",
  )
  // A bound rounds away from the claim it makes: 50.05% is not "at most 50%".
  assertEquals(
    shareText({ ...plan("antigravity"), weeklyUsd: 2_000 }, 1_001),
    "at most 51%",
  )
})

Deno.test("no tokens use 0% of a plan, and a small week reads under 1%", () => {
  assertEquals(shareText(plan("claude"), 0), "about 0%")
  assertEquals(shareText(plan("codex"), 1), "a projected under 1%")
})

Deno.test("a token field reads grouped digits and empty, and refuses what is not a number in range", () => {
  assertEquals(parseMillions(" 4,201.88 "), 4_201.88)
  assertEquals(parseMillions(".5"), 0.5)
  assertEquals(parseMillions(""), 0)
  assertEquals(parseMillions("1000000"), 1_000_000)
  for (
    const bad of [
      "-1",
      "abc",
      "1e9",
      "Infinity",
      "NaN",
      "1.2.3",
      ".",
      "1000001",
      "9".repeat(400),
    ]
  ) {
    assertEquals(parseMillions(bad), null, bad)
  }
})

Deno.test("a token field reads thousands marks and a decimal comma, and refuses what reads two ways", () => {
  const rows: [string, number | null][] = [
    ["4,200", 4_200],
    ["1,000,000", 1_000_000],
    ["4,201.88", 4_201.88],
    ["4 200", 4_200],
    ["4 201,88", 4_201.88],
    ["4 201.88", 4_201.88],
    ["4\u00a0201,88", 4_201.88],
    ["4\u202f201,88", 4_201.88],
    ["1.234,5", 1_234.5],
    ["4,2", 4.2],
    ["12,5", 12.5],
    ["0,570", 0.57],
    ["1234,567", 1_234.567],
    [",5", 0.5],
    ["4,", 4],
    ["4,20", 4.2],
    ["4.2", 4.2],
    ["1.234", 1.234],
    ["4.", 4],
    ["4 2", null],
    ["4, 200", null],
    ["1,234,5", null],
    ["1,2,3", null],
    ["4,2.5", null],
    ["1.234.567", null],
    ["1,234.5,6", null],
    ["12,34,567", null],
    ["0.570,5", null],
    [",", null],
    [".", null],
    ["1,000,001", null],
    [`${"9".repeat(100_000)}x`, null],
    [`1${",000".repeat(25_000)}x`, null],
  ]
  for (const [text, millions] of rows) {
    assertEquals(parseMillions(text), millions, text.slice(0, 20))
  }
})

Deno.test("the announcement gives the cost and each plan's share by its short name, or says to fix a number", () => {
  const { plans } = PLAN_WEEK_DATA
  assertEquals(
    weekAnnouncement(plans, 2_332.86),
    "$2,332.86 on the API. Claude about 100%, Codex a projected 105%, Antigravity at most 105%.",
  )
  assertEquals(weekAnnouncement(plans, null), NEEDS_FIX)
})

Deno.test("the calculator opens on my own Opus week, whose cost is close to the data file's", () => {
  const { start } = PLAN_WEEK_DATA
  assertEquals(start.tokens, {
    input: 0.57,
    cacheWrite: 120.65,
    cacheRead: 4_201.88,
    output: 26.25,
  })
  const m = model(start.model)
  // Every cache write at the one-hour price: a little over the row's $2,310.09.
  assertEquals(
    weekSentence(m, weekCost(m, start.tokens)),
    "That week of Opus 5.5 costs $2,332.86 on the API.",
  )
})

Deno.test("the Dev.to fallback compares my week with all three plans", () => {
  assertEquals(planWeekMarkdown(PLAN_WEEK_DATA).split("\n").slice(4), [
    "| Claude Ultra | about $2,334 | about 100% |",
    "| ChatGPT Pro, in Codex | a projected $2,227 | a projected 105% |",
    "| Google AI Ultra 20x, in Antigravity | at least $2,236 | at most 105% |",
  ])
})

Deno.test("the post quotes the limits and the task counts its data gives", async () => {
  const post = (await Deno.readTextFile(
    "content/blog/claude-codex-antigravity-200-plans.md",
  )).replace(/\s+/g, " ")
  const economics = tasks.subscription200Economics
  const { weeksPerMonth } = economics.claudeIndividualUltra200
  const monthly = (
    id: string,
    usdPerTask: number,
    round: (n: number) => number = Math.round,
  ) =>
    round(plan(id).weeklyUsd * weeksPerMonth / usdPerTask)
      .toLocaleString("en-US")
  const opus = economics.claudeIndividualUltra200.byModel.opus
  const neon = economics.antigravityGoogleAiUltra200.byModel.neon
  const astra = economics.codexChatGptPro200_fullWindow62.byModel.astra
  for (
    const figure of [
      ...PLAN_WEEK_DATA.plans.map(limitText),
      `about ${monthly("claude", opus.allInDualGateApiCostPerPassedTaskUsd)};`,
      `at least ${
        monthly(
          "antigravity",
          neon.allInDualGateApiCostPerPassedTaskUsd,
          Math.floor,
        )
      };`,
      `a projected ${
        monthly("codex", astra.allInDualGateApiCostPerPassedTaskUsd)
      }]`,
    ]
  ) assertStringIncludes(post, figure)
})
