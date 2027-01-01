/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/oko` in a browser: axe, overflow, CSP, demo clip, card state swap, keyboard and config lines. */

for (const width of [390, 1440]) {
  test(`/tools/oko at ${width} px has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
    const violations = await watchCspViolations(context)
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/oko", { waitUntil: "networkidle" })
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
  await page.goto("/tools/oko", { waitUntil: "networkidle" })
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
  test(`From config to card swaps picture and note with JS ${javaScriptEnabled ? "on (lazy fetch)" : "off"}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      javaScriptEnabled,
    })
    const violations = await watchCspViolations(context)
    const page = await context.newPage()
    try {
      const fetched: string[] = []
      page.on("request", (request) => {
        const match = request.url().match(/card-(\w+)\.webp/)
        if (match) fetched.push(match[1])
      })
      await page.goto("/tools/oko", { waitUntil: "networkidle" })
      await page.locator("#config-to-card").scrollIntoViewIfNeeded()
      await page.waitForLoadState("networkidle")

      const shown = page.locator("section[aria-labelledby=config-to-card] img:visible")
      await expect(shown).toHaveCount(1)
      expect(await shown.getAttribute("src")).toContain("card-up.webp")
      if (javaScriptEnabled) {
        expect(fetched).toEqual(["up"])
      }

      for (
        const [label, state, note] of [
          ["Down", "down", "red border"],
          ["Gatus didn't answer", "unknown", "dashed"],
        ]
      ) {
        await page.locator("label", { hasText: label }).click()
        await page.waitForFunction(() => {
          const img = [
            ...document.querySelectorAll<HTMLImageElement>(
              "section[aria-labelledby=config-to-card] img",
            ),
          ].find((el) => el.checkVisibility())
          return img?.complete && img.naturalWidth > 0
        })
        await expect(shown).toHaveCount(1)
        expect(await shown.getAttribute("src")).toContain(`card-${state}.webp`)
        const notes = await page.locator("section[aria-labelledby=config-to-card] p:visible")
          .allTextContents()
        expect(notes.some((text) => text.includes(note))).toBe(true)
      }
      expect(fetched.sort()).toEqual(["down", "unknown", "up"])
      expect(violations).toEqual([])
    } finally {
      await context.close()
    }
  })
}

test("card state radios take one tab stop and ArrowRight swaps the card, and hover/focus outline marker 6", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/oko", { waitUntil: "networkidle" })

  const shown = page.locator("section[aria-labelledby=config-to-card] img:visible")
  await page.locator("#oko-state-up").focus()
  await page.keyboard.press("ArrowRight")
  expect(await page.locator("#oko-state-down").isChecked()).toBe(true)
  expect(await shown.getAttribute("src")).toContain("card-down.webp")
  await page.keyboard.press("Tab")
  const leftFieldset = await page.evaluate(
    () => !document.activeElement?.closest("section[aria-labelledby=config-to-card] fieldset"),
  )
  expect(leftFieldset).toBe(true)

  const marker = page.locator("section[aria-labelledby=config-to-card] [data-oko-marker='6']")
  const outline = () =>
    marker.evaluate((el) => ({
      style: getComputedStyle(el).outlineStyle,
      color: getComputedStyle(el).outlineColor,
    }))
  const assertVisibleRing = (ring: { style: string; color: string }) => {
    expect(ring.style).toBe("solid")
    // Must stay bright against the dark card crop, not `.dark`'s near-black `--color-primary`.
    const lightness = Number(ring.color.match(/^oklch\(([\d.]+)/)?.[1])
    expect(lightness, `marker outlineColor ${ring.color}`).toBeGreaterThan(0.6)
  }
  expect((await outline()).style).toBe("none")
  const line = page.locator("#oko-config-entry [data-line='6']").first()
  await line.hover()
  assertVisibleRing(await outline())
  await page.mouse.move(0, 0)
  expect((await outline()).style).toBe("none")
  await line.focus()
  await page.keyboard.press("Shift+Tab")
  await page.keyboard.press("Tab")
  assertVisibleRing(await outline())
})

for (const width of [390, 1440]) {
  test(`config lines wrap beside markers without sideways scroll at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/oko", { waitUntil: "networkidle" })

    const hint = page.locator("#oko-config-hint")
    await expect(hint).toBeVisible()
    await expect(hint).toHaveText("Hover or focus a line to see its field on the card.")
    const hintBox = await hint.boundingBox()
    const entryBox = await page.locator("#oko-config-entry").boundingBox()
    expect(hintBox && entryBox && hintBox.y + hintBox.height <= entryBox.y).toBe(true)

    const found = await page.locator("#oko-config-entry").evaluate((code) => {
      const pre = code.closest("pre")!
      const lines = [...code.querySelectorAll("[data-line]")]
      const problems = lines.flatMap((line) => {
        const box = line.getBoundingClientRect()
        const marker = getComputedStyle(line, "::after")
        const markerLeft = box.right - parseFloat(marker.width)
        const markerTop = box.top + parseFloat(marker.marginTop)
        const range = document.createRange()
        range.selectNodeContents(line)
        const rects = [...range.getClientRects()]
        const right = Math.max(...rects.map((r) => r.right))
        const errs: string[] = []
        if (line.childNodes.length !== 1) {
          errs.push(`${line.textContent}: not one grid item`)
        }
        if (!marker.content.startsWith(`"${line.getAttribute("data-line")}"`)) {
          errs.push(`${line.textContent}: marker ${marker.content}`)
        }
        if (right > markerLeft) {
          errs.push(`${line.textContent}: text runs under its marker`)
        }
        if (Math.abs(markerTop - rects[0].top) > 6) {
          errs.push(`${line.textContent}: marker off its line`)
        }
        return errs
      })
      return { lines: lines.length, problems, scroll: [pre.scrollWidth, pre.clientWidth] }
    })
    expect(found.lines).toBe(8)
    expect(found.problems).toEqual([])
    expect(found.scroll[0]).toBeLessThanOrEqual(found.scroll[1])
  })
}

test("screen reader ARIA snapshot omits CSS marker numbers and quick start has 3 copy buttons and focusable regions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tools/oko", { waitUntil: "networkidle" })

  const entry = page.locator("#oko-config-entry")
  const tree = await entry.ariaSnapshot()
  const digits = (value: string | null) => (value ?? "").match(/\d+/g)
  expect(digits(tree)).toEqual(digits(await entry.textContent()))

  const regions = page.locator(`section[aria-labelledby="quick-start"] pre[role="region"]`)
  await expect(regions).toHaveCount(2)
  for (let i = 0; i < 2; i++) {
    await expect(regions.nth(i)).toHaveAttribute("tabindex", "0")
  }
  await expect(
    page.locator(`button[data-umami-event="tool-install-copy"][data-umami-event-item="oko"]`),
  ).toHaveCount(3)
})
