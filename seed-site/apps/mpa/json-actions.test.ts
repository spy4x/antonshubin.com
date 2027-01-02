import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { createOldSubscribeHandlers, leadHandlers } from "./json-actions.ts"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const config: MpaConfig = {
  apiUrl: `http://api:8000`,
  webAppOrigin: `https://www.example.com`,
  apiOrigin: `https://app.example.com`,
}
const info = {
  remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>
const fromThisSite = { origin: config.webAppOrigin, "sec-fetch-site": `same-origin` }
const json = { "content-type": `application/json` }

const refusal = (message: string, status: number, headers?: HeadersInit) =>
  Response.json({ error: { code: `bad_request`, message } }, { status, headers })

/**
 * The two addresses over a fake API. `calls` holds each API call, and each wait as `wait <ms>`, in
 * order.
 */
function setup(answer: (path: string) => Response | Promise<Response>) {
  const calls: { path: string; body?: Record<string, unknown> }[] = []
  const handle = new App<State>()
    .use(pageMiddleware(config, async (input, init) => {
      const request = new Request(input, init)
      const path = new URL(request.url).pathname
      calls.push({ path, ...(request.body ? { body: await request.json() } : {}) })
      return await answer(path)
    }, () => true))
    .post(`/api/lead`, leadHandlers.POST!)
    .post(
      `/api/subscribe`,
      createOldSubscribeHandlers((ms) => Promise.resolve(void calls.push({ path: `wait ${ms}` })))
        .POST!,
    )
    .handler()
  const send = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    handle(
      new Request(`${config.webAppOrigin}${path}`, {
        method: `POST`,
        headers: { ...json, ...fromThisSite, ...headers },
        body: typeof body === `string` ? body : JSON.stringify(body),
      }),
      info,
    )
  return { send, calls }
}

const BRIEF = {
  name: `Ada Example`,
  email: `ada@example.com`,
  techStack: `A booking app`,
  source: ``,
  sourceOther: ``,
  _website: ``,
  _elapsed: 30_000,
}

describe(`POST /api/lead`, () => {
  it(`hands the brief to the API with the draft's id and the service's own title`, async () => {
    const { send, calls } = setup(() => Response.json({ ok: true }))
    const id = `019424e7-7d4b-7000-8000-000000000001`

    const response = await send(`/api/lead`, {
      ...BRIEF,
      service: `strategy-call`,
      injected: `dropped`,
    }, { "idempotency-key": id })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(calls).toEqual([{
      path: `/api/briefs`,
      body: {
        ...BRIEF,
        service: { slug: `strategy-call`, shortTitle: `Should I build this?` },
        submissionId: id,
      },
    }])
  })

  it(`drops a service the site does not sell`, async () => {
    const { send, calls } = setup(() => Response.json({ ok: true }))

    await send(`/api/lead`, { ...BRIEF, service: `<b>free</b>` })

    expect(calls[0].body).not.toHaveProperty(`service`)
  })

  it(`answers the API's sentence for a brief it refuses`, async () => {
    const { send } = setup(() => refusal(`Name is required`, 400))

    const response = await send(`/api/lead`, { ...BRIEF, name: `` })

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: `Name is required` })
  })

  it(`passes on how long a visitor over the limit has to wait`, async () => {
    const { send } = setup(() => refusal(`Too many`, 429, { "retry-after": `1740` }))

    const response = await send(`/api/lead`, BRIEF)

    expect(response.status).toBe(429)
    expect(response.headers.get(`retry-after`)).toBe(`1740`)
    expect(await response.json()).toEqual({ error: `Too many requests. Try again later.` })
  })

  it(`says the brief was not sent when it was not stored`, async () => {
    for (const status of [500, 502, 503]) {
      const { send } = setup(() => refusal(`Internal detail`, status))

      const response = await send(`/api/lead`, BRIEF)

      expect(response.status).toBe(503)
      expect(await response.json()).toEqual({ error: `Your brief could not be sent.` })
    }
  })

  it(`refuses what is not a brief without asking the API`, async () => {
    const { send, calls } = setup(() => Response.json({ ok: true }))

    const broken = await send(`/api/lead`, `{"name":`)
    const list = await send(`/api/lead`, [])
    const large = await send(`/api/lead`, { ...BRIEF, techStack: `x`.repeat(65 * 1024) })
    const foreign = await send(`/api/lead`, BRIEF, {
      origin: `https://attacker.example`,
      "sec-fetch-site": `cross-site`,
    })

    expect(broken.status).toBe(400)
    expect(list.status).toBe(400)
    expect(large.status).toBe(413)
    expect(large.headers.get(`connection`)).toBe(`close`)
    expect(foreign.status).toBe(403)
    expect(calls).toEqual([])
  })
})

describe(`POST /api/subscribe, the form of a tab opened before the switch`, () => {
  const api = (subscribers: Response) => (path: string) =>
    path === `/api/subscribers/ticket` ? Response.json({ ticket: `fresh.ticket` }) : subscribers

  it(`asks for the confirm mail with a ticket old enough for the API to send it`, async () => {
    const { send, calls } = setup(api(Response.json({}, { status: 202 })))

    const response = await send(`/api/subscribe`, { email: `ada@example.com`, "hp-field": `` })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(calls).toEqual([
      { path: `/api/subscribers/ticket` },
      { path: `wait 2100` },
      {
        path: `/api/subscribers`,
        body: { email: `ada@example.com`, list: `news`, ticket: `fresh.ticket`, "hp-field": `` },
      },
    ])
  })

  it(`refuses a bad address, a filled honeypot and a missing one alike, and asks for no mail`, async () => {
    const { send, calls } = setup(api(Response.json({}, { status: 202 })))

    for (
      const body of [
        { email: `ada at example`, "hp-field": `` },
        { email: `ada@example.com`, "hp-field": `https://spam.example` },
        { email: `ada@example.com` },
      ]
    ) {
      const response = await send(`/api/subscribe`, body)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: `Valid email is required` })
    }
    expect(calls).toEqual([])
  })

  it(`never says "ok" when no mail will go out`, async () => {
    for (
      const [from, to] of [[503, 500], [500, 500], [429, 429], [502, 500]] as const
    ) {
      const { send } = setup(api(refusal(`off`, from)))
      const response = await send(`/api/subscribe`, { email: `ada@example.com`, "hp-field": `` })
      expect(response.status).toBe(to)
      expect(await response.json()).not.toHaveProperty(`ok`)
    }
  })

  it(`says the site is misconfigured while subscriptions are off`, async () => {
    const { send } = setup(() => refusal(`off`, 503))

    const response = await send(`/api/subscribe`, { email: `ada@example.com`, "hp-field": `` })

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: `Server misconfigured` })
  })
})
