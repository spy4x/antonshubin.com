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
          const imgCount = await page.locator("[data-case-strip] img").count()
          for (let i = 0; i < imgCount; i++) {
            await page.locator("[data-case-strip] img").nth(i)
              .scrollIntoViewIfNeeded()
          }
          await page.waitForFunction(() => {
            const imgs = [
              ...document.querySelectorAll<HTMLImageElement>(
                "[data-case-strip] img",
              ),
            ]
            return imgs.length > 0 &&
              imgs.every((img) => img.complete && img.naturalWidth > 0)
          })
          const slides = await page.evaluate(() =>
            [...document.querySelectorAll("[data-case-strip] li")].map(
              (li) => {
                const img = li.querySelector("img")!
                return {
                  alt: img.alt,
                  complete: img.complete,
                  loadedW: img.naturalWidth,
                  liWidth: li.getBoundingClientRect().width,
                  imgWidth: img.getBoundingClientRect().width,
                  imgHeight: img.getBoundingClientRect().height,
                  natW: Number(img.getAttribute("width")),
                  natH: Number(img.getAttribute("height")),
                }
              },
            )
          )
          const heroHeight = await page.evaluate(() =>
            document.querySelector("img[data-case-hero]")
              ?.getBoundingClientRect().height ?? 0
          )
          if (heroHeight <= 0) {
            found.push(`${slug} at ${width}px: hero image height is 0`)
          }
          if (slides.length === 0) found.push(`${slug}: no strip slides`)
          for (const s of slides) {
            if (!s.complete || s.loadedW <= 0) {
              found.push(
                `${slug} at ${width}px (${s.alt}): image failed to load`,
              )
            }
            if (s.imgWidth <= 0) {
              found.push(`${slug} at ${width}px (${s.alt}): image width is 0`)
            }
            if (s.imgHeight > heroHeight + 1) {
              found.push(
                `${slug} at ${width}px (${s.alt}): img height ${s.imgHeight}px > hero ${heroHeight}px + 1`,
              )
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

Deno.test("pending lazy strip slides keep their widths and Next button on truth-or-dare", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1024, height: 900 },
    })
    const problems = watchProblems(page, site.origin)
    const release: Array<() => Promise<void>> = []
    await page.route("**/img/projects/truth-or-dare/**", async (route) => {
      const url = route.request().url()
      // Let the hero image load normally; hold all strip images pending.
      if (url.includes("/01-")) {
        await route.continue()
        return
      }
      await new Promise<void>((resolve) => {
        release.push(async () => {
          await route.abort().catch(() => {})
          resolve()
        })
      })
    })
    try {
      await page.goto(`${site.origin}/work/truth-or-dare`, {
        waitUntil: "domcontentloaded",
      })
      await waitUntilHydrated(
        page,
        "[data-gallery-strip] figure button",
        problems,
      )
      await page.locator("[data-case-strip]").scrollIntoViewIfNeeded()
      const slides = await page.evaluate(() =>
        [...document.querySelectorAll("[data-case-strip] li")].map((li) => {
          const img = li.querySelector("img")!
          const natW = Number(img.getAttribute("width"))
          const natH = Number(img.getAttribute("height"))
          return {
            alt: img.alt,
            liWidth: li.getBoundingClientRect().width,
            landscape: natW > 0 && natH > 0 && natW > natH,
            portrait: natW > 0 && natH > 0 && natH > natW,
          }
        })
      )
      assert(slides.length > 0, "truth-or-dare has strip slides")
      for (const s of slides) {
        if (s.landscape) {
          assert(
            s.liWidth >= MIN_LANDSCAPE_PX,
            `pending landscape slide "${s.alt}" collapsed to ${s.liWidth}px`,
          )
        }
        if (s.portrait) {
          assert(
            s.liWidth >= 100,
            `pending portrait slide "${s.alt}" collapsed to ${s.liWidth}px`,
          )
        }
      }
      const nextBtn = page.getByRole("button", { name: "Next screenshot" })
      assert(
        await nextBtn.isVisible(),
        "Next button hidden while lazy strip images are pending",
      )
    } finally {
      await Promise.all(release.map((fn) => fn()))
      await page.unrouteAll({ behavior: "ignoreErrors" })
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
