/**
 * What happens to a validated brief (#1087): store it, then mail it, retry the
 * stored ones until the relay accepts them, and alert the owner when one is
 * waiting or lost, or the mail limit is reached. All visitors together get at
 * most {@link BRIEF_MAILS_PER_HOUR} mails an hour and
 * {@link BRIEF_MAILS_PER_DAY} a day: a brief over that stays stored and is
 * mailed once a window frees. The counts live in memory, so a restart clears
 * them. A crash between the relay accepting a brief and its file being deleted
 * mails it twice; that is accepted, a lost brief is not.
 */
import { createMemoryRateLimiter } from "@spy4x/platform/rate-limit/memory"
import { sha256Hex } from "@spy4x/platform/tokens"
import { type Lead, type LeadMailDeps, notifyOwner } from "./lead-mail.ts"
import type { LeadStore } from "./lead-store.ts"
import type { EmailTrace } from "./mail.ts"
import { createOwnerAlerts, type OwnerPush } from "./owner-alert.ts"

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const MAX_RECEIPTS = 4096
/** Waits between retries; the last one repeats while any brief remains. */
const BACKOFF_MS = [MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE]
/** Brief mails the site sends the owner per hour and per day. */
export const BRIEF_MAILS_PER_HOUR = 10
export const BRIEF_MAILS_PER_DAY = 30

export interface LeadOutboxDeps extends Omit<LeadMailDeps, "trace"> {
  store: LeadStore
  alert: OwnerPush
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
  const alerts = createOwnerAlerts<"waiting" | "lost" | "limited">({
    push: deps.alert,
    tag: "LEAD",
    now,
    log,
  })
  const hourly = createMemoryRateLimiter({
    limit: BRIEF_MAILS_PER_HOUR,
    windowMs: 60 * MINUTE,
    clock: now,
  })
  const daily = createMemoryRateLimiter({
    limit: BRIEF_MAILS_PER_DAY,
    windowMs: DAY,
    clock: now,
  })
  /** The last send was held by the limit, so older briefs may be waiting. */
  let holding = false
  let timer: unknown
  let step = 0
  let sweeping: Promise<void> | undefined
  let cleaned: Promise<unknown> = Promise.resolve()

  const reason = (err: unknown) =>
    err instanceof Error ? err.message : String(err)

  /** Takes a slot of the hour and of the day, or neither. Returns how to give
   * them back, or nothing when either window is full. */
  function takeSlot(): (() => void) | undefined {
    const hour = hourly.check("briefs")
    if (!hour.allowed) return
    const day = daily.check("briefs")
    if (!day.allowed) {
      hourly.refund("briefs", hour.at)
      return
    }
    return () => {
      hourly.refund("briefs", hour.at)
      daily.refund("briefs", day.at)
    }
  }

  /** A mail that did not go out keeps no slot. */
  async function mail(
    lead: Lead,
    trace?: EmailTrace,
  ): Promise<"sent" | "failed" | "held"> {
    const refund = takeSlot()
    holding = !refund
    if (!refund) {
      log.log("[LEAD] brief mail limit reached, not mailed now")
      return "held"
    }
    let sent = false
    try {
      sent = await notifyOwner(lead, { ...deps, trace })
    } finally {
      if (!sent) refund()
    }
    return sent ? "sent" : "failed"
  }

  const alertWaiting = () =>
    alerts.send("waiting", "Briefs are waiting", async () => {
      const count = (await store.list()).filter((id) =>
        !inFlight.has(id) && !unreadable.has(id) && !mailed.has(id)
      ).length
      return `${count} brief${
        count === 1 ? " is" : "s are"
      } stored in ${store.dir} but could not be mailed. The site keeps retrying. See the container log.`
    })

  const alertLost = () =>
    alerts.send(
      "lost",
      "A brief was lost",
      () =>
        "A brief could be neither stored nor mailed. The visitor was told it failed. See the container log.",
    )

  const alertLimited = () =>
    alerts.send(
      "limited",
      "Brief mail limit reached",
      () =>
        `The site mails at most ${BRIEF_MAILS_PER_HOUR} briefs an hour and ${BRIEF_MAILS_PER_DAY} a day. The others are stored in ${store.dir} and mailed later.`,
    )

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
   * waiting alert's limit once none does. */
  async function settle(): Promise<void> {
    try {
      const left = (await store.list()).filter((id) => !unreadable.has(id))
      if (!left.length) {
        step = 0
        cancelTimer()
        alerts.forget("waiting")
      } else if (left.some((id) => !inFlight.has(id))) {
        schedule()
      }
    } catch (err) {
      log.error("[LEAD] cannot read the stored leads:", reason(err))
      schedule()
    }
  }

