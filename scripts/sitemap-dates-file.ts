/**
 * The sitemap dates file of a deploy: written, carried by the upload, removed.
 * It is gitignored, so a copy left behind would date a later build's sitemap.
 */

import {
  shutdownSignal,
  ShutdownSignalError,
} from "@spy4x/platform/server/shutdown-signal"

const EXIT_CODES = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const
type Stop = keyof typeof EXIT_CODES

/**
 * Runs `write`, which makes `file`, then `upload`, and removes `file` after,
 * also when `upload` throws or SIGINT, SIGTERM or SIGHUP arrives (the process
 * then exits: Deno's default would end it with no `finally` run). A `write`
 * that throws only warns.
 */
export async function withSitemapDates<T>(
  file: string,
  write: () => Promise<void>,
  upload: () => Promise<T>,
): Promise<T> {
  const remove = () => {
    try {
      Deno.removeSync(file)
    } catch (error) {
      // Not found: never written.
      if (!(error instanceof Deno.errors.NotFound)) {
        console.warn(`  ${file} not removed: ${error}`)
      }
    }
  }
  const done = new AbortController()
  const stopped = shutdownSignal({
    signals: Object.keys(EXIT_CODES) as Stop[],
    signal: done.signal,
  })
  stopped.addEventListener("abort", () => {
    if (!(stopped.reason instanceof ShutdownSignalError)) return
    remove()
    Deno.exit(EXIT_CODES[stopped.reason.signal as Stop])
  })
  try {
    try {
      await write()
    } catch (error) {
      console.warn(`  sitemap lastmod skipped: ${error}`)
    }
    return await upload()
  } finally {
    // Removed before the listeners go: a signal in between would leave it.
    remove()
    done.abort()
  }
}
