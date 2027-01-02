/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/issuemill` in a browser: axe, overflow, CSP, the demo clip and the keyboard. */

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`/tools/issuemill at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/tools/issuemill", { waitUntil: "networkidle" })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
      expect(violations).toEqual([])
    })
  }
}

test("hero demo clip requests no video before press, plays on Enter with captions", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on("request", (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/issuemill", { waitUntil: "networkidle" })
  await expect(page.locator(`[data-tool-hero] [data-hydrated="true"]`)).toHaveCount(1)
  expect(videoRequests).toEqual([])

  await page.locator(`[data-tool-hero] [data-analytics-press="demo-play"]`).focus()
  await page.keyboard.press("Enter")
  const clip = page.locator(`[data-tool-hero] video`)
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0))
    .toBe(true)
  await clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode = "showing")
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0))
    .toBeGreaterThan(0)
  expect(violations).toEqual([])
})
