/**
 * Mails stored project briefs to the owner, one at a time, until the mail server has taken each.
 * No line and no alert here holds anything the visitor wrote.
 *
 * @module
 */
import type postgres from "postgres"
import type { EmailSender } from "@spy4x/email/sender"
import type { EmailMessage } from "@spy4x/email/message"
import type { EnvReader } from "@spy4x/platform/server/process"
import type { Brief } from "@domain/briefs"
import { enqueueJob, type JobHandler, jobTrace, type JobWhen } from "../jobs/jobs.ts"
import { oneLine } from "../mail/mail.ts"
import { type BriefAlerts, createBriefAlerts, readOwnerPush } from "./alerts.ts"
import { BRIEF_MAIL_JOB } from "./briefs.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Waits after a failed send; the last one repeats for as long as the brief is stored. */
const BACKOFF_MS = [MINUTE, 5 * MINUTE, 15 * MINUTE, HOUR]

/** Brief mails the owner gets per hour and per day, from all visitors together. */
export const BRIEF_MAILS_PER_HOUR = 10
export const BRIEF_MAILS_PER_DAY = 30

/** What the brief mail job keeps between its runs. */
export interface BriefsSetup {
  /** Who gets the briefs (`CONTACT_EMAIL`), or `null` while it is not set: briefs then wait. */
  contactEmail: string | null
  alerts: BriefAlerts
  /** Briefs the mail server took whose row could not be deleted: a retry only deletes it. */
  mailed: Set<string>
}

/** The setup of this process; warns when no brief can be mailed. */
export function readBriefsSetup(env: EnvReader, log: (line: string) => void): BriefsSetup {
  const contactEmail = env.get(`CONTACT_EMAIL`)?.trim() || null
  if (!contactEmail) log(`warn: project briefs are stored but not mailed: CONTACT_EMAIL is not set`)
  return {
    contactEmail,
    alerts: createBriefAlerts({ push: readOwnerPush(env, log), log }),
    mailed: new Set(),
  }
}

/** What the brief mail job needs. */
export interface BriefMailJobDeps {
  sql: postgres.Sql
  /** `null` while mail is off: the brief waits. */
  sender: EmailSender | null
  setup: BriefsSetup
  log: (line: string) => void
}

interface BriefRow extends postgres.Row {
  name: string
  email: string
  description: string
  serviceSlug: string | null
  serviceTitle: string | null
  source: string | null
  attempts: number
}

/** The mail about `brief`; replying to it reaches the visitor. */
export function briefMail(to: string, brief: Brief): EmailMessage {
  const { name, email, techStack, service, source } = brief
  return {
    to,
    subject: `[Lead] Architecture audit request from ${oneLine(name)}`,
    replyTo: email,
    text: `New audit request from ${name} (${email}):\n\n` +
      (service ? `Service: ${service.shortTitle} (${service.slug})\n\n` : ``) +
      (source ? `Found me via: ${source}\n\n` : ``) +
      techStack,
  }
}

/**
 * What the log may say about a refused mail: its SMTP status. The server's reply can quote any part
 * of the brief, so nothing else of it is kept.
 */
export function refusalCode(error: string): string {
  const reply = error.replace(
    /^SMTP send failed \([^,\s]{1,255}, 1 recipient\(s\)\): (?:Message failed|Invalid login): /,
    ``,
  )
  const code = /^([45]\d{2})(?:[ -]|$)/.exec(reply)?.[1]
  return code ? `${code} rejected` : `SMTP send failed`
}

/**
 * When the hourly and the daily limit both have room again, or `null` when they have it now.
 * `mailedAt` is newest first.
 */
export function nextMailSlot(mailedAt: readonly Date[], now: Date): Date | null {
  const freeAt = Math.max(
    (mailedAt[BRIEF_MAILS_PER_HOUR - 1]?.getTime() ?? -Infinity) + HOUR,
    (mailedAt[BRIEF_MAILS_PER_DAY - 1]?.getTime() ?? -Infinity) + DAY,
  )
  return freeAt > now.getTime() ? new Date(freeAt) : null
}

