/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/caldav-tasks-web` in a browser: axe, overflow, CSP, demo clip, field switch, keyboard and layout. */

const FIELDS = [
  { id: "title", label: "Title, notes", lines: ["SUMMARY:Buy seeds"] },
  { id: "priority", label: "Priority", lines: ["PRIORITY:1"] },
  { id: "parent", label: "Subtask of", lines: ["RELATED-TO:100200300"] },
  { id: "order", label: "Manual order", lines: ["X-APPLE-SORT-ORDER:792512300"] },
  {
    id: "reminder",
    label: "Reminder",
    lines: [
      "BEGIN:VALARM",
      "TRIGGER;RELATED=END:PT0S",
      "ACTION:DISPLAY",
      "DESCRIPTION:Default Tasks.org description",
      "END:VALARM",
    ],
  },
] as const

for (const width of [390, 1440]) {
  test(`/tools/caldav-tasks-web at ${width} px has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
    const violations = await watchCspViolations(context)
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/caldav-tasks-web", { waitUntil: "networkidle" })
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
  await page.goto("/tools/caldav-tasks-web", { waitUntil: "networkidle" })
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
  test(`field switch lights exact lines and shows only its note with JS ${javaScriptEnabled ? "on" : "off"}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      javaScriptEnabled,
    })
    const violations = await watchCspViolations(context)
    const page = await context.newPage()
    try {
      await page.goto("/tools/caldav-tasks-web", { waitUntil: "networkidle" })

      const checkField = async (id: string, expectedLines: readonly string[]) => {
        const lit = await page.locator(`[data-same-file] [data-line]`).evaluateAll((els) => {
          const base = getComputedStyle(
            document.querySelector(`[data-same-file] pre span:not([data-line])`)!,
          ).backgroundColor
          return els
            .filter((el) => getComputedStyle(el).backgroundColor !== base)
            .map((el) => el.textContent?.trim())
        })
        expect(lit).toEqual([...expectedLines])
        const visibleNotes = await page.locator(`[data-same-file] [data-note]:visible`).evaluateAll(
          (els) => els.map((el) => el.getAttribute("data-note")),
        )
        expect(visibleNotes).toEqual([id])
      }

      await checkField(FIELDS[0].id, FIELDS[0].lines)
      for (const field of FIELDS.slice(1)) {
        await page.locator(`[data-same-file] label`, { hasText: field.label }).click()
        await checkField(field.id, field.lines)
      }
      expect(violations).toEqual([])
    } finally {
      await context.close()
    }
  })
}

test("keyboard: radio group is one tab stop with ArrowRight and <pre> shows a visible dark-mode focus ring", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/caldav-tasks-web", { waitUntil: "networkidle" })

  await page.locator("#ctw-field-title").focus()
  await page.keyboard.press("ArrowRight")
  expect(await page.locator("#ctw-field-priority").isChecked()).toBe(true)
  await page.keyboard.press("ArrowRight")
  expect(await page.locator("#ctw-field-parent").isChecked()).toBe(true)
  await page.keyboard.press("Tab")
  const leftFieldset = await page.evaluate(
    () => !document.activeElement?.closest("[data-same-file] fieldset"),
  )
  expect(leftFieldset).toBe(true)

  await page.emulateMedia({ colorScheme: "dark" })
  const pre = page.locator(`[data-same-file] pre[role="region"]`)
  await expect(pre).toHaveAttribute("tabindex", "0")
  await pre.focus()
  await expect(pre).toBeFocused()
  const focusRing = await pre.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(focusRing).not.toBe("none")
})

test("SameFile layout at 390 px and 1440 px and aligned status column in What was tested", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tools/caldav-tasks-web", { waitUntil: "networkidle" })
  const phone = await page.evaluate(() => {
    const chips = document.querySelector(`[data-same-file] fieldset`)!.getBoundingClientRect()
    const file = document.querySelector(`[data-same-file] figure`)!.getBoundingClientRect()
    const note = document.querySelector(`[data-same-file] [data-note="title"]`)!
      .getBoundingClientRect()
    const statusLefts = [...document.querySelectorAll(`[data-tested] td`)].map((td) =>
      td.getBoundingClientRect().left
    )
    return {
      gap: file.top - chips.bottom,
      noteBelowFile: note.top >= file.bottom - 1,
      statusLefts,
    }
  })
  expect(phone.gap).toBeGreaterThanOrEqual(-1)
  expect(phone.gap).toBeLessThanOrEqual(24.5)
  expect(phone.noteBelowFile).toBe(true)
  for (const left of phone.statusLefts) {
    expect(Math.abs(left - phone.statusLefts[0])).toBeLessThanOrEqual(1)
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  const desktop = await page.evaluate(() => {
    const chips = document.querySelector(`[data-same-file] fieldset`)!.getBoundingClientRect()
    const file = document.querySelector(`[data-same-file] figure`)!.getBoundingClientRect()
    const note = document.querySelector(`[data-same-file] [data-note="title"]`)!
      .getBoundingClientRect()
    const statusLefts = [...document.querySelectorAll(`[data-tested] td`)].map((td) =>
      td.getBoundingClientRect().left
    )
    return {
      noteUnderChips: note.top >= chips.bottom - 1,
      noteBesideFile: note.right <= file.left + 1,
      statusLefts,
    }
  })
  expect(desktop.noteUnderChips).toBe(true)
  expect(desktop.noteBesideFile).toBe(true)
  for (const left of desktop.statusLefts) {
    expect(Math.abs(left - desktop.statusLefts[0])).toBeLessThanOrEqual(1)
  }
})

test("What was tested row headers stay start-aligned and tables stay transparent in dark mode", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
  })
  const page = await context.newPage()
  try {
    await page.goto("/tools/caldav-tasks-web", { waitUntil: "networkidle" })
    const styles = await page.evaluate(() => ({
      thAligns: [...document.querySelectorAll(`[aria-labelledby="tested"] tbody th`)].map(
        (th) => getComputedStyle(th).textAlign,
      ),
      tableBgs: [...document.querySelectorAll(`[aria-labelledby="tested"] table`)].map(
        (table) => getComputedStyle(table).backgroundColor,
      ),
    }))
    expect(styles.thAligns.length).toBeGreaterThan(0)
    for (const align of styles.thAligns) {
      expect(["start", "left"]).toContain(align)
    }
    expect(styles.tableBgs).toEqual(["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)"])
  } finally {
    await context.close()
  }
})
