import { assertEquals, assertRejects } from "jsr:@std/assert@^1"
import type { GitRunner } from "../cloudflare-purge.ts"
import { liveBase } from "./live-base.ts"

const ID = "f8562fb7"
const LIVE = `${ID}${"0".repeat(32)}`
const HEAD = `c2a265b6${"0".repeat(32)}`

/** A git that knows `LIVE` and `HEAD`, where only `ancestors` are behind HEAD. */
function gitWith(ancestors: string[]): GitRunner {
  return (args) => {
    if (args[0] === "rev-parse") {
      const id = args[args.length - 1].replace("^{commit}", "")
      const sha = [LIVE, HEAD].find((commit) => commit.startsWith(id))
      return Promise.resolve({
        code: sha ? 0 : 1,
        stdout: sha ? `${sha}\n` : "",
      })
    }
    assertEquals(args, ["merge-base", "--is-ancestor", args[2], "HEAD"])
    const code = ancestors.includes(args[2]) ? 0 : 1
    return Promise.resolve({ code, stdout: "" })
  }
}

const serves = (id: string | undefined) => () => Promise.resolve(id)

Deno.test("the live commit behind HEAD is the base, as a full sha", async () => {
  assertEquals(await liveBase(serves(ID), gitWith([LIVE])), LIVE)
})

Deno.test("the live commit that is HEAD is the base", async () => {
  const id = HEAD.slice(0, 8)
  assertEquals(await liveBase(serves(id), gitWith([HEAD])), HEAD)
})

Deno.test("no live build id means no base", async () => {
  await assertRejects(
    () => liveBase(serves(undefined), gitWith([LIVE])),
    Error,
    "production's build id could not be read",
  )
})

Deno.test("a live id git does not know means no base", async () => {
  await assertRejects(
    () => liveBase(serves("abcdef12"), gitWith([LIVE])),
    Error,
    "production runs abcdef12, which git does not know here",
  )
})

Deno.test("a live commit that is not behind HEAD means no base", async () => {
  await assertRejects(
    () => liveBase(serves(ID), gitWith([])),
    Error,
    `production runs ${ID}, which is not an ancestor of HEAD`,
  )
})
