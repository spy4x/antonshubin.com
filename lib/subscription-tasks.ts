/**
 * The arithmetic of the Claude Code vs Antigravity vs Codex post's
 * calculator (#820): how many finished tasks a $200 plan's weekly limit buys,
 * and what each costs on the plan. It holds no numbers itself: the island
 * gets them from `lib/subscription-data.ts` as a prop, so the 338 KB data
 * file stays out of the browser bundle.
 */
import { formatCount } from "./post-math.ts"

export type PlanId = "claude" | "antigravity" | "codex"

/** One $200 plan: its price, its API credits and its measured weekly limit. */
export interface SubscriptionPlan {
  /** The plan's name, such as "Claude Ultra". */
  plan: string
  /** The coding agent it pays for, such as "Claude Code". */
  harness: string
  /** Its monthly price in dollars. */
  price: number
  /** The API credits it includes each month, in dollars. */
  credits: number
  /**
   * The weekly limit at API list prices: one measured week, or a full week
   * and then a lower bound from a week that reached only part of the meter.
   */
  weeklyApiUsd: readonly number[]
  /** True when the limit is projected from part of a week, not measured. */
  projected: boolean
}

/** One tested model, on the plan it ran on. */
export interface SubscriptionModel {
  id: string
  /** The name with its effort, such as "Opus 5.5 (medium)". */
  label: string
  plan: PlanId
  /** API list-price dollars per finished task, fix rounds included. */
  costPerTask: number
}

/** Everything the calculator reads. */
export interface SubscriptionData {
  weeksPerMonth: number
  plans: Readonly<Record<PlanId, SubscriptionPlan>>
  models: readonly SubscriptionModel[]
}

/** One model's numbers, one entry per measured week of its plan. */
export interface ModelReading {
  week: number[]
  month: number[]
  /** The limit's monthly worth at API prices. */
  apiMonth: number[]
  /** What one task costs on the plan: its price, less counted credits. */
  perTask: number[]
  /** The plan's price after the counted credits, never below zero. */
  net: number
}

/**
 * Reads `id` at a task `size` times mine, counting the API credits of the
 * plans in `credits` as money back. Tasks are the limit in API dollars over
 * the cost of one task in the same dollars, so the price list cancels out.
 */
export function modelReading(
  data: SubscriptionData,
  id: string,
  size: number,
  credits: ReadonlySet<PlanId>,
): ModelReading {
  const model = data.models.find((m) => m.id === id)
  if (!model) throw new Error(`unknown model "${id}"`)
  const plan = data.plans[model.plan]
  const cost = model.costPerTask * size
  const apiMonth = plan.weeklyApiUsd.map((w) => w * data.weeksPerMonth)
  const month = apiMonth.map((m) => Math.round(m / cost))
  const net = credits.has(model.plan)
    ? Math.max(0, Math.round((plan.price - plan.credits) * 100) / 100)
    : plan.price
  return {
    week: plan.weeklyApiUsd.map((w) => Math.round(w / cost)),
    month,
    apiMonth: apiMonth.map(Math.round),
    perTask: month.map((n) => net / n),
    net,
  }
}

/** `[1651, 3167]` → `1,651 to 3,167+`: a second value is a lower bound. */
function range(values: readonly number[], format: (n: number) => string) {
  return values.length === 1
    ? format(values[0])
    : `${format(values[0])} to ${format(values[1])}+`
}

/** Dollars per task with three decimals, cheapest first for a range. */
function perTaskText(values: readonly number[]): string {
  const [low, high] = [...values].sort((a, b) => a - b)
  const usd = (n: number) => `$${n.toFixed(3)}`
  return high === undefined ? usd(low) : `${usd(low)} to ${usd(high)}`
}

/** The plan's agent, marked "(projected)" when its limit is a projection. */
export function harnessLabel(plan: SubscriptionPlan): string {
  return plan.projected ? `${plan.harness} (projected)` : plan.harness
}

/** The calculator's result: tasks a month and a week, and the cost of one. */
export function resultSentence(
  data: SubscriptionData,
  id: string,
  size: number,
  credits: ReadonlySet<PlanId>,
): string {
  const model = data.models.find((m) => m.id === id)!
  const plan = data.plans[model.plan]
  const r = modelReading(data, id, size, credits)
  const cost = r.net === 0
    ? `nothing, once the $${plan.credits} of API credits pays the plan`
    : `${perTaskText(r.perTask)} of the plan`
  return `${model.label} on ${plan.harness}: about ${
    range(r.month, formatCount)
  } finished tasks a month (${
    range(r.week, formatCount)
  } a week), from a limit ${plan.projected ? "projected at" : "worth"} ${
    range(r.apiMonth, (n) => `$${formatCount(n)}`)
  } a month at API prices. Each one costs you ${cost}.`
}

/** What one task costs on the plan, for a model's row in the calculator. */
export function perTaskLabel(
  data: SubscriptionData,
  id: string,
  size: number,
  credits: ReadonlySet<PlanId>,
): string {
  const r = modelReading(data, id, size, credits)
  return r.net === 0 ? "$0" : perTaskText(r.perTask)
}

/** The calculator's Dev.to fallback: each model at my task size, no credits. */
export function subscriptionMarkdown(data: SubscriptionData): string {
  const none = new Set<PlanId>()
  return [
    "| Model, agent | Finished tasks per $200 month | Plan $ per task |",
    "| --- | --- | --- |",
    ...data.models.map((m) => {
      const r = modelReading(data, m.id, 1, none)
      return `| ${m.label}, ${harnessLabel(data.plans[m.plan])} | ${
        range(r.month, formatCount)
      } | ${perTaskText(r.perTask)} |`
    }),
  ].join("\n")
}
