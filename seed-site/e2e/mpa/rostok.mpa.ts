/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { catalogGroups, rostokCatalog } from "../../apps/mpa/components/tools/rostok-catalog.ts"
import { TOOLS } from "../../apps/mpa/content/tools.ts"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/rostok` in a browser: axe, overflow, CSP, demo clip, phone hero order, accessible names, no-JS details and keyboard focus. */

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`/tools/rostok at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/tools/rostok", { waitUntil: "networkidle" })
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
  await page.goto("/tools/rostok", { waitUntil: "networkidle" })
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

test("at 390x844 the rostok install line fits horizontally and sits on the first screen above the clip", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tools/rostok", { waitUntil: "networkidle" })
  const install = await page.locator("[data-tool-hero] [data-install]").boundingBox()
  expect(install).not.toBeNull()
  const fits = await page.locator("#install-rostok").evaluate((el) =>
    el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth
  )
  expect(fits).toBe(true)
  const media = await page.locator("[data-tool-media]").boundingBox()
  expect(media).not.toBeNull()
  expect(install!.y + install!.height).toBeLessThanOrEqual(844)
  expect(install!.y).toBeLessThan(media!.y)
})

test("screen reader hears each category as name, comma, count and each tool page link names its tool", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/rostok", { waitUntil: "networkidle" })
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => d.open = true))
  const groups = catalogGroups()
  const nav = page.getByRole("navigation", { name: "Jump to a category" })
  for (const g of groups) {
    const n = g.stacks.length
    const text = `${g.label}, ${n} ${n === 1 ? "stack" : "stacks"}`
    const name = new RegExp(
      `^${g.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} ?, ${n} ${n === 1 ? "stack" : "stacks"}$`,
    )
    const link = nav.getByRole("link", { name })
    const heading = page.getByRole("heading", { level: 3, name })
    await expect(link).toHaveCount(1)
    await expect(heading).toHaveCount(1)
    expect(await link.textContent()).toBe(text)
    expect((await heading.textContent())?.trim()).toBe(text)
  }

  const own = rostokCatalog.stacks.filter((s) => Object.hasOwn(TOOLS, s.name)).map((s) => s.name)
  expect(own).toHaveLength(5)
  await expect(page.getByRole("link", { name: /^This tool's page/ })).toHaveCount(own.length)
  for (const name of own) {
    const link = page.getByRole("link", { name: `This tool's page (${name})`, exact: true })
    await expect(link).toHaveCount(1)
    expect(await link.textContent()).toBe(`This tool's page (${name})`)
  }
})

test("with JS off a stack starts closed and opens to its add command, and all 56 open stacks fit 390px", async ({ browser }) => {
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await noJs.newPage()
    await page.goto("/tools/rostok", { waitUntil: "networkidle" })
    const add = page.locator("#add-zond")
    await expect(add).not.toBeVisible()
    await page.locator(`[data-stack="zond"] summary`).click()
    expect((await add.textContent())?.trim()).toBe("rostok stack add zond --server=home")
    await expect(add).toBeVisible()
  } finally {
    await noJs.close()
  }

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const page = await phone.newPage()
    await page.goto("/tools/rostok", { waitUntil: "networkidle" })
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => d.open = true))
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - globalThis.innerWidth
    )
    expect(overflow).toBe(0)
  } finally {
    await phone.close()
  }
})

test("keyboard toggles stack details with Enter/Space and shows a visible focus ring on the folder tree in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/rostok", { waitUntil: "networkidle" })

  const stack = page.locator(`[data-stack="zond"]`)
  await stack.locator("summary").focus()
  await page.keyboard.press("Enter")
  await expect(stack).toHaveAttribute("open", "")
  await page.keyboard.press("Space")
  await expect(stack).not.toHaveAttribute("open", "")

  const tree = page.locator(`pre[role="region"][aria-label="The project folder"]`)
  await expect(tree).toHaveAttribute("tabindex", "0")
  await tree.focus()
  await expect(tree).toBeFocused()
  const focusRing = await tree.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(focusRing).not.toBe("none")
})

test("at 1440px the sticky category nav stays below the site header after jumping to a category", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/rostok", { waitUntil: "networkidle" })
  const nav = page.getByRole("navigation", { name: "Jump to a category" })
  await nav.getByRole("link", { name: /^Monitoring/ }).click()
  const boxes = await page.evaluate(() => {
    const header = document.querySelector("header")?.getBoundingClientRect()
    const catNav = document.querySelector(`nav[aria-label="Jump to a category"]`)
      ?.getBoundingClientRect()
    return { headerBottom: header?.bottom ?? 0, navTop: catNav?.top ?? 0 }
  })
  expect(boxes.navTop).toBeGreaterThanOrEqual(boxes.headerBottom)
})
