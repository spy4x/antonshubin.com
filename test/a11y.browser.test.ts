// Browser-driven guards for issue #165: the phone More sheet's Escape handling
// (#185 made it the More dialog and added the rail's tab order and the phone
// tab bar; #433 moved all three to the library `Rail` in components/Nav.tsx) and the two photo lightboxes' names and focus return
// (islands/ImageGallery.tsx on a project page, islands/BlogImageEnhancer.tsx
// on a blog post). None of this is visible in the server-rendered HTML the
// other rendered-page tests read — the lightbox only gets its aria-label
// once client JS opens it, and the mobile menu's Escape handling is a
// keydown listener that never runs without a real browser — so it needs
// hydrated JS and real keyboard/focus events, same as
// test/lead-form.browser.test.ts.
//
// Runs under `deno task test:browser`, with the same -A permission set as
// that file — see docs/testing.md "Rendered-page tests" for why browser-driven
// tests are excluded from the plain `deno task test` glob instead of
// widening that task's permissions. Chromium launch/version handling is
// shared with that file via test/browser.ts.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import axeCore from "axe-core"
import type { Browser, Locator, Page } from "playwright"
import { startSite } from "./harness.ts"
import {
  COPY_BUTTONS_READY,
  launchChromium,
  newPage,
  recordUmami,
  settleTransitions,
  trackedCalls,
  WAIT_MS,
  waitUntilHydrated,
  waitUntilReady,
  watchProblems,
} from "./browser.ts"
import { tools } from "../lib/tools.ts"
import { projects } from "../lib/data.ts"

const MOBILE_VIEWPORT = { width: 390, height: 844 }
const DESKTOP_VIEWPORT = { width: 1440, height: 900 }

/** Every client project page: each is on the case frame (#523). */
const CASE_PAGES = projects.freelance.map((p) => p.slug!)

const WCAG_TAGS = ["wcag2a", "wcag2aa"]

/**
 * Rule ids and offending markup of every axe-core violation on the loaded
 * page, for the WCAG 2 A/AA rules unless `tags` names others.
 */
async function axeViolations(
  page: Page,
  tags: string[] = WCAG_TAGS,
): Promise<string[]> {
  // Injected through page.evaluate, not a <script> tag, so the site's CSP
  // does not block it (see test/contrast.browser.test.ts).
  await page.evaluate(axeCore.source)
  await settleTransitions(page)
  const results = await page.evaluate(async (values) => {
    // deno-lint-ignore no-explicit-any
    const axe = (globalThis as any).axe
    return await axe.run(document, { runOnly: { type: "tag", values } })
  }, tags) as { violations: { id: string; nodes: { html: string }[] }[] }
  return results.violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)
  )
}

/** True if `locator`'s element is the page's current `document.activeElement`. */
function isFocused(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => el === document.activeElement)
}

