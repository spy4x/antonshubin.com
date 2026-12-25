// The outbox's decision table (#1087): what the visitor is answered, what stays
// on disk, when the owner is alerted, and when a send is retried. The clock,
// the timer, the relay and the alert are all fakes; the directory is real.
import {
  assert,
  assertEquals,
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
  const outbox = createLeadOutbox({
    store,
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
  /** Lets an alert, which nothing waits for, finish. */
  const settle = () => new Promise((r) => setTimeout(r, 20))
  const deliver = async (lead: Lead = LEAD) => {
    const answer = await outbox.deliver(lead)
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
    const sweep = t.outbox.sweep()
    await t.settle()
    release(ACCEPTED)
    await Promise.all([answer.done, sweep])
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

Deno.test("alerts and log lines hold none of the visitor's values, even when the relay quotes them", async () => {
  const quoting: EmailSender = {
    send: () =>
      Promise.resolve({
        ok: false,
        accepted: [],
        rejected: [],
        duplicates: [],
        error: `550 rejected ${Object.values(LEAD).join(" ")}`,
      }),
  }
  for (const store of [undefined, unsaveable]) {
    await withOutbox({ sender: quoting, store }, async (t) => {
      await t.deliver()
      assertEquals(t.alerts.length, 1)
      assertStringIncludes(t.output(), "550 rejected")
      assertNoVisitorValues(t.output())
      assertNoVisitorValues(JSON.stringify(t.alerts))
      assert(!JSON.stringify(t.alerts).includes("rejected"), "no SMTP text")
    })
  }
})
