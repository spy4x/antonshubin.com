import { assert, assertEquals, assertThrows } from "./asserts.ts"
import {
  changePercent,
  formatChange,
  noisePercent,
  oneDecimal,
  summarizeRound,
  summarySentence,
  taskCostMarkdown,
  type TaskRun,
  TRAIL_CODE_DATA,
} from "./task-cost.ts"
import { readTaskCostData } from "./task-cost-check.ts"

const run = (
  without: number,
  withMap: number,
  extra: Partial<TaskRun> = {},
) => ({
  pr: 1,
  task: "Task",
  without,
  with: withMap,
  minWithout: 1,
  minWith: 1,
  mapCalls: 0,
  reviewWithout: "pass 1/1",
  reviewWith: "pass 1/1",
  ...extra,
})

Deno.test("the pull round adds up to the post's numbers: 3.9% cheaper on 9 comparable tasks, 7 map calls", () => {
  const s = summarizeRound(TRAIL_CODE_DATA.pull)
  assertEquals(s.comparable, 9)
  assertEquals(s.tasks, 10)
  assertEquals([s.without, s.with], [22.29, 21.42])
  assertEquals(formatChange(s.change), "−3.9%")
  assertEquals(s.mapCalls, 7)
})

Deno.test("the push round adds up to the post's numbers: 10.5% cheaper on 10 tasks, no map calls", () => {
  const s = summarizeRound(TRAIL_CODE_DATA.push)
  assertEquals(s.comparable, 10)
  assertEquals(formatChange(s.change), "−10.5%")
  assertEquals(s.mapCalls, 0)
})

Deno.test("the noise is the spread of the per-task change, about 13% in both rounds", () => {
  assertEquals(noisePercent(TRAIL_CODE_DATA.pull), 13)
  assertEquals(noisePercent(TRAIL_CODE_DATA.push), 13)
})

Deno.test("an excluded task counts its map calls but not its cost", () => {
  const s = summarizeRound([
    run(1, 2, { excluded: "stopped early", mapCalls: 4 }),
    run(1, 0.9),
    run(1, 1.1),
    run(1, 1),
  ])
  assertEquals(s.comparable, 3)
  assertEquals([s.without, s.with], [3, 3])
  assertEquals(s.mapCalls, 4)
})

Deno.test("the summary sentence says inside the noise when the total change is smaller than it", () => {
  assertEquals(
    summarySentence(summarizeRound(TRAIL_CODE_DATA.pull)),
    "3.9% cheaper in total on 9 comparable tasks, inside the −13% to +13% noise, so it proves nothing. 7 map calls in 10 tasks.",
  )
})

Deno.test("the summary sentence says above the noise when the change beats it", () => {
  // Every task 30% cheaper, give or take 2%: a spread of 2%, a 30% saving.
  const s = summarizeRound([run(1, 0.68), run(1, 0.7), run(1, 0.72)])
  assertEquals(s.noise, 2)
  assertEquals(
    summarySentence(s),
    "30% cheaper in total on 3 comparable tasks, above the ±2% noise. 0 map calls in 3 tasks.",
  )
})

Deno.test("a dearer total and a single map call read as such", () => {
  const s = summarizeRound([
    run(1, 1.05, { mapCalls: 1 }),
    run(1, 0.95),
    run(1, 1.3),
  ])
  assert(s.change > 0)
  assertEquals(
    summarySentence(s),
    "10% dearer in total on 3 comparable tasks, inside the −18% to +18% noise, so it proves nothing. 1 map call in 3 tasks.",
  )
})

Deno.test("each round's fallback table has a row per task, the excluded one with its reason, and the total", () => {
  const md = taskCostMarkdown("pull")
  const rows = md.split("\n").filter((l) =>
    l.startsWith("| ") && !l.startsWith("| Task") && !l.startsWith("| ---")
  )
  assertEquals(rows.length, 11)
  assert(rows[0].includes("| not compared: different judgment;"), rows[0])
  assert(
    rows[6].startsWith("| Cache static assets | $1.92 | $2.42 | +26% | 0 |"),
    rows[6],
  )
  assertEquals(
    rows.at(-1),
    "| **All 9 comparable tasks** | **$22.29** | **$21.42** | **−3.9%** | **7** |",
  )
  assert(md.endsWith("7 map calls in 10 tasks."), md)
})

Deno.test("a malformed data file throws naming the file", () => {
  const broken = structuredClone(TRAIL_CODE_DATA) as unknown as {
    pull: Record<string, unknown>[]
  }
  broken.pull[0].with = "1.24"
  assertThrows(
    () => readTaskCostData(broken),
    Error,
    "trail-code-claude-code-test.json",
  )
})

// The post's prose and calculator, tied to the data: a number typed in
// the post must be the one the data file adds up to.

