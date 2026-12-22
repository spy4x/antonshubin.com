// The screenshot strip of a case page (#863) in a browser: from 1024px no
// slide is wider than the hero's picture. Needs a built site and Chromium; see
// docs/testing.md "Browser-driven tests".
import { assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import {
  launchChromium,
  newPage,
  waitUntilHydrated,
  watchProblems,
} from "../browser.ts"

Deno.test("no strip slide is wider than the hero at 1024, 1280 and 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const found: string[] = []
    for (const width of [1024, 1280, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        serviceWorkers: "block",
      })
      try {
        const page = await context.newPage()
        for (
          const slug of [
            "truth-or-dare",
            "calltrack",
            "gopingu",
            "connectful",
            "microwork",
          ]
        ) {
          await page.goto(`${site.origin}/work/${slug}`, { waitUntil: "load" })
          const { hero, slides } = await page.evaluate(() => {
            const px = (el: Element) => el.getBoundingClientRect().width
            return {
              // The hero's frame takes 1px a side.
              hero: px(document.querySelector("[data-case-hero]")!) + 2,
              slides: [...document.querySelectorAll("[data-case-strip] li")]
                .map(px),
            }
          })
          if (slides.length === 0) found.push(`${slug}: no strip slides`)
          for (const slide of slides) {
            if (slide > hero + 1) {
              found.push(
                `${slug} at ${width}px: slide ${slide} wider than hero ${hero}`,
              )
            }
          }
        }
      } finally {
        await context.close()
      }
    }
    assertEquals(found, [])
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("opening a strip slide's lightbox shows that screenshot's caption", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    const problems = watchProblems(page, site.origin)
    await page.goto(`${site.origin}/work/microwork`, {
      waitUntil: "networkidle",
    })
    const open = "[data-gallery-strip] figure button"
    await waitUntilHydrated(page, open, problems)
    const alt = await page.locator(`${open} img`).first().getAttribute("alt")
    assertEquals(typeof alt, "string")
    await page.locator(open).first().click()
    const caption = page.locator("dialog[open] p", { hasText: alt! })
    assertEquals(
      await caption.count(),
      1,
      `no caption "${alt}" in the lightbox`,
    )
    assertEquals(await caption.isVisible(), true)
  } finally {
    await browser?.close()
    await site.stop()
  }
})