Deno.test("project gallery lightbox is named, its buttons are named, and focus returns", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser)
    try {
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/work/calltrack`, {
        waitUntil: "networkidle",
      })

      // The strip's first slide is the second screenshot: the hero is the first.
      const firstThumbSelector = 'button:has(img[alt="Call history"])'
      // A press before the gallery hydrates opens nothing.
      await waitUntilHydrated(page, firstThumbSelector, problems)
      const firstThumb = page.locator(firstThumbSelector)
      const secondThumb = page.locator(
        'button:has(img[alt="Rules"])',
      )

      // Open, check the dialog's accessible name, and that Close, Previous
      // and Next each have a real accessible name (not just the aria-hidden
      // icon inside them).
      await firstThumb.click()
      const dialog = page.getByRole("dialog", {
        name: "Call history",
      })
      await dialog.waitFor({ state: "visible" })

      const closeButton = dialog.getByRole("button", { name: "Close" })
      const nextButton = dialog.getByRole("button", { name: "Next image" })
      const prevButton = dialog.getByRole("button", {
        name: "Previous image",
      })
      await closeButton.waitFor({ state: "visible" })
      await nextButton.waitFor({ state: "visible" })
      await prevButton.waitFor({ state: "visible" })

      // Next moves to the next image and renames the dialog.
      await nextButton.click()
      await page.getByRole("dialog", { name: "Rules" })
        .waitFor({ state: "visible" })

      // Escape closes the dialog and returns focus to the thumbnail that
      // opened it (the first one — Next only changed which image shows,
      // not which button opened the lightbox).
      await page.keyboard.press("Escape")
      await dialog.waitFor({ state: "hidden" })
      assert(
        await isFocused(firstThumb),
        "focus must return to the thumbnail that opened the lightbox after Escape",
      )

      // Close button does the same, from a different trigger.
      await secondThumb.click()
      const dialog2 = page.getByRole("dialog", {
        name: "Rules",
      })
      await dialog2.waitFor({ state: "visible" })
      await dialog2.getByRole("button", { name: "Close" }).click()
      await dialog2.waitFor({ state: "hidden" })
      assert(
        await isFocused(secondThumb),
        "focus must return to the thumbnail that opened the lightbox after Close",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the project gallery counts its slides among all the screenshots and its named Next and Previous buttons move the strip", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: DESKTOP_VIEWPORT })
    try {
      await page.goto(`${site.origin}/work/microwork`, {
        waitUntil: "networkidle",
      })
      const counter = page.locator("[data-gallery-counter]")
      assertEquals((await counter.innerText()).trim(), "2 / 7")
      const next = page.getByRole("button", { name: "Next screenshot" })
      const prev = page.getByRole("button", { name: "Previous screenshot" })
      await next.waitFor({ state: "visible" })
      await prev.waitFor({ state: "visible" })

      await next.click()
      await page.waitForFunction(() =>
        document.querySelector("[data-gallery-counter]")?.textContent
          ?.trim() === "3 / 7"
      )

      await prev.click()
      await page.waitForFunction(() =>
        document.querySelector("[data-gallery-counter]")?.textContent
          ?.trim() === "2 / 7"
      )

      // Several slides are in view, so the early presses only move the
      // counter; the strip scrolls once Next reaches the slides beyond them.
      await walk(page, next, 6)
      const scrolled = await page.locator("[data-gallery-strip]").evaluate(
        (el) => el.scrollLeft,
      )
      assert(scrolled > 0, "Next did not scroll the strip")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The gallery counter's text, e.g. "3 / 9". */
async function counterText(page: Page): Promise<string> {
  return (await page.locator("[data-gallery-counter]").innerText()).trim()
}

/**
 * Clicks `button` until it is disabled (at most `limit` clicks), and returns
 * every counter value seen, starting with the one before the first click.
 * Fails when a click does not move the counter. Since 19.0.0 a press moves
 * the counter by one slide and scrolls only when that slide's scroll target
 * differs, so several slides in view at once share a scroll position.
 */
async function walk(page: Page, button: Locator, limit: number) {
  const seen = [await counterText(page)]
  for (let i = 0; i < limit && await button.isEnabled(); i++) {
    await button.click()
    try {
      await page.waitForFunction(
        (before) =>
          document.querySelector("[data-gallery-counter]")?.textContent
            ?.trim() !== before,
        seen[seen.length - 1],
        { timeout: WAIT_MS },
      )
    } catch {
      throw new Error(`click ${i + 1} did not move the counter`)
    }
    seen.push(await counterText(page))
  }
  return seen
}

Deno.test("a portrait gallery's Next walks to the last screenshot and Previous walks back", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: DESKTOP_VIEWPORT })
    try {
      // Calltrack: seven screenshots taller than wide, several in view at once
      // at 1440px. (Roley's page is a tour since #523.)
      await page.goto(`${site.origin}/work/calltrack`, {
        waitUntil: "networkidle",
      })
      const next = page.getByRole("button", { name: "Next screenshot" })
      const prev = page.getByRole("button", { name: "Previous screenshot" })
      await next.waitFor({ state: "visible" })
      assert(await prev.isDisabled(), "Previous is enabled at the start")

      const forward = await walk(page, next, 6)
      // The counter numbers the strip's six slides among all seven (#863).
      assertEquals(forward[0], "2 / 7")
      assertEquals(forward[forward.length - 1], "7 / 7", forward.join(", "))
      assert(await next.isDisabled(), "Next is still enabled at the end")

      const back = await walk(page, prev, 6)
      assertEquals(back[back.length - 1], "2 / 7", back.join(", "))
      assert(await prev.isDisabled(), "Previous is still enabled at the start")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a gallery that fits without scrolling offers no Next or Previous", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: DESKTOP_VIEWPORT })
    try {
      // Connectful: three phone screenshots, all in view at 1440px.
      await page.goto(`${site.origin}/work/connectful`, {
        waitUntil: "networkidle",
      })
      const overflow = await page.locator("[data-gallery-strip]").evaluate(
        (el) => el.scrollWidth - el.clientWidth,
      )
      assert(overflow <= 1, `the strip still scrolls by ${overflow}px`)
      for (const name of ["Next screenshot", "Previous screenshot"]) {
        assertEquals(
          await page.getByRole("button", { name }).count(),
          0,
          `${name} is offered with nothing to scroll`,
        )
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("every client project page has no horizontal scroll and no axe violations at 390 and 1440px", async () => {
  // The Book buttons render only with a booking URL; RFC 2606 host.
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        for (const slug of CASE_PAGES) {
          const where = `/work/${slug} at ${viewport.width}px`
          await page.goto(`${site.origin}/work/${slug}`, {
            waitUntil: "networkidle",
          })
          const scrollWidth = await page.evaluate(() =>
            document.documentElement.scrollWidth
          )
          assert(
            scrollWidth <= viewport.width,
            `${where} scrolls sideways: ${scrollWidth}px wide`,
          )
          assertEquals(await axeViolations(page), [], where)
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** No sideways scroll and no axe violation on `path` at 390 and 1440px, with a booking URL set. */
async function assertPageSound(path: string) {
  // The closing band's Book renders only with a booking URL; RFC 2606 host.
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        const where = `${path} at ${viewport.width}px`
        await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        const scrollWidth = await page.evaluate(() =>
          document.documentElement.scrollWidth
        )
        assert(
          scrollWidth <= viewport.width,
          `${where} scrolls sideways: ${scrollWidth}px wide`,
        )
        assertEquals(await axeViolations(page), [], where)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
}

for (
  const path of [
    "/",
    "/work",
    "/infrastructure",
    "/how-i-work",
    "/why-not-just-ai",
    "/catalog",
    "/catalog/codebase-health-audit",
    "/catalog/zero-to-production-saas-mvp",
    "/catalog/cto-advisory-retainer",
    "/saas-architecture-guide",
  ]
) {
  Deno.test(`${path} has no horizontal scroll and no axe violations at 390 and 1440px`, async () => {
    await assertPageSound(path)
  })
}

/**
 * Waits until the answer at `#faq-<id>` is unfolded with both it and its
 * question inside the viewport, and asserts every other question is folded.
 */
async function assertAnswerShown(page: Page, id: string, where: string) {
  const shown = await page.waitForFunction(
    (id) => {
      const answer = document.getElementById(`faq-${id}`)
      const fold = answer?.closest("details")
      if (!fold?.open) return false
      return [fold.querySelector("summary")!, answer!].every((el) => {
        const box = el.getBoundingClientRect()
        return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight
      })
    },
    id,
    { timeout: 5_000 },
  ).then(() => true, () => false)
  assert(shown, `${where}: ${id}'s question and answer are not both in view`)
  assertEquals(await page.locator("details[open]").count(), 1, where)
}

for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
  Deno.test(`a link to an answer on /how-i-work unfolds it with its question in view at ${viewport.width}px`, async () => {
    const site = await startSite()
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      // "pricing" is the longest question, which wraps to the most lines.
      for (const id of ["ai-and-your-code", "pricing"]) {
        const page = await newPage(browser, { viewport })
        await page.goto(`${site.origin}/how-i-work#faq-${id}`, {
          waitUntil: "networkidle",
        })
        await assertAnswerShown(page, id, `opening #faq-${id}`)
        if (viewport === MOBILE_VIEWPORT && id === "pricing") {
          const link = await page.locator(`#faq-${id} a`).boundingBox()
          assert(link, "the pricing answer's link is not shown")
          assert(link.height >= 44, `link is ${link.height}px high`)
        }
        await page.close()
      }
      const page = await newPage(browser, { viewport })
      await page.goto(`${site.origin}/how-i-work`, { waitUntil: "networkidle" })
      await page.click('a[href="#faq-ai-and-your-code"]')
      await assertAnswerShown(page, "ai-and-your-code", "the in-page link")
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("a question on /how-i-work opens and closes with Enter", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, { viewport: DESKTOP_VIEWPORT })
    await page.goto(`${site.origin}/how-i-work`, { waitUntil: "networkidle" })
    const fold = page.locator("[data-faq-section] details").first()
    assertEquals(await fold.count(), 1, "no folded question")
    const isOpen = () => fold.evaluate((el) => (el as HTMLDetailsElement).open)
    await fold.locator("summary").focus({ timeout: 5_000 })
    await page.keyboard.press("Enter")
    assertEquals(await isOpen(), true, "Enter did not open the question")
    await page.keyboard.press("Enter")
    assertEquals(await isOpen(), false, "Enter did not close the question")
  } finally {
    await browser?.close()
    await site.stop()
  }
})

