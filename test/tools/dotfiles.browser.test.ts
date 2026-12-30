import type { Browser } from "playwright"
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { launchChromium, newPage } from "../browser.ts"
import { axeViolations, toolPageProblems } from "../tool-frame-browser.ts"

Deno.test("the workflow fits at 360, 390 and 1440px and passes axe", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    assertEquals(
      await toolPageProblems(page, site.origin, "/tools/dotfiles"),
      [],
    )
    await page.setViewportSize({ width: 360, height: 800 })
    assertEquals(await axeViolations(page), [])
    assert(
      await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth
      ),
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("without scripts, Tab and Enter or a click open the team setup section", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    })
    for (const action of ["keyboard", "mouse"]) {
      await page.goto(site.origin + "/tools/dotfiles")
      const offer = page.getByRole("link", {
        name: "See how I set this up for your team",
      })
      assertEquals(await offer.count(), 1)
      if (action === "keyboard") {
        await page.locator('nav[aria-label="Breadcrumb"] a').focus()
        await page.keyboard.press("Tab")
        assert(
          await offer.evaluate((el) =>
            el.matches(":focus-visible") &&
            getComputedStyle(el).outlineStyle !== "none"
          ),
        )
        await page.keyboard.press("Enter")
      } else await offer.click()
      await page.waitForURL(
        site.origin + "/catalog/cto-advisory-retainer#ai-development-workflow",
      )
      assert(await page.locator("#ai-development-workflow").isVisible())
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
