/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import postgres from "postgres"
import type { EmailMessage } from "@spy4x/email/message"
import type { EmailSender } from "@spy4x/email/sender"
import { createPostgresAuthStore } from "@spy4x/server/auth/postgres"
import { buildPostgresOptions } from "@spy4x/server/db/postgres"
import { requireDbConnection } from "@spy4x/server/db/testing"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { Brief } from "@domain/briefs"
import { createBriefAlerts } from "@server/briefs/alerts.ts"
import type { BriefsSetup } from "@server/briefs/brief-mail-job.ts"
import {
  BRIEF_MAIL_JOB,
  queueLostBriefs,
  removeOldBriefReceipts,
  retryStoredBriefs,
  takeBrief,
} from "@server/briefs/briefs.ts"
import { createOutboxProcessor } from "@server/jobs/wiring.ts"
import { capturingLogger } from "./job-logs.ts"
import { createTestDatabase, dropTestDatabase } from "./test-database.ts"

const BRIEF: Brief = {
  name: `Ada Example`,
  email: `ada@example.com`,
  techStack: `A booking app that slows down every Monday`,
  service: { slug: `strategy-call`, shortTitle: `Should I build this?` },
  source: `Another client`,
}

/** What the visitor typed: none of it may reach a log line or an alert. */
const TYPED = [`Ada`, `ada@`, `booking`, `Monday`]

/** The worker's processor on a fresh database, with a fake mail server and a fake push service. */
async function withBriefs(
  body: (world: {
    sql: postgres.Sql
    mail: { sent: EmailMessage[]; refuse: boolean }
    pushed: string[]
    lines: () => string
    drain: () => Promise<unknown>
    setup: BriefsSetup
  }) => Promise<void>,
): Promise<void> {
  const connection = buildPostgresOptions(requireDbConnection())
  const admin = postgres({ ...connection, max: 1 })
  const name = `briefs_test_${uuidV7().replaceAll(`-`, ``)}`
  const sql = postgres({
    ...connection,
    max: 5,
    transform: postgres.camel,
    database: name,
    onnotice: () => {},
  })
  const mail = { sent: [] as EmailMessage[], refuse: false }
  const sender = {
    send(message: EmailMessage) {
      if (mail.refuse) {
        return Promise.resolve({
          ok: false as const,
          error:
            `SMTP send failed (EMESSAGE, 1 recipient(s)): Message failed: 550 ${message.text} refused`,
        })
      }
      mail.sent.push(message)
      return Promise.resolve({ ok: true as const, id: String(mail.sent.length) })
    },
  } as unknown as EmailSender
  const pushed: string[] = []
  const logger = capturingLogger()
  const setup: BriefsSetup = {
    contactEmail: `owner@example.com`,
    alerts: createBriefAlerts({
      push: (title, message) => {
        pushed.push(`${title}: ${message}`)
        return Promise.resolve(true)
      },
      log: () => {},
    }),
    mailed: new Set(),
  }
  const processor = createOutboxProcessor(
    sql,
    {
      store: createPostgresAuthStore(sql),
      sender,
      brand: { webAppUrl: `https://app.example.com` },
      log: () => {},
    },
    ...[undefined, undefined, undefined, undefined, undefined, undefined, undefined] as const,
    ...[undefined, undefined, undefined, undefined, undefined, undefined, undefined] as const,
    ...[undefined, undefined, undefined, undefined] as const,
    logger.log,
    undefined,
    setup,
  )
  try {
    await createTestDatabase(admin, name, `schema.sql`)
    await body({
      sql,
      mail,
      pushed,
      lines: () => JSON.stringify(logger.lines),
      drain: () => processor.drainOnce(),
      setup,
    })
  } finally {
    await sql.end({ timeout: 5 })
    await dropTestDatabase(admin, name)
    await admin.end({ timeout: 5 })
  }
}

const stored = async (sql: postgres.Sql) =>
  (await sql`SELECT count(*)::int AS count FROM briefs`)[0].count

/** Seconds until each waiting brief mail is due. */
const waits = async (sql: postgres.Sql): Promise<number[]> =>
  (await sql`
    SELECT extract(epoch FROM available_at - now())::int AS seconds FROM outbox_events
    WHERE event_kind = ${BRIEF_MAIL_JOB} AND processed_at IS NULL ORDER BY available_at
  `).map(({ seconds }) => seconds)

Deno.test(`a taken brief is stored, mailed to the owner once and then deleted`, async () => {
  await withBriefs(async ({ sql, mail, drain }) => {
    await takeBrief(sql, BRIEF, uuidV7())
    expect(await stored(sql)).toBe(1)

    await drain()
    await drain()

    expect(mail.sent.map(({ to, replyTo }) => ({ to, replyTo }))).toEqual([
      { to: `owner@example.com`, replyTo: `ada@example.com` },
    ])
    expect(mail.sent[0].text).toContain(BRIEF.techStack)
    expect(mail.sent[0].text).toContain(`Should I build this?`)
    expect(await stored(sql)).toBe(0)
  })
})

