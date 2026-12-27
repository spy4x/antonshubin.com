// The owner's push alerts: the ntfy wiring, and "each kind at most once a day".
import { NtfyClient, ntfyConfigFromEnv } from "@spy4x/integrations/ntfy"
import type { MailLog } from "./mail.ts"

/** Each kind of alert is sent at most once in this long. */
const ALERT_EVERY_MS = 24 * 60 * 60_000

/** Pushes to the owner and resolves `false` when it did not get there;
 * `null` when no push service is configured. */
export type OwnerPush =
  | ((title: string, message: string) => Promise<boolean>)
  | null

/** The push the env configures. `tag` starts the log line when it refuses. */
export function ntfyPush(tag: string): OwnerPush {
  try {
    const config = ntfyConfigFromEnv()
    if (!config) return null
    const client = new NtfyClient(config)
    return async (title, message) =>
      (await client.notifyFailure(title, message)).ok
  } catch (err) {
    // A bad NTFY_URL or token must not stop the site.
    console.error(
      `[${tag}] ntfy settings refused:`,
      err instanceof Error ? err.message : String(err),
    )
    return null
  }
}

/**
 * Alerts of each kind `K`, at most once a day. A push that fails does not
 * count, so the next one of its kind is tried again. `send` never throws.
 */
export function createOwnerAlerts<K extends string>(
  deps: { push: OwnerPush; tag: string; now: () => number; log: MailLog },
) {
  const { push, tag, now, log } = deps
  const alerted = new Map<K, number>()
  return {
    async send(
      kind: K,
      title: string,
      message: () => string | Promise<string>,
    ): Promise<void> {
      if (now() - (alerted.get(kind) ?? -Infinity) < ALERT_EVERY_MS) return
      alerted.set(kind, now())
      let pushed = false
      try {
        if (!push) {
          log.error(`[${tag}] ntfy not configured, no "${kind}" alert sent`)
        } else {
          pushed = await push(title, await message())
          if (!pushed) log.error(`[${tag}] "${kind}" alert not sent`)
        }
      } catch (err) {
        log.error(
          `[${tag}] "${kind}" alert not sent:`,
          err instanceof Error ? err.message : String(err),
        )
      }
      if (!pushed) alerted.delete(kind)
    },
    /** The next alert of `kind` is sent, however recent the last one. */
    forget(kind: K): void {
      alerted.delete(kind)
    },
  }
}
