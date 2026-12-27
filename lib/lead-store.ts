/**
 * Briefs waiting to be mailed (#1087), one file per brief: `<uuidV7>.json`
 * holding `{ receivedAt, lead }`, in `data/leads/` (override with
 * `LEADS_DIR`), inside the app's bind-mounted `data/` directory, so it survives
 * a deploy and is backed up with it. The directory and the files are readable
 * by their owner only, since they hold what visitors typed.
 *
 * The directory is capped ({@link leadsMaxBytes}, 10 MB by default), so a
 * flood of failing sends cannot fill the host's disk, which also holds the
 * subscriber list.
 */
import { join } from "@std/path"
import { type } from "arktype"
import {
  atomicWriteJson,
  readJsonFile,
  type ReadJsonResult,
} from "@spy4x/platform/server/atomic-json"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { AsyncMutex } from "@spy4x/platform/universal/concurrency"
import { UUID_V7_PATTERN, uuidV7 } from "@spy4x/platform/universal/uuid"
import type { Lead } from "./lead-mail.ts"

/** Where briefs wait: `LEADS_DIR`, or `data/leads`. */
export function leadsDir(): string {
  return Deno.env.get("LEADS_DIR") || "data/leads"
}

/** Default size limit of the directory: 10 MB. */
export const LEADS_DEFAULT_MAX_BYTES = 10 * 1024 * 1024

/** The size limit: `LEADS_MAX_BYTES` when it is a positive integer, else
 * {@link LEADS_DEFAULT_MAX_BYTES}. */
export function leadsMaxBytes(
  raw: string | undefined = Deno.env.get("LEADS_MAX_BYTES"),
): number {
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0
    ? value
    : LEADS_DEFAULT_MAX_BYTES
}

const STORED_LEAD = type({
  receivedAt: "string",
  lead: {
    name: "string",
    email: "string",
    techStack: "string",
    "service?": { slug: "string", shortTitle: "string" },
    "source?": "string",
  },
})

/** One file: when the brief arrived, and the brief as validated. */
export interface StoredLead {
  receivedAt: string
  lead: Lead
}

export interface LeadStore {
  dir: string
  /** Writes the brief and returns its id. Throws when it cannot, or when the
   * directory would pass its cap. */
  save(lead: Lead, now: Date): Promise<string>
  /** The ids on disk, oldest first; empty without a directory. */
  list(): Promise<string[]>
  read(id: string): Promise<ReadJsonResult<StoredLead>>
  remove(id: string): Promise<void>
  /** Deletes what an interrupted write left behind. */
  removeTemp(): Promise<void>
}

// All stores in the site process share the check and write for one directory.
const saves = new AsyncMutex()
// Expired waiters stay queued until the holder releases the mutex.
const MAX_WAITERS = 32

export function createLeadStore(
  { dir, maxBytes = leadsMaxBytes() }: { dir: string; maxBytes?: number },
): LeadStore {
  const fs = runtimeFileSystem
  const path = (id: string) => join(dir, `${id}.json`)
  const names = async () =>
    (await fs.readDir(dir)).filter((e) => e.isFile).map((e) => e.name)
  let sequence = 0
  let sizes = new Map<string, number>()

  return {
    dir,
    async save(lead, now) {
      if (saves.queued >= MAX_WAITERS) throw new Error("brief store busy")
      // Only a waiter can fall back to mail. Once admitted, a save must
      // report the actual write result, even when the disk stalls.
      const timeout = Promise.withResolvers<never>()
      let expired = false
      const timer = setTimeout(() => {
        expired = true
        timeout.reject(new Error("brief store busy"))
      }, 1000)
      const write = saves.runExclusive(async () => {
        clearTimeout(timer)
        if (expired) throw new Error("brief store busy")
        await fs.mkdirp(dir, { mode: 0o700 })
        const value: StoredLead = { receivedAt: now.toISOString(), lead }
        // As `atomicWriteJson` writes it: two-space indent.
        const bytes =
          new TextEncoder().encode(JSON.stringify(value, null, 2)).length
        let size = bytes
        // Only our immutable briefs keep their sizes. Rebuild from the
        // listing so manual deletions free space on the next save.
        const present = new Map<string, number>()
        for (const name of await names()) {
          const length = sizes.get(name) ??
            (await fs.stat!(join(dir, name)))?.size
          if (length === undefined) continue
          size += length
          if (
            name.endsWith(".json") && UUID_V7_PATTERN.test(name.slice(0, -5))
          ) {
            present.set(name, length)
          }
        }
        sizes = present
        if (size > maxBytes) {
          throw new Error(`the leads directory is at its ${maxBytes}-byte cap`)
        }
        const id = uuidV7()
        await atomicWriteJson(fs, {
          path: path(id),
          value,
          pid: 0,
          sequence: sequence++,
          write: { mode: 0o600 },
        })
        sizes.set(`${id}.json`, bytes)
        return id
      })
      return await Promise.race([write, timeout.promise])
    },
    async list() {
      return (await names()).filter((n) => n.endsWith(".json"))
        .map((n) => n.slice(0, -".json".length)).sort()
    },
    read: (id) =>
      readJsonFile<StoredLead>(fs, path(id), { schema: STORED_LEAD }),
    remove: (id) => fs.remove(path(id)),
    async removeTemp() {
      for (const name of await names()) {
        if (name.endsWith(".tmp")) await fs.remove(join(dir, name))
      }
    },
  }
}
