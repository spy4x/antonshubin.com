import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { handler as subscriptionConfirm } from "./routes/[[lang]]/subscribe/confirm.ts"
import { handler as unsubscribe } from "./routes/[[lang]]/unsubscribe.ts"
import { pageMiddleware } from "./middleware.ts"
import type { State } from "./utils.ts"

const config = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://app.example.com",
  apiOrigin: "https://app.example.com",
}
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

/** The page at `path`, with an API that answers every call with `answer`. */
async function page(path: string, answer: Record<string, string>): Promise<string> {
  const api = () => Promise.resolve(Response.json(answer))
  const handler = new App<State>()
    .use(pageMiddleware(config, api as typeof globalThis.fetch, () => true))
    .get("{/:lang}?/subscribe/confirm", subscriptionConfirm.GET!)
    .get("{/:lang}?/unsubscribe", unsubscribe.GET!)
    .handler()
  return await (await handler(new Request(`${config.webAppOrigin}${path}`), info)).text()
}

describe("the words on a newsletter link's page", () => {
  const query = new URLSearchParams({ list: "news", token: "token-from-the-link" }).toString()

  it("asks about and ends new posts, not news (#999)", async () => {
    const confirm = { state: "confirm", email: "ada@example.com" }

    expect(await page(`/subscribe/confirm?${query}`, confirm))
      .toContain("Send new posts to ada@example.com?")
    expect(await page(`/unsubscribe?${query}`, confirm))
      .toContain("Stop sending new posts to ada@example.com?")
    expect(await page("/unsubscribe?state=done", {}))
      .toContain("I won't send any more posts to this email.")
  })

  for (const path of ["/unsubscribe", `/unsubscribe?${query}`]) {
    it(`reassures on a refused unsubscribe link, ${path} (#999)`, async () => {
      const body = await page(path, { state: "not-recognised" })

      expect(body).toContain("Link not recognised")
      expect(body).toContain(
        "This link is not valid, or it was already used. If you already unsubscribed, there's nothing more to do.",
      )
    })
  }
})
