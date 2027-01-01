/// <reference lib="deno.ns" />
import { expect, type Page, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/mig` in a browser: axe, overflow, clip, lightbox, and press-to-load calendar. */

interface Tracked {
  name: string
  data?: Record<string, unknown>
}

function events(page: Page): Promise<Tracked[]> {
  return page.evaluate(() =>
    (globalThis as unknown as { __umamiEvents?: Tracked[] }).__umamiEvents ?? []
  )
}

for (const width of [390, 1440]) {
  test(`/tools/mig at ${width} px has no sideways scroll and no accessibility violations`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/mig", { waitUntil: "networkidle" })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
  })
}

test("code boxes scroll with keyboard, demo clip plays on Enter with captions and seeks, screenshot opens lightbox", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on("request", (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/mig", { waitUntil: "networkidle" })
  await expect(page.locator(`[data-tool-hero] [data-hydrated="true"]`)).toHaveCount(1)
  expect(videoRequests).toEqual([])

  for (const name of ["Run it with Docker Compose", "Embed code"]) {
    const region = page.locator(`[data-code-box] [role="region"]`).nth(
      name === "Embed code" ? 1 : 0,
    )
    await expect(region).toHaveAttribute("tabindex", "0")
  }
  await expect(page.locator(`[data-code-box] button`)).toHaveCount(2)

  // Hero demo clip starts on Enter, loads captions and seeks.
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

  // Email confirmation screenshot opens lightbox with Enter and closes with Escape.
  const shot = page.locator(`[data-mig-why] img[src*="email-confirmation"]`)
  await shot.scrollIntoViewIfNeeded()
  const trigger = page.getByRole("button", {
    name: /^Open full size: The guest's confirmation email/,
  })
  await expect(trigger).toHaveCount(1)
  await trigger.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Screenshot viewer" })
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  expect(violations).toEqual([])
})

test("Load my calendar here requests nothing before press, loads iframe in place, focuses region and sends tool-try once", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const embedChunks: string[] = []
  page.on("request", (request) => {
    if (request.url().includes("meet-embed")) embedChunks.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/mig", { waitUntil: "networkidle" })
  const button = page.locator(`[data-mig-try="button"]`)
  await expect(button).toHaveAttribute("data-hydrated", "true")
  expect(embedChunks).toEqual([])
  expect(await page.locator("iframe").count()).toBe(0)

  await button.click()
  const iframe = page.locator("iframe")
  await expect(iframe).toBeAttached()
  expect(embedChunks.length).toBeGreaterThan(0)
  expect(new URL(page.url()).pathname).toBe("/tools/mig")
  expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe(
    "Booking calendar",
  )
  const tracked = await events(page)
  expect(tracked.filter((e) => e.name === "tool-try")).toEqual([
    { name: "tool-try", data: { item: "mig", part: "calendar" } },
  ])
  expect(tracked.filter((e) => e.name === "internal-link")).toEqual([])
  expect(violations).toEqual([])
})

test("Load my calendar here sends the visitor to /book#book when meet-embed chunk fails to load", async ({ page }) => {
  await page.route("**/meet-embed*.js", (route) => route.abort())
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto("/tools/mig", { waitUntil: "networkidle" })
  const button = page.locator(`[data-mig-try="button"]`)
  await expect(button).toHaveAttribute("data-hydrated", "true")
  await button.click()
  await page.waitForURL(/\/book#book$/)
})
