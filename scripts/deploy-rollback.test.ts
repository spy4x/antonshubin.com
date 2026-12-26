// The deploy's way back: what it saves before the upload, when it restores it
// and what it says (#1090). The commands run over ssh, so here they are only
// strings; docs/deploy.md "Roll back".
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import {
  cleanupCommand,
  type DeploySteps,
  deployWithRollback,
  parseSnapshot,
  PRODUCTION,
  recordPurgedCommand,
  rollbackCommand,
  snapshotCommand,
  sshCommand,
  upCommand,
} from "./deploy-rollback.ts"

const NEW = "bee5678"
const LIVE = "a0a1234"
const SAVED = "d0d4321"
const RECORDED = "c0c9999"

Deno.test("parseSnapshot reads the saved build and the last purged one", () => {
  assertEquals(parseSnapshot(`previous=${SAVED}\npurged=${RECORDED}\n`), {
    previous: SAVED,
    purged: RECORDED,
  })
  assertEquals(parseSnapshot(`previous=${SAVED}\npurged=\n`), {
    previous: SAVED,
    purged: undefined,
  })
  assertEquals(parseSnapshot("previous=\npurged=\n"), {
    previous: undefined,
    purged: undefined,
  })
})

Deno.test("parseSnapshot drops anything that is not a commit id", () => {
  assertEquals(
    parseSnapshot("previous=dev\npurged=abc1234; touch /tmp/x\n"),
    { previous: undefined, purged: undefined },
  )
})

Deno.test("sshCommand ends a dead connection, with its options before the server", () => {
  assertEquals(
    sshCommand("host", "true"),
    "ssh -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=4 host 'true'",
  )
})

Deno.test("no command holds a single quote, so it fits inside ssh '…'", () => {
  for (
    const command of [
      snapshotCommand(PRODUCTION),
      upCommand(PRODUCTION, NEW),
      rollbackCommand(PRODUCTION),
      recordPurgedCommand(PRODUCTION, NEW),
      cleanupCommand(PRODUCTION),
    ]
  ) {
    assert(!command.includes("'"), command)
  }
})

Deno.test("the image cleanup is limited to this project's dangling images", () => {
  assertEquals(
    cleanupCommand(PRODUCTION),
    "docker image prune -f --filter label=com.docker.compose.project=antonshubincom",
  )
})

Deno.test("docs/deploy.md holds the exact rollback command", () => {
  const doc = Deno.readTextFileSync(
    new URL("../docs/deploy.md", import.meta.url),
  )
  assert(
    doc.split("\n").includes(
      sshCommand(PRODUCTION.server, rollbackCommand(PRODUCTION)),
    ),
    sshCommand(PRODUCTION.server, rollbackCommand(PRODUCTION)),
  )
})

type Step = "snapshot" | "release" | "rollback" | "cleanup" | "purge"

/** Stubbed deploy steps that record the order they ran in. */
function deploy(options: {
  /** Steps that throw, with the step's name in the message. */
  fails?: Step[]
  /** Answers of `check`, in order: false throws. All pass by default. */
  checks?: boolean[]
  /** The builds the site serves; every one by default. */
  serves?: string[]
  previous?: string
} = {}) {
  const { fails = [], checks = [], serves, previous = SAVED } = options
  const ran: string[] = []
  const output: string[] = []
  const purged: { buildId: string; bases: (string | undefined)[] }[] = []
  const step = (name: Step) => () => {
    ran.push(name)
    return fails.includes(name)
      ? Promise.reject(new Error(`${name} broke`))
      : Promise.resolve()
  }
  const steps: DeploySteps = {
    domain: "example.com",
    buildId: NEW,
    liveBefore: LIVE,
    snapshot: async () => {
      await step("snapshot")()
      return { previous, purged: RECORDED }
    },
    release: step("release"),
    waitForBuild: (id) => {
      ran.push(`wait ${id}`)
      return Promise.resolve(serves ? serves.includes(id) : true)
    },
    check: () => {
      ran.push("check")
      return (checks.shift() ?? true)
        ? Promise.resolve()
        : Promise.reject(new Error("check broke"))
    },
    rollback: step("rollback"),
    purge: (buildId, bases) => {
      purged.push({ buildId, bases })
      return step("purge")()
    },
    cleanup: step("cleanup"),
    sleep: () => Promise.resolve(),
    log: (message) => output.push(message),
    warn: (message) => output.push(message),
  }
  return { steps, ran, output, purged }
}

/** Runs a deploy that must fail and returns the error's message. */
async function failure(steps: DeploySteps): Promise<string> {
  return (await assertRejects(() => deployWithRollback(steps), Error)).message
}

Deno.test("a good deploy waits, checks, purges, then cleans up, with no rollback", async () => {
  const run = deploy()
  await deployWithRollback(run.steps)
  assertEquals(run.ran, [
    "snapshot",
    "release",
    `wait ${NEW}`,
    "check",
    "purge",
    "cleanup",
  ])
  assertEquals(run.purged, [{ buildId: NEW, bases: [LIVE, RECORDED] }])
})

