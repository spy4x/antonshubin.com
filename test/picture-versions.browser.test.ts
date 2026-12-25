// Hydration must not give a picture a second address: Fresh's client hook adds
// its build id to any image it redraws, and the browser then downloads it twice
// (#593). client.ts's hook stops that for a versioned picture.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { launchChromium } from "./browser.ts"
import { startSite } from "./harness.ts"

/** Home (the hero video), two galleries (one of PNGs), the tools hub (clips). */
const PAGES = ["/", "/work/connectful", "/work/truth-or-dare", "/tools"]

Deno.test("after hydration each picture keeps the one address the server wrote", async () => {
  const site = await startSite()
  const browser = await launchChromium()
  try {
    for (const path of PAGES) {
      const page = await browser.newPage()
      const requested: string[] = []
      page.on("request", (request) => {
        const url = new URL(request.url())
        if (url.pathname.startsWith("/img/")) {
          requested.push(url.pathname + url.search)
        }
      })
      await page.goto(new URL(path, site.origin).href)
      await page.waitForFunction(() =>
        !document.querySelector('[data-hydrated="false"]')
      )
      // Lazy pictures load once they are scrolled to.
      for (const img of await page.locator("img:visible").all()) {
        await img.scrollIntoViewIfNeeded()
      }
      await page.waitForLoadState("networkidle")

      const drawn = await page.evaluate(() =>
        Array.from(document.querySelectorAll("img, source")).flatMap((node) =>
          [
            node.getAttribute("src"),
            ...(node.getAttribute("srcset") ?? "")
              .split(","),
          ]
            .map((value) => value?.trim().split(" ")[0] ?? "")
            .filter((value) => value.startsWith("/img/"))
        )
      )
      assert(requested.length > 0, `${path} requested no picture`)
      for (const address of [...drawn, ...requested]) {
        assert(
          address.includes("?v=") && !address.includes("__frsh_c"),
          `${path}: ${address}`,
        )
      }
      const files = new Set(requested.map((url) => url.split("?")[0]))
      assertEquals(new Set(requested).size, files.size, `${path}: ${requested}`)
      await page.close()
    }
  } finally {
    await browser.close()
    await site.stop()
  }
})
