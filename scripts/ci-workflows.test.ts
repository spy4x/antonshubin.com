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
    {
      when?: Condition | Condition[]
      image: string
      commands: string[]
      depends_on?: (string | { name: string; optional?: boolean })[]
    }
  >
}
type Step = Workflow["steps"][string]
interface GitHubJob {
  needs?: string[]
  if?: string
  "runs-on": string
  "timeout-minutes": number
  container?: string
  strategy?: { "fail-fast": boolean; matrix: { shard: number[] } }
  permissions?: unknown
  "continue-on-error"?: unknown
  env?: Record<string, string>
  steps: {
    uses?: string
    with?: Record<string, string>
    run?: string
    if?: string
    "continue-on-error"?: unknown
    env?: Record<string, string>
  }[]
}

const read = async (name: string) =>
  parse(
    await Deno.readTextFile(new URL(`../.woodpecker/${name}`, import.meta.url)),
  ) as Workflow
const full = await read("woodpecker.yml")
const wip = await read("wip.yml")
const seed = await read("seed-site.yml")
const githubText = await Deno.readTextFile(
  new URL("../.github/workflows/browser.yml", import.meta.url),
)
const github = parse(githubText) as {
  on: unknown
  permissions: unknown
  concurrency: unknown
  jobs: Record<string, GitHubJob>
}
const { shard, "video-cut": videoCut, browser } = github.jobs
const githubSteps = Object.values(github.jobs).flatMap((job) => job.steps)
const runs = (steps: { run?: string }[]) =>
  steps.flatMap(({ run }) => run ? [run] : [])
const SHARDS = [1, 2, 3, 4]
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

Deno.test("a pull request runs Lighthouse but no browser shard on Woodpecker", () => {
  const prSteps = Object.keys(full.steps).filter((name) =>
    runsOn(full.steps[name], "pull_request")
  )
  assertEquals(prSteps, ["build", "unit", "lighthouse"])
})

Deno.test("the nightly runs every browser shard once, and video-cut", () => {
  const nightly = Object.entries(full.steps).filter(([, s]) =>
    [s.when ?? []].flat().some((c) =>
      [c.event].flat().includes("cron") &&
      (c as { cron?: string }).cron === "nightly" && !("status" in c)
    )
  )
  const shards = nightly.flatMap(([, s]) =>
    s.commands.flatMap((c) =>
      c.match(/browser-shard\.ts (\S+)/)?.slice(1) ?? []
    )
  )
  assertEquals(shards, SHARDS.map((n) => `${n}/4`))
  assert(nightly.some(([name]) => name === "video-cut"), "no nightly video-cut")
})

Deno.test("Lighthouse waits for unit, and for every browser shard that runs", () => {
  // Optional: a pull request has no shard step here, and a required dependency
  // on a filtered-out step would not do.
  assertEquals(full.steps.lighthouse.depends_on, [
    "unit",
    ...SHARDS.map((n) => ({ name: `browser-${n}`, optional: true })),
  ])
})

Deno.test("GitHub runs on a pushed pull request only, never on a title or body edit", () => {
  // A newer run on the same head replaces the older one in the merge tools, so
  // `edited` (or any other added type) must not start one.
  assertEquals(github.on, { pull_request: { branches: ["main"] } })
  assertEquals(github.concurrency, {
    group: "browser-${{ github.event.pull_request.number }}",
    "cancel-in-progress": true,
  })
})

Deno.test("the GitHub workflow reads no secret and can only read the repository", () => {
  assertEquals(github.permissions, { contents: "read" })
  for (const [name, job] of Object.entries(github.jobs)) {
    assertEquals(job.permissions, undefined, `${name} widens permissions`)
  }
  assert(!/secrets|github\.token/.test(githubText), "a secret is referenced")
})

Deno.test("every GitHub action is GitHub's or setup-deno, pinned to a commit", () => {
  const uses = githubSteps.flatMap((s) => s.uses ? [s.uses] : [])
  assert(uses.length > 0)
  for (const action of uses) {
    assert(
      /^(actions\/[\w-]+|denoland\/setup-deno)@[0-9a-f]{40}$/.test(action),
      `${action}: use only actions/* or denoland/setup-deno, pinned by SHA`,
    )
  }
})

Deno.test("GitHub runs every browser shard once, as the nightly does", () => {
  assertEquals(shard.strategy, {
    "fail-fast": false,
    matrix: { shard: SHARDS },
  })
  assertEquals(shard["timeout-minutes"], 25)
  const command = runs(shard.steps).filter((c) => c.includes("browser-shard"))
  assertEquals(command, [
    "deno run -A scripts/browser-shard.ts ${{ matrix.shard }}/4",
  ])
  for (const n of SHARDS) {
    assert(
      full.steps[`browser-${n}`].commands.includes(
        command[0].replace("${{ matrix.shard }}", `${n}`),
      ),
      `browser-${n} runs another command than GitHub`,
    )
  }
  const order = runs(shard.steps)
  assert(
    order.indexOf("deno task build") >= 0 &&
      order.indexOf("deno task build") < order.indexOf(command[0]),
    "a shard starts before the site is built",
  )
})

Deno.test("GitHub and Woodpecker use the same images and Deno version", () => {
  for (const n of SHARDS) {
    assertEquals(full.steps[`browser-${n}`].image, shard.container)
  }
  assertEquals(full.steps["video-cut"].image, videoCut.container)
  const test = "deno test -A scripts/video-cut.test.ts"
  assert(full.steps["video-cut"].commands.includes(test))
  assert(runs(videoCut.steps).includes(test))
  const version = full.steps.build.image.match(/^denoland\/deno:([\d.]+)@/)?.[1]
  for (const job of [shard, videoCut]) {
    const setup = job.steps.find((s) =>
      s.uses?.startsWith("denoland/setup-deno@")
    )
    assertEquals(setup?.with?.["deno-version"], `v${version}`)
  }
})

Deno.test("the browser check fails unless every other GitHub job succeeded", () => {
  // Branch protection requires this one name. A skipped job reads as a pass
  // there, so it always runs and compares each need's result itself.
  const others = Object.keys(github.jobs).filter((name) => name !== "browser")
  assertEquals(browser.needs, others)
  assertEquals(browser.if, "always()")
  assertEquals(browser.steps, [{
    env: { RESULTS: "${{ join(needs.*.result, ' ') }}" },
    run: `echo "$RESULTS"\ntest "$RESULTS" = "${
      others.map(() => "success").join(" ")
    }"\n`,
  }])
  for (const [name, job] of Object.entries(github.jobs)) {
    assertEquals(job["continue-on-error"], undefined, `${name} hides failures`)
    if (name !== "browser") {
      assertEquals(
        job.if,
        undefined,
        `${name} can be skipped: remove its \`if\` in .github/workflows/browser.yml`,
      )
    }
    for (const step of job.steps) {
      assertEquals(step["continue-on-error"], undefined, `${name} hides one`)
      assertEquals(step.if, undefined, `${name} skips a step`)
    }
  }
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
  const installs = [
    ...[full, wip, seed].flatMap((w) =>
      Object.values(w.steps).flatMap((s) => s.commands)
    ),
    ...runs(githubSteps),
  ].filter((c) => /\bdeno (?:i|install)\b/.test(c))
  assert(installs.length >= 5)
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
