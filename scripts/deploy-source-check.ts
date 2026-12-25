/**
 * Lets `scripts/deploy.ts` ship only reviewed, merged code: the deploy uploads
 * the working tree and labels it with the commit hash of HEAD (#1089).
 */

/** Runs `git` with the given arguments; `deploy.ts` supplies the real one. */
export type GitRunner = (
  args: string[],
) => Promise<{ code: number; stdout: string; stderr: string }>

const MAIN_REF = "refs/remotes/origin/main"

/** The stdout of a git command that must succeed; a failure stops the deploy. */
async function gitOutput(git: GitRunner, args: string[]): Promise<string> {
  const result = await git(args)
  if (result.code !== 0) {
    throw new Error(
      `Deploy stopped: \`git ${
        args.join(" ")
      }\` failed (exit ${result.code}): ${result.stderr.trim()}`,
    )
  }
  return result.stdout
}

/**
 * Returns the full hash of the commit to deploy: HEAD, when the working tree is
 * clean and HEAD is the freshly fetched origin/main. With `olderCommit`, HEAD
 * may also be an older commit of origin/main. Throws otherwise, and on any git
 * failure.
 */
export async function checkDeploySource(
  git: GitRunner,
  olderCommit: boolean,
): Promise<string> {
  await gitOutput(git, [
    "fetch",
    "--quiet",
    "origin",
    `+refs/heads/main:${MAIN_REF}`,
  ])

  const changed = (await gitOutput(git, [
    "status",
    "--porcelain",
    "--untracked-files=normal",
  ])).split("\n").filter(Boolean).map((line) => line.slice(3))
  if (changed.length > 0) {
    const more = changed.length > 5 ? ` and ${changed.length - 5} more` : ""
    throw new Error(
      `Deploy refused: uncommitted changes in ${
        changed.slice(0, 5).join(", ")
      }${more}. Commit or discard them.`,
    )
  }

  const head = (await gitOutput(git, ["rev-parse", "HEAD"])).trim()
  const main = (await gitOutput(git, ["rev-parse", MAIN_REF])).trim()
  if (head === main) return head

  const short = head.slice(0, 7)
  if (!olderCommit) {
    throw new Error(
      `Deploy refused: HEAD ${short} is not origin/main ${main.slice(0, 7)}. ` +
        "Update with `git pull --ff-only` on main, or pass `--older-commit` " +
        "to deploy an older merged commit deliberately.",
    )
  }
  const ancestor = await git(["merge-base", "--is-ancestor", "HEAD", MAIN_REF])
  if (ancestor.code === 0) return head
  if (ancestor.code === 1) {
    throw new Error(
      `Deploy refused: HEAD ${short} is not on origin/main. Unmerged code is ` +
        "never deployed.",
    )
  }
  throw new Error(
    `Deploy stopped: \`git merge-base\` failed (exit ${ancestor.code}): ${ancestor.stderr.trim()}`,
  )
}
