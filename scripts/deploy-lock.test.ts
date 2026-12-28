// The lock that makes a second `deno task deploy` wait for the running one.
// Nothing here runs scripts/deploy.ts, which deploys the live site.
import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { deployLockPath } from "./deploy-lock.ts"

const WAITING = "Another deploy is running, waiting for it to finish"

/**
 * A stand-in deploy: takes the lock, then works until its stdin closes. Like
 * deploy.ts, it reports an error and calls Deno.exit(1).
 */
const CHILD = `import { acquireDeployLock } from "${new URL(
  "./deploy-lock.ts",
  import.meta.url,
)}"
try {
  const [path, timeout, scenario] = Deno.args
  const lock = await acquireDeployLock(path, Number(timeout))
  const head = "a".repeat(39) + (scenario === "changed commit" ? "b" : "a")
  const id = head.slice(0, 7)
  const live = scenario === "wrong worker" ? "bbbbbbb" : id
  const check = async () => {
    if (scenario === "asset error") throw new Error("unreachable")
    console.log("VERIFIED")
  }
  if (!await lock.reuse(head, id, live, check)) {
    console.log("WORKING")
    await Deno.stdin.read(new Uint8Array(1))
    if (scenario === "failure") throw new Error("release failed")
    console.log("VERIFIED")
    lock.complete(head)
  }
} catch (error) {
  console.error(error.message)
  Deno.exit(1)
}
`

type Deploy = ReturnType<typeof startDeploy>

