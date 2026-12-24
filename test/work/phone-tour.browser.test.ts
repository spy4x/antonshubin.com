// #988: phone tours on case pages at 390px show each screenshot's whole
// picture inside the phone frame with its proportions kept. Needs a built site
// and Chromium; see docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import {
  launchChromium,
  newPage,
  SCREEN_TOUR_READY,
  waitUntilReady,
  watchProblems,
} from "../browser.ts"

const PHONE_TOUR_PAGES = [
  "/work/roley",
  "/work/sogroya",
  "/work/foodrazor",
]

interface MeasuredShot {
  step: string
  drawn: {
    top: number
    bottom: number
    left: number
    right: number
    width: number
    height: number
  }
  screen: {
    top: number
    bottom: number
    left: number
    right: number
    width: number
    height: number
  }
  naturalWidth: number
  naturalHeight: number
  objectFit: string
  objectPosition: string
}

Deno.test("phone tours show each screenshot's whole picture without cropping at 390px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const problems: string[] = []

    for (const path of PHONE_TOUR_PAGES) {
      const page = await newPage(browser, {
        viewport: { width: 390, height: 900 },
      })
      try {
        const pageProblems = watchProblems(page, site.origin)
        await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        await waitUntilReady(page, SCREEN_TOUR_READY, pageProblems, "attached")

        const tablist = page.getByRole("tablist").first()
        const tabs = tablist.getByRole("tab")
        const tabCount = await tabs.count()
        assert(tabCount > 0, `${path}: expected at least one tour tab`)

        for (let i = 0; i < tabCount; i++) {
          const tab = tabs.nth(i)
          const label = (await tab.innerText()).replace(/\s+/g, " ").trim()
          const tabId = await tab.getAttribute("id")
          assert(
            tabId?.endsWith("-tab"),
            `${path} tab "${label}" has no -tab id: ${tabId}`,
          )
          const stepId = tabId!.slice(0, -"-tab".length)
          await tab.click()
          assertEquals(
            await tab.getAttribute("aria-selected"),
            "true",
            `${path} tab "${label}" was not selected`,
          )

          await page.waitForFunction(
            (id) => {
              const img = document.querySelector<HTMLImageElement>(
                `img[data-screen-tour-image="${id}"]`,
              )
              if (!img) return false
              return img.complete && img.naturalWidth > 0
            },
            stepId,
          )

          const measured = await page.evaluate(
            async (id): Promise<MeasuredShot> => {
              const img = document.querySelector<HTMLImageElement>(
                `img[data-screen-tour-image="${id}"]`,
              )
              if (!img) {
                throw new Error(
                  `no img[data-screen-tour-image="${id}"]`,
                )
              }
              await img.decode()
              const frame = img.closest('[class*="overflow-hidden"]')
              if (!frame) {
                throw new Error("no overflow-hidden frame around tour image")
              }
              const box = img.getBoundingClientRect()
              const screen = frame.getBoundingClientRect()
              const style = getComputedStyle(img)
              const fit = style.objectFit
              const pos = style.objectPosition
              const [xToken = "50%", yToken = "50%"] = pos.split(/\s+/)
              const parseOffset = (token: string, space: number) =>
                token.endsWith("%")
                  ? (parseFloat(token) / 100) * space
                  : parseFloat(token)

              let drawn = {
                top: box.top,
                bottom: box.bottom,
                left: box.left,
                right: box.right,
                width: box.width,
                height: box.height,
              }
              if (fit !== "fill") {
                const scale = fit === "cover"
                  ? Math.max(
                    box.width / img.naturalWidth,
                    box.height / img.naturalHeight,
                  )
                  : fit === "contain"
                  ? Math.min(
                    box.width / img.naturalWidth,
                    box.height / img.naturalHeight,
                  )
                  : fit === "none"
                  ? 1
                  : Math.min(
                    1,
                    box.width / img.naturalWidth,
                    box.height / img.naturalHeight,
                  )
                const width = img.naturalWidth * scale
                const height = img.naturalHeight * scale
                const left = box.left + parseOffset(xToken, box.width - width)
                const top = box.top + parseOffset(yToken, box.height - height)
                drawn = {
                  top,
                  bottom: top + height,
                  left,
                  right: left + width,
                  width,
                  height,
                }
              }

              return {
                step: img.dataset.screenTourImage ?? "unknown",
                drawn,
                screen: {
                  top: screen.top,
                  bottom: screen.bottom,
                  left: screen.left,
                  right: screen.right,
                  width: screen.width,
                  height: screen.height,
                },
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                objectFit: fit,
                objectPosition: pos,
              }
            },
            stepId,
          )

          const { drawn, screen, naturalWidth, naturalHeight } = measured
          const round = (n: number) => Math.round(n * 10) / 10
          const details = `step=${measured.step} fit=${measured.objectFit} ` +
            `drawn=(top:${round(drawn.top)} bottom:${round(drawn.bottom)} ` +
            `left:${round(drawn.left)} right:${round(drawn.right)} ` +
            `${round(drawn.width)}x${round(drawn.height)}) ` +
            `screen=(top:${round(screen.top)} bottom:${round(screen.bottom)} ` +
            `left:${round(screen.left)} right:${round(screen.right)} ` +
            `${round(screen.width)}x${round(screen.height)})`

          if (drawn.top < screen.top - 0.5) {
            problems.push(`${path} "${label}": top cropped (${details})`)
          }
          if (drawn.bottom > screen.bottom + 0.5) {
            problems.push(`${path} "${label}": bottom cropped (${details})`)
          }
          if (drawn.left < screen.left - 0.5) {
            problems.push(`${path} "${label}": left cropped (${details})`)
          }
          if (drawn.right > screen.right + 0.5) {
            problems.push(`${path} "${label}": right cropped (${details})`)
          }
          const drawnRatio = drawn.width / drawn.height
          const naturalRatio = naturalWidth / naturalHeight
          if (Math.abs(drawnRatio / naturalRatio - 1) > 0.01) {
            problems.push(
              `${path} "${label}": aspect distorted (${round(drawnRatio)} vs ${
                round(naturalRatio)
              }; ${details})`,
            )
          }
        }
      } finally {
        await page.close()
      }
    }

    assertEquals(problems, [])
  } finally {
    await browser?.close()
    await site.stop()
  }
})
