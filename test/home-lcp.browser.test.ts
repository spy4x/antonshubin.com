// Browser guard for #368: the home sections under the hero use
// `content-visibility: auto`, whose paint containment clips anything painted
// outside the section's box (the promise timeline's dots sit 7px left of
// their line and showed as half-circles). After each section is scrolled into
// view, no element inside it may extend past the section's box. Also guards
// #615: at 390px no section's content is taller than its placeholder height.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "./harness.ts"
import { launchChromium, newPage, rendered, WAIT_MS } from "./browser.ts"

for (const width of [390, 1440]) {
  Deno.test(`no element of a home section that skips layout is clipped by its box at ${width}px`, async () => {
    const site = await startSite()
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      const page = await newPage(browser, { viewport: { width, height: 900 } })
      await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })
      const ids = await page.evaluate(() =>
        [...document.querySelectorAll("[data-home-section]")]
          .filter((s) => getComputedStyle(s).contentVisibility === "auto")
          .map((s) => s.getAttribute("data-home-section")!)
      )
      assert(
        ids.length >= 4,
        `expected the sections under the hero, got ${ids}`,
      )
      const clipped: string[] = []
      for (const id of ids) {
        const sel = `[data-home-section="${id}"]`
        await page.locator(sel).scrollIntoViewIfNeeded()
        await page.locator(sel).evaluate((s) =>
          s.scrollIntoView({ block: "start" })
        )
        // Skipped content reports itself invisible until the section is drawn.
        await page.waitForFunction(
          (selector) =>
            document.querySelector(`${selector} *`)!.checkVisibility({
              contentVisibilityAuto: true,
            }),
          sel,
          { timeout: WAIT_MS },
        )
        await rendered(page)
        clipped.push(
          ...await page.evaluate((selector) => {
            const section = document.querySelector(selector)!
            const box = section.getBoundingClientRect()
            const out: string[] = []
            for (const el of section.querySelectorAll("*")) {
              if (el.closest("svg") && el.tagName !== "svg") continue
              const style = getComputedStyle(el)
              if (
                style.position === "fixed" || style.display === "none"
              ) continue
              const r = el.getBoundingClientRect()
              if (r.width === 0 || r.height === 0) continue
              if (r.width <= 1 && r.height <= 1) continue // sr-only
              if (r.left < box.left - 0.5 || r.right > box.right + 0.5) {
                out.push(
                  `${selector} <${el.tagName.toLowerCase()} class="${
                    String(el.getAttribute("class")).slice(0, 40)
                  }"> left ${Math.round(r.left - box.left)} right ${
                    Math.round(r.right - box.right)
                  }`,
                )
              }
            }
            return out
          }, sel),
        )
      }
      assertEquals(clipped, [])
      // The closing band keeps its own box: it lines up with the hero's
      // column and keeps its side padding (24px, 32px from 640px).
      const band = await page.evaluate(() => {
        const hero = document.querySelector('[data-home-section="hero"]')!
          .getBoundingClientRect()
        const cta = document.querySelector('[data-home-section="cta"]')!
        const r = cta.getBoundingClientRect()
        return {
          left: Math.round(r.left - hero.left),
          right: Math.round(r.right - hero.right),
          padding: getComputedStyle(cta).paddingLeft,
        }
      })
      assertEquals(band, {
        left: 0,
        right: 0,
        padding: width < 640 ? "24px" : "32px",
      })
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("no home section's placeholder height is shorter than its content at 390px", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" }, // RFC 2606 host, so Book renders
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })
    await page.evaluate(() => document.fonts.ready)
    const sections = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-home-section]")]
        .filter((s) => getComputedStyle(s).contentVisibility === "auto")
        .map((s) => {
          const placeholder = getComputedStyle(s).containIntrinsicHeight
          s.style.contentVisibility = "visible"
          const style = getComputedStyle(s)
          const content = s.getBoundingClientRect().height -
            parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) -
            parseFloat(style.borderTopWidth) -
            parseFloat(style.borderBottomWidth)
          return {
            id: s.getAttribute("data-home-section")!,
            placeholder,
            content,
          }
        })
    )
    assert(
      sections.length >= 6,
      `expected the six sections under the hero, got ${
        sections.map((s) => s.id)
      }`,
    )
    const offenders: string[] = []
    for (const { id, placeholder, content } of sections) {
      const px = /^auto (\d+(?:\.\d+)?)px$/.exec(placeholder)?.[1]
      if (px === undefined) {
        offenders.push(
          `${id}: placeholder "${placeholder}" is not "auto <n>px"`,
        )
      } else if (content > Number(px)) {
        offenders.push(
          `${id}: content ${content}px exceeds placeholder ${px}px`,
        )
      }
    }
    assertEquals(offenders, [])
  } finally {
    await browser?.close()
    await site.stop()
  }
})
