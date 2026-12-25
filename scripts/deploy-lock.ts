/**
 * Lets one deploy run at a time on this machine, for this user: a second one
 * waits for the running one to finish. Another machine or user is not covered.
 *
 * The lock is the kernel's (flock), so it frees itself when its process dies,
 * however it dies. A deploy killed with SIGKILL can still leave its ssh child
 * working on the server; that is accepted.
 */

import { denoFileSystem } from "@spy4x/platform/server/deno-fs"
import { FileLock } from "@spy4x/platform/server/file-lock"
import { join } from "@std/path"

/**
 * The lock file of the deploy to `remotePath` on `server`. It lives in the
 * user's state folder, not in the checkout, because every worktree deploys to
 * the same folder on the server.
 */
export function deployLockPath(
  home: string,
  server: string,
  remotePath: string,
): string {
  const folder = remotePath.replace(/^~\/|\/$/g, "")
  const name = encodeURIComponent(`${server}:${folder}`)
  return join(home, ".local/state/seed-deploy", `${name}.lock`)
}

/**
 * Takes the lock file at `path`, waiting first when another deploy holds it.
 * The caller holds the lock until it releases it or its process ends.
 *
 * @throws {Error} Naming the lock file when it stayed held for `waitMs`; an
 *   error of the lock itself, such as an uncreatable folder, passes through.
 */
export async function acquireDeployLock(
  path: string,
  { waitMs, intervalMs } = { waitMs: 30 * 60_000, intervalMs: 2_000 },
): Promise<FileLock> {
  const lock = new FileLock({ fs: denoFileSystem, path })
  const minutes = waitMs / 60_000
  // Set at the first refusal, and by the clock: a loaded machine makes the
  // attempts late.
  let deadline = Infinity
  while (true) {
    const taken = await lock.tryAcquire()
    if (performance.now() > deadline) {
      await lock.release()
      throw new Error(
        `Another deploy has held ${path} for ${minutes} minutes. ` +
          "Check for a hung `deno task deploy` process.",
      )
    }
    if (taken) return lock
    if (deadline === Infinity) {
      console.log(
        "Another deploy is running, waiting for it to finish " +
          `(up to ${minutes} minutes).`,
      )
      deadline = performance.now() + waitMs
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
}
