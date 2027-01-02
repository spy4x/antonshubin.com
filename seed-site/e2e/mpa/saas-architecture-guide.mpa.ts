/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/saas-architecture-guide` in a browser: status, heading, overflow, CSP and axe. */

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`/saas-architecture-guide at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      const answer = await page.goto("/saas-architecture-guide", { waitUntil: "networkidle" })
      expect(answer?.status()).toBe(200)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("SaaS Architecture Guide")
      await expect(page.locator("[data-guide-step]")).toHaveCount(4)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
      expect(violations).toEqual([])
    })
  }
}
