/**
 * The arithmetic behind the posts' interactive components (#537), kept apart
 * from the islands so the numbers a reader sees, the Dev.to fallback tables
 * and the tests all come from the same functions.
 */

/**
 * How many times as much one agent call costs on Opus 5.5 as on Sonnet 5,
 * when cached reads are `share` percent of Sonnet's bill. Cached reads cost
 * the same on both models and everything else twice as much, so the ratio is
 * `2 − share / 100`: 2 with no cached reads, 1 when the whole bill is cached
 * reads. A share outside 0–100 is clamped, so Opus is never cheaper.
 */
export function cachedCallRatio(share: number): number {
  const s = Math.min(100, Math.max(0, share))
  return (200 - s) / 100
}

/** The ratio as the component prints it: `1.25×`. */
export function formatRatio(ratio: number): string {
  return `${ratio.toFixed(2)}×`
}

/**
 * The sentence the cached-share figure states for `share` percent: twice as
 * much at 0%, the same at 100%, and the ratio with two decimals in between.
 */
export function cachedShareSentence(share: number): string {
  const at = `At ${share}% cached reads, the same call costs`
  if (share <= 0) {
    return `${at} twice as much on Opus 5.5 (the list-price ratio).`
  }
  if (share >= 100) return `${at} the same on both models.`
  return `${at} ${formatRatio(cachedCallRatio(share))} as much on Opus 5.5.`
}

/** The cached shares the Dev.to table lists: the ends, the quarters, 68 and 75. */
export const CACHED_SHARE_TABLE = [0, 25, 50, 68, 75, 100] as const

/** The cached-share figure's Dev.to fallback: one row per share in the table. */
export function cachedShareMarkdown(): string {
  return [
    "| Cached reads, as a share of the bill | Opus 5.5 cost per call, against Sonnet 5 |",
    "| --- | --- |",
    ...CACHED_SHARE_TABLE.map((s) =>
      `| ${s}% | ${formatRatio(cachedCallRatio(s))} |`
    ),
  ].join("\n")
}

/** Above this many tasks the calculator stops giving a number. */
export const TASKS_LIMIT = 1000

/**
 * How many tasks a with-and-without test needs to show a `saving` (in %)
 * when two identical runs differ by `noise` (in %), at 95% confidence and
 * 80% power: n = ⌈(2.8 × noise ÷ saving)² + 2⌉. 2.8 is 1.96 + 0.84, the two
 * normal quantiles; the +2 is Guenther's small-sample correction, which also
 * keeps n at 3 or more, so the answer never claims one task is enough.
 *
 * Noise and saving are whole percents (the sliders' steps), so the formula
 * runs on integers, (784 × noise² + 200 × saving²) ÷ (100 × saving²), so a
 * whole result can never be pushed up by a float rounding error in 2.8.
 */
export function tasksNeeded(noise: number, saving: number): number {
  const s2 = 100 * saving * saving
  const top = 784 * noise * noise + 2 * s2
  return Math.ceil(top / s2)
}

/** `1234` → `1,234`, the same on the server and in every browser. */
export function formatCount(n: number): string {
  return n.toLocaleString("en-US")
}

/** The calculator's result sentence. */
export function tasksSentence(noise: number, saving: number): string {
  const n = tasksNeeded(noise, saving)
  if (n > TASKS_LIMIT) {
    return `More than ${
      formatCount(TASKS_LIMIT)
    } tasks. Cut the noise first, or look for a bigger saving.`
  }
  return `With runs that differ by ${noise}%, you need ${
    formatCount(n)
  } tasks to prove a ${saving}% saving.`
}

/** The noise levels and savings the calculator's Dev.to table crosses. */
export const RUNS_TABLE = {
  noise: [7, 10, 12],
  saving: [5, 10, 20, 40],
} as const

/** The calculator's Dev.to fallback: tasks needed, noise by saving. */
export function runsMarkdown(): string {
  return [
    "Tasks needed, at 95% confidence and 80% power:",
    "",
    `| Runs differ by | ${
      RUNS_TABLE.saving.map((s) => `${s}% saving`).join(" | ")
    } |`,
    `| --- |${RUNS_TABLE.saving.map(() => " --- |").join("")}`,
    ...RUNS_TABLE.noise.map((noise) =>
      `| ${noise}% | ${
        RUNS_TABLE.saving.map((s) => tasksNeeded(noise, s)).join(" | ")
      } |`
    ),
    "",
    "n = ⌈(2.8 × noise ÷ saving)² + 2⌉, never below 3.",
  ].join("\n")
}

/** One model's measured totals over the ten tasks, all rounds included. */
export interface AgentArm {
  id: string
  label: string
  costUsd: number
  calls: number
  rounds: number
}

/** Tasks each arm ran; every round past the tenth is a fix round. */
export const AGENT_TASKS = 10

