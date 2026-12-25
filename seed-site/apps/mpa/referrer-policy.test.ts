import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { handler as subscriptionConfirm } from "./routes/[[lang]]/subscribe/confirm.ts"
import { handler as unsubscribe } from "./routes/[[lang]]/unsubscribe.ts"
import { pageMiddleware, securityHeadersMiddleware } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  apiOrigin: "https://app.example.com",
  webAppOrigin: "https://app.example.com",
}

const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

/** A fake API that answers every call with `answer()`. */
function fakeApi(answer: () => Response): typeof globalThis.fetch {
  return () => Promise.resolve(answer())
}

/** The `Referrer-Policy` of the answer to `request`, a path for a GET, from the app as built. */
async function referrerPolicy(
  request: string | Request,
  fetch = fakeApi(() => Response.json({ state: "confirm", email: "ada@example.com" })),
) {
  const app = new App<State>()
    .use(await securityHeadersMiddleware(config))
    .use(pageMiddleware(config, fetch, () => true))
    .get("/page", (ctx) => ctx.html("<p>page</p>"))
    .get("{/:lang}?/subscribe/confirm", subscriptionConfirm.GET!)
    .post("{/:lang}?/subscribe/confirm", subscriptionConfirm.POST!)
    .get("{/:lang}?/unsubscribe", unsubscribe.GET!)
    .post("{/:lang}?/unsubscribe", unsubscribe.POST!)
    .handler()
  const response = await app(
    typeof request === "string" ? new Request(`${config.webAppOrigin}${request}`) : request,
    info,
  )
  await response.body?.cancel()
  return response.headers.get("referrer-policy")
}

function formPost(path: string, fields: Record<string, string>): Request {
  return new Request(`${config.webAppOrigin}${path}`, {
    method: "POST",
    headers: { origin: config.webAppOrigin, "sec-fetch-site": "same-origin" },
    body: new URLSearchParams(fields),
  })
}

describe("the Referrer-Policy of the website", () => {
  it("tells another site which site its visitor came from, on every ordinary page", async () => {
    for (const path of ["/", "/page", "/blog/a-post", "/work/foodrazor", "/book", "/subscribe"]) {
      expect(await referrerPolicy(path), path).toBe("strict-origin-when-cross-origin")
    }
  })

  it("never sends what a visitor searched for, in any form of the search page's address", async () => {
    for (const path of ["/search", "/search/", "/en/search", "/de/search", "/de/search/"]) {
      expect(await referrerPolicy(`${path}?q=secret`), path).toBe("strict-origin")
    }
  })

  it("sends no referrer from a page a mailed token link opens, in any form or outcome", async () => {
    const token = { list: "news", token: "token-from-the-link" }
    const query = new URLSearchParams(token)
    const failing = fakeApi(() => new Response(null, { status: 500 }))
    for (const page of ["/subscribe/confirm", "/unsubscribe"]) {
      for (const path of [page, `${page}/`, `/en${page}`, `/de${page}`, `/de${page}/`]) {
        expect(await referrerPolicy(`${path}?${query}`), path).toBe("no-referrer")
        expect(await referrerPolicy(`${path}?state=done`), `${path} done`).toBe("no-referrer")
        expect(await referrerPolicy(formPost(path, token)), `POST ${path}`).toBe("no-referrer")
      }
      expect(await referrerPolicy(`${page}?${query}`, failing), `${page} error`).toBe("no-referrer")
      expect(await referrerPolicy(formPost(page, token), failing), page).toBe("no-referrer")
      // A mail program that takes the sentence's full stop into the link.
      expect(await referrerPolicy(`${page}.?${query}`), `${page}. mangled`).toBe("no-referrer")
    }
  })
})
