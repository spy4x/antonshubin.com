/**
 * The numbers of the $200 plans post's calculator (#780), read from its dated
 * data file and checked when this module loads, so a malformed file fails the
 * build. Server-only: the island gets the result as a prop.
 */
import { type } from "arktype"
import file from "../content/blog/data/claude-codex-antigravity-200-plans.json" with {
  type: "json",
}
import type { PlanWeekData, PlanWeekLimit, PlanWeekModel } from "./plan-week.ts"

const { prices, windows } = type({
  prices: type({
    model: "string",
    input: "number > 0",
    "cacheWrite1h?": "number > 0",
    cacheRead: "number > 0",
    output: "number > 0",
    "from?": "string",
    "promptOver?": "number > 0",
  }).array(),
  windows: type({
    plan: "string",
    start: "string",
    status: "'measured' | 'projection' | 'floor'",
    "inResult?": "boolean",
    valuePerWeekUsd: "number > 0 | null",
    models: type({
      "[string]": {
        input: "number >= 0",
        cacheWrite5m: "number >= 0",
        cacheWrite1h: "number >= 0",
        cacheRead: "number >= 0",
        output: "number >= 0",
      },
    }),
  }).array(),
}).assert(file)

const MODELS: readonly Omit<PlanWeekModel, "price">[] = [
  { id: "claude-opus-5-5", label: "Opus 5.5" },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5" },
  { id: "claude-fable-5-2", label: "Fable 5.2" },
  { id: "gpt-6.3-astra", label: "GPT-6.3 Astra" },
  { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
  { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon" },
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
  { id: "gemini-4-helium", label: "Gemini Helium" },
]

/** The model's ordinary price today: the last one to take effect. */
function priceOf(id: string): PlanWeekModel["price"] {
  const p = prices.filter((x) => x.model === id && !x.promptOver)
    .sort((a, b) => (a.from ?? "").localeCompare(b.from ?? "")).at(-1)
  if (!p) throw new Error(`no price for "${id}"`)
  return {
    input: p.input,
    ...(p.cacheWrite1h && { cacheWrite: p.cacheWrite1h }),
    cacheRead: p.cacheRead,
    output: p.output,
  }
}

/** The weekly values of the windows behind the post's result, for one plan. */
function weeks(plan: string): number[] {
  const found = windows.filter((w) => w.inResult && w.plan.startsWith(plan))
  if (!found.length) throw new Error(`no window for "${plan}"`)
  return found.map((w) => w.valuePerWeekUsd!)
}

const mean = (values: number[]) =>
  values.reduce((sum, v) => sum + v, 0) / values.length

const PLANS: readonly PlanWeekLimit[] = [
  {
    id: "claude",
    short: "Claude",
    label: "Claude Ultra",
    weeklyUsd: mean(weeks("Claude plan")),
    basis: "average",
  },
  {
    id: "codex",
    short: "Codex",
    label: "ChatGPT Pro, in Codex",
    weeklyUsd: mean(weeks("Codex")),
    basis: "projected",
  },
  {
    id: "antigravity",
    short: "Antigravity",
    label: "Google AI Ultra 20x, in Antigravity",
    weeklyUsd: Math.max(...weeks("Antigravity, Gemini models")),
    basis: "floor",
  },
]

const START = "claude-opus-5-5"
const myWeek =
  windows.find((w) =>
    w.plan === "Claude plan 2" && w.start === "2026-12-02T11:00:00Z"
  )!.models[START]
const millions = (tokens: number) => Math.round(tokens / 10_000) / 100

export const PLAN_WEEK_DATA: PlanWeekData = {
  models: MODELS.map((m) => ({ ...m, price: priceOf(m.id) })),
  plans: PLANS,
  start: {
    model: START,
    tokens: {
      input: millions(myWeek.input),
      cacheWrite: millions(myWeek.cacheWrite5m + myWeek.cacheWrite1h),
      cacheRead: millions(myWeek.cacheRead),
      output: millions(myWeek.output),
    },
  },
}
