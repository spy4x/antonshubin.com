import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Home from "./routes/index.tsx"
import { contactLinksMiddleware, readContactLinks } from "./contact-links.ts"
import { pageMiddleware } from "./middleware.ts"
import type { State } from "./utils.ts"

const config = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

const LINKS = [
  { kind: "telegram", value: "my_shop", label: null },
  { kind: "zalo", value: "0912345678", label: "Order on Zalo" },
  { kind: "email", value: "hello@example.com", label: null },
]

/** The home page behind the website's middleware, over an API that answers `links`. */
async function home(links: unknown) {
  const fetch = ((input: string | URL | Request) => {
    const path = new URL(new Request(input).url).pathname
    return Promise.resolve(
      path === "/api/contact-links"
        ? Response.json({ links })
        : Response.json({ error: "Not found" }, { status: 404 }),
    )
  }) as typeof globalThis.fetch
  const handler = new App<State>()
    .use(pageMiddleware(config, fetch, () => false))
    .use(await contactLinksMiddleware(config, fetch))
    .appWrapper(view(AppWrapper))
    .route("/", { component: view(Home) })
    .handler()
  const response = await handler(new Request(`${config.webAppOrigin}/`), info)
  return await response.text()
}

/** The footer's "Contact" column: each link's text and address. */
function contactColumn(html: string): string[] {
  const footer = html.slice(html.lastIndexOf("<footer"))
  const column = footer.match(/>Contact<[\s\S]*?<\/ul>/)?.[0] ?? ""
  return [...column.matchAll(/<a[^>]*href="([^"]*)"[^>]*>([^<]*)</g)].map((m) => `${m[2]} ${m[1]}`)
}

/** The links the Contact column holds before any the operator adds. */
const OWN = [
  "Send a written brief /book#brief",
  "Email mailto:hi@antonshubin.com",
  "Telegram https://t.me/spy4x",
]

describe("contact links on the website", () => {
  it("lists every link in the footer, in order, with its label or channel", async () => {
    expect(contactColumn(await home(LINKS))).toEqual([
      ...OWN,
      "Telegram @my_shop https://t.me/my_shop",
      "Order on Zalo https://zalo.me/0912345678",
      "hello@example.com mailto:hello@example.com",
    ])
  })

  it("keeps the site's own Contact links while the operator added none", async () => {
    expect(contactColumn(await home([]))).toEqual(OWN)
  })
})

describe("readContactLinks", () => {
  it("drops a link whose value its kind refuses, and a body of another shape", () => {
    expect(
      readContactLinks({ links: [...LINKS, { kind: "url", value: "javascript:x", label: null }] }),
    )
      .toEqual(LINKS)
    expect(readContactLinks({ posts: [] })).toBeUndefined()
  })
})
