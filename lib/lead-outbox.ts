/**
 * What happens to a validated brief (#1087): store it, then mail it, retry the
 * stored ones until the relay accepts them, and alert the owner when one is
 * waiting or lost. A crash between the relay accepting a brief and its file
 * being deleted mails it twice; that is accepted, a lost brief is not.
 */
import { type Lead, type LeadMailDeps, notifyOwner } from "./lead-mail.ts"
import type { LeadStore } from "./lead-store.ts"
import type { EmailTrace } from "./mail.ts"

const MINUTE = 60_000
/** Waits between retries; the last one repeats while any brief remains. */
const BACKOFF_MS = [MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE]
/** Each kind of alert is sent at most once in this long. */
const ALERT_EVERY_MS = 24 * 60 * MINUTE

export interface LeadOutboxDeps extends Omit<LeadMailDeps, "trace"> {
  store: LeadStore
  /** Pushes to the owner and resolves `false` when it did not get there;
   * `null` when no push service is configured. */
  alert: ((title: string, message: string) => Promise<boolean>) | null
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (timer: unknown) => void
}

export interface LeadAnswer {
  status: number
  body: Record<string, unknown>
  /** The send still in flight; the route does not wait for it, a test does. */
  done: Promise<void>
}

export function createLeadOutbox(deps: LeadOutboxDeps) {
  const {
    store,
    now = Date.now,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (timer) => clearTimeout(timer as number),
  } = deps
  const log = deps.log ?? console
  const inFlight = new Set<string>()
  const unreadable = new Set<string>()
  /** Mailed, but the file could not be deleted: a retry only deletes it. */
  const mailed = new Set<string>()
  const alerted: Partial<Record<"waiting" | "lost", number>> = {}
  let timer: unknown
  let step = 0
  let sweeping: Promise<void> | undefined
  let cleaned: Promise<unknown> = Promise.resolve()

  const reason = (err: unknown) =>
    err instanceof Error ? err.message : String(err)

  /** Mails one brief. A relay's refusal can quote what the visitor typed, so
   * those values are cut from every line. */
  function send(lead: Lead, trace?: EmailTrace): Promise<boolean> {
    const values = [lead.email, lead.name, lead.techStack, lead.source]
    const redact = (arg: unknown) =>
      values.reduce<string>(
        (text, value) => value ? text.replaceAll(value, "<redacted>") : text,
        String(arg),
      )
    return notifyOwner(lead, {
      ...deps,
      trace,
      log: {
        log: (...args) => log.log(...args.map(redact)),
        error: (...args) => log.error(...args.map(redact)),
      },
    })
  }

  async function alert(kind: "waiting" | "lost"): Promise<void> {
    if (now() - (alerted[kind] ?? -Infinity) < ALERT_EVERY_MS) return
    alerted[kind] = now()
    let pushed = false
    try {
      if (!deps.alert) {
        log.error(`[LEAD] ntfy not configured, no "${kind}" alert sent`)
      } else if (kind === "lost") {
        pushed = await deps.alert(
          "A brief was lost",
          "A brief could be neither stored nor mailed. The visitor was told it failed. See the container log.",
        )
      } else {
        const count = (await store.list()).filter((id) =>
          !inFlight.has(id) && !unreadable.has(id) && !mailed.has(id)
        ).length
        pushed = await deps.alert(
          "Briefs are waiting",
          `${count} brief${
            count === 1 ? " is" : "s are"
          } stored in ${store.dir} but could not be mailed. The site keeps retrying. See the container log.`,
        )
      }
      if (deps.alert && !pushed) log.error(`[LEAD] "${kind}" alert not sent`)
    } catch (err) {
      log.error(`[LEAD] "${kind}" alert not sent:`, reason(err))
    }
    if (!pushed) delete alerted[kind]
  }

  function cancelTimer() {
    if (timer !== undefined) clearTimer(timer)
    timer = undefined
  }

  function schedule() {
    if (timer !== undefined || sweeping) return
    const ms = BACKOFF_MS[Math.min(step++, BACKOFF_MS.length - 1)]
    timer = setTimer(() => {
      timer = undefined
      sweep().catch((err) => log.error("[LEAD] retry failed:", reason(err)))
    }, ms)
  }

  /** Schedules a retry while briefs remain, and forgets the backoff and the
   * alert limit once none does. */
  async function settle(): Promise<void> {
    try {
      const left = (await store.list()).filter((id) => !unreadable.has(id))
      if (!left.length) {
        step = 0
        cancelTimer()
        delete alerted.waiting
      } else if (left.some((id) => !inFlight.has(id))) {
        schedule()
      }
    } catch (err) {
      log.error("[LEAD] cannot read the stored leads:", reason(err))
      schedule()
    }
  }

  /** One send of one stored brief, unless one is already running. */
  async function attempt(id: string, trace?: EmailTrace): Promise<void> {
    if (inFlight.has(id)) return
    inFlight.add(id)
    let failed = false
    try {
      const file = await store.read(id)
      if (file.kind === "invalid" && !unreadable.has(id)) {
        unreadable.add(id)
        // Never `file.reason`: a parse error quotes the text.
        log.error(`[LEAD] skipping unreadable stored lead ${id}.json`)
      }
      if (file.kind !== "ok") return
      if (mailed.has(id) || await send(file.value.lead, trace)) {
        mailed.add(id)
        await store.remove(id)
        mailed.delete(id)
      } else failed = true
    } catch (err) {
      failed = !mailed.has(id)
      log.error(`[LEAD] could not handle ${id}.json:`, reason(err))
    } finally {
      inFlight.delete(id)
    }
    if (failed) alert("waiting")
  }

  /** Tries every stored brief, oldest first; one sweep at a time. */
  function sweep(): Promise<void> {
    if (sweeping) return sweeping
    cancelTimer()
    sweeping = (async () => {
      try {
        for (const id of await store.list()) await attempt(id)
      } finally {
        sweeping = undefined
        await settle()
      }
    })()
    return sweeping
  }

  return {
    async deliver(lead: Lead, trace?: EmailTrace): Promise<LeadAnswer> {
      await cleaned
      let id: string
      try {
        id = await store.save(lead, new Date(now()))
      } catch (err) {
        log.error("[LEAD] could not store the lead:", reason(err))
        const done = Promise.resolve()
        if (await send(lead, trace)) {
          return { status: 200, body: { ok: true }, done }
        }
        alert("lost")
        return {
          status: 503,
          body: { error: "Your brief could not be sent." },
          done,
        }
      }
      const done = attempt(id, trace).then(settle)
      return { status: 200, body: { ok: true }, done }
    },
    /** Removes leftover temp files, then retries what is stored. Never throws. */
    async start(): Promise<void> {
      const removing = store.removeTemp()
      cleaned = removing.catch(() => {})
      try {
        await removing
        await sweep()
      } catch (err) {
        log.error("[LEAD] cannot read the stored leads:", reason(err))
      }
    },
    sweep,
    /** Resolves once no sweep is running. */
    idle: (): Promise<void> => sweeping ?? Promise.resolve(),
  }
}
