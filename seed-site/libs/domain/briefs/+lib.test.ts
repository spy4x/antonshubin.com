import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import {
  BRIEF_MAX,
  BRIEF_TOO_LONG,
  briefPrefill,
  isEmptyBrief,
  leadSource,
  NAME_MAX,
  NAME_TOO_LONG,
  SOURCE_OTHER_MAX,
  validateBrief,
} from "./+lib.ts"

/** What the form posts for a brief that passes. */
const posted = {
  name: ` Ada `,
  email: `ada@example.com`,
  techStack: ` A marketplace for boats. `,
  _website: ``,
  _elapsed: 3_000,
}
/** The sentence `posted` with `changes` is refused with. */
function refusal(changes: Record<string, unknown>): string | null {
  const checked = validateBrief({ ...posted, ...changes })
  return checked.ok ? null : checked.error
}

describe(`validateBrief`, () => {
  it(`takes a complete brief, trimmed`, () => {
    expect(validateBrief(posted)).toEqual({
      ok: true,
      brief: { name: `Ada`, email: `ada@example.com`, techStack: `A marketplace for boats.` },
    })
  })

  it(`keeps the service and the source`, () => {
    const service = { slug: `saas-mvp`, shortTitle: `SaaS MVP` }
    const checked = validateBrief({ ...posted, service, source: `upwork` })

    expect(checked.ok && checked.brief).toMatchObject({ service, source: `Upwork` })
  })

  it(`says what is wrong with each field`, () => {
    expect(validateBrief(null)).toEqual({ ok: false, error: `Invalid request body` })
    expect(refusal({ name: ` ` })).toBe(`Name is required`)
    expect(refusal({ name: `n`.repeat(NAME_MAX) })).toBeNull()
    expect(refusal({ name: `n`.repeat(NAME_MAX + 1) })).toBe(NAME_TOO_LONG)
    expect(refusal({ email: `Ada <ada@example.com>` })).toBe(`Valid email is required`)
    expect(refusal({ email: undefined })).toBe(`Valid email is required`)
    expect(refusal({ techStack: ` ` })).toBe(`Tech stack description is required`)
    expect(refusal({ techStack: `d`.repeat(BRIEF_MAX) })).toBeNull()
    expect(refusal({ techStack: `d`.repeat(BRIEF_MAX + 1) })).toBe(BRIEF_TOO_LONG)
  })

  it(`takes out the NUL characters, which the database cannot store`, () => {
    const nul = String.fromCharCode(0)
    const checked = validateBrief({
      ...posted,
      name: `A${nul}da`,
      techStack: `A shop${nul}`,
      source: `other`,
      sourceOther: `a ${nul}podcast`,
    })

    expect(checked.ok && checked.brief).toMatchObject({
      name: `Ada`,
      techStack: `A shop`,
      source: `Other: a podcast`,
    })
    expect(refusal({ name: nul })).toBe(`Name is required`)
  })

  it(`refuses a filled or a missing honeypot`, () => {
    expect(refusal({ _website: `https://spam.example` })).toBe(`Invalid request`)
    expect(refusal({ _website: undefined })).toBe(`Invalid request`)
  })

  it(`refuses a form open for under three seconds, and lets a post without the time pass`, () => {
    expect(refusal({ _elapsed: 2_999 })).toBe(`Please wait a moment before submitting`)
    expect(refusal({ _elapsed: undefined })).toBeNull()
  })

  it(`refuses a brief that is only the service's first line`, () => {
    const service = { slug: `saas-mvp`, shortTitle: `SaaS MVP` }

    expect(refusal({ service, techStack: briefPrefill(`SaaS MVP`) }))
      .toBe(`Tech stack description is required`)
  })

  it(`drops a service that is not two short lines`, () => {
    for (
      const service of [
        `saas-mvp`,
        { slug: `a` },
        { slug: `a`, shortTitle: `A\nBcc: x` },
        { slug: `a`, shortTitle: `t`.repeat(101) },
      ]
    ) {
      const checked = validateBrief({ ...posted, service })
      expect(checked.ok && checked.brief.service).toBeUndefined()
      expect(checked.ok).toBe(true)
    }
  })
})

describe(`leadSource`, () => {
  it(`words a known choice as the form shows it`, () => {
    expect(leadSource(`referral`, `ignored`)).toBe(`Someone referred me`)
  })

  it(`drops a missing or unknown choice instead of echoing it`, () => {
    for (const value of [undefined, ``, `<script>x</script>`, `Upwork`, 42]) {
      expect(leadSource(value, `text`)).toBeUndefined()
    }
  })

  it(`adds the Other text on one line, cut to the cap`, () => {
    expect(leadSource(`other`, `  a \n podcast `)).toBe(`Other: a podcast`)
    expect(leadSource(`other`, `   `)).toBe(`Other`)
    expect(leadSource(`other`, 7)).toBe(`Other`)
    expect(leadSource(`other`, `x`.repeat(SOURCE_OTHER_MAX + 20)))
      .toBe(`Other: ${`x`.repeat(SOURCE_OTHER_MAX)}`)
  })
})

describe(`isEmptyBrief`, () => {
  it(`counts text beyond the first line as a brief`, () => {
    expect(isEmptyBrief(`${briefPrefill(`SaaS MVP`)}A shop`, `SaaS MVP`)).toBe(false)
    expect(isEmptyBrief(briefPrefill(`SaaS MVP`), `SaaS MVP`)).toBe(true)
  })
})
