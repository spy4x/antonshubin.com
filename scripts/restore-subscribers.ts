#!/usr/bin/env -S deno run -A
/**
 * Merges a backup of the subscriber list into the current one (#1099), inside
 * the production container (docs/deploy.md "Backup"):
 *
 *   docker exec -i antonshubincom-web deno run -A scripts/restore-subscribers.ts data/subscribers.json.restore
 *
 * Copying the backup over the list would put back everyone who unsubscribed
 * since it was made. This leaves out each address whose recorded unsubscribe
 * is at or after its sign-up, and never touches a row that is on the list now.
 * Each row goes in through the store's own locked `add`, so the site can stay
 * up and a second run changes nothing. It prints counts only, never an address.
 */
import {
  createSubscriptionCrypto,
  type SubscriptionCrypto,
} from "@spy4x/server/subscribers"
import {
  createFileSubscriberStore,
  type FileSubscriberStore,
  SubscriberFileError,
} from "@spy4x/server/subscribers/file"
import { readJsonFile } from "@spy4x/platform/server/atomic-json"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { type } from "arktype"
import { getPreviousUnsubscribeSecrets } from "@/lib/config.ts"
import { subscribersFile, subscriptionCrypto } from "@/lib/mailing-list.ts"

/** What one run did with the backup's rows. */
export interface RestoreCounts {
  restored: number
  /** Already on the current list, which keeps its own row. */
  kept: number
  /** Unsubscribed at or after the sign-up in the backup. */
  leftOut: number
  /** False when there is no unsubscribe record, so nobody could be left out. */
  hasRecord: boolean
}

const unsubscribeRecord = type({ mark: "string", at: "string.date" }).array()

/**
 * Adds the rows of `backup` to `list` by the store's own replay rule. The
 * store knows only marks keyed by the current secret, so an unsubscribe
 * recorded before the secret changed is looked up under each of
 * `previousSecrets` here. That read needs no lock: nothing writes a mark under
 * an earlier secret any more. Throws before anything is written when a file is
 * missing or damaged.
 */
export async function restoreSubscribers(
  { backup, list, crypto, previousSecrets }: {
    backup: string
    list: string
    crypto: SubscriptionCrypto
    previousSecrets: string[]
  },
): Promise<RestoreCounts> {
  if (!await runtimeFileSystem.exists(backup)) {
    throw new Error(`${backup} does not exist`)
  }
  if (
    await runtimeFileSystem.exists(list) &&
    await Deno.realPath(backup) === await Deno.realPath(list)
  ) {
    throw new Error(`${backup} is the current list, not a backup of it`)
  }

  // The package's own report of a damaged file can quote an address from it,
  // so it is not logged and `readRows` words the error.
  const log = { error() {} }
  const store = createFileSubscriberStore({ path: list, log })
  await readRows(store, list)
  const rows = await readRows(
    createFileSubscriberStore({ path: backup, log }),
    backup,
  )

  const recordPath = `${list}.unsubscribed`
  const record = await readJsonFile(runtimeFileSystem, recordPath, {
    schema: unsubscribeRecord,
  })
  if (record.kind === "invalid") {
    throw new Error(
      `${recordPath} is damaged, so who unsubscribed is unknown; repair it ` +
        `first (docs/deploy.md "Backup")`,
    )
  }
  const marks = record.kind === "ok" ? record.value : []
  const earlier = previousSecrets.map((secret) =>
    createSubscriptionCrypto({ secret })
  )

  const counts = {
    restored: 0,
    kept: 0,
    leftOut: 0,
    hasRecord: record.kind === "ok",
  }
  for (const { email, key, subscribedAt } of rows) {
    const earlierMarks = await Promise.all(
      earlier.map((crypto) => crypto.unsubscribeMark(email)),
    )
    if (
      marks.some(({ mark, at }) =>
        earlierMarks.includes(mark) && Date.parse(at) >= subscribedAt.getTime()
      )
    ) {
      counts.leftOut++
      continue
    }
    const result = await store.add({
      email,
      key: key ?? await crypto.subscriberKey(email),
      mark: await crypto.unsubscribeMark(email),
      issuedAt: subscribedAt.getTime(),
      at: subscribedAt,
    })
    if (result === "added") counts.restored++
    else if (result === "known") counts.kept++
    else counts.leftOut++
  }
  return counts
}

/** The rows of the list at `path`; the error for a damaged one quotes none. */
async function readRows(store: FileSubscriberStore, path: string) {
  try {
    return await store.list()
  } catch (err) {
    if (!(err instanceof SubscriberFileError)) throw err
    throw new Error(
      `${path} is not a subscriber list, so nothing was restored ` +
        `(docs/deploy.md "Backup")`,
    )
  }
}

if (import.meta.main) {
  try {
    const backup = Deno.args[0]
    if (!backup) {
      throw new Error("Usage: scripts/restore-subscribers.ts <backup list>")
    }
    const list = subscribersFile()
    const { restored, kept, leftOut, hasRecord } = await restoreSubscribers({
      backup,
      list,
      crypto: subscriptionCrypto(),
      previousSecrets: getPreviousUnsubscribeSecrets(),
    })
    console.log(
      `${list}: ${restored} restored, ${kept} already on the list, ` +
        `${leftOut} left out because they unsubscribed.`,
    )
    if (!hasRecord) {
      console.log(
        `There is no ${list}.unsubscribed, so no unsubscribe was checked. ` +
          "That is normal if nobody ever unsubscribed. If the file was lost, " +
          'see docs/deploy.md "Backup" before the next newsletter.',
      )
    }
  } catch (err) {
    // The message names a file or a setting, never a row.
    console.error(err instanceof Error ? err.message : String(err))
    Deno.exit(1)
  }
}
