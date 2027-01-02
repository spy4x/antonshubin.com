/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/seed` in a browser: axe, overflow, CSP, the two clips and the keyboard. */

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`/tools/seed at ${width} px (${colorScheme}) has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
      const violations = await watchCspViolations(context)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/tools/seed", { waitUntil: "networkidle" })
      // Open, so axe and the overflow check see the command blocks too.
      await page.locator("[data-seed-next] summary").click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
      expect(violations).toEqual([])
    })
  }
}

test("both demo clips request no video before a press and play on Enter", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on("request", (request) => {
    if (/(demo|admin-panel)\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/seed", { waitUntil: "networkidle" })
  const clips = ["[data-tool-hero]", "[data-seed-admin-video]"]
  for (const clip of clips) {
    await expect(page.locator(`${clip} [data-hydrated="true"]`)).toHaveCount(1)
  }
  expect(videoRequests).toEqual([])

  for (const clip of clips) {
    await page.locator(`${clip} [data-analytics-press="demo-play"]`).focus()
    await page.keyboard.press("Enter")
    await expect.poll(() =>
      page.locator(`${clip} video`)
        .evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)
    ).toBe(true)
  }
  const hero = page.locator(`[data-tool-hero] video`)
  await hero.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode = "showing")
  await expect.poll(() => hero.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0))
    .toBeGreaterThan(0)
  expect(violations).toEqual([])
})

test("the next commands open from the keyboard", async ({ page }) => {
  await page.goto("/tools/seed", { waitUntil: "networkidle" })
  const docs = page.getByRole("link", { name: "The full quick start" })
  await expect(docs).toBeHidden()
  await page.locator("[data-seed-next] summary").focus()
  await page.keyboard.press("Enter")
  await expect(docs).toBeVisible()
})

test("no argument of a start command breaks across lines, from 320 px up", async ({ page }) => {
  await page.goto("/tools/seed", { waitUntil: "networkidle" })
  await page.locator("[data-seed-next] summary").click()
  const blocks = page.locator("[data-quick-start] pre, [data-seed-next] pre")
  const create = "gh repo create my-product --template spy4x/seed --private --clone"
  expect(await blocks.allTextContents()).toEqual([
    create,
    "cd my-product\ndeno task init",
    "deno task dev",
    create,
  ])
  for (const width of [320, 360, 390, 412, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    // Measured on the text itself, so it holds whatever elements the command is printed with.
    const broken = await blocks.evaluateAll((pres) =>
      pres.flatMap((pre) => {
        const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT)
        const spots: [Node, number][] = []
        while (walker.nextNode()) {
          const node = walker.currentNode
          for (let i = 0; i < node.textContent!.length; i++) spots.push([node, i])
        }
        return [...pre.textContent!.matchAll(/\S+/g)].filter((word) => {
          const range = document.createRange()
          range.setStart(...spots[word.index])
          const [end, offset] = spots[word.index + word[0].length - 1]
          range.setEnd(end, offset + 1)
          const tops = [...range.getClientRects()].map((rect) => Math.round(rect.top))
          return new Set(tops).size > 1
        }).map((word) => word[0])
      })
    )
    expect(broken, `at ${width} px`).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
})

test("the viewer pages through only the pictures on screen, also after a resize", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/seed", { waitUntil: "networkidle" })
  const pictures = page.locator('[data-e2e="feature-card"] img:visible')
  await expect(pictures.first()).toHaveAttribute("role", "button")
  const viewer = page.getByRole("dialog", { name: "Screenshot viewer" })
  for (const width of [1440, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const onScreen = await pictures.evaluateAll((imgs) =>
      imgs.map((img) => (img as HTMLImageElement).src)
    )
    await pictures.first().focus()
    await page.keyboard.press("Enter")
    const paged: (string | null)[] = []
    for (let i = 1; i <= 6; i++) {
      await expect(viewer).toContainText(`${i} of 6`)
      paged.push(await viewer.locator("img").getAttribute("src"))
      if (i < 6) await viewer.getByRole("button", { name: "Next screenshot" }).click()
    }
    expect(paged, `at ${width} px`).toEqual(
      onScreen,
    )
    await page.keyboard.press("Escape")
    await expect(viewer).toBeHidden()
  }
})
