import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { globToRegExp } from "@std/path"
import { parse } from "jsr:@std/yaml@^1.0.5"

interface Condition {
  event?: string | string[]
  branch?: string
  evaluate?: string
  cron?: string
  status?: string[]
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
      environment?: Record<string, string | { from_secret: string }>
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
  outputs?: Record<string, string>
  steps: {
    id?: string
    uses?: string
    with?: Record<string, string | number>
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
const {
  changes,
  shard,
  "video-cut": videoCut,
  unit,
  lighthouse,
  browser,
} = github.jobs
const githubSteps = Object.values(github.jobs).flatMap((job) => job.steps)
const runs = (steps: { run?: string }[]) =>
  steps.flatMap(({ run }) => run ? [run] : [])
const SHARDS = [1, 2, 3, 4]
const NOT_WIP = 'not (CI_COMMIT_MESSAGE startsWith "[WIP]")'
/** A Woodpecker step's commands, without the workspace's `export` line. */
const commandsOf = (name: string) =>
  full.steps[name].commands.filter((c) => !c.startsWith("export "))
const on = (w: Workflow, event: string) =>
  w.when.find((c) => [c.event].flat().includes(event))
const runsOn = (s: Step, event: string) =>
  [s.when ?? []].flat().some((c) => [c.event].flat().includes(event))

Deno.test("a [WIP] pull request starts no Woodpecker workflow for the site", () => {
  // The required status stays missing, so a [WIP] commit cannot merge.
  assertEquals(on(full, "pull_request")?.evaluate, NOT_WIP)
})

Deno.test("removing [WIP] from the title starts the full workflow", () => {
  assertEquals(
    on(full, "pull_request_metadata")?.evaluate,
    `CI_PIPELINE_EVENT_REASON contains "edited" && ${NOT_WIP}`,
  )
})

Deno.test("every full step that runs on pull_request runs on a title edit too", () => {
  const prSteps = Object.entries(full.steps).filter(([, s]) =>
    runsOn(s, "pull_request")
  )
  assert(prSteps.length > 0, "no step runs on pull_request")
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

Deno.test("a pull request runs only build on Woodpecker", () => {
  // Branch protection requires this workflow's status: with no step left it
  // would only clone, and still report green.
  const prSteps = Object.keys(full.steps).filter((name) =>
    runsOn(full.steps[name], "pull_request")
  )
  assertEquals(prSteps, ["build"])
})

const suite = [
  "build",
  "unit",
  ...SHARDS.map((n) => `browser-${n}`),
  "video-cut",
  "lighthouse",
]
for (
  const [cron, branch, expected] of [
    ["hourly", "main", suite],
    ["hourly", "feature", []],
    ["nightly", "main", [...suite, "notify-nightly"]],
    ["weekly-numbers", "main", ["weekly-numbers", "notify-weekly-numbers"]],
    ["unknown", "main", []],
    ["", "main", []],
  ] as const
) {
  Deno.test(`cron ${cron || "(unnamed)"} on ${branch} selects only its own steps`, () => {
    // Include failure handlers so an unwanted notification also fails the test.
    const matches = (c: Condition) =>
      (c.event === undefined || [c.event].flat().includes("cron")) &&
      (c.cron === undefined || c.cron === cron) &&
      (c.branch === undefined || c.branch === branch)
    const selected = Object.keys(full.steps).filter((name) => {
      const { when } = full.steps[name]
      return full.when.some(matches) && (!when || [when].flat().some(matches))
    })
    assertEquals(
      selected,
      expected,
      "Fix the cron and branch filters in .woodpecker/woodpecker.yml to select the expected steps.",
    )
  })
}

Deno.test("the nightly runs unit, Lighthouse, video-cut and every browser shard once", () => {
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
  for (const name of ["unit", "lighthouse", "video-cut"]) {
    assert(nightly.some(([step]) => step === name), `no nightly ${name}`)
  }
})

Deno.test("Lighthouse waits for unit, and for every browser shard that runs", () => {
  assertEquals(full.steps.lighthouse.depends_on, [
    "unit",
    ...SHARDS.map((n) => `browser-${n}`),
  ])
})

Deno.test("a failed weekly run starts notify-weekly-numbers and nothing else notifies", () => {
  const weekly = Object.entries(full.steps).filter(([, s]) =>
    [s.when ?? []].flat().some((c) => c.cron === "weekly-numbers")
  )
  assertEquals(weekly.map(([name]) => name), [
    "weekly-numbers",
    "notify-weekly-numbers",
  ])
  const notify = full.steps["notify-weekly-numbers"]
  assertEquals(notify.when, {
    event: "cron",
    cron: "weekly-numbers",
    status: ["failure"],
  })
  assertEquals(notify.depends_on, ["weekly-numbers"])
})

Deno.test("notify-nightly runs only when the nightly failed", () => {
  const notify = full.steps["notify-nightly"]
  assertEquals(notify.when, {
    event: "cron",
    cron: "nightly",
    status: ["failure"],
  })
  assertEquals(notify.depends_on, ["unit", "video-cut", "lighthouse"])
})

/** Runs a notifier's command as Woodpecker would, and returns what it pushed. */
async function pushedBy(name: string) {
  const step = full.steps[name]
  const code = step.commands.join("\n").replaceAll("$$", "$")
    .match(/^deno eval '([^']*)'$/)?.[1]
  assert(code, `${name} runs no single deno eval`)
  let pushed: unknown
  const server = Deno.serve(
    { hostname: "127.0.0.1", port: 0, onListen: () => {} },
    async (request) => {
      pushed = {
        path: new URL(request.url).pathname,
        title: request.headers.get("Title"),
        authorization: request.headers.get("Authorization"),
        body: await request.text(),
      }
      return new Response("{}")
    },
  )
  try {
    const { success } = await new Deno.Command(Deno.execPath(), {
      args: ["eval", code],
      env: {
        ...step.environment,
        NTFY_URL: `http://127.0.0.1:${server.addr.port}/`,
        NTFY_TOPIC: "topic",
        NTFY_TOKEN: "placeholder",
        CI_PIPELINE_URL: "https://ci.example.com/1",
      } as Record<string, string>,
      signal: AbortSignal.timeout(60_000),
    }).output()
    assert(success, `${name} failed`)
    return pushed
  } finally {
    await server.shutdown()
  }
}

Deno.test("each notifier pushes its own title and the pipeline's link", async () => {
  for (
    const [name, title] of [
      ["notify-nightly", "antonshubin.com: nightly CI failed"],
      ["notify-weekly-numbers", "antonshubin.com: weekly numbers failed"],
    ]
  ) {
    const step = full.steps[name]
    for (const key of ["NTFY_URL", "NTFY_TOPIC", "NTFY_TOKEN"]) {
      assertEquals(step.environment?.[key], {
        from_secret: key.toLowerCase(),
      })
    }
    assertEquals(await pushedBy(name), {
      path: "/topic",
      title,
      authorization: "Bearer placeholder",
      body: "https://ci.example.com/1",
    })
  }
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

Deno.test("GitHub's unit job runs Woodpecker's unit commands on a fresh build", () => {
  const install = commandsOf("build").find((c) => c.includes("deno install"))
  assertEquals(runs(unit.steps), [
    install,
    "deno task build",
    ...commandsOf("unit"),
  ])
})

Deno.test("GitHub's Lighthouse job builds, then runs Woodpecker's Lighthouse commands", () => {
  const order = runs(lighthouse.steps)
  const own = commandsOf("lighthouse")
  assertEquals(order.slice(-own.length - 1), ["deno task build", ...own])
})

Deno.test("GitHub's Lighthouse job can compare with the merge base", () => {
  // run.sh calls git on a performance miss only, so a green run proves nothing.
  const checkout = lighthouse.steps.find((s) =>
    s.uses?.startsWith("actions/checkout@")
  )
  assertEquals(checkout?.with?.["fetch-depth"], 0)
  const order = runs(lighthouse.steps)
  const safe = order.indexOf(
    'git config --global --add safe.directory "$GITHUB_WORKSPACE"',
  )
  assert(
    safe >= 0 && safe < order.indexOf("deno task lighthouse"),
    "add the safe.directory step before Lighthouse in .github/workflows/browser.yml",
  )
})

Deno.test("a change to the GitHub workflow counts as a change to the Lighthouse check", async () => {
  const script = await Deno.readTextFile(
    new URL("lighthouse/run.sh", import.meta.url),
  )
  const measure = script.match(/local measure=\(([^)]*)\)/)?.[1].split(" ")
  assert(
    measure?.includes(".github/workflows"),
    "list .github/workflows in `measure` in scripts/lighthouse/run.sh",
  )
})

Deno.test("GitHub and Woodpecker use the same images and Deno version", () => {
  for (const n of SHARDS) {
    assertEquals(full.steps[`browser-${n}`].image, shard.container)
  }
  assertEquals(full.steps["video-cut"].image, videoCut.container)
  assertEquals(full.steps.unit.image, unit.container)
  assertEquals(full.steps.lighthouse.image, lighthouse.container)
  const test = "deno test -A scripts/video-cut.test.ts"
  assert(full.steps["video-cut"].commands.includes(test))
  assert(runs(videoCut.steps).includes(test))
  const version = full.steps.build.image.match(/^denoland\/deno:([\d.]+)@/)?.[1]
  for (const job of [shard, videoCut, lighthouse]) {
    const setup = job.steps.find((s) =>
      s.uses?.startsWith("denoland/setup-deno@")
    )
    assertEquals(setup?.with?.["deno-version"], `v${version}`)
  }
})

/** The jobs a pull request changing only `seed-site/` skips. */
const SKIPPABLE = ["shard", "video-cut", "lighthouse"]

Deno.test("GitHub answers only-seed-site only when nothing else changed", () => {
  // `HEAD^1` of the merge commit is the base. git's exit 1 (another path
  // changed) and 128 (it failed) both write nothing, so every job runs.
  assertEquals(changes, {
    "runs-on": "ubuntu-latest",
    "timeout-minutes": 5,
    outputs: { "only-seed-site": "${{ steps.diff.outputs.only-seed-site }}" },
    steps: [
      { uses: unit.steps[0].uses, with: { "fetch-depth": 2 } },
      {
        id: "diff",
        run: [
          "if git diff --quiet HEAD^1 HEAD -- . ':(exclude)seed-site'; then",
          '  echo "only-seed-site=true" >> "$GITHUB_OUTPUT"',
          "fi",
          "",
        ].join("\n"),
      },
    ],
  })
})

Deno.test("only the shards, video-cut and Lighthouse can be skipped, for seed-site alone", () => {
  // `!cancelled()` runs them when `changes` itself failed. `unit` reads
  // seed-site/.woodpecker/ci.yml, so it always runs.
  for (const [name, job] of Object.entries(github.jobs)) {
    if (name === "browser") continue
    const skippable = SKIPPABLE.includes(name)
    assertEquals(job.needs, skippable ? ["changes"] : undefined, name)
    assertEquals(
      job.if,
      skippable
        ? "${{ !cancelled() && needs.changes.outputs.only-seed-site != 'true' }}"
        : undefined,
      `${name} has another skip condition in .github/workflows/browser.yml`,
    )
  }
})

Deno.test("the browser check accepts a skipped job only for a seed-site change", () => {
  // Branch protection requires this one name. A skipped job reads as a pass
  // there, so it always runs and compares each need's result itself, in a
  // fixed order: GitHub documents none for `needs.*`.
  const order = ["changes", "unit", ...SKIPPABLE]
  assertEquals(
    order.toSorted(),
    Object.keys(github.jobs).filter((name) => name !== "browser").toSorted(),
  )
  assertEquals(browser.needs, order)
  assertEquals(browser.if, "always()")
  assertEquals(browser.steps, [{
    env: {
      RESULTS: [
        "${{ needs.changes.outputs.only-seed-site }}",
        ...order.map((name) => `\${{ needs.${name}.result }}`),
      ].join(" "),
    },
    // The second pattern is unit and the three skippable jobs, whatever the
    // answer and however `changes` ended.
    run: [
      'echo "$RESULTS"',
      'case "$RESULTS" in',
      '  "true success success skipped skipped skipped") ;;',
      '  *" success success success success") ;;',
      "  *) exit 1 ;;",
      "esac",
      "",
    ].join("\n"),
  }])
  for (const [name, job] of Object.entries(github.jobs)) {
    assertEquals(job["continue-on-error"], undefined, `${name} hides failures`)
    for (const step of job.steps) {
      assertEquals(step["continue-on-error"], undefined, `${name} hides one`)
      assertEquals(step.if, undefined, `${name} skips a step`)
    }
  }
})

Deno.test("unit runs test files two at a time on the shared Woodpecker host only", () => {
  const run = full.steps.unit.commands.join("\n")
  assert(run.includes(" DENO_JOBS=2"), "unit sets no DENO_JOBS=2")
  assert(run.includes("deno task test:unit --parallel"), "unit runs serially")
  assert(
    !JSON.stringify(github.jobs).includes("DENO_JOBS"),
    "a GitHub job has its own machine: set no DENO_JOBS there",
  )
})

Deno.test("every deno install in CI retries a dropped download", () => {
  const installs = [
    ...[full, seed].flatMap((w) =>
      Object.values(w.steps).flatMap((s) => s.commands)
    ),
    ...runs(githubSteps),
  ].filter((c) => /\bdeno (?:i|install)\b/.test(c))
  assert(installs.length >= 7)
  for (const command of installs) {
    assertEquals(command.split("deno install --frozen").length - 1, 3, command)
  }
})

Deno.test("only hourly on main bypasses the seed-site change filter", () => {
  const path = { include: ["seed-site/**", ".woodpecker/seed-site.yml"] }
  assertEquals(
    seed.when,
    [
      { event: "pull_request", branch: "main", evaluate: NOT_WIP, path },
      {
        event: "pull_request_metadata",
        branch: "main",
        evaluate: on(full, "pull_request_metadata")?.evaluate,
        path,
      },
      { event: "push", branch: "main", path },
      { event: "cron", cron: "hourly", branch: "main" },
    ],
    "Keep the three path filters and only hourly on main in .woodpecker/seed-site.yml.",
  )
})

const checks = ["install", "check"]
const stack = [...checks, "integration", "postgres", "valkey"]
const docs = "seed-site/docs/testing.md"
const code = "seed-site/apps/main.ts"
const other = "README.md"
for (
  const [event, cron, branch, paths, expected] of [
    ["cron", "hourly", "main", [], stack],
    ["cron", "hourly", "main", [docs], stack],
    ["cron", "hourly", "main", [other], stack],
    ["cron", "hourly", "feature", [code], []],
    ["cron", "nightly", "main", [code], []],
    ...["push", "pull_request", "pull_request_metadata"].flatMap((event) =>
      [
        [event, "", "main", [code], stack],
        [event, "", "main", [".woodpecker/seed-site.yml"], stack],
        [event, "", "main", [docs], checks],
        [event, "", "main", [docs, code], stack],
        [event, "", "main", [other], []],
        [event, "", "feature", [code], []],
      ] as const
    ),
  ] as const
) {
  Deno.test(`seed-site selects steps and services for ${cron || event} on ${branch} with ${paths.join(", ") || "no paths"}`, () => {
    // The title and edit conditions above hold for a non-WIP title edit.
    const matches = ({ path, ...c }: Condition) =>
      (!c.event || [c.event].flat().includes(event)) &&
      (!c.cron || c.cron === cron) &&
      (!c.branch || c.branch === branch) &&
      (!path ||
        paths.some((file) =>
          (!path.include ||
            path.include.some((g) => globToRegExp(g).test(file))) &&
          !path.exclude?.some((g) => globToRegExp(g).test(file))
        ))
    const jobs = { ...seed.steps, ...seed.services }
    const selected = Object.keys(jobs).filter((name) => {
      const { when } = jobs[name]
      return seed.when.some(matches) && (!when || [when].flat().some(matches))
    })
    assertEquals(
      selected,
      expected,
      "Fix the workflow and stack filters in .woodpecker/seed-site.yml.",
    )
  })
}

Deno.test("every seed-site step runs inside seed-site/", () => {
  const steps = Object.entries(seed.steps)
  assertEquals(steps.map(([name]) => name), ["install", "check", "integration"])
  for (const [name, { commands }] of steps) {
    const cd = commands.indexOf("cd seed-site")
    const firstDeno = commands.findIndex((c) => /\bdeno /.test(c))
    assert(cd >= 0 && cd < firstDeno, `${name} runs deno at the root`)
  }
})

Deno.test("only hourly bypasses Seed's Markdown exclusions for the stack", async () => {
  // Seed's ci.yml lists the Markdown its stack never reads; here the same
  // list sits under seed-site/, and the step and both services skip together.
  const seedCi = parse(
    await Deno.readTextFile(
      new URL("../seed-site/.woodpecker/ci.yml", import.meta.url),
    ),
  ) as { variables: [string[]] }
  const exclude = seedCi.variables[0].map((glob) => `seed-site/${glob}`)
  const when = [{ event: "cron", cron: "hourly", branch: "main" }, {
    path: { exclude },
  }]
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
