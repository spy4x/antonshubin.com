// The files production holds today must load unchanged after #405. The
// fixtures in test/fixtures/mailing-list were written by the site's own code
// before the switch (lib/subscribers.ts, lib/unsubscribed.ts and
// lib/newsletter-log.ts, under the throwaway secret below), so these tests
// prove the package reads exactly what that code wrote.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { copy } from "jsr:@std/fs@^1.0.0/copy"
import {
  confirmSubscription,
  createSubscriptionCrypto,
  previewConfirmation,
  requestSubscription,
  sendIssue,
  type SubscriberMail,
  unsubscribe,
} from "@spy4x/server/subscribers"
import {
  createFileSendLog,
  createFileSubscriberStore,
} from "@spy4x/server/subscribers/file"
import { fakeRelay, fakeSender } from "../test/fake-mail.ts"
import { BASE_URL } from "./config.ts"
import {
  createConfirmLimiter,
  flowDeps,
  subscriptionCrypto,
} from "./mailing-list.ts"

const SECRET = "f".repeat(32)
const CRYPTO = createSubscriptionCrypto({ secret: SECRET })
const FIXTURES = new URL("../test/fixtures/mailing-list/", import.meta.url)

/** Copies the fixtures to a temp dir, runs `fn` on the copies, removes them. */
async function withFixtures(
  fn: (paths: { list: string; log: string }) => Promise<void>,
): Promise<void> {
  const dir = await Deno.makeTempDir()
  try {
    await copy(FIXTURES, `${dir}/data`)
    await fn({
      list: `${dir}/data/subscribers.json`,
      log: `${dir}/data/newsletter-log.json`,
    })
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

Deno.test("reads the subscriber list written before #405, rows without a key included", async () => {
  await withFixtures(async ({ list }) => {
    const store = createFileSubscriberStore({ path: list })
    const rows = await store.list()
    assertEquals(rows.map((row) => row.email), [
      "one@example.com",
      "two@example.com",
      "three@example.com",
    ])
    assertEquals(
      rows[0].subscribedAt.toISOString(),
      "2026-09-01T10:00:00.000Z",
    )
    assertEquals(rows.map((row) => row.key), [undefined, undefined, undefined])
    assertEquals(await store.count(), 3)
  })
})

Deno.test("an unsubscribe recorded before #405 still refuses a confirm link issued before it, and accepts a later one", async () => {
  await withFixtures(async ({ list }) => {
    const store = createFileSubscriberStore({ path: list })
    const email = "gone@example.com"
    const input = {
      email,
      key: await CRYPTO.subscriberKey(email),
      mark: await CRYPTO.unsubscribeMark(email),
      at: new Date("2026-10-02T00:00:00.000Z"),
    }
    assertEquals(
      await store.add({
        ...input,
        issuedAt: Date.parse("2026-10-01T11:00:00.000Z"),
      }),
      "replay",
    )
    assertEquals(
      await store.add({
        ...input,
        issuedAt: Date.parse("2026-10-01T13:00:00.000Z"),
      }),
      "added",
    )
  })
})

Deno.test("reads the sent log written before #405: a legacy entry, a partial run and a finished one", async () => {
  await withFixtures(async ({ log }) => {
    const sendLog = createFileSendLog({ path: log })
    const legacy = await sendLog.find("old-post")
    assertEquals(legacy?.recipients, undefined)
    const partial = await sendLog.find("a-post")
    assertEquals(
      [partial?.audience?.length, partial?.recipients?.length],
      [2, 1],
    )
    assertEquals(partial?.completedAt, undefined)
    const done = await sendLog.find("done-post")
    assertEquals(
      done?.completedAt?.toISOString(),
      "2026-09-05T10:01:00.000Z",
    )
  })
})

Deno.test("a rerun on a log written before #405 mails only the audience member it missed, and closed issues send nothing", async () => {
  await withFixtures(async ({ list, log }) => {
    const store = createFileSubscriberStore({ path: list })
    await store.backfillKeys(CRYPTO)
    const sendLog = createFileSendLog({ path: log })
    const relay = fakeRelay()
    const input = {
      subject: "New article: A post",
      letter: { html: "<p>Hi</p>", text: "Hi" },
      subscribers: await store.list(),
      crypto: CRYPTO,
      unsubscribeLink: (token: string) => `https://example.com/u?t=${token}`,
      sender: fakeSender(relay),
      log: { info() {}, error() {} },
    }
    assertEquals(await sendIssue({ ...input, issue: "a-post" }, sendLog), {
      status: "sent",
      sent: 1,
      failed: 0,
      skipped: 2,
    })
    assertEquals(relay.mails.map((m) => m.to), [["two@example.com"]])
    for (const issue of ["old-post", "done-post"]) {
      const result = await sendIssue({ ...input, issue }, sendLog)
      assertEquals(result.status, "already-sent", issue)
    }
    assertEquals(relay.mails.length, 1)
  })
})

Deno.test("the site's links: the confirmation mail points at /subscribe/confirm and confirms, the welcome points at /unsubscribe and unsubscribes", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const list = `${dir}/subscribers.json`
    const mails: SubscriberMail[] = []
    const deps = flowDeps((mail) => {
      mails.push(mail)
      return Promise.resolve({ ok: true })
    }, { path: list, secret: SECRET })
    const tokenOf = (link: string, path: string) => {
      const prefix = `${BASE_URL}${path}?token=`
      assertEquals(link.startsWith(prefix), true, link)
      return decodeURIComponent(link.slice(prefix.length))
    }

    const asked = await requestSubscription("reader@example.com", deps)
    assertEquals(asked.status, 200)
    await asked.mails
    const confirm = mails.find((m) => m.kind === "confirm")
    if (confirm?.kind !== "confirm") throw new Error("no confirmation mail")
    const confirmToken = tokenOf(confirm.confirmLink, "/subscribe/confirm")
    assertEquals(
      (await previewConfirmation(confirmToken, deps)).state,
      "confirm",
    )
    const confirmed = await confirmSubscription(confirmToken, deps)
    assertEquals(confirmed.state, "confirmed")
    if (confirmed.state === "confirmed") await confirmed.mails
    assertEquals(
      JSON.parse(await Deno.readTextFile(list)).map((r: { email: string }) =>
        r.email
      ),
      ["reader@example.com"],
    )

    const welcome = mails.find((m) => m.kind === "welcome")
    if (welcome?.kind !== "welcome") throw new Error("no welcome mail")
    const leaveToken = tokenOf(welcome.unsubscribeLink, "/unsubscribe")
    assertEquals((await unsubscribe(leaveToken, deps)).state, "done")
    assertEquals(JSON.parse(await Deno.readTextFile(list)), [])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("a change of only the earlier secrets takes effect at once", async () => {
  const [one, two] = ["1".repeat(32), "2".repeat(32)]
  const marks = async (previousSecrets: string[]) =>
    await subscriptionCrypto(SECRET, previousSecrets)
      .sentMarks("reader@example.com", "a-post")
  const [current] = await marks([])
  const [, underOne] = await marks([one])
  const [, underTwo] = await marks([two])
  assertEquals(new Set([current, underOne, underTwo, undefined]).size, 4)
  assertEquals(await marks([one, two]), [current, underOne, underTwo])
})

const HOUR = 3600_000
const DAY = 24 * HOUR

/** A confirmation limiter on a fake clock, with the alerts it pushed. */
function limiterAt() {
  const state = { now: Date.parse("2026-10-01T00:00:00.000Z"), push: true }
  const alerts: { title: string; message: string }[] = []
  const limiter = createConfirmLimiter({
    clock: () => state.now,
    alert: (title, message) => {
      alerts.push({ title, message })
      return Promise.resolve(state.push)
    },
  })
  const allowed = async (key: string) => (await limiter.check(key)).allowed
  /** How many of `count` checks for new keys pass. */
  const passing = async (prefix: string, count: number) => {
    let passed = 0
    for (let i = 0; i < count; i++) {
      if (await allowed(`${prefix}-${i}`)) passed++
    }
    return passed
  }
  const settle = () => new Promise((r) => setTimeout(r, 5))
  return { state, alerts, limiter, allowed, passing, settle }
}

Deno.test("a sixth confirmation mail to one mailbox within a day is not sent, though the hour allows it", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const t = limiterAt()
    const mails: SubscriberMail[] = []
    const deps = {
      ...flowDeps((mail) => {
        mails.push(mail)
        return Promise.resolve({ ok: true })
      }, { path: `${dir}/subscribers.json`, secret: SECRET }),
      limits: { recipient: t.limiter },
    }
    const ask = async () => {
      const asked = await requestSubscription("reader@example.com", deps)
      assertEquals(asked.status, 200)
      if (asked.status === 200) await asked.mails
      return mails.length
    }
    const start = t.state.now
    for (let i = 0; i < 3; i++) await ask()
    t.state.now = start + HOUR
    assertEquals([await ask(), await ask()], [4, 5])
    assertEquals(await ask(), 5)
    t.state.now = start + DAY - 1
    assertEquals(await ask(), 5)
    t.state.now = start + DAY
    assertEquals(await ask(), 6)
    assertEquals(t.alerts, [])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("a confirmation refused by a later limit gives back the earlier slots", async () => {
  // Refused by the mailbox's hour: no slot of its day is used.
  const hourly = limiterAt()
  for (let i = 0; i < 10; i++) await hourly.allowed("a")
  hourly.state.now += HOUR
  assertEquals(
    [await hourly.allowed("a"), await hourly.allowed("a")],
    [true, true],
  )

  // Refused by the mailbox's day: no slot of its hour or of the site is used.
  const daily = limiterAt()
  const start = daily.state.now
  for (let i = 0; i < 3; i++) await daily.allowed("a")
  daily.state.now = start + HOUR
  for (let i = 0; i < 2; i++) await daily.allowed("a")
  daily.state.now = start + DAY - 1
  for (let i = 0; i < 40; i++) assertEquals(await daily.allowed("a"), false)
  assertEquals(await daily.passing("other", 30), 30)
  daily.state.now = start + DAY
  daily.state.now += HOUR
  assertEquals(
    [
      await daily.allowed("a"),
      await daily.allowed("a"),
      await daily.allowed("a"),
    ],
    [true, true, true],
  )

  // Refused by the site's hour: the mailbox keeps its hour and its day.
  const site = limiterAt()
  assertEquals(await site.passing("other", 30), 30)
  for (let i = 0; i < 10; i++) assertEquals(await site.allowed("a"), false)
  site.state.now += HOUR
  for (let i = 0; i < 3; i++) assertEquals(await site.allowed("a"), true)
})

Deno.test("the site sends at most 100 confirmation mails a day, and what that holds back uses no slot", async () => {
  const t = limiterAt()
  const start = t.state.now
  for (let hour = 0; hour < 3; hour++) {
    t.state.now = start + hour * HOUR
    assertEquals(await t.passing(`hour-${hour}`, 30), 30)
  }
  t.state.now = start + DAY - 1
  assertEquals(await t.passing("late", 40), 10)
  for (let i = 0; i < 10; i++) assertEquals(await t.allowed("a"), false)
  // The first hour's 30 leave the day; `a` still has its whole allowance.
  t.state.now = start + DAY
  for (let i = 0; i < 3; i++) assertEquals(await t.allowed("a"), true)
  assertEquals(await t.passing("next", 40), 17)
})

Deno.test("a reached site limit alerts once a day without naming anyone, and a mailbox limit alerts nobody", async () => {
  const t = limiterAt()
  for (let i = 0; i < 10; i++) await t.allowed("reader-key")
  await t.settle()
  assertEquals(t.alerts, [])
  t.state.push = false
  await t.passing("secret-key", 28)
  await t.settle()
  assertEquals(t.alerts.length, 1)
  t.state.push = true
  await t.allowed("secret-key-late")
  await t.settle()
  assertEquals(t.alerts.length, 2)
  await t.allowed("secret-key-later")
  await t.settle()
  assertEquals(t.alerts.length, 2)
  assertEquals(t.alerts[1].title, "Confirmation mail limit reached")
  assert(!JSON.stringify(t.alerts).includes("-key"), "no key in an alert")
  t.state.now += DAY
  await t.passing("again", 31)
  await t.settle()
  assertEquals(t.alerts.length, 3)
})
