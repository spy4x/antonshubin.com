import { assertEquals, assertNotEquals } from "jsr:@std/assert@^1.0.0"
import { listeningPort, startSite } from "./harness.ts"

// Issue #943: startSite() picked a "free" port and only then started the
// server, so two test files running in parallel could pick the same one. The
// server that lost the race exited, and its test fetched pages from the other
// file's server until that one stopped. Now the server picks its own port
// and startSite() reads it from the line `deno serve` prints.
Deno.test("listeningPort reads the port deno serve prints, and null before that line", () => {
  assertEquals(
    listeningPort("deno serve: Listening on http://0.0.0.0:34429/\n"),
    34429,
  )
  assertEquals(
    listeningPort("Warning: x\ndeno serve: Listening on http://127.0.0.1:8/\n"),
    8,
  )
  assertEquals(listeningPort(""), null)
  assertEquals(listeningPort("deno serve: Listening on http://0.0.0"), null)
})

Deno.test("two sites started at once each answer on their own port", async () => {
  const sites = await Promise.all([startSite(), startSite()])
  try {
    assertNotEquals(sites[0].origin, sites[1].origin)
    for (const site of sites) {
      const res = await site.get("/")
      await res.body?.cancel()
      assertEquals(res.status, 200)
    }
  } finally {
    await Promise.all(sites.map((site) => site.stop()))
  }
})
