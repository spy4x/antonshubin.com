import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { handler as subscribe } from "./routes/[[lang]]/subscribe/index.ts"
import { handler as unsubscribe } from "./routes/[[lang]]/unsubscribe.ts"
import { handler as oldUnsubscribe } from "./routes/api/unsubscribe.ts"
import { pageMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

/** The addresses the site this one replaced mailed or posted to, which keep working. */

const config: MpaConfig = {
  apiUrl: `http://api:8000`,
  webAppOrigin: `https://www.example.com`,
  apiOrigin: `https://app.example.com`,
}
const info = {
  remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>
const crossSite = { origin: `https://attacker.example`, "sec-fetch-site": `cross-site` }

/** The app, and the address of every API call it makes; the API answers each with `done`. */
function setup() {
  const calls: string[] = []
  const handle = new App<State>()
    .use(pageMiddleware(config, (input) => {
      const url = new URL(input instanceof Request ? input.url : input)
      calls.push(`${url.pathname}${url.search}`)
      return Promise.resolve(Response.json({ state: `done` }))
    }, () => true))
    .get(`/api/unsubscribe`, oldUnsubscribe.GET!)
    .post(`{/:lang}?/subscribe`, subscribe.POST!)
    .post(`{/:lang}?/unsubscribe`, unsubscribe.POST!)
    .handler()
  const send = (path: string, init?: RequestInit) =>
    handle(new Request(`${config.webAppOrigin}${path}`, init), info)
  return { send, calls }
}

/** A mail client's one-click post (RFC 8058): no `Origin` and no `Sec-Fetch-Site`. */
const oneClick = (headers: Record<string, string> = {}): RequestInit => ({
  method: `POST`,
  headers: { "content-type": `application/x-www-form-urlencoded`, ...headers },
  body: `List-Unsubscribe=One-Click`,
})

describe(`/unsubscribe with a mailed link`, () => {
  it(`takes a mail client's one-click post, which carries no browser header`, async () => {
    const { send, calls } = setup()

    const response = await send(`/unsubscribe?token=old.token`, oneClick())

    expect(response.status).toBe(200)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(calls).toEqual([`/api/subscribers/unsubscribe?token=old.token`])
  })

  it(`refuses the same post from another site's page`, async () => {
    const { send, calls } = setup()

    const response = await send(`/unsubscribe?token=old.token`, oneClick(crossSite))

    expect(response.status).toBe(403)
    expect(calls).toEqual([])
  })

  it(`leaves every other page closed to a post without browser headers`, async () => {
    const { send, calls } = setup()

    const response = await send(`/subscribe`, oneClick())

    expect(response.status).toBe(403)
    expect(calls).toEqual([])
  })
})

describe(`/api/unsubscribe, which older mails link`, () => {
  it(`moves for good to the page, with the token alone`, async () => {
    const { send } = setup()

    const response = await send(`/api/unsubscribe?token=a%2Bb.c&email=ada%40example.com`)

    expect(response.status).toBe(301)
    expect(response.headers.get(`location`)).toBe(`/unsubscribe?token=a%2Bb.c`)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
  })

  it(`moves to the page without a query when the link has no token`, async () => {
    const { send } = setup()

    const response = await send(`/api/unsubscribe?email=ada%40example.com`)

    expect(response.headers.get(`location`)).toBe(`/unsubscribe`)
  })
})
