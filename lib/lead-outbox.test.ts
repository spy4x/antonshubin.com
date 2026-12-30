// The outbox's decision table (#1087): what the visitor is answered, what stays
// on disk, when the owner is alerted, and when a send is retried. The clock,
// the timer, the relay and the alert are all fakes; the directory is real.
import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import type { EmailSender, SendResult } from "./mail.ts"
import type { Lead } from "./lead-mail.ts"
import { createLeadStore, type LeadStore } from "./lead-store.ts"
import { createLeadOutbox } from "./lead-outbox.ts"
import {
  fakeRelay,
  fakeSender,
  recordingLog,
  type RelayBehaviour,
} from "../test/fake-mail.ts"

/** Distinctive values, so any leak into a log line or an alert shows. */
const LEAD: Lead = {
  name: "Zelda Quixote-Vandermeer",
  email: "zelda.q@visitor-domain.example",
  techStack: "Rebuild the Marmalade Observatory",
  source: "Other: the Vermilion Podcast",
}
const VALUES = [
  LEAD.name,
  LEAD.email,
  LEAD.techStack,
  "Vermilion Podcast",
]
const ACCEPTED: SendResult = {
  ok: true,
  accepted: [],
  duplicates: [],
}
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

interface Options {
  relay?: RelayBehaviour
  sender?: EmailSender | null
  store?: (real: LeadStore) => LeadStore
  push?: boolean
  alert?: false
}

async function withOutbox(
  options: Options,
  fn: (t: ReturnType<typeof setup>) => Promise<void>,
): Promise<void> {
  const root = await Deno.makeTempDir()
  try {
    await fn(setup(`${root}/leads`, options))
  } finally {
    await Deno.remove(root, { recursive: true })
  }
}

