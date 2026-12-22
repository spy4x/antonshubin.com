// Browser-driven guard for the screenshot lightbox on project pages: every
// opened image must fit inside the viewport (never upscaled past its natural
// size) with the close button, the arrows and the counter in view. A tall
// phone capture used to overflow because the `<img>`'s percentage max-height
// sat in a `<picture>` with no height of its own (#333).
import { assert } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  waitUntilHydrated,
  watchProblems,
} from "./browser.ts"

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
]
// Roley, SmartLite and Corecircle show a tour instead of the strip since
// #523: Connectful is the tall 460x996 phone capture (#333), Microwork the
// landscape one.
const PROJECTS = ["truth-or-dare", "connectful", "microwork"]
// The tours open the same lightbox through their "view full size" link; Roley
// and Sogroya are 780x1688 phone captures.
const TOURS = ["corecircle", "sogroya", "smartlite", "roley"]

/** What one kind of gallery opens its lightbox with and calls its arrows. */
interface Gallery {
  /** The control that opens the lightbox, once hydrated. */
  open: string
  /** One match per screenshot. */
  slides: string
  previous: string
  next: string
  /** The strip's controls sit in a row below the image; the tour's overlay it. */
  controlsBelow: boolean
}

const STRIP: Gallery = {
  controlsBelow: true,
  open: "[data-gallery-strip] figure button",
  slides: "[data-gallery-strip] figure button",
  previous: "Previous image",
  next: "Next image",
}
const TOUR: Gallery = {
  controlsBelow: false,
  open: "[data-screen-tour-full-size]",
  slides: "[role=tab]",
  previous: "Previous screenshot",
  next: "Next screenshot",
}

interface Rect {
  top: number
  bottom: number
  left: number
  right: number
}

interface Measure {
  img: Rect & { width: number; height: number }
  natural: { width: number; height: number }
  controls: Record<string, Rect | null>
  controlsRow: Rect | null
}

/** Reads the open lightbox's image rect, its natural size and its controls' rects. */
function measure(page: Page, gallery: Gallery): Promise<Measure> {
  return page.evaluate(async ({ previous, next }) => {
    const dialog = document.querySelector("dialog[open]")!
    const img = dialog.querySelector("img")!
    await img.decode()
    // The caption is a <p> too: the counter is the one reading "2 / 12".
    const counter = [...dialog.querySelectorAll("p")].find((p) =>
      /^\d+ \//.test(p.textContent ?? "")
    ) ?? null
    const rect = (el: Element | null) => {
      if (!el) {
        return null
      }
      const r = el.getBoundingClientRect()
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
    }
    const r = img.getBoundingClientRect()
    return {
      img: {
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        width: r.width,
        height: r.height,
      },
      natural: { width: img.naturalWidth, height: img.naturalHeight },
      controls: {
        close: rect(dialog.querySelector('[aria-label="Close"]')),
        previous: rect(dialog.querySelector(`[aria-label="${previous}"]`)),
        next: rect(dialog.querySelector(`[aria-label="${next}"]`)),
        counter: rect(counter),
      },
      // The row holding Previous, the counter and Next: the image must end above
      // its top, which the arrows reach and the counter text does not.
      controlsRow: rect(counter?.parentElement ?? null),
    }
  }, gallery)
}

Deno.test("the lightbox fits every screenshot in the viewport with its controls in view", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of VIEWPORTS) {
      const page = await newPage(browser, { viewport })
      const problems = watchProblems(page, site.origin)
      for (
        const [slug, gallery] of [
          ...PROJECTS.map((slug) => [slug, STRIP] as const),
          ...TOURS.map((slug) => [slug, TOUR] as const),
        ]
      ) {
        await page.goto(`${site.origin}/work/${slug}`, {
          waitUntil: "networkidle",
        })
        // A press before the gallery hydrates opens nothing.
        await waitUntilHydrated(page, gallery.open, problems)
        const slides = await page.locator(gallery.slides).count()
        assert(slides > 0, `${slug} has no gallery slides`)
        await page.locator(gallery.open).first().click()
        const where = (i: number) =>
          `${slug} image ${i + 1} at ${viewport.width}x${viewport.height}`
        for (let i = 0; i < slides; i++) {
          const m = await measure(page, gallery)
          const at = where(i)
          const inView = (r: Rect) =>
            r.top >= 0 && r.left >= 0 && r.bottom <= viewport.height &&
            r.right <= viewport.width
          assert(
            inView(m.img),
            `${at}: image rect ${
              JSON.stringify(m.img)
            } is outside the viewport`,
          )
          assert(
            m.img.width <= m.natural.width + 1 &&
              m.img.height <= m.natural.height + 1,
            `${at}: image ${m.img.width}x${m.img.height} is scaled past its natural ${m.natural.width}x${m.natural.height}`,
          )
          // The tour's overlay controls float over the image by design.
          if (gallery.controlsBelow) {
            assert(
              m.img.top >= m.controls.close!.bottom - 1 &&
                m.img.bottom <= m.controlsRow!.top + 1,
              `${at}: image overlaps the close button or the arrows and counter row`,
            )
          }
          for (const [name, rect] of Object.entries(m.controls)) {
            if (name !== "close" && name !== "counter" && slides === 1) {
              continue
            }
            assert(rect !== null, `${at}: ${name} is missing`)
            assert(
              inView(rect),
              `${at}: ${name} ${JSON.stringify(rect)} is outside the viewport`,
            )
          }
          if (i < slides - 1) {
            await page.locator(`dialog[open] [aria-label='${gallery.next}']`)
              .click()
            await page.waitForFunction(
              (n) =>
                [...document.querySelectorAll("dialog[open] p")].some((p) =>
                  p.textContent?.startsWith(`${n} /`)
                ),
              // A strip's counter numbers its slides among all the screenshots,
              // the hero's being the first (#863); a tour's counts its own.
              gallery === STRIP ? i + 3 : i + 2,
            )
          }
        }
      }
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
