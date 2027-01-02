import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { BRIEF_MAX, BRIEF_TOO_LONG, briefPrefill, NAME_TOO_LONG } from "@domain/briefs"
import { briefErrors, SEND_FAILED, tooManyMessage } from "./lead-form.ts"

const GOOD = { name: `Ada`, email: `ada@example.com`, techStack: `A booking app` }

describe(`what the brief form says is wrong`, () => {
  it(`is nothing for a complete brief`, () => {
    expect(briefErrors(GOOD)).toEqual({})
  })

  it(`names every empty field at once`, () => {
    expect(briefErrors({ name: ` `, email: ``, techStack: `\n` })).toEqual({
      "lead-name": `Enter your name`,
      "lead-email": `Enter your email`,
      "lead-stack": `Tell me what you need help with`,
    })
  })

  it(`refuses the untouched first line of a service's brief`, () => {
    const techStack = briefPrefill(`SaaS MVP`)
    expect(briefErrors({ ...GOOD, techStack }, `SaaS MVP`)).toEqual({
      "lead-stack": `Tell me what you need help with`,
    })
    expect(briefErrors({ ...GOOD, techStack: `${techStack}An app` }, `SaaS MVP`)).toEqual({})
  })

  it(`says what is too long and how an address looks`, () => {
    const long = { name: `x`.repeat(201), email: `ada@`, techStack: `x`.repeat(BRIEF_MAX + 1) }
    expect(briefErrors(long)).toEqual({
      "lead-name": NAME_TOO_LONG,
      "lead-email": `Enter an email like name@example.com`,
      "lead-stack": BRIEF_TOO_LONG,
    })
  })
})

describe(`what a visitor over the limit is told`, () => {
  it(`is the real wait, in minutes below an hour`, () => {
    expect(tooManyMessage(`61`)).toContain(`Try again in 2 minutes,`)
    expect(tooManyMessage(`60`)).toContain(`Try again in 1 minute,`)
    expect(tooManyMessage(`3600`)).toContain(`Try again in 1 hour,`)
  })

  it(`is the plain failure when the server names no wait`, () => {
    for (const none of [null, ``, `soon`, `-5`]) expect(tooManyMessage(none)).toBe(SEND_FAILED)
  })
})