/** Waits until `ready` says so, and fails with `what` after 60 s. */
async function waitFor(what: string, ready: () => boolean) {
  const deadline = Date.now() + 60_000
  while (!ready()) {
    assert(Date.now() < deadline, `timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

/**
 * Runs `body` in a temp dir with a starter of stand-in deploys, and kills what
 * is left of them.
 */
async function withDeploys(
  body: (
    start: (
      options?: { waitMs?: number; path?: string; scenario?: string },
    ) => Deploy,
    dir: string,
  ) => Promise<void>,
) {
  const dir = await Deno.makeTempDir()
  const started: Deploy[] = []
  try {
    const script = `${dir}/child.ts`
    await Deno.writeTextFile(script, CHILD)
    await body(
      (
        { waitMs = 60_000, path = `${dir}/state/deploy.lock`, scenario = "" } =
          {},
      ) => {
        const deploy = startDeploy(script, path, waitMs, scenario)
        started.push(deploy)
        return deploy
      },
      dir,
    )
  } finally {
    for (const deploy of started) {
      if (!deploy.exited()) deploy.child.kill("SIGKILL")
      await deploy.done
      await deploy.child.stdin.close().catch(() => {})
    }
    await Deno.remove(dir, { recursive: true })
  }
}

function startDeploy(
  script: string,
  lockPath: string,
  waitMs: number,
  scenario: string,
) {
  const config = new URL("../deno.json", import.meta.url).pathname
  const child = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      `--config=${config}`,
      "--allow-read",
      "--allow-write",
      script,
      lockPath,
      String(waitMs),
      scenario,
    ],
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  }).spawn()
  let output = ""
  let exited = false
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder()
    for await (const chunk of stream) {
      output += decoder.decode(chunk, { stream: true })
    }
  }
  const done = Promise.all([
    child.status,
    read(child.stdout),
    read(child.stderr),
  ]).then(([status]) => {
    exited = true
    return status.code
  })
  return { child, done, output: () => output, exited: () => exited }
}

/** Waits until `deploy` works, waits for the lock, or ends. */
async function settled(deploy: Deploy) {
  await waitFor(
    "a deploy to start",
    () =>
      deploy.exited() || deploy.output().includes("WORKING") ||
      deploy.output().includes(WAITING),
  )
}

/** Waits until `deploy` works or ends. */
async function worksOrEnds(deploy: Deploy) {
  await waitFor(
    "a deploy to work",
    () => deploy.exited() || deploy.output().includes("WORKING"),
  )
}

Deno.test("the lock file is in the user's state folder, named by server and folder", () => {
  assertEquals(
    deployLockPath("/home/u", "cloudlab", "~/apps/antonshubin.com/"),
    "/home/u/.local/state/seed-deploy/cloudlab%3Aapps%2Fantonshubin.com.lock",
  )
})

Deno.test("queued deploys verify the same build without releasing twice (#1241)", async () => {
  await withDeploys(async (start) => {
    const first = start()
    await settled(first)
    assertStringIncludes(first.output(), "WORKING")
    // Its wait outlasts waitFor's 60 s, so a timer left running is caught.
    const second = start({ waitMs: 120_000 })
    await settled(second)
    assertStringIncludes(second.output(), WAITING)
    assert(!second.output().includes("WORKING"), second.output())

    const third = start()
    await settled(third)
    assertStringIncludes(third.output(), WAITING)
    await first.child.stdin.close()
    assertEquals(await first.done, 0, first.output())
    await worksOrEnds(second)
    await second.child.stdin.close()
    await waitFor("the second deploy to exit", second.exited)
    assertEquals(await second.done, 0, second.output())
    assert(!second.output().includes("WORKING"), second.output())
    assertStringIncludes(first.output(), "VERIFIED")
    assertStringIncludes(second.output(), "VERIFIED")
    await worksOrEnds(third)
    assert(!third.output().includes("WORKING"), third.output())
    assertEquals(await third.done, 0, third.output())
    assertStringIncludes(third.output(), "VERIFIED")
  })
})

Deno.test("a different target can release while the first is running", async () => {
  await withDeploys(async (start, dir) => {
    const first = start({ path: deployLockPath(dir, "one", "site") })
    await settled(first)
    assertStringIncludes(first.output(), "WORKING")
    const other = start({ path: deployLockPath(dir, "two", "site") })
    await settled(other)
    assertStringIncludes(other.output(), "WORKING")
  })
})

Deno.test("a later deploy releases the same commit again", async () => {
  await withDeploys(async (start) => {
    const first = start()
    await first.child.stdin.close()
    assertEquals(await first.done, 0, first.output())
    const later = start()
    await settled(later)
    assertStringIncludes(later.output(), "WORKING")
  })
})

for (
  const scenario of [
    "changed commit",
    "wrong worker",
    "asset error",
    "failure",
    "corrupt marker",
  ]
) {
  Deno.test(`a queued deploy releases again: ${scenario}`, async () => {
    await withDeploys(async (start, dir) => {
      const path = `${dir}/deploy.lock`
      const first = start({
        path,
        scenario: scenario === "failure" ? scenario : "",
      })
      await settled(first)
      assertStringIncludes(first.output(), "WORKING")
      const next = start({ path, scenario })
      await settled(next)
      assertStringIncludes(next.output(), WAITING)
      if (scenario === "corrupt marker") {
        await Deno.writeTextFile(path, "a".repeat(40) + "?")
        first.child.kill("SIGKILL")
      } else {
        await first.child.stdin.close()
      }
      const code = await first.done
      if (scenario === "failure") {
        assertStringIncludes(first.output(), "release failed")
      } else if (scenario !== "corrupt marker") {
        assertEquals(code, 0, first.output())
      }
      await worksOrEnds(next)
      assertStringIncludes(next.output(), "WORKING")
    })
  })
}

Deno.test("a deploy killed while it holds the lock does not block the next one", async () => {
  await withDeploys(async (start) => {
    const first = start()
    await settled(first)
    assertStringIncludes(first.output(), "WORKING")
    first.child.kill("SIGKILL")
    await first.done

    const next = start()
    await settled(next)
    assert(!next.output().includes(WAITING), next.output())
    assertStringIncludes(next.output(), "WORKING")
  })
})

Deno.test("a deploy already waiting runs when the running one is killed", async () => {
  await withDeploys(async (start) => {
    const prior = start()
    await prior.child.stdin.close()
    assertEquals(await prior.done, 0, prior.output())
    const first = start()
    await settled(first)
    assertStringIncludes(first.output(), "WORKING")
    const second = start()
    await settled(second)
    assertStringIncludes(second.output(), WAITING)
    assert(!second.output().includes("WORKING"), second.output())

    first.child.kill("SIGKILL")
    await first.done
    await worksOrEnds(second)
    assertStringIncludes(second.output(), "WORKING")
  })
})

Deno.test("a wait that runs out names the lock file and the hung process", async () => {
  await withDeploys(async (start, dir) => {
    const holder = start()
    await settled(holder)
    assertStringIncludes(holder.output(), "WORKING")

    const late = start({ waitMs: 50 })
    await waitFor("the expired deploy to exit", () => late.exited())
    assertEquals(await late.done, 1, late.output())
    assertStringIncludes(late.output(), `${dir}/state/deploy.lock`)
    assertStringIncludes(late.output(), "hung `deno task deploy` process")
    assert(!holder.exited(), holder.output())
  })
})

Deno.test("a lock folder that cannot be created fails at once with its own error", async () => {
  await withDeploys(async (start, dir) => {
    await Deno.writeTextFile(`${dir}/file`, "")
    const deploy = start({ path: `${dir}/file/state/deploy.lock` })
    await settled(deploy)
    assertEquals(await deploy.done, 1, deploy.output())
    assertStringIncludes(deploy.output(), "mkdir")
    assert(!deploy.output().includes("Another deploy"), deploy.output())
  })
})