Deno.test("a failed snapshot stops the deploy before anything changes", async () => {
  const run = deploy({ fails: ["snapshot"] })
  assertEquals(await failure(run.steps), "snapshot broke")
  assertEquals(run.ran, ["snapshot"])
})

Deno.test("a failed upload, build or start rolls back and still fails", async () => {
  const run = deploy({ fails: ["release"] })
  assertEquals(await failure(run.steps), "release broke")
  assertEquals(run.ran, [
    "snapshot",
    "release",
    "rollback",
    `wait ${SAVED}`,
    "purge",
  ])
  assert(
    run.output.some((l) => l.includes(`${SAVED} is live`)),
    run.output.join("\n"),
  )
})

Deno.test("a new build that never answers rolls back", async () => {
  const run = deploy({ serves: [SAVED] })
  assert((await failure(run.steps)).includes(`did not serve ${NEW}`))
  assert(run.ran.includes("rollback"), run.ran.join())
  assert(!run.ran.includes("cleanup"), run.ran.join())
})

Deno.test("a failed build id check is tried three times, then rolls back", async () => {
  const run = deploy({ checks: [false, false, false] })
  assertEquals(await failure(run.steps), "check broke")
  assertEquals(run.ran.filter((s) => s === "check").length, 3)
  assert(run.ran.includes("rollback"), run.ran.join())
})

Deno.test("a build id check that fails once and then passes keeps the new build", async () => {
  const run = deploy({ checks: [false, true] })
  await deployWithRollback(run.steps)
  assert(!run.ran.includes("rollback"), run.ran.join())
  assertEquals(run.ran.filter((s) => s === "check").length, 2)
})

Deno.test("a rollback purges from the failed build back to the restored one", async () => {
  const run = deploy({ fails: ["release"] })
  await failure(run.steps)
  assertEquals(run.purged, [
    { buildId: SAVED, bases: [NEW, LIVE, RECORDED] },
  ])
})

Deno.test("a rollback that fails reports both errors, the deploy's first", async () => {
  const run = deploy({ fails: ["release", "rollback"], serves: [] })
  const message = await failure(run.steps)
  assert(message.startsWith("release broke"), message)
  assert(message.includes("rollback also failed: rollback broke"), message)
  assert(
    run.output.some((l) => l.includes("NOT CONFIRMED UP")),
    run.output.join("\n"),
  )
  assertEquals(run.purged, [])
})

Deno.test("a restored version that does not answer is reported as not confirmed", async () => {
  const run = deploy({ fails: ["release"], serves: [] })
  assertEquals(await failure(run.steps), "release broke")
  assert(
    run.output.some((l) =>
      l.includes("NOT CONFIRMED UP") && l.includes("docs/deploy.md")
    ),
    run.output.join("\n"),
  )
  assertEquals(run.purged, [])
})

Deno.test("with no saved version the rollback failure says the site is not confirmed", async () => {
  const run = deploy({ fails: ["release", "rollback"], previous: "" })
  const message = await failure(run.steps)
  assert(message.includes("rollback also failed"), message)
  assert(!run.ran.some((s) => s.startsWith("wait")), run.ran.join())
  assert(
    run.output.some((l) => l.includes("NOT CONFIRMED UP")),
    run.output.join("\n"),
  )
})

Deno.test("a purge that throws never rolls back", async () => {
  const run = deploy({ fails: ["purge"] })
  await assertRejects(() => deployWithRollback(run.steps))
  assert(!run.ran.includes("rollback"), run.ran.join())
})

Deno.test("a failed image cleanup only warns", async () => {
  const run = deploy({ fails: ["cleanup"] })
  await deployWithRollback(run.steps)
  assert(!run.ran.includes("rollback"), run.ran.join())
  assert(
    run.output.some((l) => l.includes("cleanup broke")),
    run.output.join("\n"),
  )
})

// The shell itself is rehearsed against Docker (PR for #1090); here its guard.
Deno.test("the snapshot saves nothing unless the running container is healthy or unchecked", () => {
  const [before, saving] = snapshotCommand(PRODUCTION).split("; then ")
  assert(
    before.endsWith(
      `if [ "$health" = "running healthy" ] || [ "$health" = "running none" ]`,
    ),
    before,
  )
  for (const step of ["cp ", "docker tag ", "mv "]) {
    assert(!before.includes(step), `${step}runs outside the guard`)
    assert(saving.includes(step), `${step}is missing`)
  }
})

// The files a root container left in data/ must change hands after the build
// and before the new container starts; a failed step must fail the deploy.
Deno.test("upCommand gives data/ to the image's user before starting it", () => {
  const compose =
    `BUILD_ID=${NEW} docker compose -p antonshubincom --env-file .env.prod`
  assertEquals(upCommand(PRODUCTION, NEW).split(" && "), [
    "cd ~/apps/antonshubin.com",
    "mkdir -p data",
    `${compose} build`,
    `docker run --rm --network none --user root --entrypoint chown -v "$PWD/data:/data:z" antonshubincom-web:latest -R deno:deno /data`,
    `${compose} up -d --no-build --wait --wait-timeout 90`,
  ])
})
