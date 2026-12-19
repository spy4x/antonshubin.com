// The screenshot strip of a case page (#863) in a browser, from 1024px: no
// slide is wider than the hero's picture, except that a strip starting with a
// landscape picture may be as wide as a landscape hero (33rem) under a
// portrait hero, and a landscape picture is wide enough to read. Needs a built
// site and Chromium; see docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import { launchChromium } from "../browser.ts"

/** The widest a slide may be under a landscape hero: `HERO_WIDTH_REM.landscape`. */
const LANDSCAPE_PX = 33 * 16
/** A landscape picture's smallest readable width: 60% of the landscape hero's. */
const READABLE_PX = Math.round(LANDSCAPE_PX * 0.6)

Deno.test("a strip slide is never wider than the hero, and a landscape screenshot is readable, at 1024, 1280 and 1440px", async () => {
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
          const slug of ["truth-or-dare", "gopingu", "connectful", "microwork"]
        ) {
          await page.goto(`${site.origin}/work/${slug}`, { waitUntil: "load" })
          const slides = await page.evaluate(async () => {
            const px = (el: Element) => el.getBoundingClientRect().width
            const hero = px(document.querySelector("[data-case-hero]")!) + 2
            const imgs = [
              ...document.querySelectorAll<HTMLImageElement>(
                "[data-case-strip] li img",
              ),
            ]
            // The strip's images are lazy: load them to know their shape.
            await Promise.all(imgs.map((img) => {
              img.loading = "eager"
              return img.decode()
            }))
            // The library sizes slides by the first image's width and height
            // attributes, and calls a picture without them landscape.
            const first = imgs[0]
            const portraitStrip = Number(first.getAttribute("height")) >
              Number(first.getAttribute("width"))
            return imgs.map((img) => ({
              hero,
              slide: px(img.closest("li")!),
              image: px(img),
              landscapeStrip: !portraitStrip,
              landscape: img.naturalWidth > img.naturalHeight,
            }))
          })
          assert(slides.length > 0, `${slug} has no strip slides`)
          if (["truth-or-dare", "gopingu"].includes(slug)) {
            assert(
              slides.some((s) => s.landscape),
              `${slug} has no landscape slide to measure`,
            )
          }
          for (const s of slides) {
            const limit = s.landscapeStrip
              ? Math.max(s.hero, LANDSCAPE_PX)
              : s.hero
            const where = `${slug} at ${width}px`
            if (s.slide > limit + 1) {
              found.push(`${where}: slide ${s.slide} wider than ${limit}`)
            }
            if (
              s.landscape && ["truth-or-dare", "gopingu"].includes(slug) &&
              s.image < READABLE_PX
            ) {
              found.push(
                `${where}: landscape picture ${s.image} narrower than ${READABLE_PX}`,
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
