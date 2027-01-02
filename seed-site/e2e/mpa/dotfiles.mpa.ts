/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/dotfiles` in a browser: axe, overflow, CSP and the way to the team offer by keyboard. */

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`/tools/dotfiles at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/tools/dotfiles", { waitUntil: "networkidle" })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
      expect(violations).toEqual([])
    })
  }
}

test("without scripts, Tab from the Tools link reaches the team offer and Enter opens it", async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  })
  try {
    const page = await context.newPage()
    await page.goto("/tools/dotfiles")
    await page.locator(`nav[aria-label="Tools"] a`).focus()
    await page.keyboard.press("Tab")
    const offer = page.getByRole("link", { name: "See how I set this up for your team" })
    await expect(offer).toBeFocused()
    expect(await offer.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none")
    await page.keyboard.press("Enter")
    await page.waitForURL("**/catalog/cto-advisory-retainer#ai-development-workflow", {
      waitUntil: "commit",
    })
  } finally {
    await context.close()
  }
})
