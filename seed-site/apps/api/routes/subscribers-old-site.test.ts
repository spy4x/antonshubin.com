import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { createSubscriptionCrypto } from "@spy4x/server/subscribers"
import { createListCrypto } from "@server/subscribers/subscribers.ts"
import { OLD_SITE } from "@server/subscribers/testing.ts"
import {
  API_URL,
  sameOriginWithoutCookieHeaders,
  WEB_APP_URL,
} from "../_testing/mutation-requests.ts"
import { buildApp, type Built, listed, SETUP } from "../_testing/subscribers-route.ts"
import { apiError } from "../_testing/api-error.ts"

describe(`an unsubscribe link the old site mailed`, () => {
  const setup = { ...SETUP, oldSiteSecrets: [OLD_SITE.secret, OLD_SITE.previousSecret] }
  const { email } = OLD_SITE
  const url = (token: string, query = ``) =>
    `${API_URL}/subscribers/unsubscribe?token=${encodeURIComponent(token)}${query}`
  const oneClick = (app: Built["app"], address: string) =>
    app.request(address, {
      method: `POST`,
      headers: { "content-type": `application/x-www-form-urlencoded` },
      body: `List-Unsubscribe=One-Click`,
    })

  for (const [name, token] of Object.entries(OLD_SITE.unsubscribe)) {
    it(`names its address and removes it, and no one else (${name})`, async () => {
      const { app, store } = buildApp({ setup })
      await listed(store, `bob@example.com`)
      await listed(store, email)

      const preview = await app.request(
        `${API_URL}/subscribers/unsubscribe/preview?token=${token}`,
      )
      const done = await oneClick(app, url(token))

      expect(await preview.json()).toEqual({ state: `confirm`, email })
      expect([done.status, await done.json()]).toEqual([200, { state: `done` }])
      expect((await store.list()).map((row) => row.email)).toEqual([`bob@example.com`])
    })
  }

  it(`works for a row that kept the key the old site stored`, async () => {
    const { app, store } = buildApp({ setup })
    const old = createSubscriptionCrypto({ secret: OLD_SITE.secret })
    await store.add({
      email,
      key: await old.subscriberKey(email),
      mark: await old.unsubscribeMark(email),
      issuedAt: Date.now(),
      at: new Date(),
    })

    expect((await oneClick(app, url(OLD_SITE.unsubscribe.version2))).status).toBe(200)
    expect(await store.count()).toBe(0)
  })

  it(`is refused when forged, altered, signed for a stranger or named as a link of a list`, async () => {
    const { app, store } = buildApp({ setup })
    await listed(store, email)
    await listed(store, `bob@example.com`)
    const { version1, version2 } = OLD_SITE.unsubscribe
    const forger = createSubscriptionCrypto({ secret: `someone-elses-secret-0123456789abcdef` })
    const stranger = createSubscriptionCrypto({ secret: OLD_SITE.secret })
    const bobsKey = await stranger.subscriberKey(`bob@example.com`)
    const refused = [
      url(`${version1.slice(0, -4)}AAAA`),
      url(`${version2.slice(0, -4)}AAAA`),
      // Version 1's signature under version 2's envelope.
      url(`${version2.split(`.`)[0]}.${version1.split(`.`)[1]}`),
      url(await forger.unsubscribeToken(email, await stranger.subscriberKey(email))),
      url(await stranger.unsubscribeToken(email, bobsKey)),
      url(await stranger.unsubscribeToken(`eve@example.com`)),
      url(await stranger.confirmToken(email)),
      url(version1, `&list=news`),
      url(version2, `&list=news`),
      url(version2, `&list=`),
      url(``),
    ]
    for (const address of refused) {
      const response = await oneClick(app, address)
      expect([address, response.status]).toEqual([address, 404])
      expect(await apiError(response)).toMatchObject({ reason: `not-recognised` })
    }
    expect(await store.count()).toBe(2)
  })

  it(`is refused while the old secrets are not set`, async () => {
    const { app, store } = buildApp()
    await listed(store, email)

    for (const token of Object.values(OLD_SITE.unsubscribe)) {
      expect((await oneClick(app, url(token))).status).toBe(404)
    }
    expect(await store.count()).toBe(1)
  })

  it(`never confirms a subscription: the old site's tokens join no one`, async () => {
    const { app, store } = buildApp({ setup })
    const old = createSubscriptionCrypto({ secret: OLD_SITE.secret })
    for (const token of [await old.confirmToken(email), ...Object.values(OLD_SITE.unsubscribe)]) {
      for (const list of [{}, { list: `news` }]) {
        const response = await app.request(`${API_URL}/subscribers/confirm`, {
          method: `POST`,
          headers: { ...sameOriginWithoutCookieHeaders },
          body: JSON.stringify({ ...list, token }),
        })
        expect(response.status).toBe(400)
      }
    }
    expect(await store.count()).toBe(0)
  })

  it(`stops a confirm link this site mailed earlier from listing the address again`, async () => {
    const { app, store } = buildApp({ setup })
    await listed(store, email)
    const confirm = await (await createListCrypto(SETUP, `news`)).confirmToken(email)
    await oneClick(app, url(OLD_SITE.unsubscribe.version1))

    await app.request(`${API_URL}/subscribers/confirm`, {
      method: `POST`,
      headers: { ...sameOriginWithoutCookieHeaders },
      body: JSON.stringify({ list: `news`, token: confirm }),
    })

    expect(await store.count()).toBe(0)
  })

  it(`spends the same per-visitor limit as every other link`, async () => {
    const { app } = buildApp({ setup, strictLimit: 2 })
    const statuses = []
    for (let i = 0; i < 3; i++) {
      statuses.push((await oneClick(app, url(OLD_SITE.unsubscribe.version1))).status)
    }
    expect(statuses).toEqual([404, 404, 429])
  })

  it(`sends a person who opens it on the API to the page with the token alone`, async () => {
    const { app } = buildApp({ setup })
    const token = OLD_SITE.unsubscribe.version1

    const response = await app.request(url(token))

    expect(response.headers.get(`location`)).toBe(`${WEB_APP_URL}/unsubscribe?token=${token}`)
  })
})
