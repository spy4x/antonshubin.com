// The base run.sh compares with when HEAD is on the target branch, as in the cron runs: the commit
// production runs, which `lighthouse:live` measures after its deploy. Prints its full sha, or why
// there is none, as the last line.
import { type GitRunner, liveBuildId } from "../cloudflare-purge.ts"

/** The full sha of the commit production runs; throws unless it is HEAD or an ancestor of it. */
export async function liveBase(
  readLiveId: () => Promise<string | undefined>,
  git: GitRunner,
): Promise<string> {
  const id = await readLiveId()
  if (!id) throw new Error("production's build id could not be read")
  const known = await git([
    "rev-parse",
    "--verify",
    "--quiet",
    `${id}^{commit}`,
  ])
  if (known.code !== 0) {
    throw new Error(`production runs ${id}, which git does not know here`)
  }
  const commit = known.stdout.trim()
  const behind = await git(["merge-base", "--is-ancestor", commit, "HEAD"])
  if (behind.code !== 0) {
    throw new Error(`production runs ${id}, which is not an ancestor of HEAD`)
  }
  return commit
}

if (import.meta.main) {
  const git: GitRunner = async (args) => {
    const { code, stdout } = await new Deno.Command("git", { args }).output()
    return { code, stdout: new TextDecoder().decode(stdout) }
  }
  try {
    console.log(await liveBase(() => liveBuildId("antonshubin.com"), git))
  } catch (error) {
    console.log((error as Error).message)
    Deno.exit(1)
  }
}
