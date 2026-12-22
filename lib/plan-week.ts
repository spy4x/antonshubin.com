/**
 * The arithmetic of the $200 plans post's calculator (#780): what a week of
 * tokens costs at API list prices, and what share of each plan's weekly limit
 * those dollars are. It holds no numbers itself: the island gets them from
 * `lib/plan-week-data.ts` as a prop, so the data file stays out of the browser
 * bundle.
 */
import { formatCount, formatUsd } from "./post-math.ts"

/** A week's tokens by kind, in millions. */
export interface WeekTokens {
  input: number
  cacheWrite: number
  cacheRead: number
  output: number
}

export type TokenKind = keyof WeekTokens

/** One model's list price in dollars per million tokens. */
export interface PlanWeekModel {
  id: string
  label: string
  /** No `cacheWrite` when the model's agent logs no cache writes. */
  price: Omit<WeekTokens, "cacheWrite"> & { cacheWrite?: number }
}

/** One plan's weekly limit in API dollars. */
export interface PlanWeekLimit {
  id: string
  label: string
  /** The name where there is room for one word. */
  short: string
  weeklyUsd: number
  /**
   * `average`: the mean of several windows. `projected`: scaled up from part
   * of a week. `floor`: a whole week whose closing percentage nobody read, so
   * the limit is worth at least this much.
   */
  basis: "average" | "projected" | "floor"
}

/** Everything the calculator reads. */
export interface PlanWeekData {
  models: readonly PlanWeekModel[]
  plans: readonly PlanWeekLimit[]
  /** The week it opens on: Opus 5.5 on Claude plan 2, 2 to 8 December. */
  start: { model: string; tokens: WeekTokens }
}

/** The most a field takes, in millions: a trillion tokens in a week. */
export const MAX_MILLIONS = 1_000_000

/**
 * Reads what someone typed into a token field. Empty means none. Thousands may
 * be grouped by commas or spaces, or by dots when a decimal comma follows, and
 * a comma that does not group thousands is the decimal mark. `1.234` stays
 * 1.234, because the page writes decimals with a dot. `null` for anything else
 * that is not a plain number from 0 to {@link MAX_MILLIONS}.
 */
export function parseMillions(text: string): number | null {
  const typed = text.trim()
  if (typed === "") return 0
  const digits = /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(typed)
    ? typed.replaceAll(",", "")
    : /^[1-9]\d{0,2}(\s\d{3})+([.,]\d*)?$/.test(typed)
    ? typed.replace(/\s/g, "").replace(",", ".")
    : /^[1-9]\d{0,2}(\.\d{3})+,\d*$/.test(typed)
    ? typed.replaceAll(".", "").replace(",", ".")
    : typed.replace(",", ".")
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(digits)) return null
  const n = Number(digits)
  return n <= MAX_MILLIONS ? n : null
}

/** The token kinds `model` has a price for, in the order of the fields. */
export function tokenKinds(model: PlanWeekModel): TokenKind[] {
  const kinds: TokenKind[] = ["input", "cacheWrite", "cacheRead", "output"]
  return kinds.filter((k) => model.price[k] !== undefined)
}

/** What the week's tokens cost at the model's API list prices. */
export function weekCost(model: PlanWeekModel, tokens: WeekTokens): number {
  return tokenKinds(model).reduce(
    (sum, k) => sum + tokens[k] * model.price[k]!,
    0,
  )
}

/** The calculator's result: what the week costs at API list prices. */
export function weekSentence(model: PlanWeekModel, cost: number): string {
  return `That week of ${model.label} costs ${formatUsd(cost)} on the API.`
}

/**
 * The share of a plan's weekly limit that `cost` is, in words that say how far
 * to trust it: a floor under the limit is a ceiling over the share, so it
 * rounds up.
 */
export function shareText(plan: PlanWeekLimit, cost: number): string {
  const percent = cost / plan.weeklyUsd * 100
  const whole = plan.basis === "floor"
    ? Math.ceil(percent)
    : Math.round(percent)
  const share = percent > 0 && percent < 1
    ? "under 1%"
    : `${formatCount(whole)}%`
  if (plan.basis === "floor") return `at most ${share}`
  if (plan.basis === "projected") return `a projected ${share}`
  return `about ${share}`
}

/** What the calculator says instead of a result while a field is wrong. */
export const NEEDS_FIX =
  "One of the numbers needs a fix before I can add them up."

/** What a screen reader hears: the cost and every plan's share of it. */
export function weekAnnouncement(
  plans: readonly PlanWeekLimit[],
  cost: number | null,
): string {
  if (cost === null) return NEEDS_FIX
  const shares = plans.map((p) => `${p.short} ${shareText(p, cost)}`)
  return `${formatUsd(cost)} on the API. ${shares.join(", ")}.`
}

/** What a full week of the plan holds, marked the same way; a floor rounds down. */
export function limitText(plan: PlanWeekLimit): string {
  const round = plan.basis === "floor" ? Math.floor : Math.round
  const usd = `$${formatCount(round(plan.weeklyUsd))}`
  if (plan.basis === "floor") return `at least ${usd}`
  if (plan.basis === "projected") return `a projected ${usd}`
  return `about ${usd}`
}

/** The calculator's Dev.to fallback: my own week against each plan. */
export function planWeekMarkdown(data: PlanWeekData): string {
  const model = data.models.find((m) => m.id === data.start.model)!
  const cost = weekCost(model, data.start.tokens)
  return [
    `My week of ${model.label}, ${formatUsd(cost)} at API list prices:`,
    "",
    "| Plan | A full week is worth | My week uses |",
    "| --- | --- | --- |",
    ...data.plans.map((p) =>
      `| ${p.label} | ${limitText(p)} | ${shareText(p, cost)} |`
    ),
  ].join("\n")
}
