import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { parse } from "jsr:@std/yaml@^1.0.5"

interface Condition {
  event?: string | string[]
  branch?: string
  evaluate?: string
  path?: { include?: string[]; exclude?: string[]; on_empty?: boolean }
}
interface Workflow {
  when: Condition[]
  services: Record<string, { when?: Condition | Condition[] }>
  steps: Record<
    string,
    { when?: Condition | Condition[]; image: string; commands: string[] }
  >
}
type Step = Workflow["steps"][string]

const read = async (name: string) =>
  parse(
    await Deno.readTextFile(new URL(`../.woodpecker/${name}`, import.meta.url)),
  ) as Workflow
const full = await read("woodpecker.yml")
const wip = await read("wip.yml")
const seed = await read("seed-site.yml")
const on = (w: Workflow, event: string) =>
  w.when.find((c) => [c.event].flat().includes(event))
const runsOn = (s: Step, event: string) =>
  [s.when ?? []].flat().some((c) => [c.event].flat().includes(event))

Deno.test("a pull request runs exactly one of the two workflows", () => {
  const isWip = on(wip, "pull_request")?.evaluate
  assertEquals(isWip, 'CI_COMMIT_MESSAGE startsWith "[WIP]"')
  assertEquals(on(full, "pull_request")?.evaluate, `not (${isWip})`)
  assertEquals(wip.when.length, 1)
})

Deno.test("removing [WIP] from the title starts the full workflow", () => {
  const isWip = on(wip, "pull_request")?.evaluate
  assertEquals(
    on(full, "pull_request_metadata")?.evaluate,
    `CI_PIPELINE_EVENT_REASON contains "edited" && not (${isWip})`,
  )
})

Deno.test("every full step that runs on pull_request runs on a title edit too", () => {
  const prSteps = Object.entries(full.steps).filter(([, s]) =>
    runsOn(s, "pull_request")
  )
  assert(prSteps.length > 1, "no step runs on pull_request")
  for (const [name, step] of prSteps) {
    assert(
      runsOn(step, "pull_request_metadata"),
      `${name} skips pull_request_metadata`,
    )
  }
})

Deno.test("a push to main runs only build and unit", () => {
  const pushSteps = Object.keys(full.steps).filter((name) =>
    runsOn(full.steps[name], "push")
  )
  assertEquals(pushSteps, ["build", "unit"])
})

Deno.test("the WIP workflow runs no browser, video-cut or Lighthouse step", () => {
  assertEquals(Object.keys(wip.steps), ["check"])
  const { image, commands } = wip.steps.check
  assert(image.startsWith("denoland/deno:"), image)
  const run = commands.join("\n").replace(
    "--ignore=scripts/video-cut.test.ts",
    "",
  )
  for (const slow of ["browser", "video-cut", "lighthouse"]) {
    assert(!run.includes(slow), `the WIP check runs ${slow}`)
  }
})

Deno.test("the unit step runs test files two at a time", () => {
  const run = full.steps.unit.commands.join("\n")
  assert(run.includes(" DENO_JOBS=2"), "unit sets no DENO_JOBS=2")
  assert(run.includes("deno task test:unit --parallel"), "unit runs serially")
})

Deno.test("every deno install in CI retries a dropped download", () => {
  const installs = [full, wip, seed].flatMap((w) =>
    Object.values(w.steps).flatMap((s) =>
      s.commands.filter((c) => /\bdeno (?:i|install)\b/.test(c))
    )
  )
  assert(installs.length >= 3)
  for (const command of installs) {
    assertEquals(command.split("deno install --frozen").length - 1, 3, command)
  }
})

Deno.test("the seed-site workflow runs only for a change under seed-site/", () => {
  const isWip = on(wip, "pull_request")?.evaluate
  const triggers = seed.when.map(({ event, branch, evaluate, path }) => ({
    event,
    branch,
    evaluate,
    path,
  }))
  const path = { include: ["seed-site/**", ".woodpecker/seed-site.yml"] }
  assertEquals(triggers, [
    { event: "pull_request", branch: "main", evaluate: `not (${isWip})`, path },
    {
      event: "pull_request_metadata",
      branch: "main",
      evaluate: on(full, "pull_request_metadata")?.evaluate,
      path,
    },
    { event: "push", branch: "main", evaluate: undefined, path },
  ])
})

Deno.test("every seed-site step runs inside seed-site/", () => {
  const steps = Object.entries(seed.steps)
  assertEquals(steps.map(([name]) => name), ["install", "check", "integration"])
  for (const [name, { commands }] of steps) {
    const cd = commands.indexOf("cd seed-site")
    const firstDeno = commands.findIndex((c) => /\bdeno /.test(c))
    assert(cd >= 0 && cd < firstDeno, `${name} runs deno at the root`)
  }
})

Deno.test("a seed-site change of Markdown only starts no integration stack", async () => {
  // Seed's ci.yml lists the Markdown its stack never reads; here the same
  // list sits under seed-site/, and the step and both services skip together.
  const seedCi = parse(
    await Deno.readTextFile(
      new URL("../seed-site/.woodpecker/ci.yml", import.meta.url),
    ),
  ) as { variables: [string[]] }
  const exclude = seedCi.variables[0].map((glob) => `seed-site/${glob}`)
  const when = [{ path: { exclude } }]
  assertEquals(seed.steps.integration.when, when)
  assertEquals(seed.services.postgres.when, when)
  assertEquals(seed.services.valkey.when, when)
})

Deno.test("Seed's tests see paths relative to seed-site/", () => {
  // Seed's test runner picks the tests a pull request reaches from `git diff`,
  // whose paths are relative to the repository root unless diff.relative is
  // set; then they would name no file inside seed-site/.
  for (const name of ["check", "integration"]) {
    const run = seed.steps[name].commands.join("\n")
    assert(
      run.includes("git config --global diff.relative true"),
      `${name} reads root-relative paths`,
    )
  }
})
