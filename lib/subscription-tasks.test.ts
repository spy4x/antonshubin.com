import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@^1"
import file from "../content/blog/data/claude-code-vs-antigravity-vs-codex.json" with {
  type: "json",
}
import { SUBSCRIPTION_DATA } from "./subscription-data.ts"
import {
  modelReading,
  resultSentence,
  subscriptionMarkdown,
} from "./subscription-tasks.ts"

const NONE = new Set<never>()

/** Every `byModel` entry of the data file, with the plan it sits under. */
const measured = Object.values(file.subscription200Economics).flatMap((p) =>
  Object.entries(p.byModel).map(([id, m]) => ({ id, ...m }))
)

Deno.test("at 1× and no credits, each model reads the data file's tasks per week and month and its cost per task on the plan", () => {
  assertEquals(SUBSCRIPTION_DATA.models.length, 6)
  for (const m of SUBSCRIPTION_DATA.models) {
    const r = modelReading(SUBSCRIPTION_DATA, m.id, 1, NONE)
    const rows = measured.filter((x) => x.id === m.id)
    assertEquals(r.week, rows.map((x) => x.passedTasksPerWeek), m.id)
    assertEquals(r.month, rows.map((x) => x.passedTasksPer200Month), m.id)
    assertEquals(
      r.perTask.map((c) => c.toFixed(3)),
      rows.map((x) => x.realOutOfPocketUsdPerPassedTask.toFixed(3)),
      m.id,
    )
  }
})

Deno.test("a task twice the size of mine halves the tasks a plan buys", () => {
  const one = modelReading(SUBSCRIPTION_DATA, "neon", 1, NONE)
  const two = modelReading(SUBSCRIPTION_DATA, "neon", 2, NONE)
  assertEquals(two.month, [3708])
  assert(Math.abs(two.perTask[0] - 2 * one.perTask[0]) < 0.0001)
})

Deno.test("counting a plan's API credits takes them off its price, and only for that plan's models", () => {
  const google = new Set(["antigravity"] as const)
  const neon = modelReading(SUBSCRIPTION_DATA, "neon", 1, google)
  assertEquals(neon.net, 99.99)
  assertEquals(neon.perTask[0].toFixed(4), (99.99 / 7416).toFixed(4))
  assertEquals(modelReading(SUBSCRIPTION_DATA, "opus", 1, google).net, 200)
  const claude = new Set(["claude"] as const)
  assertEquals(modelReading(SUBSCRIPTION_DATA, "opus", 1, claude).perTask, [0])
})

Deno.test("the result sentence names model and effort, and gives Codex as a range with a lower bound", () => {
  assertEquals(
    resultSentence(SUBSCRIPTION_DATA, "opus", 1, NONE),
    "Opus 5.5 (medium) on Claude Code: about 8,340 finished tasks a month (1,918 a week), from a limit worth $10,675 a month at API prices. Each one costs you $0.024 of the plan.",
  )
  assertStringIncludes(
    resultSentence(SUBSCRIPTION_DATA, "astra", 1, NONE),
    "about 1,651 to 3,167+ finished tasks a month (380 to 728+ a week)",
  )
  assertStringIncludes(
    resultSentence(SUBSCRIPTION_DATA, "astra", 1, NONE),
    "Each one costs you $0.063 to $0.121 of the plan.",
  )
  assertStringIncludes(
    resultSentence(SUBSCRIPTION_DATA, "fable", 1, new Set(["claude"])),
    "Each one costs you nothing, once the $200 of API credits pays the plan.",
  )
})

Deno.test("Antigravity's limit, projected from 2.65 days, is called projected next to every number drawn from it", () => {
  assertEquals(
    resultSentence(SUBSCRIPTION_DATA, "neon", 1, NONE),
    "Neon (medium) on Antigravity: about 7,416 finished tasks a month (1,706 a week), from a limit projected at $9,270 a month at API prices. Each one costs you $0.027 of the plan.",
  )
  const rows = subscriptionMarkdown(SUBSCRIPTION_DATA).split("\n")
  for (const id of ["Hydrogen", "Neon", "Carbon"]) {
    const row = rows.find((r) => r.startsWith(`| ${id} (medium)`))
    assertStringIncludes(row ?? "", "Antigravity (projected)", id)
  }
})

Deno.test("the Dev.to fallback is a three-column table with every model and its plan cost per task", () => {
  const md = subscriptionMarkdown(SUBSCRIPTION_DATA)
  const rows = md.split("\n").filter((l) => l.startsWith("|"))
  assertEquals(rows.length, 2 + 6)
  for (const row of rows) assertEquals(row.split("|").length - 2, 3, row)
  assertStringIncludes(
    md,
    "| Hydrogen (medium), Antigravity (projected) | 13,633 | $0.015 |",
  )
  assertStringIncludes(
    md,
    "| Astra (medium), Codex | 1,651 to 3,167+ | $0.063 to $0.121 |",
  )
})
