/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import postgres from "postgres"
import { buildPostgresOptions } from "@spy4x/server/db/postgres"
import { requireDbConnection } from "@spy4x/server/db/testing"
import { denoFileSystem } from "@spy4x/platform/server/deno-fs"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { queueDueBlogJobs } from "@server/blog/blog-publish-job.ts"
import { importOldPosts } from "@server/blog/old-posts.ts"
import { listPublicFeed, readPublicPost } from "@server/blog/public-blog.ts"
import { createTestDatabase, dropTestDatabase } from "./test-database.ts"

/**
 * The old website's posts imported into a real Postgres with every migration applied.
 *
 * Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (`test:integration:throwaway`). It fails when
 * they are missing rather than skipping.
 */

async function withSchema(body: (sql: postgres.Sql) => Promise<void>): Promise<void> {
  const settings = buildPostgresOptions(requireDbConnection())
  const admin = postgres({ ...settings, max: 1, onnotice: () => {} })
  const schema = `old_posts_test_${uuidV7().replaceAll(`-`, ``)}`
  const sql = postgres({
    ...settings,
    max: 5,
    transform: postgres.camel,
    database: schema,
    onnotice: () => {},
  })
  try {
    await createTestDatabase(admin, schema)
    await body(sql)
  } finally {
    await sql.end({ timeout: 5 })
    await dropTestDatabase(admin, schema)
    await admin.end({ timeout: 5 })
  }
}

const rows = (sql: postgres.Sql) => sql`SELECT * FROM blog_posts ORDER BY slug`

Deno.test(`the old posts arrive live at their old dates, and a second run changes nothing`, () =>
  withSchema(async (sql) => {
    expect(await importOldPosts(sql, { fs: denoFileSystem })).toBe(51)
    const first = await rows(sql)
    expect(await importOldPosts(sql, { fs: denoFileSystem })).toBe(0)
    expect(await rows(sql)).toEqual(first)
    expect(first.length).toBe(51)
    expect(first.filter((row) => row.contentUpdatedAt !== null).length).toBe(10)

    const { post } = (await readPublicPost(sql, `ship-it-today`))!
    expect(post.title).toBe(first.find((row) => row.slug === `ship-it-today`)!.title)
    expect(first.find((row) => row.slug === `ship-it-today`)!.coverFile).toBe(`ship-it-today.webp`)
    for (const row of first) {
      expect(row.status).toBe(`published`)
      // The day of the file, at noon UTC.
      expect(row.publishedAt.toISOString()).toMatch(/T12:00:00.000Z$/)
    }
    const newest = await listPublicFeed(sql)
    expect(newest[0]!.publishedAt >= newest.at(-1)!.publishedAt).toBe(true)
  }))

Deno.test(`no imported post is queued for the newsletter, Dev.to or a social account`, () =>
  withSchema(async (sql) => {
    await importOldPosts(sql, { fs: denoFileSystem })
    // What the worker runs on its own, after the import.
    await queueDueBlogJobs(sql)
    const queued = await sql<{ eventKind: string }[]>`SELECT DISTINCT event_kind FROM outbox_events`
    expect(queued.map((row) => row.eventKind).filter((kind) => kind !== `blog.indexnow`)).toEqual(
      [],
    )
    const [pending] = await sql<{ count: string }[]>`
      SELECT count(*) FROM blog_posts WHERE newsletter_sent_at IS NULL OR crossposted_at IS NULL
    `
    expect(Number(pending!.count)).toBe(0)
  }))

/** The old posts' folder, and one file more than an earlier run saw. */
const withNewFile = {
  readDir: async (dir: string) => [
    ...await denoFileSystem.readDir(dir),
    { name: `written-after-the-import.md`, isFile: true, isDirectory: false, isSymlink: false },
  ],
  readText: async (path: string) =>
    path.endsWith(`written-after-the-import.md`)
      ? (await denoFileSystem.readText(path.replace(`written-after-the-import`, `ship-it-today`)))!
        .replace(/^title: .*$/m, `title: "Written after the import"`)
      : denoFileSystem.readText(path),
}

Deno.test(`a later run leaves the owner's changes alone and imports only a new file`, () =>
  withSchema(async (sql) => {
    await importOldPosts(sql, { fs: denoFileSystem })
    await sql`UPDATE blog_posts SET title = 'Edited', content_updated_at = now(), version = 2
      WHERE slug = 'ship-it-today'`
    await sql`UPDATE blog_posts SET status = 'draft', published_at = NULL, publish_at = NULL
      WHERE slug = 'building-mcp-servers-with-deno'`
    await sql`UPDATE blog_posts SET slug = 'caldav-web-ui'
      WHERE slug = 'self-hosted-caldav-web-ui-tasks-org'`
    await sql`DELETE FROM blog_posts WHERE slug = 'how-much-does-a-saas-mvp-cost'`
    const before = await rows(sql)

    expect(await importOldPosts(sql, { fs: withNewFile })).toBe(1)
    const after = await rows(sql)
    expect(after.filter((row) => row.slug !== `written-after-the-import`)).toEqual(before)
    expect(after.length).toBe(before.length + 1)
  }))
