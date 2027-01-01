/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/caldav-mcp` in a browser: axe, overflow, CSP, demo clip, permission switch, live region and keyboard. */

for (const width of [390, 1440]) {
  test(`/tools/caldav-mcp at ${width} px has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
    const violations = await watchCspViolations(context)
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/caldav-mcp", { waitUntil: "networkidle" })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
    expect(violations).toEqual([])
  })
}

test("hero demo clip requests no video before press, plays on Enter with captions and seeks", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on("request", (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/caldav-mcp", { waitUntil: "networkidle" })
  await expect(page.locator(`[data-tool-hero] [data-hydrated="true"]`)).toHaveCount(1)
  expect(videoRequests).toEqual([])

  const play = page.locator(`[data-tool-hero] [data-analytics-press="demo-play"]`)
  await play.focus()
  await page.keyboard.press("Enter")
  const clip = page.locator(`[data-tool-hero] video`)
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0))
    .toBe(true)
  await clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode = "showing")
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0))
    .toBeGreaterThan(0)
  const sought = await clip.evaluate(async (v: HTMLVideoElement) => {
    v.pause()
    const target = v.duration / 2
    const done = new Promise((resolve) => v.addEventListener("seeked", resolve, { once: true }))
    v.currentTime = target
    await done
    return Math.abs(v.currentTime - target)
  })
  expect(sought).toBeLessThan(0.5)
  expect(violations).toEqual([])
})

for (const javaScriptEnabled of [true, false]) {
  test(`permission switch marks 0, 3 and 8 tools and updates live region with JS ${javaScriptEnabled ? "on" : "off"}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      javaScriptEnabled,
    })
    const violations = await watchCspViolations(context)
    const page = await context.newPage()
    try {
      await page.goto("/tools/caldav-mcp", { waitUntil: "networkidle" })
      const liveRegions = page.locator(`[data-mcp-reference] [aria-live="polite"]`)
      await expect(liveRegions).toHaveCount(1)
      const initialHandle = await liveRegions.elementHandle()

      const visibleMarks = () => page.locator(`[data-mcp-reference] [data-not-offered]:visible`)
      const visibleNote = async () =>
        (await page.locator(`[data-mcp-reference] [data-mode-note] span:visible`).allTextContents())
          .join(" ")

      await expect(visibleMarks()).toHaveCount(0)
      expect(await visibleNote()).toContain("Every tool.")

      await page.locator("label", { hasText: "No delete" }).click()
      await expect(visibleMarks()).toHaveCount(3)
      expect(await visibleNote()).toContain("Leaves delete_calendar")

      await page.locator("label", { hasText: "Read-only" }).click()
      await expect(visibleMarks()).toHaveCount(8)
      expect(await visibleNote()).toContain("Also leaves out")

      await page.locator("label", { hasText: "All" }).click()
      await expect(visibleMarks()).toHaveCount(0)
      expect(await visibleNote()).toContain("Every tool.")

      // Confirm the same live region DOM node stayed mounted across switches.
      const sameNode = await liveRegions.evaluate(
        (el, initial) => el === initial,
        initialHandle,
      )
      expect(sameNode).toBe(true)
      expect(violations).toEqual([])
    } finally {
      await context.close()
    }
  })
}

test("keyboard: radio group is one tab stop with ArrowRight, details expand, and code regions are focusable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/caldav-mcp", { waitUntil: "networkidle" })

  await page.locator("#mcp-mode-all").focus()
  await page.keyboard.press("ArrowRight")
  expect(await page.locator("#mcp-mode-no-delete").isChecked()).toBe(true)
  await page.keyboard.press("ArrowRight")
  expect(await page.locator("#mcp-mode-read-only").isChecked()).toBe(true)
  await page.keyboard.press("Tab")
  const leftFieldset = await page.evaluate(
    () => !document.activeElement?.closest("[data-mcp-reference] fieldset"),
  )
  expect(leftFieldset).toBe(true)

  const toolRow = page.locator(`[data-mcp-tool="query_todos"]`)
  await toolRow.locator("summary").focus()
  await page.keyboard.press("Enter")
  await expect(toolRow).toHaveAttribute("open", "")
  await page.keyboard.press("Space")
  await expect(toolRow).not.toHaveAttribute("open", "")

  const answer = page.locator(`[data-mcp-answer]`)
  await expect(answer).not.toHaveAttribute("open", "")
  await answer.locator("summary").focus()
  await page.keyboard.press("Enter")
  await expect(answer).toHaveAttribute("open", "")

  const regions = page.locator(
    `[data-mcp-config] pre[role="region"], [data-mcp-answer] pre[role="region"]`,
  )
  await expect(regions).toHaveCount(2)
  for (let i = 0; i < 2; i++) {
    await expect(regions.nth(i)).toHaveAttribute("tabindex", "0")
  }

  // Tabbing into the config <pre> in dark mode must show a visible focus ring (not invisible black outline).
  await page.emulateMedia({ colorScheme: "dark" })
  await page.locator(`[data-mcp-config] button[aria-label="Copy claude_desktop_config.json"]`)
    .focus()
  await page.keyboard.press("Tab")
  const configPre = page.locator(`[data-mcp-config] pre[role="region"]`)
  await expect(configPre).toBeFocused()
  const focusRing = await configPre.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(focusRing).not.toBe("none")
})
