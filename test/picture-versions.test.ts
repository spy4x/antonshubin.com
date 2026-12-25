// Every picture the server draws carries its content version, not the build id,
// so a deploy that leaves it unchanged leaves it cached (#1122,
// docs/cache-control.md "Picture versions").
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@^1.0.0"
import { startSite } from "./harness.ts"

/** Home, lists, case pages with a gallery (one of PNGs) or a tour, tools, a post. */
const PAGES = [
  "/",
  "/work",
  "/work/connectful",
  "/work/truth-or-dare",
  "/work/foodrazor",
  "/work/corecircle",
  "/work/sogroya",
  "/work/roley",
  "/work/smartlite",
  "/tools",
  "/tools/mig",
  "/blog/ai-coding-agent-setup",
]

/** Every `/img/` address in `img` and `source` `src` and `srcset`. */
function pictureAddresses(html: string): string[] {
  return (html.match(/<(img|source)\b[^>]*>/g) ?? []).flatMap((tag) =>
    Array.from(tag.matchAll(/\s(?:src|srcset|data-zoom-src)="([^"]*)"/g))
      .flatMap((attr) => attr[1].split(",").map((c) => c.trim().split(" ")[0]))
      .filter((url) => url.startsWith("/img/"))
  )
}

Deno.test("every picture address on a page carries a content version and no build id", async () => {
  const site = await startSite()
  try {
    for (const path of PAGES) {
      const addresses = pictureAddresses(await site.html(path))
      assert(addresses.length > 0, `${path} draws no /img/ picture`)
      for (const address of addresses) {
        assertMatch(
          address,
          /^\/img\/[^?]+\?v=[0-9a-f]{12}$/,
          `${path}: ${address}`,
        )
      }
    }
  } finally {
    await site.stop()
  }
})

Deno.test("every picture address an island is handed carries a content version", async () => {
  const site = await startSite()
  try {
    let checked = 0
    for (const path of PAGES) {
      // The island props are serialised into the boot script's `boot(…)` call.
      const boot = (await site.html(path)).match(
        /<script[^>]*>[^<]*\bboot\([^<]*<\/script>/,
      )?.[0]
      for (const [address] of boot?.matchAll(/\/img\/[^"\\\s,]+/g) ?? []) {
        assertMatch(address, /\?v=[0-9a-f]{12}$/, `${path}: ${address}`)
        checked++
      }
    }
    assert(checked > 0, "found no picture among any page's island props")
  } finally {
    await site.stop()
  }
})

Deno.test("a picture's current version is kept for a year, any other address for 7 days", async () => {
  const site = await startSite()
  try {
    const [address] = pictureAddresses(await site.html("/"))
    const [path] = address.split("?")
    const week = "public, max-age=604800, stale-while-revalidate=86400"
    for (
      const [url, status, cache] of [
        [address, 200, "public, max-age=31536000, immutable"],
        [path, 200, week],
        [`${path}?v=000000000000`, 200, week],
        [`/img/missing.webp?v=000000000000`, 404, "no-store"],
      ] as const
    ) {
      const res = await site.get(url)
      await res.body?.cancel()
      assertEquals(res.status, status, url)
      assertEquals(res.headers.get("cache-control"), cache, url)
    }
  } finally {
    await site.stop()
  }
})