  /** One send of one stored brief, unless one is already running. Resolves
   * `true` when the mail limit held it. */
  async function attempt(id: string, trace?: EmailTrace): Promise<boolean> {
    if (inFlight.has(id)) return false
    inFlight.add(id)
    let failed = false
    let held = false
    try {
      const file = await store.read(id)
      if (file.kind === "invalid" && !unreadable.has(id)) {
        unreadable.add(id)
        // Never `file.reason`: a parse error quotes the text.
        log.error(`[LEAD] skipping unreadable stored lead ${id}.json`)
      }
      if (file.kind !== "ok") return false
      const outcome = mailed.has(id)
        ? "sent"
        : await mail(file.value.lead, trace)
      if (outcome === "sent") {
        mailed.add(id)
        await store.remove(id)
        mailed.delete(id)
      } else if (outcome === "held") held = true
      else failed = true
    } catch (err) {
      failed = !mailed.has(id)
      log.error(`[LEAD] could not handle ${id}.json:`, reason(err))
    } finally {
      inFlight.delete(id)
    }
    if (failed) alertWaiting()
    if (held) alertLimited()
    return held
  }

  /** Tries every stored brief, oldest first, until the mail limit holds one;
   * one sweep at a time. */
  function sweep(): Promise<void> {
    if (sweeping) return sweeping
    cancelTimer()
    sweeping = (async () => {
      let listed = false
      try {
        const ids = await store.list()
        listed = true
        for (const id of ids) {
          if (await attempt(id)) break
        }
      } finally {
        sweeping = undefined
        // If listing failed, retry later instead of reading and logging twice.
        if (listed) await settle()
        else schedule()
      }
    })()
    return sweeping
  }

  async function submit(lead: Lead, trace?: EmailTrace): Promise<LeadAnswer> {
    await cleaned
    let id: string
    try {
      id = await store.save(lead, new Date(now()))
    } catch (err) {
      log.error("[LEAD] could not store the lead:", reason(err))
      const done = Promise.resolve()
      if (await mail(lead, trace) === "sent") {
        return { status: 200, body: { ok: true }, done }
      }
      alertLost()
      return {
        status: 503,
        body: { error: "Your brief could not be sent." },
        done,
      }
    }
    // While briefs are held, the oldest takes the next free slot, not this one.
    const done = holding
      ? sweep().catch((err) => log.error("[LEAD] retry failed:", reason(err)))
      : attempt(id, trace).then(settle)
    return { status: 200, body: { ok: true }, done }
  }

  const pending = new Map<string, Promise<LeadAnswer>>()
  const accepted = new Map<string, number>()

  return {
    /** Join concurrent retries and remember only successes, even after deletion.
     * validateLead constructs the fields in a fixed order. Exclude request traces. */
    async deliver(
      lead: Lead,
      trace?: EmailTrace,
      submissionId?: string,
    ): Promise<LeadAnswer> {
      if (!submissionId) return submit(lead, trace)
      const key = await sha256Hex(JSON.stringify([submissionId, lead]))
      const current = pending.get(key)
      if (current) return current
      const expires = accepted.get(key)
      if (expires !== undefined && expires > now()) {
        return { status: 200, body: { ok: true }, done: Promise.resolve() }
      }
      accepted.delete(key)
      const delivery = submit(lead, trace)
      pending.set(key, delivery)
      try {
        const answer = await delivery
        if (answer.status === 200) {
          if (accepted.size >= MAX_RECEIPTS) {
            accepted.delete(accepted.keys().next().value!)
          }
          accepted.set(key, now() + DAY)
        }
        return answer
      } finally {
        pending.delete(key)
      }
    },
    /** Removes leftover temp files, then retries what is stored. Never throws. */
    async start(): Promise<void> {
      let cleanupError: string | undefined
      cleaned = store.removeTemp().catch((err) => {
        cleanupError = reason(err)
      })
      await cleaned
      try {
        await sweep()
        // An unreadable directory fails both operations. Report it only once.
        if (cleanupError !== undefined) {
          log.error("[LEAD] cannot remove temporary files:", cleanupError)
        }
      } catch (err) {
        log.error("[LEAD] cannot read the stored leads:", reason(err))
      }
    },
    sweep,
    /** Resolves once no sweep is running. */
    idle: (): Promise<void> => sweeping ?? Promise.resolve(),
  }
}