/** The post's whole text, whitespace collapsed so line wraps do not matter. */
const POST = Deno.readTextFileSync(
  "libs/server/blog/old-posts/trail-code-claude-code-test.md",
)
  .replace(/\s+/g, " ")

/** Asserts the post says `text`, word for word. */
function says(text: string) {
  assert(POST.includes(text), `the post does not say: ${text}`)
}

const PULL = summarizeRound(TRAIL_CODE_DATA.pull)
const PUSH = summarizeRound(TRAIL_CODE_DATA.push)

/** A round's total change as the prose writes it: `3.9% less`. */
const totalChange = (s: typeof PULL) =>
  `${Math.abs(oneDecimal(s.change))}% ${s.change < 0 ? "less" : "more"}`

Deno.test("the post's round 1 prose matches the data: tasks, map calls, total and per-task range", () => {
  const changes = TRAIL_CODE_DATA.pull.filter((r) => !r.excluded).map((r) =>
    Math.round(changePercent(r.without, r.with))
  )
  says(
    `Over ${PULL.tasks} tasks the agents made **${PULL.mapCalls} map calls**`,
  )
  says(
    `On the ${PULL.comparable} comparable tasks, the runs with the map cost ${
      totalChange(PULL)
    } in total, and the per-task change swung from ${-Math.min(
      ...changes,
    )}% cheaper to ${Math.max(...changes)}% dearer.`,
  )
  says(
    `over ${PULL.tasks} tasks: ${PULL.mapCalls} map calls in one mode, none in the other.`,
  )
})

Deno.test("the post's round 2 prose matches the data: total, time and no map calls", () => {
  const comparable = TRAIL_CODE_DATA.push.filter((r) => !r.excluded)
  const minutes = (key: "minWithout" | "minWith") => comparable.reduce((sum, r) => sum + r[key], 0)
  const time = Math.round(
    changePercent(minutes("minWithout"), minutes("minWith")),
  )
  assertEquals(PUSH.mapCalls, 0)
  says("The agents made zero map calls.")
  says(
    `The push runs cost ${totalChange(PUSH)} in total and took ${-time}% less time.`,
  )
  says(
    `Not sure if ${Math.abs(oneDecimal(PUSH.change))}% cheaper, or just noise`,
  )
})

Deno.test("the post's hook and review counts match the data's pushed and review fields", () => {
  const runs = TRAIL_CODE_DATA.push
  const pushed = runs.filter((r) => (r.pushed ?? 0) > 0)
  const passed = (key: "reviewWithout" | "reviewWith") =>
    runs.filter((r) => r[key].startsWith("pass")).length
  says(`matched only ${pushed.length} of ${runs.length} issue-sized briefs`)
  says(
    `"no strong match for this prompt" on ${
      runs.length - pushed.length
    } of the ${runs.length} briefs.`,
  )
  says(
    `${passed("reviewWith")} of ${runs.length} passed, against ${
      passed("reviewWithout")
    } of ${runs.length} without the map.`,
  )
  // The two briefs the hook sent code for, dearer one first.
  const [dearer, cheaper] = pushed.map((r) => Math.round(changePercent(r.without, r.with))).sort((
    a,
    b,
  ) => b - a)
  assertEquals(pushed.length, 2)
  says(
    `one run got ${dearer}% dearer and the other ${-cheaper}% cheaper.`,
  )
})

Deno.test("the post's noise is the data's noise, and neither round beats it", () => {
  assertEquals(PULL.noise, PUSH.noise)
  assert(PULL.insideNoise && PUSH.insideNoise)
  const n = PULL.noise
  says(`cost moved by about ${n}% from run to run.`)
  says(`${PUSH.tasks} tasks can't prove a saving smaller than about ${n}%.`)
  says(`a spread of about ${n}% from task to task,** in both modes.`)
  says(
    `At ${n}% noise, ${PUSH.tasks} tasks can only show a saving of about ${n}% or more. Neither mode got there`,
  )
})

Deno.test("the post's runs calculator starts from the data's noise, push saving and task count", () => {
  const tag = POST.match(
    /<RunsCalculator noise=\{(\d+)\} saving=\{(\d+)\} experimentTasks=\{(\d+)\} marks=\{(.+?)\} \/>/,
  )
  assert(tag, "the post has no RunsCalculator with these props")
  // The prose rounds the push round's 10.5% down: "the push mode's 10%".
  const saving = Math.trunc(Math.abs(PUSH.change))
  assertEquals(tag.slice(1, 4).map(Number), [PUSH.noise, saving, PUSH.tasks])
  const marks = JSON.parse(tag[4]) as { value: number; label: string }[]
  assertEquals(marks[0], { value: saving, label: `${saving}%: my push round` })
  says(`the push mode's ${saving}% comes with worse reviews`)
})

Deno.test("the data file passes the check", () => {
  assertEquals(readTaskCostData(TRAIL_CODE_DATA), TRAIL_CODE_DATA)
})