/**
 * Mails the brief the job names and deletes it once the mail server took it. A failed send, mail
 * that is off and a missing `CONTACT_EMAIL` keep the brief and try again after
 * 1, 5, 15 and then every 60 minutes, without end, and alert the owner. Over the mail limit the
 * brief waits for the next free slot.
 */
export function briefMailJob({ sql, sender, setup, log }: BriefMailJobDeps): JobHandler {
  const { alerts, mailed, contactEmail } = setup

  /** Writes the brief's next run, unless one is waiting already. */
  async function runAgain(event: { id: string; aggregateId: string }, when: JobWhen) {
    const trace = await jobTrace(sql, event.id)
    await sql.begin(async (tx) => {
      const waiting = await tx`
        SELECT 1 FROM outbox_events
        WHERE event_kind = ${BRIEF_MAIL_JOB} AND aggregate_id = ${event.aggregateId}
          AND processed_at IS NULL AND id <> ${event.id}
        LIMIT 1
      `
      if (waiting.length === 0) {
        await enqueueJob(tx, BRIEF_MAIL_JOB, event.aggregateId, when, trace)
      }
    })
  }

  /** Whether the mail server took the brief. */
  async function send(row: BriefRow): Promise<boolean> {
    if (!sender || !contactEmail) {
      log(`error: a project brief was not mailed: mail or CONTACT_EMAIL is not set`)
      return false
    }
    const { name, email, description: techStack, serviceSlug, serviceTitle, source } = row
    const brief: Brief = {
      name,
      email,
      techStack,
      ...(serviceSlug && serviceTitle
        ? { service: { slug: serviceSlug, shortTitle: serviceTitle } }
        : {}),
      ...(source ? { source } : {}),
    }
    const result = await sender.send(briefMail(contactEmail, brief))
      .catch(() => ({ ok: false as const, error: `` }))
    if (!result.ok) log(`error: a project brief was not mailed: ${refusalCode(result.error)}`)
    return result.ok
  }

  return async (event) => {
    const id = event.aggregateId
    const [row] = await sql<BriefRow[]>`
      SELECT name, email, description, service_slug, service_title, source, attempts
      FROM briefs WHERE id = ${id}
    `
    if (!row) return
    if (!mailed.has(id)) {
      const mails = await sql<{ mailedAt: Date }[]>`
        SELECT mailed_at FROM brief_receipts WHERE mailed_at IS NOT NULL
        ORDER BY mailed_at DESC LIMIT ${BRIEF_MAILS_PER_DAY}
      `
      const slot = nextMailSlot(mails.map(({ mailedAt }) => mailedAt), new Date())
      if (slot) {
        log(`warn: brief mail limit reached, a project brief is mailed later`)
        await runAgain(event, { at: slot })
        // Not awaited: a slow push service must not hold the other jobs of the lane back.
        void alerts.send(
          `limited`,
          `Brief mail limit reached`,
          `The site mails at most ${BRIEF_MAILS_PER_HOUR} briefs an hour and ` +
            `${BRIEF_MAILS_PER_DAY} a day. The others are stored in the database and mailed later.`,
        )
        return
      }
      if (!await send(row)) {
        await sql`UPDATE briefs SET attempts = attempts + 1 WHERE id = ${id}`
        const inMs = BACKOFF_MS[Math.min(row.attempts, BACKOFF_MS.length - 1)]
        await runAgain(event, { inMs })
        const [{ count }] = await sql<{ count: number }[]>`
          SELECT count(*)::int AS count FROM briefs
        `
        void alerts.send(
          `waiting`,
          `Briefs are waiting`,
          `${count} brief${
            count === 1 ? ` is` : `s are`
          } stored in the database but could not be ` +
            `mailed. The site keeps retrying. See the worker's log.`,
        )
        return
      }
      mailed.add(id)
    }
    await sql.begin(async (tx) => {
      await tx`DELETE FROM briefs WHERE id = ${id}`
      await tx`UPDATE brief_receipts SET mailed_at = now() WHERE brief_id = ${id}`
    })
    mailed.delete(id)
    const left = await sql`SELECT 1 FROM briefs LIMIT 1`
    if (left.length === 0) alerts.forget(`waiting`)
  }
}
