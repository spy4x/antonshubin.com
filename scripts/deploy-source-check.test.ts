// What the deploy agrees to upload (#1089). The git runner is a fake: the unit
// tests may not spawn git.
import {
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { checkDeploySource, type GitRunner } from "./deploy-source-check.ts"

const HEAD = "1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const MAIN = "2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"

const FETCH = "fetch --quiet origin +refs/heads/main:refs/remotes/origin/main"
const STATUS = "status --porcelain --untracked-files=normal"
const REV_HEAD = "rev-parse HEAD"
const REV_MAIN = "rev-parse refs/remotes/origin/main"
const ANCESTOR = "merge-base --is-ancestor HEAD refs/remotes/origin/main"

interface Answer {
  code?: number
  stdout?: string
  stderr?: string
}

/**
 * A git that answers a clean checkout at origin/main, except for the commands
 * in `answers`. An unexpected command throws.
 */
function fakeGit(answers: Record<string, Answer> = {}) {
  const calls: string[] = []
  const all: Record<string, Answer> = {
    [FETCH]: {},
    [STATUS]: {},
    [REV_HEAD]: { stdout: `${HEAD}\n` },
    [REV_MAIN]: { stdout: `${HEAD}\n` },
    ...answers,
  }
  const git: GitRunner = (args) => {
    const command = args.join(" ")
    calls.push(command)
    const answer = all[command]
    if (!answer) throw new Error(`unexpected git ${command}`)
    return Promise.resolve({ code: 0, stdout: "", stderr: "", ...answer })
  }
  return { git, calls }
}

/** HEAD differs from origin/main; `code` is what merge-base answers. */
function behindOrAside(code: number): Record<string, Answer> {
  return {
    [REV_MAIN]: { stdout: `${MAIN}\n` },
    [ANCESTOR]: { code },
  }
}

async function refusal(
  answers: Record<string, Answer>,
  olderCommit: boolean,
): Promise<string> {
  const error = await assertRejects(
    () => checkDeploySource(fakeGit(answers).git, olderCommit),
    Error,
  )
  return error.message
}

Deno.test("a clean checkout at origin/main deploys HEAD", async () => {
  assertEquals(await checkDeploySource(fakeGit().git, false), HEAD)
})

Deno.test("the older-commit flag changes nothing at origin/main", async () => {
  assertEquals(await checkDeploySource(fakeGit().git, true), HEAD)
})

Deno.test("a modified file is refused and named", async () => {
  const message = await refusal(
    { [STATUS]: { stdout: " M lib/tools.ts\n" } },
    false,
  )
  assertStringIncludes(message, "uncommitted changes in lib/tools.ts.")
  assertStringIncludes(message, "Commit or discard them")
})

Deno.test("an untracked file is refused", async () => {
  const message = await refusal(
    { [STATUS]: { stdout: "?? notes.md\n" } },
    false,
  )
  assertStringIncludes(message, "uncommitted changes in notes.md.")
})

Deno.test("only five changed files are named, the rest counted", async () => {
  const stdout = [1, 2, 3, 4, 5, 6, 7].map((n) => ` M f${n}.ts\n`).join("")
  const message = await refusal({ [STATUS]: { stdout } }, false)
  assertStringIncludes(message, "f1.ts, f2.ts, f3.ts, f4.ts, f5.ts and 2 more.")
})

Deno.test("the older-commit flag does not allow uncommitted changes", async () => {
  const message = await refusal(
    { ...behindOrAside(0), [STATUS]: { stdout: " M lib/tools.ts\n" } },
    true,
  )
  assertStringIncludes(message, "uncommitted changes")
})

Deno.test("an older commit without the flag is refused and told the flag", async () => {
  const message = await refusal(behindOrAside(0), false)
  assertStringIncludes(message, "HEAD 1111111 is not origin/main 2222222")
  assertStringIncludes(message, "git pull --ff-only")
  assertStringIncludes(message, "--older-commit")
})

Deno.test("an older commit on main deploys with the flag", async () => {
  const { git } = fakeGit(behindOrAside(0))
  assertEquals(await checkDeploySource(git, true), HEAD)
})

Deno.test("a commit that is not on main is refused", async () => {
  const message = await refusal(behindOrAside(1), false)
  assertStringIncludes(message, "is not origin/main")
})

Deno.test("the flag does not allow a commit that is not on main", async () => {
  const message = await refusal(behindOrAside(1), true)
  assertStringIncludes(message, "HEAD 1111111 is not on origin/main")
})

Deno.test("a failed fetch stops the deploy with git's error", async () => {
  const { git, calls } = fakeGit({
    [FETCH]: { code: 128, stderr: "fatal: could not read from remote\n" },
  })
  const error = await assertRejects(
    () => checkDeploySource(git, false),
    Error,
  )
  assertStringIncludes(error.message, "fatal: could not read from remote")
  assertEquals(calls, [FETCH])
})

Deno.test("a failed git status is never read as a clean tree", async () => {
  const message = await refusal(
    { [STATUS]: { code: 128, stderr: "fatal: index file corrupt" } },
    false,
  )
  assertStringIncludes(message, "index file corrupt")
})

Deno.test("a failed rev-parse of HEAD stops the deploy", async () => {
  // Both answers empty, so an unchecked failure would compare as equal.
  const message = await refusal({
    [REV_HEAD]: { code: 128, stderr: "fatal: bad HEAD" },
    [REV_MAIN]: {},
  }, false)
  assertStringIncludes(message, "fatal: bad HEAD")
})

Deno.test("a failed rev-parse of origin/main stops the deploy", async () => {
  const message = await refusal(
    { [REV_MAIN]: { code: 128, stderr: "fatal: unknown revision" } },
    false,
  )
  assertStringIncludes(message, "fatal: unknown revision")
})

Deno.test("a failed merge-base stops the deploy with git's error", async () => {
  const message = await refusal({
    ...behindOrAside(128),
    [ANCESTOR]: { code: 128, stderr: "fatal: not a valid object name" },
  }, true)
  assertStringIncludes(message, "failed (exit 128)")
  assertStringIncludes(message, "not a valid object name")
})

Deno.test("main is fetched before origin/main is read", async () => {
  const { git, calls } = fakeGit(behindOrAside(0))
  await checkDeploySource(git, true)
  assertEquals(calls, [FETCH, STATUS, REV_HEAD, REV_MAIN, ANCESTOR])
})
