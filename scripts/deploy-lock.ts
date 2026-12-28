/**
 * Lets one deploy run at a time on this machine, for this user: a second one
 * waits for the running one to finish. Another machine or user is not covered.
 *
 * The lock is the kernel's (flock), so it frees itself when its process dies,
 * however it dies. A deploy killed with SIGKILL can still leave its ssh child
 * working on the server; that is accepted.
 */

import { dirname, join } from "@std/path"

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
 * The caller holds the lock until its process ends; there is no release. After
 * a throw the caller must exit: the pending lock call could still succeed.
 * Only a waiter may reuse a successful release. Clear the record before any
 * preflight or release so a failure leaves nothing for the next waiter.
 *
 * @throws {Error} Naming the lock file when it stayed held for `waitMs`; an
 *   error of the lock itself, such as an uncreatable folder, passes through.
 */
export async function acquireDeployLock(
  path: string,
  waitMs = 30 * 60_000,
) {
  await Deno.mkdir(dirname(path), { recursive: true })
  const file = await Deno.open(path, { create: true, write: true })
  const waited = !file.tryLockSync(true)
  if (waited) await waitForLock(file, path, waitMs)
  const previous = waited ? Deno.readTextFileSync(path) : undefined
  file.truncateSync()

  function complete(head: string) {
    Deno.writeTextFileSync(path, head)
  }

  return {
    complete,
    async reuse(
      head: string,
      buildId: string,
      live: string | undefined,
      check: () => Promise<void>,
    ) {
      if (previous !== head || live !== buildId) return false
      try {
        await check()
      } catch {
        console.warn("Live asset check failed, deploying again.")
        return false
      }
      complete(head)
      return true
    },
  }
}

/** Bound the blocking flock call without releasing the file descriptor. */
async function waitForLock(file: Deno.FsFile, path: string, waitMs: number) {
  const minutes = waitMs / 60_000
  console.log(
    "Another deploy is running, waiting for it to finish " +
      `(up to ${minutes} minutes).`,
  )
  let timer: number | undefined
  const expiry = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new Error(
          `Another deploy has held ${path} for ${minutes} minutes. ` +
            "Check for a hung `deno task deploy` process.",
        ),
      )
    }, waitMs)
  })
  try {
    await Promise.race([file.lock(true), expiry])
  } finally {
    clearTimeout(timer)
  }
}
