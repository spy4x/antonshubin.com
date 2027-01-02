/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** The service pages in a browser: axe, overflow, CSP and the anchor other pages link to. */

const PATHS = [
  "/catalog",
  "/catalog/strategy-call",
  "/catalog/codebase-health-audit",
  "/catalog/zero-to-production-saas-mvp",
  "/catalog/cto-advisory-retainer",
]

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    for (const path of PATHS) {
      test(`${path} at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
        const violations = await watchCspViolations(context)
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 900 })
        await page.goto(path, { waitUntil: "networkidle" })
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
        const result = await new AxeBuilder({ page }).analyze()
        expect(result.violations.map((v) => v.id)).toEqual([])
        expect(violations).toEqual([])
      })
    }
  }
}

test("the AI development workflow anchor lands on its heading", async ({ page }) => {
  await page.goto("/catalog/cto-advisory-retainer#ai-development-workflow")
  await expect(page.locator("#ai-development-workflow")).toBeInViewport()
})