for (
  const path of [
    "/how-i-work",
    "/why-not-just-ai",
    "/catalog/zero-to-production-saas-mvp",
  ]
) {
  Deno.test(`${path} with every answer unfolded has no horizontal scroll and no axe violations at 390 and 1440px`, async () => {
    const site = await startSite()
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
        const page = await newPage(browser, { viewport })
        const where = `${path} at ${viewport.width}px`
        await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        const unfolded = await page.evaluate(() => {
          const folds = document.querySelectorAll("details")
          folds.forEach((fold) => fold.open = true)
          return folds.length
        })
        assert(unfolded > 0, `${where}: nothing to unfold`)
        const scrollWidth = await page.evaluate(() =>
          document.documentElement.scrollWidth
        )
        assert(
          scrollWidth <= viewport.width,
          `${where} scrolls sideways: ${scrollWidth}px wide`,
        )
        assertEquals(await axeViolations(page), [], where)
        await page.close()
      }
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("/about has no horizontal scroll and no axe violations at 390 and 1440px", async () => {
  // Book renders only with a booking URL; RFC 2606 host.
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        const where = `/about at ${viewport.width}px`
        await page.goto(`${site.origin}/about`, { waitUntil: "networkidle" })
        const scrollWidth = await page.evaluate(() =>
          document.documentElement.scrollWidth
        )
        assert(
          scrollWidth <= viewport.width,
          `${where} scrolls sideways: ${scrollWidth}px wide`,
        )
        assertEquals(await axeViolations(page), [], where)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("sample posts pass axe's best-practice rules at 390 and 1440px", async () => {
  // #586: the WCAG tags miss rules such as empty-table-header, caught by
  // hand on #577. Code, a contents list, images, wide tables, a calculator.
  const slugs = [
    "building-mcp-servers-with-deno",
    "zond-sso-probe-bridge",
    "ship-it-today",
    "opus-5-5-vs-sonnet-5-agent-costs",
    "neon-hydrogen-carbon-fable-agent-costs",
    "preact-component-library-without-shadcn",
    "how-much-does-a-saas-mvp-cost",
    "claude-code-vs-antigravity-vs-codex",
    "claude-codex-antigravity-200-plans",
  ]
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        const problems = watchProblems(page, site.origin)
        for (const slug of slugs) {
          await page.goto(`${site.origin}/blog/${slug}`, {
            waitUntil: "networkidle",
          })
          await waitUntilReady(page, COPY_BUTTONS_READY, problems)
          assertEquals(
            await axeViolations(page, [...WCAG_TAGS, "best-practice"]),
            [],
            `/blog/${slug} at ${viewport.width}px`,
          )
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/**
 * axe's target-size rule only sees what is on screen at each scroll step, so
 * a footer link can slip past it. Measure every footer link directly.
 */
Deno.test("every footer link is at least 24px wide and tall", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })
      await page.locator("footer.site-footer").scrollIntoViewIfNeeded()
      const small = await page.locator("footer.site-footer a").evaluateAll(
        (links) =>
          links
            .map((a) => ({
              text: a.textContent,
              box: a.getBoundingClientRect(),
            }))
            .filter(({ box }) => box.width < 24 || box.height < 24)
            .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
      )
      assertEquals(small, [], `footer links under 24px`)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/**
 * The site footer goes in the Rail's `footer` slot, after `<main>`. A
 * `<footer>` inside `<main>` loses its `contentinfo` role, so screen-reader
 * users could no longer jump to it.
 */
Deno.test("the site footer is the page's one contentinfo landmark, outside main", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      for (const path of ["/", "/about", "/blog"]) {
        await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        const landmarks = page.getByRole("contentinfo")
        assertEquals(
          await landmarks.count(),
          1,
          `${path}: one contentinfo landmark`,
        )
        assert(
          await landmarks.evaluate((el) =>
            el.matches("footer.site-footer") && !el.closest("main")
          ),
          `${path}: the contentinfo landmark must be the site footer, outside main`,
        )
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the phone More sheet links About and marks it current on /about, and More is filled on Home, About and Infrastructure", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    try {
      const more = page.getByRole("button", { name: "More", exact: true })
      // The three pages only the sheet lists: More carries the current fill.
      for (const path of ["/", "/infrastructure", "/about"]) {
        await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        assertEquals(
          await more.evaluate((el) => getComputedStyle(el).backgroundColor),
          await tokenColour(page, "bg-lamp", "backgroundColor"),
          `${path}: More must be filled on a page listed under it`,
        )
      }
      await more.click()
      const menu = page.getByRole("dialog", { name: "More" })
      await menu.waitFor({ state: "visible" })
      assertEquals(
        await menu.getByRole("link", { name: "About", exact: true })
          .getAttribute("aria-current"),
        "page",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the tools hub and every tool page have no horizontal scroll and no axe violations at 390 and 1440px", async () => {
  // The closing band's Book renders only with a booking URL; RFC 2606 host.
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const paths = ["/tools", ...tools.map((t) => `/tools/${t.slug}`)]
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        const problems = watchProblems(page, site.origin)
        for (const path of paths) {
          const where = `${path} at ${viewport.width}px`
          await page.goto(`${site.origin}${path}`, {
            waitUntil: "networkidle",
          })
          // axe skips the copy buttons while they are disabled.
          await waitUntilReady(page, COPY_BUTTONS_READY, problems)
          const scrollWidth = await page.evaluate(() =>
            document.documentElement.scrollWidth
          )
          assert(
            scrollWidth <= viewport.width,
            `${where} scrolls sideways: ${scrollWidth}px wide`,
          )
          assertEquals(await axeViolations(page), [], where)
          if (viewport === MOBILE_VIEWPORT) {
            // axe's WCAG 2.2 tap-target rule (24px, or enough space around), which the
            // WCAG 2 A/AA run above leaves out (#452). axe checks only what is on
            // screen, so the page is walked half a screen at a time. The sticky tab bar
            // is hidden meanwhile: a target passing under it is not too small, and
            // test/safe-area.browser.test.ts checks the bar's own targets.
            const tooSmall = await page.evaluate(async () => {
              // deno-lint-ignore no-explicit-any
              const axe = (globalThis as any).axe
              const bar = document.querySelector<HTMLElement>(
                '[data-e2e="rail-shell-tabbar"]',
              )
              if (!bar) return ["no tab bar to hide"]
              bar.style.visibility = "hidden"
              const found = new Set<string>()
              const end = document.documentElement.scrollHeight
              for (let y = 0; y < end; y += innerHeight / 2) {
                scrollTo(0, y)
                const results = await axe.run(document, {
                  runOnly: ["target-size"],
                })
                for (const v of results.violations) {
                  for (const n of v.nodes) found.add(n.html.slice(0, 160))
                }
              }
              bar.style.visibility = ""
              scrollTo(0, 0)
              return [...found]
            }) as string[]
            assertEquals(tooSmall, [], `${where}: target-size`)
            // The house bar for a phone tap target is 44px (`min-h-11`), stricter than axe's 24px:
            // every copy button on a tool page is a developer's main action there.
            const copyHeights = await page.$$eval(
              `button[data-umami-event="tool-install-copy"]`,
              (els) =>
                els.filter((el) => el.checkVisibility()).map((el) =>
                  el.getBoundingClientRect().height
                ),
            )
            if (path === "/tools/seed") {
              assert(
                copyHeights.length > 0,
                `${where}: no quick-start copy button found`,
              )
            }
            for (const height of copyHeights) {
              assert(
                height >= 44,
                `${where}: a copy button is ${height}px tall`,
              )
            }
          }
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("/pay has no horizontal scroll and no axe violations at 390 and 1440px, and its 7 copy buttons are 44px tall on a phone", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      const problems = watchProblems(page, site.origin)
      const where = `/pay at ${viewport.width}px`
      await page.goto(`${site.origin}/pay`, { waitUntil: "networkidle" })
      await waitUntilReady(page, COPY_BUTTONS_READY, problems)
      const scrollWidth = await page.evaluate(() =>
        document.documentElement.scrollWidth
      )
      assert(
        scrollWidth <= viewport.width,
        `${where} scrolls sideways: ${scrollWidth}px wide`,
      )
      assertEquals(await axeViolations(page), [], where)
      if (viewport === MOBILE_VIEWPORT) {
        const heights = await page.getByRole("button", { name: /^Copy / })
          .evaluateAll((els) =>
            els.map((el) => el.getBoundingClientRect().height)
          )
        assertEquals(heights.length, 7, `${where}: copy buttons`)
        assertEquals(
          heights.filter((h) => h < 44),
          [],
          `${where}: copy buttons under 44px tall`,
        )
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

for (
  const [label, scheduleUrl] of [
    ["with the calendar", "https://meet.example.com/book"],
    ["without a scheduler", ""],
  ]
) {
  Deno.test(`/book ${label} has no horizontal scroll and no axe violations at 390 and 1440px`, async () => {
    const site = await startSite({ env: { SCHEDULE_URL: scheduleUrl } })
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
        const page: Page = await newPage(browser, { viewport })
        try {
          const where = `/book ${label} at ${viewport.width}px`
          await page.goto(`${site.origin}/book`, {
            waitUntil: "networkidle",
          })
          const scrollWidth = await page.evaluate(() =>
            document.documentElement.scrollWidth
          )
          assert(
            scrollWidth <= viewport.width,
            `${where} scrolls sideways: ${scrollWidth}px wide`,
          )
          assertEquals(await axeViolations(page), [], where)
        } finally {
          await page.close()
        }
      }
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("the booking page's skip link shows on focus and jumps past the calendar to the brief", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, { viewport: DESKTOP_VIEWPORT })
    try {
      await page.goto(`${site.origin}/book`, {
        waitUntil: "networkidle",
      })
      const skip = page.getByRole("link", { name: "Skip the calendar" })
      await skip.focus()
      const box = await skip.boundingBox()
      assert(box && box.width > 20, "the focused skip link is not visible")
      await page.keyboard.press("Enter")
      await page.waitForURL(/#brief$/)
      const brief = await page.locator("#brief").boundingBox()
      assert(
        brief && brief.y < DESKTOP_VIEWPORT.height,
        "the brief is not in view after the skip link",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("blog image lightbox is named, its Close button is named, and focus returns", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser)
    try {
      await page.goto(
        `${site.origin}/blog/from-office-job-to-freelance-to-my-startups`,
        { waitUntil: "networkidle" },
      )

      const trigger = page.getByRole("button", {
        name: "View larger image: Young developer",
      })
      await trigger.click()

      const dialog = page.getByRole("dialog", { name: "Young developer" })
      await dialog.waitFor({ state: "visible" })
      const closeButton = dialog.getByRole("button", { name: "Close" })
      await closeButton.waitFor({ state: "visible" })

      // This lightbox has one image per post — no Previous/Next controls.
      assertEquals(
        await dialog.getByRole("button", { name: "Next image" }).count(),
        0,
        "the single-image blog lightbox must not have a Next button",
      )
      assertEquals(
        await dialog.getByRole("button", { name: "Previous image" }).count(),
        0,
        "the single-image blog lightbox must not have a Previous button",
      )

      await page.keyboard.press("Escape")
      await dialog.waitFor({ state: "hidden" })
      assert(
        await isFocused(trigger),
        "focus must return to the image that opened the lightbox after Escape",
      )

      await trigger.click()
      await dialog.waitFor({ state: "visible" })
      await dialog.getByRole("button", { name: "Close" }).click()
      await dialog.waitFor({ state: "hidden" })
      assert(
        await isFocused(trigger),
        "focus must return to the image that opened the lightbox after Close",
      )

      // A close the island did not start (a script, the browser's own back
      // gesture) still clears the image and returns focus (#783).
      await trigger.click()
      await dialog.waitFor({ state: "visible" })
      await page.evaluate(() =>
        document.querySelector<HTMLDialogElement>("dialog.lightbox")?.close()
      )
      await page.waitForFunction(
        () => !document.querySelector("dialog.lightbox figure"),
        undefined,
        { timeout: 5000 },
      )
      assert(
        await isFocused(trigger),
        "focus must return to the image that opened the lightbox after a native close",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("More opens the sheet, Escape closes it and focus returns to More", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    try {
      await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })

      const more = page.getByRole("button", { name: "More", exact: true })
      await more.click()

      const menu = page.getByRole("dialog", { name: "More" })
      await menu.waitFor({ state: "visible" })

      // Move focus into the menu before closing it, so the focus assertion
      // below actually proves Escape moves focus back to More rather than
      // merely leaving it where the earlier click put it.
      const about = menu.getByRole("link", { name: "About", exact: true })
      await about.focus()
      assert(await isFocused(about), "focus must be inside the open menu")
      await page.keyboard.press("Escape")
      await menu.waitFor({ state: "hidden" })
      assert(
        await isFocused(more),
        "focus must land on More after Escape closes the menu",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Tabbing through the desktop rail goes top to bottom with upright labels", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })

      // Tab from the top of the page until focus leaves the rail, recording
      // each rail stop's top edge and whether anything above it is
      // transformed (the old rail was the phone bar rotated -90deg).
      const stops: {
        label: string
        y: number
        transformed: boolean
        writingMode: string
        hasIcon: boolean
      }[] = []
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press("Tab")
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null
          if (!el?.closest('aside[aria-label="Sidebar"]')) return null
          let transformed = false
          for (let n: Element | null = el; n; n = n.parentElement) {
            if (getComputedStyle(n).transform !== "none") transformed = true
          }
          const label = el.querySelector("span")
          return {
            label: (el.textContent || "").replace(/\s+/g, " ").trim(),
            y: el.getBoundingClientRect().top,
            transformed,
            writingMode: label ? getComputedStyle(label).writingMode : "",
            hasIcon: el.querySelector("svg") !== null,
          }
        })
        if (!stop) {
          if (stops.length > 0) break
          continue
        }
        stops.push(stop)
      }

      assertEquals(
        stops.map((s) => s.label),
        [
          "Anton",
          // The key hint is hidden from screen readers.
          "SearchCtrl+K",
          "Work",
          "Services",
          "Writing",
          "Tools",
          "How I work",
          "Contact",
        ],
        "the rail must be tabbed through in its visual order",
      )
      for (let i = 1; i < stops.length; i++) {
        assert(
          stops[i].y > stops[i - 1].y,
          `"${stops[i].label}" (y=${stops[i].y}) must sit below "${
            stops[i - 1].label
          }" (y=${stops[i - 1].y})`,
        )
      }
      for (const stop of stops) {
        assert(!stop.transformed, `"${stop.label}" is inside a transform`)
        assertEquals(
          stop.writingMode,
          "horizontal-tb",
          `"${stop.label}" must read horizontally`,
        )
        // The portrait is Anton's icon; every other stop draws a nav icon.
        if (stop.label !== "Anton") {
          assert(stop.hasIcon, `"${stop.label}" has no icon`)
        }
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("neither the rail nor the More dialog has a Links control, and More lists pages only", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const desktop: Page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await desktop.goto(`${site.origin}/`, { waitUntil: "networkidle" })
      assertEquals(
        await desktop.getByRole("button", { name: "Links" }).count(),
        0,
        "the rail still has a Links button",
      )
      assertEquals(await desktop.locator("#nav-links").count(), 0)
    } finally {
      await desktop.close()
    }
    const phone: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    try {
      await phone.goto(`${site.origin}/`, { waitUntil: "networkidle" })
      await phone.getByRole("button", { name: "More", exact: true }).click()
      const dialog = phone.getByRole("dialog", { name: "More" })
      await dialog.getByRole("link").first().waitFor({ state: "visible" })
      const names = await dialog.getByRole("link").allTextContents()
      assertEquals(
        names.map((n) => n.trim()),
        ["Home", "About", "Tools", "How I work", "Infrastructure", "Contact"],
      )
      assertEquals(
        await dialog.locator('a[href^="http"]').count(),
        0,
        "More lists an outside link",
      )
    } finally {
      await phone.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The computed colour a probe element gets from `className`, e.g. `bg-lamp`. */
function tokenColour(
  page: Page,
  className: string,
  property: "backgroundColor" | "borderTopColor",
): Promise<string> {
  return page.evaluate(([cls, prop]) => {
    const probe = document.createElement("div")
    probe.className = `${cls} border`
    document.body.append(probe)
    const value = getComputedStyle(probe)[prop as "backgroundColor"]
    probe.remove()
    return value
  }, [className, property])
}

Deno.test("a 390px phone shows five tabs with no Book, the current section filled, and a backdrop tap closes the sheet", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    try {
      const tabs = page.locator(
        '[data-e2e="rail-shell-tabbar"] li > :is(a, button)',
      )
      const load = (path: string) =>
        page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
      const lamp = () => tokenColour(page, "bg-lamp", "backgroundColor")
      const fill = (tab: Locator) =>
        tab.evaluate((el) => getComputedStyle(el).backgroundColor)

      await load("/catalog")
      assertEquals(
        (await tabs.allInnerTexts()).map((t) => t.trim()),
        ["Work", "Services", "Search", "Writing", "More"],
      )
      for (let i = 0; i < 5; i++) {
        const box = await tabs.nth(i).boundingBox()
        assert(box, `tab ${i} has no box`)
        assert(
          box.x >= 0 && box.x + box.width <= MOBILE_VIEWPORT.width &&
            box.y >= 0 && box.y + box.height <= MOBILE_VIEWPORT.height,
          `tab ${i} must sit inside the 390px viewport: ${JSON.stringify(box)}`,
        )
      }
      // No tab is filled with the accent (#529): Book lives in the page.
      const accent = await tokenColour(page, "bg-accent", "backgroundColor")
      for (let i = 0; i < 5; i++) {
        assert(
          (await fill(tabs.nth(i))) !== accent,
          `tab ${i} is filled with the accent`,
        )
      }

      // The current page: a Lamp fill. An idle tab has none.
      const services = tabs.nth(1)
      assertEquals(await services.getAttribute("aria-current"), "page")
      assertEquals(await fill(services), await lamp())
      assert(
        (await fill(tabs.nth(0))) !== (await lamp()),
        "an idle tab must not be filled",
      )

      // A page inside the section: the same fill, marked as the section.
      await load("/catalog/zero-to-production-saas-mvp")
      assertEquals(await services.getAttribute("aria-current"), "true")
      assertEquals(await fill(services), await lamp())

      // A page listed under More: More itself is filled, and inside the
      // sheet the page's own link is marked current.
      await load("/how-i-work")
      const more = tabs.nth(4)
      assertEquals(
        await fill(more),
        await lamp(),
        "More must be filled when the current page is one of its items",
      )
      await more.click()
      const menu = page.getByRole("dialog", { name: "More" })
      await menu.waitFor({ state: "visible" })
      assertEquals(
        await menu.getByRole("link", { name: "How I work", exact: true })
          .getAttribute("aria-current"),
        "page",
        "the More sheet must mark the current page's link",
      )

      // A tap on the backdrop, above the sheet, closes it and returns focus.
      await page.mouse.click(MOBILE_VIEWPORT.width / 2, 10)
      await menu.waitFor({ state: "hidden" })
      assert(
        await isFocused(more),
        "focus must return to More after a tap outside the sheet",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Escape leaves focus alone when the mobile menu is already closed", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    try {
      await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })

      // The menu is closed from the start — focus a link outside it, in
      // <main>, and press Escape. A menu handler that closes on every
      // Escape, not just while open, would steal focus to More even though
      // there is nothing open to close.
      const mainLink = page.locator("#main-content").getByRole("link", {
        name: "All client work",
      })
      await mainLink.focus()
      await page.keyboard.press("Escape")

      assert(
        await isFocused(mainLink),
        "focus must stay on the link when Escape is pressed with the menu already closed",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("/catalog and two service pages have no horizontal scroll and no axe violations at 390 and 1440px", async () => {
  // Book renders only with a booking URL; RFC 2606 host.
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        for (
          const path of [
            "/catalog",
            "/catalog/zero-to-production-saas-mvp",
            "/catalog/strategy-call",
          ]
        ) {
          const where = `${path} at ${viewport.width}px`
          await page.goto(`${site.origin}${path}`, {
            waitUntil: "networkidle",
          })
          const scrollWidth = await page.evaluate(() =>
            document.documentElement.scrollWidth
          )
          assert(
            scrollWidth <= viewport.width,
            `${where} scrolls sideways: ${scrollWidth}px wide`,
          )
          assertEquals(await axeViolations(page), [], where)
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("/infrastructure map lanes stay inside the content column and labels break only after a dot, from 1024 to 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [1024, 1280, 1440]) {
      const page: Page = await newPage(browser, {
        viewport: { width, height: 900 },
      })
      try {
        await page.goto(`${site.origin}/infrastructure`, {
          waitUntil: "networkidle",
        })
        const overflow = await page.evaluate(() => {
          const map = document.querySelector("[data-infra-map]")!
            .getBoundingClientRect()
          return [...document.querySelectorAll("[data-infra-lane]")]
            .map((l) => l.getBoundingClientRect().right - map.right)
            .filter((d) => d > 1)
        })
        assertEquals(
          overflow,
          [],
          `a lane passes the map's right edge at ${width}px`,
        )
        const split = await page.evaluate(() =>
          [...document.querySelectorAll("[data-infra-node] [data-label-part]")]
            .filter((p) =>
              !/\s/.test(p.textContent!) && p.getClientRects().length > 1
            )
            .map((p) => p.textContent)
        )
        assertEquals(split, [], `a box label breaks mid-word at ${width}px`)
        const scrollWidth = await page.evaluate(() =>
          document.documentElement.scrollWidth
        )
        assert(
          scrollWidth <= width,
          `/infrastructure scrolls sideways at ${width}px`,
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

Deno.test("Sogroya's four steps move with the arrow keys, Home and End, and send case-try once per step", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        await recordUmami(page)
        await page.goto(`${site.origin}/work/sogroya`, {
          waitUntil: "networkidle",
        })
        const tabs = page.getByRole("tablist", { name: "The four steps" })
          .getByRole("tab")
        const selected = () =>
          page.getByRole("tab", { selected: true }).innerText()
        await tabs.first().focus()
        await page.keyboard.press("ArrowRight")
        assert((await selected()).includes("Consent"), await selected())
        assert(await isFocused(tabs.nth(1)), "focus did not follow")
        await page.keyboard.press("End")
        assert((await selected()).includes("Download"), await selected())
        await page.keyboard.press("Home")
        assert((await selected()).includes("Home"), await selected())
        await page.keyboard.press("ArrowRight")
        await page.locator('img[data-screen-tour-image="sogroya-consent"]')
          .waitFor({ state: "visible" })
        const tries = (await trackedCalls(page)).filter(([name]) =>
          name === "case-try"
        )
        assertEquals(
          tries,
          ["consent", "download", "home"].map((step) => [
            "case-try",
            { item: "sogroya", part: "tour", step: `sogroya-${step}` },
          ]),
          `${viewport.width}px`,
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
