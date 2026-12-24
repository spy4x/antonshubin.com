// A case page's hero on a phone: the 1600px file is drawn about 356px wide, so
// the page loads the 800px copy (#1027). Needs a built site and Chromium; see
// docs/testing.md "Browser-driven tests".
import { assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import { launchChromium, newPage } from "../browser.ts"

Deno.test("at 390px the hero of gopingu, microwork and sajari loads its 800px copy", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const slug of ["gopingu", "microwork", "sajari"]) {
      const page = await newPage(browser, {
        viewport: { width: 390, height: 900 },
      })
      try {
        await page.goto(`${site.origin}/work/${slug}`, { waitUntil: "load" })
        const file = await page.locator("img[data-case-hero]").evaluate(
          (img) => new URL((img as HTMLImageElement).currentSrc).pathname,
        )
        assertEquals(file.endsWith("-800.webp"), true, `${slug}: ${file}`)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
