/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/preact-components` in a browser: axe, overflow, CSP, demo clip, code disclosure, no-JS ThemePreview, CommandPalette hotkeys/search/toast/theme. */

for (const colorScheme of [`light`, `dark`] as const) {
  for (const width of [390, 1440]) {
    test(`/tools/preact-components at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/tools/preact-components`, { waitUntil: `networkidle` })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
      expect(violations).toEqual([])
    })
  }
}

test(`hero demo clip requests no video before press, plays on Enter with captions and seeks`, async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on(`request`, (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/tools/preact-components`, { waitUntil: `networkidle` })
  await expect(page.locator(`[data-tool-hero] [data-hydrated="true"]`)).toHaveCount(1)
  expect(videoRequests).toEqual([])

  const play = page.locator(`[data-tool-hero] [data-analytics-press="demo-play"]`)
  await play.focus()
  await page.keyboard.press(`Enter`)
  const clip = page.locator(`[data-tool-hero] video`)
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0))
    .toBe(true)
  await clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode = `showing`)
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0))
    .toBeGreaterThan(0)
  const sought = await clip.evaluate(async (v: HTMLVideoElement) => {
    v.pause()
    const target = v.duration / 2
    const done = new Promise((resolve) => v.addEventListener(`seeked`, resolve, { once: true }))
    v.currentTime = target
    await done
    return Math.abs(v.currentTime - target)
  })
  expect(sought).toBeLessThan(0.5)
  expect(violations).toEqual([])
})

test(`Show the code opens via Enter at 390 px`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/tools/preact-components`, { waitUntil: `networkidle` })
  const details = page.locator(`[data-palette-code]`)
  const summary = details.locator(`summary`)
  await expect(details).not.toHaveAttribute(`open`, ``)
  await summary.focus()
  await page.keyboard.press(`Enter`)
  await expect(details).toHaveAttribute(`open`, ``)
  await expect(details.locator(`pre code`)).toContainText(`trigger="field"`)
})

test(`without JavaScript, search is disabled, noscript shows, and Dark/Light arrow keys repaint only the frame`, async ({ browser }) => {
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await noJs.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/preact-components`, { waitUntil: `networkidle` })
    const fieldset = page.locator(`[data-palette-demo] fieldset`)
    await expect(fieldset).toHaveAttribute(`disabled`, ``)
    await expect(page.locator(`[data-palette-noscript]`)).toBeVisible()

    const bodyBgBefore = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    const frame = page.locator(`[data-preview-frame]`)
    const frameBgBefore = await frame.evaluate((el) => getComputedStyle(el).backgroundColor)

    const darkRadio = page.locator(`input[name="pc-theme"][value="dark"]`)
    await darkRadio.focus()
    await page.keyboard.press(`ArrowRight`)
    const lightRadio = page.locator(`input[name="pc-theme"][value="light"]`)
    await expect(lightRadio).toBeChecked()

    const bodyBgAfter = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    const frameBgAfter = await frame.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(bodyBgAfter).toBe(bodyBgBefore)
    expect(frameBgAfter).not.toBe(frameBgBefore)
  } finally {
    await noJs.close()
  }
})

test(`Ctrl+K and / open the palette demo (not site search), Escape restores focus, and examples/commands work`, async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/tools/preact-components`, { waitUntil: `networkidle` })
  const fieldset = page.locator(`[data-palette-demo] fieldset`)
  await expect(fieldset).not.toHaveAttribute(`disabled`, ``)

  // Ctrl+K opens palette demo, not header SiteSearch
  await page.keyboard.press(`Control+k`)
  const dialog = page.locator(`[data-palette-demo] dialog[open]`)
  await expect(dialog).toBeVisible()
  await expect(page.locator(`[data-e2e="site-search"] dialog[open]`)).toHaveCount(0)
  await page.keyboard.press(`Escape`)
  await expect(dialog).toHaveCount(0)

  // `/` opens palette demo and Escape restores focus to the trigger
  const trigger = page.locator(`[data-palette-demo] [aria-haspopup="dialog"]`)
  await trigger.focus()
  await page.keyboard.press(`/`)
  await expect(dialog).toBeVisible()
  await page.keyboard.press(`Escape`)
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()

  // Example chip picks a component onto the stage with its match reason
  await page.locator(`[data-palette-example="layout"]`).click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press(`Enter`)
  await expect(page.locator(`[data-palette-stage="filled"]`)).toBeVisible()
  await expect(page.locator(`[data-palette-stage] h3`)).toHaveText(`Toastr`)
  await expect(page.locator(`[data-palette-reason]`)).toContainText(`wrong keyboard layout`)

  // "Show a toast" command displays Toastr with Undo
  await trigger.click()
  await expect(dialog).toBeVisible()
  await dialog.locator(`input`).fill(`Show a toast`)
  await page.keyboard.press(`Enter`)
  await expect(page.getByText(`This is Toastr. It closes by itself.`)).toBeVisible()
  await page.getByRole(`button`, { name: `Undo` }).click()
  await expect(page.getByText(`Undone. Nothing changed: it's a demo.`)).toBeVisible()

  // "light" command switches preview radio to Light
  await trigger.click()
  await expect(dialog).toBeVisible()
  await dialog.locator(`input`).fill(`light`)
  await page.keyboard.press(`Enter`)
  await expect(page.locator(`input[name="pc-theme"][value="light"]`)).toBeChecked()

  // Sticky Facts card clears the 69 px sticky top header when scrolled at 1440 px
  await page.evaluate(() => globalThis.scrollTo(0, 1530))
  const clearance = await page.evaluate(() => {
    const header = document.querySelector(`header`)!.getBoundingClientRect()
    const facts = document.querySelector(`aside[aria-label="Tool facts"]`)!.getBoundingClientRect()
    return { headerBottom: header.bottom, factsTop: facts.top }
  })
  expect(clearance.factsTop).toBeGreaterThanOrEqual(clearance.headerBottom)

  expect(violations).toEqual([])
})
