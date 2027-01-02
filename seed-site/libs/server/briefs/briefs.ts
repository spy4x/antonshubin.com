/**
 * Project briefs in the database: taking one in, and bringing stored ones back to the mail job
 * (docs/architecture.md, "Project briefs").
 *
 * @module
 */
import type postgres from "postgres"
import type { EmailTrace } from "@spy4x/email/message"
import { sha256Hex } from "@spy4x/platform/tokens"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { Brief } from "@domain/briefs"
import { enqueueJob } from "../jobs/jobs.ts"

/** The job that mails one stored brief to the owner. Its aggregate id is the `briefs` row's id. */
export const BRIEF_MAIL_JOB = `briefs.owner-mail`

/**
 * Stores `brief` and queues its mail in one transaction, so a brief is never stored without a job.
 * The same brief under the same `submissionId` within a day is already stored or mailed: nothing is
 * written again. Without a `submissionId` every call is a new brief.
 */
export async function takeBrief(
  sql: postgres.Sql,
  brief: Brief,
  submissionId?: string,
  trace?: EmailTrace,
): Promise<void> {
  const id = uuidV7()
  const fingerprint = await sha256Hex(JSON.stringify([submissionId ?? id, brief]))
  await sql.begin(async (tx) => {
    // A second request with the same fingerprint waits here for the first one's commit.
    const taken = await tx`
      INSERT INTO brief_receipts (fingerprint, brief_id) VALUES (${fingerprint}, ${id})
      ON CONFLICT (fingerprint) DO UPDATE
        SET brief_id = excluded.brief_id, received_at = now(), mailed_at = NULL
        WHERE brief_receipts.received_at < now() - interval '1 day'
      RETURNING brief_id
    `
    if (taken.length === 0) return
    await tx`
      INSERT INTO briefs (id, name, email, description, service_slug, service_title, source)
      VALUES (
        ${id}, ${brief.name}, ${brief.email}, ${brief.techStack}, ${brief.service?.slug ?? null},
        ${brief.service?.shortTitle ?? null}, ${brief.source ?? null}
      )
    `
    await enqueueJob(tx, BRIEF_MAIL_JOB, id, { inMs: 0 }, trace)
  })
}

/**
 * Makes every stored brief due now: a waiting job is brought forward, and a brief whose job is gone
 * (given up after a database fault) gets a new one. The worker calls it at every start.
 */
export async function retryStoredBriefs(sql: postgres.Sql): Promise<void> {
  await sql`
    UPDATE outbox_events SET available_at = now()
    WHERE event_kind = ${BRIEF_MAIL_JOB} AND processed_at IS NULL AND available_at > now()
  `
  await queueLostBriefs(sql)
}

/** Queues a job for every stored brief that has none waiting. Returns how many. */
export async function queueLostBriefs(sql: postgres.Sql): Promise<number> {
  return await sql.begin(async (tx) => {
    const lost = await tx<{ id: string }[]>`
      SELECT briefs.id FROM briefs
      WHERE NOT EXISTS (
        SELECT 1 FROM outbox_events
        WHERE outbox_events.aggregate_id = briefs.id
          AND outbox_events.event_kind = ${BRIEF_MAIL_JOB}
          AND outbox_events.processed_at IS NULL
      )
      ORDER BY briefs.id
    `
    for (const { id } of lost) await enqueueJob(tx, BRIEF_MAIL_JOB, id, { inMs: 0 })
    return lost.length
  })
}

/** Removes the receipts of briefs taken in and mailed over two days ago. Returns how many. */
export async function removeOldBriefReceipts(sql: postgres.Sql): Promise<number> {
  const removed = await sql`
    DELETE FROM brief_receipts
    WHERE received_at < now() - interval '2 days'
      AND (mailed_at IS NULL OR mailed_at < now() - interval '2 days')
      AND NOT EXISTS (SELECT 1 FROM briefs WHERE briefs.id = brief_receipts.brief_id)
    RETURNING brief_id
  `
  return removed.length
}
