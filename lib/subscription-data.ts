/**
 * The calculator's numbers for the Claude Code vs Antigravity vs Codex post
 * (#820), read from its dated data file. The measured parts (weekly limits,
 * cost per finished task) come from the file, checked when this module loads
 * so a malformed one fails the build. The plan facts (prices and API
 * credits) are the vendors' own, as of 16 December 2026, and the post links
 * each one. Server-only: the island gets the result as a prop.
 */
import { type } from "arktype"
import file from "../content/blog/data/claude-code-vs-antigravity-vs-codex.json" with {
  type: "json",
}
import type {
  PlanId,
  SubscriptionData,
  SubscriptionModel,
} from "./subscription-tasks.ts"

const plan = type({
  weeklyApiEquivalentUsd: "number > 0",
  weeksPerMonth: "number > 0",
  byModel: type({
    "[string]": { allInDualGateApiCostPerPassedTaskUsd: "number > 0" },
  }),
})

const economics = type({
  claudeIndividualUltra200: plan,
  antigravityGoogleAiUltra200: plan,
  codexChatGptPro200_fullWindow62: plan,
  codexChatGptPro200_astra63LowerBound: plan,
}).assert(file.subscription200Economics)

/** The tested models, most tasks per month first, as the post's chart. */
const MODELS: readonly Omit<SubscriptionModel, "costPerTask">[] = [
  { id: "hydrogen", label: "Hydrogen (medium)", plan: "antigravity" },
  { id: "opus", label: "Opus 5.5 (medium)", plan: "claude" },
  { id: "neon", label: "Neon (medium)", plan: "antigravity" },
  { id: "fable", label: "Fable 5.2 (medium)", plan: "claude" },
  { id: "astra", label: "Astra (medium)", plan: "codex" },
  { id: "carbon", label: "Carbon (medium)", plan: "antigravity" },
]

/** Each plan's measured weeks: Codex's full week, then its lower bound. */
const WEEKS: Record<PlanId, (typeof economics)[keyof typeof economics][]> = {
  claude: [economics.claudeIndividualUltra200],
  antigravity: [economics.antigravityGoogleAiUltra200],
  codex: [
    economics.codexChatGptPro200_fullWindow62,
    economics.codexChatGptPro200_astra63LowerBound,
  ],
}

function costPerTask(id: string, planId: PlanId): number {
  const cost = WEEKS[planId][0].byModel[id]
    ?.allInDualGateApiCostPerPassedTaskUsd
  if (cost === undefined) throw new Error(`no cost per task for "${id}"`)
  return cost
}

export const SUBSCRIPTION_DATA: SubscriptionData = {
  weeksPerMonth: economics.claudeIndividualUltra200.weeksPerMonth,
  plans: {
    claude: {
      plan: "Claude Ultra",
      harness: "Claude Code",
      projected: false,
      price: 200,
      credits: 200,
      weeklyApiUsd: WEEKS.claude.map((w) => w.weeklyApiEquivalentUsd),
    },
    antigravity: {
      plan: "Google AI Ultra 20x",
      harness: "Antigravity",
      // 2.65 days that used 38.44% of the Gemini pool, scaled to a week.
      projected: true,
      price: 199.99,
      credits: 100,
      weeklyApiUsd: WEEKS.antigravity.map((w) => w.weeklyApiEquivalentUsd),
    },
    codex: {
      plan: "ChatGPT Pro",
      harness: "Codex",
      projected: false,
      price: 200,
      credits: 200,
      weeklyApiUsd: WEEKS.codex.map((w) => w.weeklyApiEquivalentUsd),
    },
  },
  models: MODELS.map((m) => ({ ...m, costPerTask: costPerTask(m.id, m.plan) })),
}