/**
 * The six arms of the Gemini 4 / Claude / GPT run, summed from
 * `static/data/blog/neon-hydrogen-carbon-fable-agent-costs.json`.
 */
export const AGENT_ARMS: readonly AgentArm[] = [
  {
    id: "hydrogen",
    label: "Hydrogen",
    costUsd: 6.8016,
    calls: 383,
    rounds: 13,
  },
  { id: "neon", label: "Neon", costUsd: 12.4927, calls: 366, rounds: 14 },
  { id: "carbon", label: "Carbon", costUsd: 52.1392, calls: 711, rounds: 18 },
  { id: "opus", label: "Opus 5.5", costUsd: 12.7823, calls: 337, rounds: 15 },
  { id: "fable", label: "Fable 5.2", costUsd: 18.8112, calls: 209, rounds: 15 },
  { id: "astra", label: "Astra", costUsd: 25.1491, calls: 576, rounds: 15 },
]

/** The explorer's slider ranges; `stepCost` clamps to them. */
export const STEP_LIMITS = {
  multiplier: { min: 0.25, max: 4, step: 0.25 },
  calls: { min: 5, max: 100, step: 1 },
  fix: { min: 0, max: 90, step: 1 },
} as const

/**
 * An arm's three explorer inputs: what one call costs, how many calls a
 * round takes, and the percentage of rounds that failed review.
 */
export function armInputs(arm: AgentArm): {
  pricePerCall: number
  callsPerRound: number
  fixShare: number
} {
  return {
    pricePerCall: arm.costUsd / arm.calls,
    callsPerRound: arm.calls / arm.rounds,
    fixShare: (arm.rounds - AGENT_TASKS) / arm.rounds * 100,
  }
}

const clamp = (n: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, n))

/**
 * Cost of one passed task: price per call × multiplier × calls per round ×
 * expected rounds. A round fails review with probability `fixShare` percent,
 * so a task takes 1 ÷ (1 − fixShare ÷ 100) rounds on average. With an arm's
 * own inputs and multiplier 1 this is its measured bill over ten tasks.
 * Multiplier, calls and share outside the slider ranges are clamped.
 */
export function stepCost(
  pricePerCall: number,
  multiplier: number,
  callsPerRound: number,
  fixShare: number,
): number {
  const m = clamp(multiplier, STEP_LIMITS.multiplier)
  const calls = clamp(callsPerRound, STEP_LIMITS.calls)
  const p = clamp(fixShare, STEP_LIMITS.fix) / 100
  return pricePerCall * m * calls / (1 - p)
}

/** Dollars with two decimals and thousands separators: `$1,234.50`. */
export function formatUsd(usd: number): string {
  return `$${
    usd.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }`
}

const armCost = (arm: AgentArm) => arm.costUsd / AGENT_TASKS

/**
 * The explorer's result: the cost of a passed task, placed against the six
 * measured bills. Within half a cent of one, it names that model.
 */
export function stepCostSentence(cost: number): string {
  const start = `At these settings a passed task costs ${formatUsd(cost)}`
  const sorted = [...AGENT_ARMS].sort((a, b) => armCost(a) - armCost(b))
  const same = sorted.find((a) => Math.abs(armCost(a) - cost) < 0.005)
  if (same) return `${start}, the same as ${same.label}'s measured bill.`
  const upper = sorted.findIndex((a) => armCost(a) > cost)
  if (upper === 0) return `${start}, less than all six measured models.`
  if (upper === -1) return `${start}, more than all six measured models.`
  const lo = sorted[upper - 1]
  const hi = sorted[upper]
  return `${start}, between ${lo.label} (${
    formatUsd(armCost(lo))
  }) and ${hi.label} (${formatUsd(armCost(hi))}).`
}

/** One arm's inputs and bill, formatted for the table and its fallback. */
export function armRow(arm: AgentArm): string[] {
  const i = armInputs(arm)
  return [
    arm.label,
    `$${i.pricePerCall.toFixed(3)}`,
    i.callsPerRound.toFixed(1),
    `${Math.round(i.fixShare)}%`,
    formatUsd(armCost(arm)),
  ]
}

/** Column headings of the explorer's arms table. */
export const ARM_COLUMNS = [
  "Model",
  "Price per call",
  "Calls per round",
  "Rounds that failed review",
  "Cost per passed task",
] as const

/** The explorer's Dev.to fallback: each arm's inputs and measured bill. */
export function stepVsRateMarkdown(): string {
  return [
    "Measured on ten tasks, all rounds included:",
    "",
    `| ${ARM_COLUMNS.join(" | ")} |`,
    `|${ARM_COLUMNS.map(() => " --- |").join("")}`,
    ...AGENT_ARMS.map((a) => `| ${armRow(a).join(" | ")} |`),
    "",
    "Cost per passed task = price per call × calls per round ÷ (1 − failed share).",
  ].join("\n")
}
