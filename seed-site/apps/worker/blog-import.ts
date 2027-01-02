/// <reference lib="deno.ns" />
/**
 * Puts the old website's posts into the blog: `deno task blog:import`, run where the database is
 * reachable, such as the worker container. Each file is imported once, so running
 * it again leaves the owner's changes alone (`libs/server/blog/old-posts.ts`). Nothing is mailed or
 * cross-posted.
 *
 * @module
 */
import postgres from "postgres"
import { createSqlFromEnv } from "@spy4x/server/db"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { createLogger } from "@spy4x/platform/universal/logger"
import { exitProcess } from "@spy4x/platform/server/process"
import { importOldPosts } from "@server/blog/old-posts.ts"
import { postgresEnv } from "../../libs/server/db/postgres-env.ts"

if (import.meta.main) {
  const sql = createSqlFromEnv(postgresEnv(), {
    transform: postgres.camel,
    applicationName: `blog-import`,
  })
  if (!sql) {
    console.error(`Missing environment variable: DB_HOST`)
    exitProcess(1)
  }
  const log = createLogger({ fields: { service: `blog-import` } })
  try {
    const written = await importOldPosts(sql, { fs: runtimeFileSystem, log })
    log.info(`Old posts imported`, { written })
  } finally {
    await sql.end()
  }
}
