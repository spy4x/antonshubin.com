/**
 * The owner's push alerts about project briefs: each kind at most once a day, holding nothing a
 * visitor typed.
 *
 * @module
 */
import { NtfyClient } from "@spy4x/integrations/ntfy"
import type { EnvReader } from "@spy4x/platform/server/process"

/** Each kind of alert is sent at most once in this long. */
const ALERT_EVERY_MS = 24 * 60 * 60_000

/** What an alert is about. */
export type BriefAlertKind = `waiting` | `lost` | `limited`

/** Pushes to the owner; `false` when it did not get there, `null` with no push service set. */
export type OwnerPush = ((title: string, message: string) => Promise<boolean>) | null

/** The alerts of one process. */
export interface BriefAlerts {
  /** Sends the alert unless its kind went out in the last day. Never throws. */
  send(kind: BriefAlertKind, title: string, message: string): Promise<void>
  /** Lets the next alert of `kind` go out however recent the last one. */
  forget(kind: BriefAlertKind): void
}

/**
 * The push `ALERT_NTFY_URL`, `ALERT_NTFY_TOPIC` and `ALERT_NTFY_TOKEN` configure. Settings ntfy
 * refuses are logged without their values and never stop the process.
 */
export function readOwnerPush(env: EnvReader, log: (line: string) => void): OwnerPush {
  const baseUrl = env.get(`ALERT_NTFY_URL`)?.trim()
  const topic = env.get(`ALERT_NTFY_TOPIC`)?.trim()
  if (!baseUrl || !topic) return null
  try {
    const client = new NtfyClient({
      baseUrl,
      topic,
      token: env.get(`ALERT_NTFY_TOKEN`)?.trim() || undefined,
    })
    return async (title, message) => (await client.notifyFailure(title, message)).ok
  } catch {
    log(`error: brief alerts are off: ntfy refuses the ALERT_NTFY_* settings`)
    return null
  }
}

/**
 * The alerts, counted in memory: a restart may repeat one. A push that fails does not count, so the
 * next one of its kind is tried again.
 */
export function createBriefAlerts(
  { push, log, now = Date.now }: {
    push: OwnerPush
    log: (line: string) => void
    now?: () => number
  },
): BriefAlerts {
  const sentAt = new Map<BriefAlertKind, number>()
  return {
    async send(kind, title, message) {
      if (now() - (sentAt.get(kind) ?? -Infinity) < ALERT_EVERY_MS) return
      if (!push) {
        log(`error: no "${kind}" brief alert sent: ALERT_NTFY_URL is not set`)
        return
      }
      sentAt.set(kind, now())
      const pushed = await push(title, message).catch(() => false)
      if (pushed) return
      sentAt.delete(kind)
      log(`error: the "${kind}" brief alert was not sent`)
    },
    forget(kind) {
      sentAt.delete(kind)
    },
  }
}