function setup(dir: string, options: Options) {
  const state = {
    behaviour: options.relay ?? "accept" as RelayBehaviour,
    push: options.push ?? true,
    now: Date.parse("2026-10-01T00:00:00.000Z"),
  }
  const relay = fakeRelay(() => state.behaviour)
  const log = recordingLog()
  const alerts: { title: string; message: string }[] = []
  const timers: { fn: () => void; ms: number }[] = []
  const real = createLeadStore({ dir })
  const store = options.store?.(real) ?? real
  const listings: Promise<string[]>[] = []
  const outbox = createLeadOutbox({
    store: {
      ...store,
      list() {
        const listing = store.list()
        listings.push(listing)
        return listing
      },
    },
    sender: options.sender === undefined ? fakeSender(relay) : options.sender,
    contactEmail: "owner@example.com",
    relay: "smtp.example.test:465",
    log,
    now: () => state.now,
    setTimer: (fn, ms) => {
      const timer = { fn, ms }
      timers.push(timer)
      return timer
    },
    clearTimer: (timer) => {
      const i = timers.indexOf(timer as { fn: () => void; ms: number })
      if (i >= 0) timers.splice(i, 1)
    },
    alert: options.alert === false ? null : (title, message) => {
      alerts.push({ title, message })
      return Promise.resolve(state.push)
    },
  })
  /** A waiting alert counts files independently of the delivery's own list. */
  const settle = async () => {
    await Promise.all(listings.splice(0))
    // Let the message and fake push finish before changing the test clock.
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  const deliver = async (lead: Lead = LEAD, submissionId?: string) => {
    const answer = await outbox.deliver(lead, undefined, submissionId)
    await answer.done
    await settle()
    return answer
  }
  /** Runs the one scheduled retry and returns the delay it was set for. */
  const fire = async (): Promise<number> => {
    assertEquals(timers.length, 1, "one retry scheduled")
    const { fn, ms } = timers.shift()!
    fn()
    await outbox.idle()
    await settle()
    return ms
  }
  return {
    dir,
    state,
    relay,
    log,
    alerts,
    timers,
    store: real,
    outbox,
    deliver,
    fire,
    settle,
    output: () => [...log.lines, ...log.errors].join("\n"),
  }
}

/** A store that cannot save, as on a full or read-only disk. */
const unsaveable = (real: LeadStore): LeadStore => ({
  ...real,
  save: () => Promise.reject(new Error("read-only file system")),
})

function assertNoVisitorValues(text: string) {
  for (const value of VALUES) assert(!text.includes(value), text)
}

const SUBMISSION = "0193cad0-0b00-7132-9480-6c28c72c779e"

Deno.test("a lost success retried after deletion saves and mails once (#1160)", async () => {
  let saves = 0
  await withOutbox({
    store: (real) => ({
      ...real,
      save: (...args) => {
        saves++
        return real.save(...args)
      },
    }),
  }, async (t) => {
    await t.deliver(LEAD, SUBMISSION)
    assertEquals(await t.store.list(), [])
    const retry = await t.deliver({ ...LEAD }, SUBMISSION)
    assertEquals([retry.status, retry.body], [200, { ok: true }])
    assertEquals([saves, t.relay.mails.length], [1, 1])
  })
})

Deno.test("overlapping submissions answer once stored while mail is pending", async () => {
  const relay = Promise.withResolvers<SendResult>()
  let sends = 0
  await withOutbox({
    sender: {
      send: () => {
        sends++
        return relay.promise
      },
    },
  }, async (t) => {
    const submit = () => t.outbox.deliver(LEAD, undefined, SUBMISSION)
    const answers = await Promise.all([submit(), submit()])
    const files = await t.store.list()
    relay.resolve(ACCEPTED)
    await Promise.all(answers.map((answer) => answer.done))
    assertEquals(answers.map((answer) => answer.status), [200, 200])
    assertEquals([files.length, sends], [1, 1])
  })
})

Deno.test("retrying a queued brief leaves one file for the scheduled send", async () => {
  await withOutbox({ relay: "drop-connection" }, async (t) => {
    await t.deliver(LEAD, SUBMISSION)
    t.state.behaviour = "accept"
    const retry = await t.deliver(LEAD, SUBMISSION)
    assertEquals([retry.status, t.relay.mails.length], [200, 1])
    assertEquals((await t.store.list()).length, 1)
    await t.fire()
    assertEquals(t.relay.mails.length, 2)
    assertEquals(await t.store.list(), [])
  })
})

Deno.test("without a submission ID identical briefs are both mailed", async () => {
  await withOutbox({}, async (t) => {
    await t.deliver()
    await t.deliver()
    assertEquals(t.relay.mails.length, 2)
  })
})

Deno.test("a new submission ID sends identical content again", async () => {
  await withOutbox({}, async (t) => {
    await t.deliver(LEAD, SUBMISSION)
    await t.deliver(LEAD, "0193cad0-0b00-7132-9480-6c28c72c779f")
    assertEquals(t.relay.mails.length, 2)
  })
})

Deno.test("a changed brief under the same ID reaches the owner", async () => {
  await withOutbox({}, async (t) => {
    await t.deliver(LEAD, SUBMISSION)
    await t.deliver({ ...LEAD, techStack: "New scope" }, SUBMISSION)
    assertStringIncludes(String(t.relay.mails[1]?.text), "New scope")
  })
})

Deno.test("a successful fallback send is remembered without a saved file", async () => {
  await withOutbox({ store: unsaveable }, async (t) => {
    await t.deliver(LEAD, SUBMISSION)
    const retry = await t.deliver(LEAD, SUBMISSION)
    assertEquals([retry.status, t.relay.mails.length], [200, 1])
  })
})

Deno.test("the same submission can succeed after a 503", async () => {
  await withOutbox(
    { store: unsaveable, relay: "drop-connection" },
    async (t) => {
      assertEquals((await t.deliver(LEAD, SUBMISSION)).status, 503)
      t.state.behaviour = "accept"
      assertEquals((await t.deliver(LEAD, SUBMISSION)).status, 200)
      assertEquals(t.relay.mails.length, 2)
    },
  )
})

Deno.test("a thrown delivery releases the submission for retry", async () => {
  await withOutbox({ store: unsaveable }, async (t) => {
    const error = t.log.error
    t.log.error = () => {
      throw new Error("log unavailable")
    }
    await assertRejects(
      () => t.deliver(LEAD, SUBMISSION),
      Error,
      "log unavailable",
    )
    t.log.error = error
    assertEquals((await t.deliver(LEAD, SUBMISSION)).status, 200)
  })
})

Deno.test("the 4097th success evicts only the oldest receipt", async () => {
  let saves = 0
  await withOutbox({
    store: (real) => ({
      ...real,
      save: () => Promise.resolve(String(++saves)),
      read: () => Promise.resolve({ kind: "missing" }),
      list: () => Promise.resolve([]),
    }),
  }, async (t) => {
    const submit = async (n: number) => {
      const lead = { ...LEAD, techStack: `Project ${n}` }
      const answer = await t.outbox.deliver(lead, undefined, SUBMISSION)
      await answer.done
    }
    for (let n = 1; n <= 4097; n++) await submit(n)
    await submit(2)
    await submit(4097)
    assertEquals(saves, 4097)
    await submit(1)
    assertEquals(saves, 4098)
  })
})

Deno.test("a retry does not extend the day after acceptance", async () => {
  await withOutbox({}, async (t) => {
    await t.deliver(LEAD, SUBMISSION)
    t.state.now += DAY - 1
    await t.deliver(LEAD, SUBMISSION)
    assertEquals(t.relay.mails.length, 1)
    t.state.now++
    await t.deliver(LEAD, SUBMISSION)
    assertEquals(t.relay.mails.length, 2)
  })
})

Deno.test("a saved brief the relay accepts answers 200, is deleted, and alerts nobody", async () => {
  await withOutbox({}, async (t) => {
    const answer = await t.deliver()
    assertEquals([answer.status, answer.body], [200, { ok: true }])
    assertEquals(t.relay.mails.length, 1)
    assertEquals(await t.store.list(), [])
    assertEquals([t.alerts.length, t.timers.length], [0, 0])
  })
})

Deno.test("answers 200 while the relay is still pending, with the brief already on disk", async () => {
  let release = (_: SendResult) => {}
  const pending = new Promise<SendResult>((r) => release = r)
  await withOutbox({ sender: { send: () => pending } }, async (t) => {
    const answer = await t.outbox.deliver(LEAD)
    assertEquals(answer.status, 200)
    const [id] = await t.store.list()
    assertEquals((await t.store.read(id)).kind, "ok")
    release(ACCEPTED)
    await answer.done
    assertEquals(await t.store.list(), [])
  })
})

Deno.test("a mailed brief whose file cannot be deleted is not mailed again", async () => {
  let deletable = false
  const store = (real: LeadStore): LeadStore => ({
    ...real,
    remove: (id) =>
      deletable ? real.remove(id) : Promise.reject(new Error("read-only")),
  })
  await withOutbox({ store }, async (t) => {
    await t.deliver()
    await t.fire()
    assertEquals([t.relay.mails.length, t.alerts.length], [1, 0])
    deletable = true
    await t.fire()
    assertEquals(t.relay.mails.length, 1)
    assertEquals([await t.store.list(), t.timers.length], [[], 0])
  })
})

Deno.test("a saved brief the relay refuses is kept, retried in a minute and alerted as waiting", async () => {
  await withOutbox({ relay: "refuse-recipient" }, async (t) => {
    const answer = await t.deliver()
    assertEquals(answer.status, 200)
    assertEquals((await t.store.list()).length, 1)
    assertEquals(t.timers.map((x) => x.ms), [MINUTE])
    assertEquals(t.alerts.length, 1)
    assertStringIncludes(t.alerts[0].message, "1 brief")
    assertStringIncludes(t.alerts[0].message, t.dir)
  })
})

Deno.test("without SMTP a brief is kept, alerted, and logged without its values", async () => {
  await withOutbox({ sender: null }, async (t) => {
    const answer = await t.deliver()
    assertEquals(answer.status, 200)
    assertEquals((await t.store.list()).length, 1)
    assertEquals(t.alerts.length, 1)
    assertStringIncludes(t.output(), "SMTP not configured")
    assertNoVisitorValues(t.output())
  })
})

Deno.test("a brief that cannot be saved but is mailed answers 200 with one error line and no alert", async () => {
  await withOutbox({ store: unsaveable }, async (t) => {
    const answer = await t.deliver()
    assertEquals(answer.status, 200)
    assertEquals(t.relay.mails.length, 1)
    assertEquals(t.alerts.length, 0)
    assertEquals(t.log.errors, [
      "[LEAD] could not store the lead: read-only file system",
    ])
    assertNoVisitorValues(t.output())
  })
})

Deno.test("a brief neither saved nor mailed answers 503 with an error and alerts it as lost", async () => {
  await withOutbox(
    { store: unsaveable, relay: "drop-connection" },
    async (t) => {
      const answer = await t.deliver()
      assertEquals(answer.status, 503)
      assertEquals(typeof answer.body.error, "string")
      assertEquals(t.alerts.length, 1)
      assertStringIncludes(t.alerts[0].title, "lost")
      assertEquals(t.timers.length, 0)
    },
  )
})

Deno.test("a start mails a stored brief once and deletes it", async () => {
  await withOutbox({}, async (t) => {
    await t.store.save(LEAD, new Date(t.state.now))
    await t.outbox.start()
    assertEquals(t.relay.mails.length, 1)
    assertEquals(await t.store.list(), [])
    assertEquals(t.timers.length, 0)
  })
})

Deno.test("a start whose send is refused keeps the brief, then backs off 1, 5, 15, 60 and 60 minutes", async () => {
  await withOutbox({ relay: "drop-connection" }, async (t) => {
    await t.store.save(LEAD, new Date(t.state.now))
    await t.outbox.start()
    assertEquals((await t.store.list()).length, 1)
    const delays = []
    for (let i = 0; i < 5; i++) delays.push(await t.fire() / MINUTE)
    assertEquals(delays, [1, 5, 15, 60, 60])
    // Once nothing is left, the next failure starts at a minute again.
    t.state.behaviour = "accept"
    await t.fire()
    assertEquals([await t.store.list(), t.timers], [[], []])
    t.state.behaviour = "drop-connection"
    await t.deliver()
    assertEquals(t.timers.map((x) => x.ms), [MINUTE])
  })
})

Deno.test("a start retries every stored brief, oldest first, and removes leftover temp files", async () => {
  await withOutbox({}, async (t) => {
    for (const name of ["First", "Second", "Third"]) {
      await t.store.save({ ...LEAD, name }, new Date(t.state.now))
    }
    await Deno.writeTextFile(`${t.dir}/left.tmp`, "half")
    await t.outbox.start()
    assertEquals(
      t.relay.mails.map((m) => m.subject?.split(" ").at(-1)),
      ["First", "Second", "Third"],
    )
    assertEquals([...Deno.readDirSync(t.dir)], [])
  })
})

const failedCleanup = (real: LeadStore): LeadStore => ({
  ...real,
  removeTemp: () => Promise.reject(new Error("cannot delete leftover.tmp")),
})

Deno.test("a failed temp cleanup still mails a stored brief once at startup (#1157)", async () => {
  await withOutbox({ store: failedCleanup }, async (t) => {
    await t.store.save(LEAD, new Date(t.state.now))
    await t.outbox.start()
    assertEquals(t.relay.mails.length, 1)
    assertEquals([await t.store.list(), t.timers], [[], []])
    assertEquals(t.log.errors.length, 1)
    assertStringIncludes(t.log.errors[0], "cannot delete leftover.tmp")
  })
})

Deno.test("after failed temp cleanup a refused brief stays stored until the timed retry", async () => {
  await withOutbox(
    { store: failedCleanup, relay: "refuse-recipient" },
    async (t) => {
      const id = await t.store.save(LEAD, new Date(t.state.now))
      await t.outbox.start()
      assertEquals(await t.store.list(), [id])
      assertEquals(t.relay.mails.length, 1)
      t.state.behaviour = "accept"
      assertEquals(await t.fire(), MINUTE)
      assertEquals(t.relay.mails.length, 2)
      assertEquals([await t.store.list(), t.timers], [[], []])
    },
  )
})

Deno.test("a start with no directory does nothing", async () => {
  await withOutbox({}, async (t) => {
    await t.outbox.start()
    assertEquals([t.relay.mails.length, t.timers.length], [0, 0])
    assertEquals([t.output(), t.alerts.length], ["", 0])
  })
})

Deno.test("a start with an unreadable directory logs one line and does not throw", async () => {
  await withOutbox({}, async (t) => {
    // A file where the directory belongs.
    await Deno.writeTextFile(t.dir, "not a directory")
    await t.outbox.start()
    assertEquals(t.log.errors.length, 1)
    assertStringIncludes(t.log.errors[0], "cannot read the stored leads")
    assertEquals(t.timers.map((timer) => timer.ms), [MINUTE])
  })
})

Deno.test("an unparseable or misshapen stored file is left in place, named once, and the others are sent", async () => {
  await withOutbox({}, async (t) => {
    await t.store.save(LEAD, new Date(t.state.now))
    await Deno.writeTextFile(`${t.dir}/broken.json`, `{"lead": ${LEAD.name}`)
    await Deno.writeTextFile(`${t.dir}/empty.json`, `{}`)
    await t.outbox.start()
    await t.outbox.sweep()
    assertEquals(t.relay.mails.length, 1)
    assertEquals(await t.store.list(), ["broken", "empty"])
    for (const name of ["broken.json", "empty.json"]) {
      assertEquals(
        t.log.errors.filter((line) => line.includes(name)).length,
        1,
        name,
      )
    }
    assertNoVisitorValues(t.output())
    assertEquals(t.timers.length, 0)
    t.state.behaviour = "drop-connection"
    await t.deliver()
    assertStringIncludes(t.alerts[0].message, "1 brief is stored")
  })
})

Deno.test("a sweep while a brief's first send is in flight sends it once", async () => {
  let release = (_: SendResult) => {}
  const pending = new Promise<SendResult>((r) => release = r)
  let sends = 0
  const sender: EmailSender = {
    send: () => {
      sends++
      return pending
    },
  }
  await withOutbox({ sender }, async (t) => {
    const answer = await t.outbox.deliver(LEAD)
    await t.outbox.sweep()
    release(ACCEPTED)
    await answer.done
    assertEquals(sends, 1)
  })
})

Deno.test("alerts each kind at most once a day, and waiting again once the store has emptied", async () => {
  await withOutbox({ relay: "drop-connection" }, async (t) => {
    await t.deliver()
    await t.deliver()
    assertEquals(t.alerts.length, 1)
    t.state.now += DAY
    await t.deliver()
    assertEquals(t.alerts.length, 2)
    t.state.behaviour = "accept"
    await t.outbox.sweep()
    assertEquals(await t.store.list(), [])
    t.state.behaviour = "drop-connection"
    await t.deliver()
    assertEquals(t.alerts.length, 3)
  })
  await withOutbox(
    { store: unsaveable, relay: "drop-connection" },
    async (t) => {
      await t.deliver()
      await t.deliver()
      assertEquals(t.alerts.length, 1)
      t.state.now += DAY
      await t.deliver()
      assertEquals(t.alerts.length, 2)
    },
  )
})

Deno.test("a push that fails does not count, so the next failure pushes again", async () => {
  await withOutbox({ relay: "drop-connection", push: false }, async (t) => {
    await t.deliver()
    await t.deliver()
    assertEquals(t.alerts.length, 2)
  })
})

Deno.test("without ntfy each due alert logs one line, and the brief is answered and retried", async () => {
  await withOutbox({ relay: "drop-connection", alert: false }, async (t) => {
    assertEquals((await t.deliver()).status, 200)
    assertEquals(
      t.log.errors.filter((l) => l.includes("ntfy not configured")).length,
      1,
    )
    assertEquals(t.timers.length, 1)
  })
})

for (const failure of ["throws", "rejects", "returns 550", "omits the code"]) {
  for (const store of [undefined, unsaveable]) {
    const outcome = store ? "reports a lost brief" : "retries a saved brief"
    Deno.test(`outbox ${outcome} privately when the sender ${failure} (#1163, #1167)`, async () => {
      // Replacing name and email first used to leave the rest of both fields.
      const lead = {
        ...LEAD,
        techStack: `Hi, ${LEAD.name} here. ${LEAD.techStack}`,
        source: `Other: ${LEAD.email} via Vermilion Podcast`,
      }
      const prefix = failure === "omits the code" ? "refused" : "550 rejected"
      const error = `${prefix} ${Object.values(lead).join(" ")}`
      let attempts = 0
      const sender: EmailSender = {
        send: () => {
          if (++attempts > 1) return Promise.resolve(ACCEPTED)
          if (failure === "throws") throw new Error(error)
          if (failure === "rejects") return Promise.reject(new Error(error))
          return Promise.resolve({
            ok: false,
            accepted: [],
            rejected: [],
            duplicates: [],
            error,
          })
        },
      }
      await withOutbox({ sender, store }, async (t) => {
        const answer = await t.deliver(lead)
        assertNoVisitorValues(t.output())
        assertNoVisitorValues(JSON.stringify(t.alerts))
        assertEquals(t.alerts.length, 1)
        assert(!JSON.stringify(t.alerts).includes("rejected"), "no SMTP text")
        assertStringIncludes(t.output(), "[LEAD] failed:")
        if (failure === "returns 550") {
          assertStringIncludes(t.output(), "550 rejected")
        } else if (failure === "omits the code") {
          assertStringIncludes(t.output(), "SMTP send failed")
        } else {
          assert(!t.output().includes("550 rejected"), "no exception text")
        }
        if (store) {
          assertEquals(answer.status, 503)
          assertStringIncludes(t.alerts[0].title, "lost")
          assertEquals(t.timers.length, 0)
        } else {
          assertEquals(answer.status, 200)
          assertStringIncludes(t.alerts[0].title, "waiting")
          assertEquals((await t.store.list()).length, 1)
          assertEquals(await t.fire(), MINUTE)
          assertEquals(attempts, 2)
          assertEquals(await t.store.list(), [])
        }
      })
    })
  }
}

const HOUR = 60 * MINUTE

/** Briefs from different visitors, numbered from `from`. */
const visitors = (count: number, from = 1): Lead[] =>
  Array.from({ length: count }, (_, i) => ({
    ...LEAD,
    name: `Visitor-${from + i}`,
    email: `visitor-${from + i}@visitor-domain.example`,
  }))

/** The visitor numbers in the order the relay received their briefs. */
const mailedTo = (mails: { subject?: string }[]) =>
  mails.map((m) => Number(m.subject?.split("Visitor-").at(-1)))

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

Deno.test("briefs from many visitors are mailed at most 10 an hour, all kept and answered, with one alert", async () => {
  await withOutbox({}, async (t) => {
    const statuses = []
    for (const lead of visitors(15)) {
      statuses.push((await t.deliver(lead)).status)
      t.state.now += 1
    }
    assertEquals(statuses, Array(15).fill(200))
    assertEquals(t.relay.mails.length, 10)
    assertEquals((await t.store.list()).length, 5)
    assertEquals(t.alerts.map((a) => a.title), ["Brief mail limit reached"])
    assertEquals(t.timers.length, 1)
    for (const text of [JSON.stringify(t.alerts), t.output()]) {
      assert(!text.includes("Visitor-"), text)
      assert(!text.includes("visitor-domain"), text)
    }
  })
})

Deno.test("held briefs are mailed oldest first once the hour has passed, ahead of a newer one", async () => {
  await withOutbox({}, async (t) => {
    for (const lead of visitors(22)) {
      await t.deliver(lead)
      t.state.now += 1
    }
    assertEquals(mailedTo(t.relay.mails), range(1, 10))
    t.state.now += HOUR
    await t.deliver(visitors(1, 23)[0])
    assertEquals(mailedTo(t.relay.mails), range(1, 20))
    t.state.now += HOUR
    await t.fire()
    assertEquals(mailedTo(t.relay.mails), range(1, 23))
    assertEquals([await t.store.list(), t.timers.length], [[], 0])
  })
})

Deno.test("a sweep that reaches the limit reads no further stored brief", async () => {
  let reads = 0
  const store = (real: LeadStore): LeadStore => ({
    ...real,
    read: (id) => {
      reads++
      return real.read(id)
    },
  })
  await withOutbox({ store }, async (t) => {
    for (const lead of visitors(15)) {
      await t.store.save(lead, new Date(t.state.now++))
    }
    await t.outbox.start()
    assertEquals([t.relay.mails.length, reads], [10, 11])
    await t.outbox.sweep()
    assertEquals([t.relay.mails.length, reads], [10, 12])
  })
})

Deno.test("mails at most 30 briefs a day, and a brief held by that keeps no slot of the hour", async () => {
  await withOutbox({}, async (t) => {
    const start = t.state.now
    for (let hour = 0; hour < 3; hour++) {
      t.state.now = start + hour * HOUR
      for (const lead of visitors(10, hour * 10 + 1)) await t.deliver(lead)
    }
    t.state.now = start + DAY - MINUTE
    for (const lead of visitors(12, 31)) await t.deliver(lead)
    assertEquals(t.relay.mails.length, 30)
    assertEquals((await t.store.list()).length, 12)
    t.state.now = start + DAY
    await t.outbox.sweep()
    assertEquals(t.relay.mails.length, 40)
  })
})

Deno.test("a send that fails or throws takes no slot of the hour or the day", async () => {
  for (const relay of ["refuse-recipient", "drop-connection"] as const) {
    await withOutbox({ relay }, async (t) => {
      for (const lead of visitors(35)) await t.deliver(lead)
      assertEquals(t.relay.mails.length, 35, "every brief was tried")
      t.state.behaviour = "accept"
      await t.outbox.sweep()
      assertEquals((await t.store.list()).length, 25)
    })
  }
  let throwing = true
  let sent = 0
  const sender: EmailSender = {
    send: () => {
      if (throwing) throw new Error("boom")
      sent++
      return Promise.resolve(ACCEPTED)
    },
  }
  await withOutbox({ sender }, async (t) => {
    for (const lead of visitors(35)) await t.deliver(lead)
    throwing = false
    await t.outbox.sweep()
    assertEquals(sent, 10)
  })
})

Deno.test("without SMTP no number of briefs reaches the mail limit", async () => {
  await withOutbox({ sender: null }, async (t) => {
    for (const lead of visitors(35)) await t.deliver(lead)
    assertEquals(t.alerts.map((a) => a.title), ["Briefs are waiting"])
    assertEquals((await t.store.list()).length, 35)
  })
})

Deno.test("briefs delivered at the same time do not exceed the limit", async () => {
  let sends = 0
  let release = (_: SendResult) => {}
  const pending = new Promise<SendResult>((r) => release = r)
  const sender: EmailSender = {
    send: () => {
      sends++
      return pending
    },
  }
  const ids = new Map<string, string>()
  const reads: Promise<unknown>[] = []
  const store = (real: LeadStore): LeadStore => ({
    ...real,
    save: (lead) => Promise.resolve(ids.get(lead.email)!),
    read: (id) => {
      const read = real.read(id)
      reads.push(read)
      return read
    },
  })
  await withOutbox({ sender, store }, async (t) => {
    // Race the sends without making the disk queue race its save timeout.
    const leads = visitors(15)
    for (const lead of leads) {
      ids.set(lead.email, await t.store.save(lead, new Date(t.state.now)))
    }
    const answers = await Promise.all(
      leads.map((lead) => t.outbox.deliver(lead)),
    )
    await Promise.all(reads)
    const inFlight = sends
    release(ACCEPTED)
    await Promise.all(answers.map((a) => a.done))
    assertEquals(inFlight, 10)
    assertEquals(sends, 10)
    assertEquals((await t.store.list()).length, 5)
  })
})

Deno.test("retrying the delete of a mailed brief takes no slot", async () => {
  let deletable = false
  const store = (real: LeadStore): LeadStore => ({
    ...real,
    remove: (id) =>
      deletable ? real.remove(id) : Promise.reject(new Error("read-only")),
  })
  await withOutbox({ store }, async (t) => {
    await t.deliver()
    for (let i = 0; i < 20; i++) await t.outbox.sweep()
    deletable = true
    await t.outbox.sweep()
    for (const lead of visitors(9)) await t.deliver(lead)
    assertEquals(t.relay.mails.length, 10)
    assertEquals(await t.store.list(), [])
  })
})

Deno.test("an unsaveable brief over the limit is not mailed, answers 503 and alerts it as lost", async () => {
  await withOutbox({ store: unsaveable }, async (t) => {
    const statuses = []
    for (const lead of visitors(11)) {
      statuses.push((await t.deliver(lead)).status)
    }
    assertEquals(statuses, [...Array(10).fill(200), 503])
    assertEquals(t.relay.mails.length, 10)
    assertEquals(t.alerts.map((a) => a.title), ["A brief was lost"])
  })
})

Deno.test("the mail limit alerts once a day, and a failed push is tried again", async () => {
  await withOutbox({}, async (t) => {
    const limited = () =>
      t.alerts.filter((a) => a.title === "Brief mail limit reached").length
    t.state.push = false
    for (const lead of visitors(11)) await t.deliver(lead)
    assertEquals(limited(), 1)
    t.state.push = true
    await t.outbox.sweep()
    await t.settle()
    assertEquals(limited(), 2)
    await t.outbox.sweep()
    await t.settle()
    assertEquals(limited(), 2)
    t.state.now += DAY
    for (const lead of visitors(11, 12)) await t.deliver(lead)
    assertEquals(limited(), 3)
  })
})
