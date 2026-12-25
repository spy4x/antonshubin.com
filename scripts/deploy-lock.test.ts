// The lock that makes a second `deno task deploy` wait for the running one.
// Nothing here runs scripts/deploy.ts, which deploys the live site.
import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { acquireDeployLock, deployLockPath } from "./deploy-lock.ts"

const WAITING = "Another deploy is running, waiting for it to finish"

/** A stand-in deploy: takes the lock, then works until its stdin closes. */
const CHILD = `import { acquireDeployLock } from "${new URL(
  "./deploy-lock.ts",
  import.meta.url,
)}"
await acquireDeployLock(Deno.args[0], { waitMs: 60_000, intervalMs: 20 })
console.log("WORKING")
await Deno.stdin.read(new Uint8Array(1))
`

async function inTempDir(body: (dir: string) => Promise<void>) {
  const dir = await Deno.makeTempDir()
  try {
    await body(dir)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

/** Waits until `ready` says so, and fails with `what` after 60 s. */
async function waitFor(what: string, ready: () => boolean) {
  const deadline = Date.now() + 60_000
  while (!ready()) {
    assert(Date.now() < deadline, `timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

/** Runs `body` with a starter of stand-in deploys, and kills what is left. */
async function withDeploys(
  body: (start: () => ReturnType<typeof startDeploy>) => Promise<void>,
) {
  await inTempDir(async (dir) => {
    const script = `${dir}/child.ts`
    await Deno.writeTextFile(script, CHILD)
    const started: ReturnType<typeof startDeploy>[] = []
    try {
      await body(() => {
        const deploy = startDeploy(script, `${dir}/state/deploy.lock`)
        started.push(deploy)
        return deploy
      })
    } finally {
      for (const deploy of started) {
        if (!deploy.exited()) deploy.child.kill("SIGKILL")
        await deploy.done
        await deploy.child.stdin.close().catch(() => {})
      }
    }
  })
}

function startDeploy(script: string, lockPath: string) {
  const config = new URL("../deno.json", import.meta.url).pathname
  const child = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      `--config=${config}`,
      "--allow-read",
      "--allow-write",
      script,
      lockPath,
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
async function settled(deploy: ReturnType<typeof startDeploy>) {
  await waitFor(
    "a deploy to start",
    () =>
      deploy.exited() || deploy.output().includes("WORKING") ||
      deploy.output().includes(WAITING),
  )
}

Deno.test("the lock file is in the user's state folder, named by server and folder", () => {
  assertEquals(
    deployLockPath("/home/u", "cloudlab", "~/apps/antonshubin.com/"),
    "/home/u/.local/state/seed-deploy/cloudlab%3Aapps%2Fantonshubin.com.lock",
  )
})

Deno.test("a second deploy waits for the running one, then succeeds", async () => {
  await withDeploys(async (start) => {
    const first = start()
    await settled(first)
    assertStringIncludes(first.output(), "WORKING")
    const second = start()
    await settled(second)
    assertStringIncludes(second.output(), WAITING)
    assert(!second.output().includes("WORKING"), second.output())

    await first.child.stdin.close()
    assertEquals(await first.done, 0, first.output())
    await waitFor(
      "the second deploy to work",
      () => second.exited() || second.output().includes("WORKING"),
    )
    await second.child.stdin.close()
    assertEquals(await second.done, 0, second.output())
    assertStringIncludes(second.output(), "WORKING")
  })
})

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

Deno.test("a wait that runs out names the lock file and the hung process", async () => {
  await inTempDir(async (dir) => {
    const path = `${dir}/deploy.lock`
    const holder = await acquireDeployLock(path)
    // Ends a wait that never gives up, so that failure cannot hang the test.
    const rescue = setTimeout(() => holder.release(), 10_000)
    try {
      const error = await assertRejects(
        () => acquireDeployLock(path, { waitMs: 50, intervalMs: 10 }),
        Error,
      )
      assertStringIncludes(error.message, path)
      assertStringIncludes(error.message, "hung `deno task deploy` process")
    } finally {
      clearTimeout(rescue)
      await holder.release()
    }
  })
})

Deno.test("a lock that frees only after the wait ran out is given back", async () => {
  await inTempDir(async (dir) => {
    const path = `${dir}/deploy.lock`
    const holder = await acquireDeployLock(path)
    // The holder ends as the waiting line prints, and a wait of 0 ms is over
    // before the next attempt, which therefore succeeds too late.
    const log = console.log
    console.log = () => holder.release()
    try {
      await assertRejects(
        () => acquireDeployLock(path, { waitMs: 0, intervalMs: 10 }),
        Error,
        path,
      )
    } finally {
      console.log = log
      await holder.release()
    }
    const next = await acquireDeployLock(path, { waitMs: 0, intervalMs: 10 })
    await next.release()
  })
})

Deno.test("a lock folder that cannot be created fails at once with its own error", async () => {
  await inTempDir(async (dir) => {
    await Deno.writeTextFile(`${dir}/file`, "")
    const error = await assertRejects(
      () =>
        acquireDeployLock(`${dir}/file/state/deploy.lock`, {
          waitMs: 50,
          intervalMs: 10,
        }),
      Error,
    )
    assert(!error.message.includes("Another deploy"), error.message)
  })
})
