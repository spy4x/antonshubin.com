import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { type Brief, NAME_TOO_LONG } from "@domain/briefs"
import {
  API_URL,
  crossSiteHeaders,
  mountRoute,
  sameOriginWithoutCookieHeaders,
  WEB_APP_URL,
} from "../_testing/mutation-requests.ts"
import { memoryStore } from "../_testing/subscribers-route.ts"
import { createBriefsRoute } from "./briefs.ts"

const BRIEF = {
  name: `Ada Example`,
  email: `ada@example.com`,
  techStack: `A booking app that slows down every Monday`,
  _website: ``,
  _elapsed: 30_000,
}
const SUBMISSION = `019424E7-7d4b-7000-8000-000000000001`

/** The route, with what it stored, alerted and logged; `failing.now` makes storing fail. */
function setup() {
  const taken: { brief: Brief; submissionId?: string }[] = []
  const told: string[] = []
  const failing = { now: false }
  const route = createBriefsRoute({
    webAppUrl: WEB_APP_URL,
    limitStore: memoryStore(`briefs`),
    take: async (brief, submissionId) => {
      // A database answers later: an answer that did not wait for it would come first.
      await new Promise((resolve) => setTimeout(resolve))
      if (failing.now) throw new Error(`row (Ada Example, ada@example.com) failed`)
      taken.push({ brief, submissionId })
    },
    alerts: {
      send: (kind, title, message) => Promise.resolve(void told.push(kind, title, message)),
      forget: () => {},
    },
    log: (line) => void told.push(line),
  })
  // deno-lint-ignore no-explicit-any
  const app = mountRoute(`/briefs`, route as any, null)
  const send = (body: unknown, ip = `192.0.2.7`, headers = sameOriginWithoutCookieHeaders) =>
    app.request(`${API_URL}/briefs`, {
      method: `POST`,
      headers: { ...headers, "x-real-ip": ip },
      body: JSON.stringify(body),
    })
  return { send, taken, told, failing }
}

const messageOf = async (response: Response) => (await response.json()).error.message

describe(`POST /api/briefs`, () => {
  it(`stores the brief before it says it arrived`, async () => {
    const { send, taken } = setup()

    const response = await send({ ...BRIEF, submissionId: SUBMISSION })

    expect(response.status).toBe(200)
    expect(taken).toEqual([{
      brief: { name: BRIEF.name, email: BRIEF.email, techStack: BRIEF.techStack },
      submissionId: SUBMISSION.toLowerCase(),
    }])
  })

  it(`refuses a fourth brief within the hour with the wait, and still takes another client's`, async () => {
    const { send, taken } = setup()
    for (let i = 0; i < 3; i++) expect((await send(BRIEF)).status).toBe(200)

    const fourth = await send(BRIEF)

    expect(fourth.status).toBe(429)
    const wait = Number(fourth.headers.get(`retry-after`))
    expect(wait).toBeGreaterThan(3_500)
    expect(wait).toBeLessThanOrEqual(3_600)
    expect((await send(BRIEF, `192.0.2.8`)).status).toBe(200)
    expect(taken).toHaveLength(4)
  })

  it(`spends no try on a brief it refuses`, async () => {
    const { send } = setup()
    for (let i = 0; i < 5; i++) {
      const refused = await send({ ...BRIEF, name: `x`.repeat(201) })
      expect(refused.status).toBe(400)
      expect(await messageOf(refused)).toBe(NAME_TOO_LONG)
    }

    expect((await send(BRIEF)).status).toBe(200)
  })

  it(`refuses a submission id that is not a UUID`, async () => {
    const { send, taken } = setup()

    const response = await send({ ...BRIEF, submissionId: `1 OR 1=1` })

    expect(response.status).toBe(400)
    expect(await messageOf(response)).toBe(`Invalid submission ID`)
    expect(taken).toEqual([])
  })

  it(`says the brief did not go out when it cannot be stored, and alerts without its words`, async () => {
    const { send, told, failing } = setup()
    failing.now = true

    const response = await send(BRIEF)

    expect(response.status).toBe(503)
    expect(await messageOf(response)).toBe(`Your brief could not be sent.`)
    expect(told).toContain(`lost`)
    for (const typed of [`Ada`, `example.com`, `booking`]) {
      expect(told.join(`\n`)).not.toContain(typed)
    }
  })

  it(`refuses another site's page`, async () => {
    const { send, taken } = setup()

    expect((await send(BRIEF, `192.0.2.7`, crossSiteHeaders)).status).toBe(403)
    expect(taken).toEqual([])
  })

  it(`refuses a body over 65 KiB`, async () => {
    const { send } = setup()

    expect((await send({ ...BRIEF, techStack: `x`.repeat(66 * 1024) })).status).toBe(413)
  })
})
