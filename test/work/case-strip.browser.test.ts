// The screenshot strip of a case page (#863, #991) in a browser: from 1024px
// landscape slides are readable (at least 60% of 33rem, never wider than
// 33rem), portrait/phone slides stay tight around their picture, and Next /
// Previous land on each slide in turn. Needs a built site and Chromium; see
// docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import {
  launchChromium,
  newPage,
  waitUntilHydrated,
  watchProblems,
} from "../browser.ts"

const MAX_SLIDE_PX = 33 * 16 // 33rem = 528px
const MIN_LANDSCAPE_PX = MAX_SLIDE_PX * 0.6 // 316.8px

Deno.test("mixed strip slides are readable for landscape and tight for portrait at 1024, 1280 and 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const found: string[] = []
    for (const width of [1024, 1280, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        serviceWorkers: "block",
      })
      try {
        const page = await context.newPage()
        for (
          const slug of [
            "truth-or-dare",
            "calltrack",
            "gopingu",
            "connectful",
            "microwork",
          ]
        ) {
          await page.goto(`${site.origin}/work/${slug}`, {
            waitUntil: "networkidle",
          })
          await page.locator("[data-case-strip]").scrollIntoViewIfNeeded()
          const slides = await page.evaluate(() =>
            [...document.querySelectorAll("[data-case-strip] li")].map(
              (li) => {
                const img = li.querySelector("img")!
                return {
                  alt: img.alt,
                  liWidth: li.getBoundingClientRect().width,
                  imgWidth: img.getBoundingClientRect().width,
                  natW: Number(img.getAttribute("width")),
                  natH: Number(img.getAttribute("height")),
                }
              },
            )
          )
          if (slides.length === 0) found.push(`${slug}: no strip slides`)
          for (const s of slides) {
            if (s.imgWidth <= 0) {
              found.push(`${slug} at ${width}px (${s.alt}): image width is 0`)
            }
            if (s.liWidth > MAX_SLIDE_PX + 1) {
              found.push(
                `${slug} at ${width}px (${s.alt}): slide ${s.liWidth}px > ${MAX_SLIDE_PX}px`,
              )
            }
            const landscape = s.natW > 0 && s.natH > 0 && s.natW > s.natH
            const portrait = s.natW > 0 && s.natH > 0 && s.natH > s.natW
            if (
              landscape &&
              (slug === "truth-or-dare" || slug === "calltrack") &&
              s.liWidth < MIN_LANDSCAPE_PX
            ) {
              found.push(
                `${slug} at ${width}px (${s.alt}): landscape slide ${s.liWidth}px < ${MIN_LANDSCAPE_PX}px`,
              )
            }
            if (portrait && s.liWidth > s.imgWidth + 4) {
              found.push(
                `${slug} at ${width}px (${s.alt}): portrait slide ${s.liWidth}px > img ${s.imgWidth}px + 4`,
              )
            }
          }
        }
      } finally {
        await context.close()
      }
    }
    assertEquals(found, [])
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Next and Previous step through every slide in turn on mixed strips", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const slug of ["truth-or-dare", "gopingu", "calltrack"]) {
      const page = await newPage(browser, {
        viewport: { width: 1024, height: 900 },
      })
      const problems = watchProblems(page, site.origin)
      try {
        await page.goto(`${site.origin}/work/${slug}`, {
          waitUntil: "networkidle",
        })
        const nextBtn = page.getByRole("button", { name: "Next screenshot" })
        const prevBtn = page.getByRole("button", {
          name: "Previous screenshot",
        })
        const counter = page.locator("[data-gallery-counter]")
        const slideCount = await page.locator("[data-case-strip] li").count()
        await waitUntilHydrated(
          page,
          "[data-gallery-strip] figure button",
          problems,
        )
        const total = slideCount + 1
        assertEquals(await counter.textContent(), `2 / ${total}`, slug)
        assert(await nextBtn.isVisible(), `${slug}: Next button not visible`)

        for (let expected = 3; expected <= total; expected++) {
          await nextBtn.click()
          assertEquals(
            await counter.textContent(),
            `${expected} / ${total}`,
            `${slug}: after Next`,
          )
        }
        assertEquals(
          await nextBtn.getAttribute("aria-disabled"),
          "true",
          `${slug}: Next disabled at end`,
        )

        for (let expected = total - 1; expected >= 2; expected--) {
          await prevBtn.click()
          assertEquals(
            await counter.textContent(),
            `${expected} / ${total}`,
            `${slug}: after Previous`,
          )
        }
        assertEquals(
          await prevBtn.getAttribute("aria-disabled"),
          "true",
          `${slug}: Previous disabled at start`,
        )
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("opening a strip slide's lightbox shows that screenshot's caption", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    const problems = watchProblems(page, site.origin)
    await page.goto(`${site.origin}/work/microwork`, {
      waitUntil: "networkidle",
    })
    const open = "[data-gallery-strip] figure button"
    await waitUntilHydrated(page, open, problems)
    const alt = await page.locator(`${open} img`).first().getAttribute("alt")
    assertEquals(typeof alt, "string")
    await page.locator(open).first().click()
    const caption = page.locator("dialog[open] p", { hasText: alt! })
    assertEquals(
      await caption.count(),
      1,
      `no caption "${alt}" in the lightbox`,
    )
    assertEquals(await caption.isVisible(), true)
  } finally {
    await browser?.close()
    await site.stop()
  }
})
