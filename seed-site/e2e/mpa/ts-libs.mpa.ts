/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import {
  TS_LIBS_QUICK_START,
  tsLibsPackages,
} from "../../apps/mpa/components/tools/ts-libs-data.ts"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/ts-libs` in a browser: axe, overflow, CSP, demo clip, quick-start wrap, focus ring, exclusive details and no-JS support. */

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`/tools/ts-libs at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/tools/ts-libs", { waitUntil: "networkidle" })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
      expect(violations).toEqual([])
    })
  }
}

test("hero demo clip requests no video before press, plays on Enter with captions and seeks", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on("request", (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/ts-libs", { waitUntil: "networkidle" })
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

for (const width of [390, 1440]) {
  test(`both Run the example blocks wrap with exact text and no overflow or blank rows at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/ts-libs", { waitUntil: "networkidle" })
    const blocks = page.locator("[data-run-example]")
    await expect(blocks).toHaveCount(2)

    for (const id of ["run-example-hero", "run-example-band"]) {
      const code = page.locator(`#${id}`)
      expect(await code.textContent()).toBe(TS_LIBS_QUICK_START)
      const metrics = await code.evaluate((el) => {
        const pre = el.closest("pre")!
        const spans = [...el.querySelectorAll("span")]
        const heights = spans.map((s) => s.getBoundingClientRect().height)
        return {
          overflowX: pre.scrollWidth > pre.clientWidth + 1,
          rightPastViewport: pre.getBoundingClientRect().right > globalThis.innerWidth + 1,
          spanCount: spans.length,
          minSpanHeight: Math.min(...heights),
        }
      })
      expect(metrics.overflowX, `${id} overflowX`).toBe(false)
      expect(metrics.rightPastViewport, `${id} rightPastViewport`).toBe(false)
      expect(metrics.spanCount).toBe(TS_LIBS_QUICK_START.split("\n").length)
      expect(metrics.minSpanHeight).toBeGreaterThan(0)
    }
  })
}

test("at 390 px the package summary focus ring clears the package name", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tools/ts-libs", { waitUntil: "networkidle" })
  const summary = page.locator(`[data-package="validation"] summary`)
  await summary.focus()
  await expect(summary).toBeFocused()
  const spacing = await summary.evaluate((el) => {
    const summaryRect = el.getBoundingClientRect()
    const codeRect = el.querySelector("code")!.getBoundingClientRect()
    return {
      leftGap: codeRect.left - summaryRect.left,
      topGap: codeRect.top - summaryRect.top,
      boxShadow: getComputedStyle(el).boxShadow,
    }
  })
  expect(spacing.leftGap).toBeGreaterThanOrEqual(6)
  expect(spacing.topGap).toBeGreaterThanOrEqual(12)
  expect(spacing.boxShadow).not.toBe("none")
})

test("exclusive package details open/close on click and Enter and work without JavaScript", async ({ browser, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/ts-libs", { waitUntil: "networkidle" })

  const validation = page.locator(`[data-package="validation"]`)
  const search = page.locator(`[data-package="search"]`)
  const time = page.locator(`[data-package="time"]`)
  await expect(validation).toHaveAttribute("open", "")
  await expect(search).not.toHaveAttribute("open", "")

  // Clicking the package name coordinates hits <summary> because of pointer-events-none.
  await search.locator("summary").evaluate((el) => el.scrollIntoView({ block: "center" }))
  const hit = await search.locator("summary code").evaluate((code) => {
    const rect = code.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const target = document.elementFromPoint(x, y)
    return { x, y, tag: target?.tagName.toLowerCase() ?? "" }
  })
  expect(hit.tag).toBe("summary")
  await page.mouse.click(hit.x, hit.y)
  await expect(search).toHaveAttribute("open", "")
  await expect(validation).not.toHaveAttribute("open", "")
  await expect(search.locator("summary")).toHaveAttribute("data-umami-event", "tool-try")
  await expect(search.locator("summary")).toHaveAttribute("data-umami-event-part", "search")

  await time.locator("summary").focus()
  await page.keyboard.press("Enter")
  await expect(time).toHaveAttribute("open", "")
  await expect(search).not.toHaveAttribute("open", "")

  const noJs = await browser.newContext({ javaScriptEnabled: false })
  try {
    const noJsPage = await noJs.newPage()
    await noJsPage.goto("/tools/ts-libs", { waitUntil: "networkidle" })
    const all = noJsPage.locator("details[data-package]")
    await expect(all).toHaveCount(tsLibsPackages.length)
    await noJsPage.locator(`[data-package="email"] summary`).click()
    await expect(noJsPage.locator(`[data-package="email"]`)).toHaveAttribute("open", "")
    await expect(noJsPage.locator(`[data-package="validation"]`)).not.toHaveAttribute("open", "")
  } finally {
    await noJs.close()
  }
})