Deno.test(`the same draft sent again is mailed once, before and after its mail went out`, async () => {
  await withBriefs(async ({ sql, mail, drain }) => {
    const submission = uuidV7()
    await Promise.all([1, 2, 3].map(() => takeBrief(sql, BRIEF, submission)))
    await drain()
    await takeBrief(sql, BRIEF, submission)
    await drain()
    expect(mail.sent).toHaveLength(1)

    await takeBrief(sql, { ...BRIEF, techStack: `An edited draft` }, submission)
    await takeBrief(sql, BRIEF, uuidV7())
    await drain()
    expect(mail.sent).toHaveLength(3)
  })
})

Deno.test(`a refused brief mail keeps the brief, retries later and alerts without the visitor's words`, async () => {
  await withBriefs(async ({ sql, mail, pushed, lines, drain }) => {
    mail.refuse = true
    await takeBrief(sql, BRIEF)
    for (const minutes of [1, 5, 15, 60, 60]) {
      await drain()
      expect(await stored(sql)).toBe(1)
      const [wait, ...others] = await waits(sql)
      expect(others).toEqual([])
      expect(Math.abs(wait - minutes * 60)).toBeLessThan(20)
      await sql`UPDATE outbox_events SET available_at = now() WHERE processed_at IS NULL`
    }
    expect(pushed).toHaveLength(1)
    expect(pushed[0]).toMatch(/^Briefs are waiting: 1 brief is stored/)
    expect(lines()).toContain(`550 rejected`)
    for (const typed of TYPED) expect(`${lines()}${pushed}`).not.toContain(typed)

    mail.refuse = false
    await drain()
    expect(mail.sent).toHaveLength(1)
    expect(await stored(sql)).toBe(0)
  })
})

Deno.test(`a start of the worker mails every stored brief at once, also one that lost its job`, async () => {
  await withBriefs(async ({ sql, mail, drain }) => {
    mail.refuse = true
    await takeBrief(sql, BRIEF)
    await drain()
    await takeBrief(sql, { ...BRIEF, name: `Bob Example` })
    await sql`DELETE FROM outbox_events WHERE processed_at IS NULL AND available_at <= now()`
    mail.refuse = false
    await drain()
    expect(mail.sent).toEqual([])

    await retryStoredBriefs(sql)
    await retryStoredBriefs(sql)
    await drain()

    expect(mail.sent).toHaveLength(2)
    expect(await stored(sql)).toBe(0)
  })
})

Deno.test(`a brief past the hourly mail limit waits for the next free slot, and the owner is told`, async () => {
  await withBriefs(async ({ sql, mail, pushed, drain }) => {
    await sql`
      INSERT INTO brief_receipts (fingerprint, brief_id, mailed_at)
      SELECT lpad(n::text, 64, '0'), uuidv7(), now() - interval '50 minutes' FROM generate_series(1, 10) AS n
    `
    await takeBrief(sql, BRIEF)
    await drain()

    expect(mail.sent).toEqual([])
    expect(await stored(sql)).toBe(1)
    const [wait] = await waits(sql)
    expect(Math.abs(wait - 10 * 60)).toBeLessThan(20)
    expect(pushed[0]).toMatch(/^Brief mail limit reached/)
  })
})

Deno.test(`a brief the mail server took is not mailed twice when its row could not be deleted`, async () => {
  await withBriefs(async ({ sql, mail, drain, setup }) => {
    await takeBrief(sql, BRIEF)
    const [{ id }] = await sql`SELECT id FROM briefs`
    setup.mailed.add(id)

    await drain()

    expect(mail.sent).toEqual([])
    expect(await stored(sql)).toBe(0)
  })
})

Deno.test(`the nightly tidy-up removes old receipts only, and queues a brief without a job`, async () => {
  await withBriefs(async ({ sql, mail, drain }) => {
    await takeBrief(sql, BRIEF)
    await takeBrief(sql, { ...BRIEF, name: `Bob Example` })
    await drain()
    await takeBrief(sql, { ...BRIEF, name: `Cy Example` })
    await sql`
      UPDATE brief_receipts SET received_at = now() - interval '3 days'
      WHERE brief_id IN (SELECT id FROM briefs)
    `
    await sql`
      UPDATE brief_receipts
      SET received_at = now() - interval '3 days', mailed_at = now() - interval '3 days'
      WHERE fingerprint = (SELECT min(fingerprint) FROM brief_receipts WHERE mailed_at IS NOT NULL)
    `
    await sql`DELETE FROM outbox_events WHERE processed_at IS NULL`

    expect(await removeOldBriefReceipts(sql)).toBe(1)
    expect(await queueLostBriefs(sql)).toBe(1)
    await drain()
    expect(mail.sent).toHaveLength(3)
  })
})
