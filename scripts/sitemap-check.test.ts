import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { failingSitemapPages } from "./sitemap-check.ts"

const DOMAIN = "example.com"

/** A sitemap listing `paths`, and a page answer per path. */
function fakeSite(
  paths: string[],
  answer: (path: string, init: RequestInit) => Response | Promise<Response> =
    () => new Response("page"),
  sitemapStatus = 200,
) {
  const requests: { url: URL; init: RequestInit }[] = []
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, init: init! })
    if (url.pathname === "/sitemap.xml") {
      const locs = paths.map((p) =>
        `<url><loc>https://${DOMAIN}${p}</loc></url>`
      )
      return new Response(`<urlset>${locs.join("")}</urlset>`, {
        status: sitemapStatus,
      })
    }
    return await answer(url.pathname, init!)
  }
  return { fetch: fetch as typeof globalThis.fetch, requests }
}

Deno.test("reports no page when every one answers 200, each asked once past the cache", async () => {
  const { fetch, requests } = fakeSite(["/", "/about", "/book"])
  assertEquals(await failingSitemapPages(DOMAIN, fetch), {
    total: 3,
    failing: [],
  })
  assertEquals(requests.map((r) => r.url.pathname), [
    "/sitemap.xml",
    "/",
    "/about",
    "/book",
  ])
  for (const { url, init } of requests) {
    assert(url.searchParams.has("deploy-check"), `${url} may come from cache`)
    assertEquals(init.redirect, "manual", url.pathname)
    assert(init.signal, `${url.pathname} has no timeout`)
  }
})

Deno.test("reports a 500 and a redirect in sitemap order, without following it", async () => {
  const { fetch, requests } = fakeSite(["/a", "/b", "/c"], async (path) => {
    if (path === "/a") {
      await new Promise((resolve) => setTimeout(resolve, 10))
      return new Response("", { status: 500 })
    }
    if (path === "/c") {
      return new Response(null, { status: 301, headers: { Location: "/a" } })
    }
    return new Response("page")
  })
  assertEquals(await failingSitemapPages(DOMAIN, fetch), {
    total: 3,
    failing: ["/a answered 500", "/c answered 301"],
  })
  assertEquals(requests.length, 4)
})

Deno.test("a network error or a timeout on one page does not stop the others", async () => {
  const { fetch } = fakeSite(
    ["/down", "/slow", "/ok", "/gone"],
    (path, init) => {
      if (path === "/down") throw new TypeError("connection reset")
      if (path === "/slow") {
        return new Promise<Response>((_, reject) => {
          init.signal!.addEventListener(
            "abort",
            () => reject(init.signal!.reason),
          )
        })
      }
      return new Response("", { status: path === "/gone" ? 404 : 200 })
    },
  )
  const { failing } = await failingSitemapPages(DOMAIN, fetch, 20)
  assertEquals(failing.length, 3)
  assertEquals(failing[0], "/down did not answer: connection reset")
  assert(failing[1].startsWith("/slow did not answer: "), failing[1])
  assertEquals(failing[2], "/gone answered 404")
})

Deno.test("asks for at most four pages at a time", async () => {
  let now = 0
  let most = 0
  const paths = Array.from({ length: 11 }, (_, i) => `/p${i}`)
  const { fetch, requests } = fakeSite(paths, async () => {
    most = Math.max(most, ++now)
    await new Promise((resolve) => setTimeout(resolve, 5))
    now--
    return new Response("page")
  })
  await failingSitemapPages(DOMAIN, fetch)
  assertEquals(most, 4)
  assertEquals(requests.length, 12)
})

Deno.test("throws when the sitemap does not answer 200", async () => {
  const { fetch } = fakeSite(["/"], undefined, 500)
  await assertRejects(
    () => failingSitemapPages(DOMAIN, fetch),
    Error,
    "sitemap.xml answered 500",
  )
})

Deno.test("throws when the sitemap lists no page", async () => {
  const { fetch } = fakeSite([])
  await assertRejects(
    () => failingSitemapPages(DOMAIN, fetch),
    Error,
    "lists no page",
  )
})
