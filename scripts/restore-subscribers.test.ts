import {
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import {
  confirmSubscription,
  createSubscriptionCrypto,
  unsubscribe,
} from "@spy4x/server/subscribers"
import { flowDeps } from "../lib/mailing-list.ts"
import { restoreSubscribers } from "./restore-subscribers.ts"

const SECRET = "r".repeat(32)
const EARLIER = "e".repeat(32)
const CRYPTO = createSubscriptionCrypto({ secret: SECRET })
const EARLIER_CRYPTO = createSubscriptionCrypto({ secret: EARLIER })

const EMAIL = "reader@example.com"
const BEFORE = "2026-05-01T00:00:00.000Z"
const SIGNED_UP = "2026-06-01T00:00:00.000Z"
const AFTER = "2026-07-01T00:00:00.000Z"

interface Row {
  email: string
  subscribedAt: string
  key?: string
}

const ROW: Row = { email: EMAIL, subscribedAt: SIGNED_UP, key: "a".repeat(32) }

/** What a test puts on disk: a value is written as JSON, a string as is, and
 * a file left out does not exist. */
interface Files {
  backup?: unknown
  list?: unknown
  record?: unknown
}

/** Writes `files`, runs `fn` with their paths and a `restore` bound to them,
 * and removes the folder. */
async function withFiles(
  files: Files,
  fn: (t: {
    dir: string
    backup: string
    list: string
    restore: (
      previousSecrets?: string[],
    ) => ReturnType<typeof restoreSubscribers>
    /** The live list as stored, `undefined` when there is no file. */
    stored: () => Promise<string | undefined>
  }) => Promise<void>,
): Promise<void> {
  const dir = await Deno.makeTempDir()
  try {
    const list = `${dir}/subscribers.json`
    const backup = `${list}.restore`
    const paths = { backup, list, record: `${list}.unsubscribed` }
    for (const [name, path] of Object.entries(paths)) {
      const value = files[name as keyof Files]
      if (value === undefined) continue
      await Deno.writeTextFile(
        path,
        typeof value === "string" ? value : JSON.stringify(value),
      )
    }
    await fn({
      dir,
      backup,
      list,
      restore: (previousSecrets = []) =>
        restoreSubscribers({ backup, list, crypto: CRYPTO, previousSecrets }),
      stored: () => Deno.readTextFile(list).catch(() => undefined),
    })
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

const rows = (text: string | undefined): Row[] => JSON.parse(text ?? "null")

Deno.test("someone who unsubscribed after the backup stays off the restored list", async () => {
  await withFiles({ list: [] }, async ({ list, backup, restore, stored }) => {
    const deps = flowDeps(() => Promise.resolve({ ok: true }), {
      path: list,
      secret: SECRET,
    })
    for (const email of ["stays@example.com", "leaves@example.com"]) {
      const token = await CRYPTO.confirmToken(email)
      assertEquals((await confirmSubscription(token, deps)).state, "confirmed")
    }
    const before = rows(await stored())
    await Deno.copyFile(list, backup)
    const token = await CRYPTO.unsubscribeToken("leaves@example.com")
    assertEquals((await unsubscribe(token, deps)).state, "done")
    await Deno.remove(list)

    assertEquals(await restore(), {
      restored: 1,
      kept: 0,
      leftOut: 1,
      hasRecord: true,
    })
    assertEquals(
      rows(await stored()),
      before.filter((row) => row.email === "stays@example.com"),
    )
  })
})

const mark = async (at: string, crypto = CRYPTO) => [
  { mark: await crypto.unsubscribeMark(EMAIL), at },
]

for (
  const { name, record, previousSecrets, result } of [
    {
      name: "with an unsubscribe record that does not name it is restored",
      record: [{ mark: "0".repeat(64), at: AFTER }],
      result: [ROW],
    },
    {
      name:
        "that unsubscribed and signed up again before the backup is restored",
      record: await mark(BEFORE),
      result: [ROW],
    },
    {
      name: "that unsubscribed at the very time of its sign-up is left out",
      record: await mark(SIGNED_UP),
      result: undefined,
    },
    {
      name: "that unsubscribed under an earlier secret is left out",
      record: await mark(AFTER, EARLIER_CRYPTO),
      previousSecrets: ["x".repeat(32), EARLIER],
      result: undefined,
    },
    {
      name:
        "that unsubscribed at its sign-up, under an earlier secret, is left out",
      record: await mark(SIGNED_UP, EARLIER_CRYPTO),
      previousSecrets: [EARLIER],
      result: undefined,
    },
    {
      name:
        "that signed up again after an unsubscribe under an earlier secret is restored",
      record: await mark(BEFORE, EARLIER_CRYPTO),
      previousSecrets: [EARLIER],
      result: [ROW],
    },
  ]
) {
  Deno.test(`a backed-up address ${name}`, async () => {
    await withFiles({ backup: [ROW], record }, async ({ restore, stored }) => {
      const counts = await restore(previousSecrets)
      assertEquals(
        counts,
        result
          ? { restored: 1, kept: 0, leftOut: 0, hasRecord: true }
          : { restored: 0, kept: 0, leftOut: 1, hasRecord: true },
      )
      const text = await stored()
      assertEquals(text && rows(text), result)
    })
  })
}

Deno.test("rows on the current list stay as they are, and newer sign-ups are kept", async () => {
  const list = [
    { email: EMAIL, subscribedAt: AFTER, key: "b".repeat(32) },
    { email: "newer@example.com", subscribedAt: AFTER, key: "c".repeat(32) },
  ]
  const lost = { ...ROW, email: "lost@example.com", key: "d".repeat(32) }
  await withFiles(
    { backup: [ROW, lost], list, record: await mark(AFTER) },
    async ({ restore, stored }) => {
      assertEquals(await restore(), {
        restored: 1,
        kept: 1,
        leftOut: 0,
        hasRecord: true,
      })
      assertEquals(rows(await stored()), [...list, lost])
    },
  )
})

Deno.test("a missing list is restored whole, a row without a key gets one, and a second run changes nothing", async () => {
  const keyless = { email: "old@example.com", subscribedAt: BEFORE }
  await withFiles(
    { backup: [ROW, keyless] },
    async ({ restore, stored }) => {
      assertEquals(await restore(), {
        restored: 2,
        kept: 0,
        leftOut: 0,
        hasRecord: false,
      })
      const first = await stored()
      assertEquals(rows(first), [
        ROW,
        { ...keyless, key: await CRYPTO.subscriberKey(keyless.email) },
      ])
      assertEquals(await restore(), {
        restored: 0,
        kept: 2,
        leftOut: 0,
        hasRecord: false,
      })
      assertEquals(await stored(), first)
    },
  )
})

const DAMAGED = `[{"email": broken@example.com`

for (
  const { name, files, message } of [
    {
      name: "a current list that does not parse",
      files: { backup: [ROW], list: DAMAGED },
      message: "subscribers.json is not a subscriber list",
    },
    {
      name: "a backup that does not parse",
      files: { backup: DAMAGED, list: [] },
      message: "subscribers.json.restore is not a subscriber list",
    },
    {
      name: "a missing backup",
      files: { list: [] },
      message: "subscribers.json.restore does not exist",
    },
    {
      name: "an unsubscribe record that does not parse",
      files: { backup: [ROW], record: DAMAGED },
      message: "subscribers.json.unsubscribed is damaged",
    },
    {
      name: "an unsubscribe record of another shape",
      files: { backup: [ROW], record: [{ mark: 1, at: AFTER }] },
      message: "subscribers.json.unsubscribed is damaged",
    },
    {
      name: "an unsubscribe record with a bad date",
      files: { backup: [ROW], record: [{ mark: "0".repeat(64), at: "soon" }] },
      message: "subscribers.json.unsubscribed is damaged",
    },
  ] as { name: string; files: Files; message: string }[]
) {
  Deno.test(`${name} is an error and nothing is restored`, async () => {
    await withFiles(files, async ({ restore, stored }) => {
      const before = await stored()
      const error = await assertRejects(() => restore(), Error, message)
      assertEquals(error.message.includes("@"), false, error.message)
      assertEquals(await stored(), before)
    })
  })
}

Deno.test("the current list, also through a link, is refused as its own backup", async () => {
  await withFiles({ list: [ROW] }, async ({ dir, list }) => {
    const link = `${dir}/link.json`
    await Deno.symlink(list, link)
    for (const backup of [list, link]) {
      await assertRejects(
        () =>
          restoreSubscribers({
            backup,
            list,
            crypto: CRYPTO,
            previousSecrets: [],
          }),
        Error,
        "is the current list",
      )
    }
  })
})

/** Runs the script as a person does; `out` is stdout and stderr together. */
async function run(list: string, args: string[]) {
  const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", "scripts/restore-subscribers.ts", ...args],
    env: {
      SUBSCRIBERS_FILE: list,
      UNSUBSCRIBE_SECRET: SECRET,
      UNSUBSCRIBE_SECRETS_PREVIOUS: EARLIER,
    },
  }).output()
  const decoder = new TextDecoder()
  return { code, out: decoder.decode(stdout) + decoder.decode(stderr) }
}

Deno.test("the script checks earlier secrets from the env, and prints counts and no address", async () => {
  const other = { ...ROW, email: "other@example.com" }
  await withFiles(
    { backup: [ROW, other], record: await mark(AFTER, EARLIER_CRYPTO) },
    async ({ list, backup, stored }) => {
      const { code, out } = await run(list, [backup])
      assertEquals(code, 0, out)
      assertStringIncludes(
        out,
        "1 restored, 0 already on the list, 1 left out",
      )
      assertEquals(out.includes("There is no"), false, out)
      assertEquals(out.includes("@"), false, out)
      assertEquals(rows(await stored()), [other])
    },
  )
})

Deno.test("the script says when there is no unsubscribe record to check", async () => {
  await withFiles({ backup: [ROW] }, async ({ list, backup }) => {
    const { code, out } = await run(list, [backup])
    assertEquals(code, 0, out)
    assertStringIncludes(out, `There is no ${list}.unsubscribed`)
  })
})

Deno.test("the script exits 1 without a backup path, and on a damaged backup shows no address", async () => {
  await withFiles(
    { backup: DAMAGED, list: [ROW] },
    async ({ list, backup, stored }) => {
      const before = await stored()
      const none = await run(list, [])
      assertEquals(none.code, 1, none.out)
      assertStringIncludes(none.out, "Usage:")
      const damaged = await run(list, [backup])
      assertEquals(damaged.code, 1, damaged.out)
      assertStringIncludes(damaged.out, "is not a subscriber list")
      assertEquals(damaged.out.includes("@"), false, damaged.out)
      assertEquals(await stored(), before)
    },
  )
})
