import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { createBriefAlerts } from "./alerts.ts"
import { briefMail, nextMailSlot, readBriefsSetup, refusalCode } from "./brief-mail-job.ts"

const DAY = 24 * 60 * 60_000

describe(`the brief mail`, () => {
  it(`goes to the owner, replies to the visitor and cannot gain a header from the name`, () => {
    const mail = briefMail(`owner@example.com`, {
      name: `Ada\r\nBcc: all@example.com`,
      email: `ada@example.com`,
      techStack: `A booking app`,
      service: { slug: `strategy-call`, shortTitle: `Should I build this?` },
      source: `Another client`,
    })

    expect(mail.to).toBe(`owner@example.com`)
    expect(mail.replyTo).toBe(`ada@example.com`)
    expect(mail.subject).toMatch(/^\[Lead\] Architecture audit request from Ada [^\r\n]*$/)
    expect(mail.text).toContain(`Service: Should I build this? (strategy-call)`)
    expect(mail.text).toContain(`Found me via: Another client`)
    expect(mail.text).toMatch(/A booking app$/)
  })
})

describe(`what the log says of a refused mail`, () => {
  it(`is the SMTP status alone`, () => {
    const reply = `550 5.7.1 "Ada <ada@example.com>" looks like spam`
    expect(refusalCode(`SMTP send failed (EMESSAGE, 1 recipient(s)): Message failed: ${reply}`))
      .toBe(`550 rejected`)
  })

  it(`is a fixed sentence when there is no status`, () => {
    expect(refusalCode(`could not reach ada@example.com`)).toBe(`SMTP send failed`)
  })
})

describe(`the limit on brief mails`, () => {
  const now = new Date(`2027-01-02T12:00:00Z`)
  /** `count` mails, the newest `newest` ms ago and each `step` ms older. */
  const mails = (count: number, newest: number, step: number) =>
    Array.from({ length: count }, (_, i) => new Date(now.getTime() - newest - i * step))

  it(`has room for the tenth mail of an hour and the thirtieth of a day`, () => {
    expect(nextMailSlot(mails(9, 0, 1_000), now)).toBeNull()
    expect(nextMailSlot(mails(29, 0, 10 * 60_000), now)).toBeNull()
  })

  it(`frees when the tenth newest mail is an hour old`, () => {
    expect(nextMailSlot(mails(10, 0, 60_000), now)).toEqual(new Date(`2027-01-02T12:51:00Z`))
  })

  it(`frees when the thirtieth newest mail is a day old`, () => {
    expect(nextMailSlot(mails(30, 0, 10 * 60_000), now)).toEqual(new Date(`2027-01-03T07:10:00Z`))
  })
})

describe(`an alert about briefs`, () => {
  function setup(answers: boolean[]) {
    const pushed: string[] = []
    const lines: string[] = []
    const clock = { now: 0 }
    const alerts = createBriefAlerts({
      push: (title) => {
        pushed.push(title)
        return Promise.resolve(answers.shift() ?? true)
      },
      log: (line) => void lines.push(line),
      now: () => clock.now,
    })
    return { alerts, pushed, lines, clock }
  }

  it(`goes out once a day for each kind`, async () => {
    const { alerts, pushed, clock } = setup([])
    await alerts.send(`waiting`, `first`, ``)
    await alerts.send(`waiting`, `second`, ``)
    await alerts.send(`lost`, `other kind`, ``)
    clock.now = DAY
    await alerts.send(`waiting`, `next day`, ``)

    expect(pushed).toEqual([`first`, `other kind`, `next day`])
  })

  it(`is tried again after a push that failed`, async () => {
    const { alerts, pushed, lines } = setup([false])
    await alerts.send(`lost`, `first`, ``)
    await alerts.send(`lost`, `again`, ``)

    expect(pushed).toEqual([`first`, `again`])
    expect(lines).toEqual([`error: the "lost" brief alert was not sent`])
  })
})

describe(`the worker's brief settings`, () => {
  const env = (values: Record<string, string>) => ({ get: (name: string) => values[name] })

  it(`warns that briefs wait while CONTACT_EMAIL is empty`, () => {
    const lines: string[] = []

    const setup = readBriefsSetup(env({ CONTACT_EMAIL: ` ` }), (line) => void lines.push(line))

    expect(setup.contactEmail).toBeNull()
    expect(lines).toEqual([
      `warn: project briefs are stored but not mailed: CONTACT_EMAIL is not set`,
    ])
  })

  it(`starts without alerts when ntfy refuses the settings, and logs none of them`, () => {
    const lines: string[] = []

    readBriefsSetup(
      env({
        CONTACT_EMAIL: `owner@example.com`,
        ALERT_NTFY_URL: `not an address`,
        ALERT_NTFY_TOPIC: `private-topic`,
      }),
      (line) => void lines.push(line),
    )

    expect(lines).toEqual([`error: brief alerts are off: ntfy refuses the ALERT_NTFY_* settings`])
  })
})
