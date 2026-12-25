import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { decodableRequest } from "./decodable-request.ts"

const SITE = "https://antonshubin.com"

Deno.test("a request whose path decodes is passed on as the same object", () => {
  for (
    const path of [
      "/",
      "/blog/a%20b",
      "/blog/100%25",
      "/блог/пост",
      "/blog/post?q=100%",
    ]
  ) {
    const req = new Request(`${SITE}${path}`)
    assert(decodableRequest(req) === req, path)
  }
})

Deno.test("a path that does not decode gets every % written as %25, the query untouched", () => {
  for (
    const [from, to] of [
      ["/%", "/%25"],
      ["/blog/100%", "/blog/100%25"],
      ["/blog/%E4%A4", "/blog/%25E4%25A4"],
      ["/blog/%zz", "/blog/%25zz"],
      ["/blog/a%20b%", "/blog/a%2520b%25"],
      ["/blog/100%/", "/blog/100%25/"],
      ["/blog/100%?utm_source=x%", "/blog/100%25?utm_source=x%"],
    ]
  ) {
    const req = decodableRequest(new Request(`${SITE}${from}`))
    assertEquals(req.url, `${SITE}${to}`, from)
  }
})

Deno.test("a rewritten request keeps its method, headers, host and body", async () => {
  const req = decodableRequest(
    new Request("https://www.antonshubin.com/api/lead%", {
      method: "POST",
      headers: { "x-test": "1" },
      body: "a=1",
    }),
  )
  assertEquals(req.url, "https://www.antonshubin.com/api/lead%25")
  assertEquals(req.method, "POST")
  assertEquals(req.headers.get("x-test"), "1")
  assertEquals(await req.text(), "a=1")
})
