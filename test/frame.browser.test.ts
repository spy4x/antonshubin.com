// Browser guards for the site's frame (#293): the skip link shows when it is
// focused, and the frame (footer, back link, 404, /privacy) has no axe
// violations and no sideways scroll at 390 and 1440px, and no link under the
// phone tab bar is too small a tap target (#531). Needs a built
// site and Chromium; see docs/testing.md "Browser-driven tests".
import {
  assert,
  assertEquals,
  assertMatch,
  assertNotEquals,
} from "jsr:@std/assert@^1.0.0"
import { AxeBuilder } from "@axe-core/playwright"
import axeCore from "axe-core"
import type { Browser, Page } from "playwright"
import { startSite } from "./harness.ts"
import {
  COPY_BUTTONS_READY,
  launchChromium,
  newPage,
  rendered,
  settleTransitions,
  WAIT_MS,
  waitUntilHydrated,
  waitUntilReady,
  watchProblems,
} from "./browser.ts"
import { projects } from "../lib/data.ts"

const MOBILE_VIEWPORT = { width: 390, height: 844 }
const DESKTOP_VIEWPORT = { width: 1440, height: 900 }

/** Rule ids and offending markup of every axe-core WCAG 2 A/AA violation. */
async function axeViolations(page: Page): Promise<string[]> {
  // Injected through page.evaluate, not a <script> tag, so the site's CSP
  // does not block it (see test/contrast.browser.test.ts).
  await page.evaluate(axeCore.source)
  await settleTransitions(page)
  const results = await page.evaluate(async () => {
    // deno-lint-ignore no-explicit-any
    const axe = (globalThis as any).axe
    return await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
    })
  }) as { violations: { id: string; nodes: { html: string }[] }[] }
  return results.violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)
  )
}

Deno.test("the skip link is hidden until it is focused, then shows on screen", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: DESKTOP_VIEWPORT })
    try {
      await page.goto(`${site.origin}/work`, { waitUntil: "networkidle" })
      const skip = page.getByRole("link", { name: "Skip to main content" })
      const hidden = await skip.boundingBox()
      assert(
        !hidden || (hidden.width <= 1 && hidden.height <= 1),
        `the skip link is visible before focus: ${JSON.stringify(hidden)}`,
      )
      await page.keyboard.press("Tab")
      assert(
        await skip.evaluate((el) => el === document.activeElement),
        "the first Tab stop is not the skip link",
      )
      const shown = await skip.boundingBox()
      assert(
        shown !== null && shown.width > 50 && shown.height > 20 &&
          shown.x >= 0 && shown.y >= 0,
        `the focused skip link is not visible: ${JSON.stringify(shown)}`,
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// #1083: in a section `content-visibility: auto` skips, a colour transition
// can sit at its start for as long as the page is open, and axe read that.
Deno.test("axe reads a Book button held at a transition's start as its final colour, and still fails a wrong one", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })
    const book = page.locator("[data-closing-band] [data-primary-book]")
    // A sheet of the page's own. Adopted before the freeze: a restyle after it
    // would release the held colour.
    await page.evaluate(() =>
      document.adoptedStyleSheets.push(new CSSStyleSheet())
    )
    // Restyling it from blue starts a transition the skipped section holds.
    const [final, held] = await book.evaluate((el: HTMLElement) => {
      const colour = () => getComputedStyle(el).color
      const final = colour()
      el.style.transition = "none"
      el.style.color = "blue"
      colour()
      el.removeAttribute("style")
      // Long, so a frame drawn before axe reads it cannot end it.
      el.style.transitionDuration = "1000s"
      return [final, colour()]
    })
    assert(held !== final, `the button is not held at a start colour: ${held}`)
    assertEquals(await axeViolations(page), [])
    // Settling leaves the page's own sheets, and its transitions, as they were.
    const [sheets, transition] = await book.evaluate((el: HTMLElement) => [
      document.adoptedStyleSheets.length,
      getComputedStyle(el).transitionProperty,
    ])
    assertEquals(sheets, 1)
    assertNotEquals(transition, "none")

    // Text a shade off its own fill; the same colour would be only
    // "incomplete" to axe.
    await book.evaluate((el: HTMLElement) => {
      const fill = getComputedStyle(el).backgroundColor.match(/\d+/g)!
      el.style.color = `rgb(${
        fill.map((c) => Math.max(0, Number(c) - 20)).join()
      })`
    })
    const wrong = await axeViolations(page)
    assertEquals(wrong.length, 1, `violations: ${wrong.join("; ")}`)
    assertMatch(wrong[0], /^color-contrast: .*data-primary-book/)
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the home page, a nested page, /privacy and the 404 have no axe violations and no sideways scroll at 390 and 1440px", async () => {
  const site = await startSite({
    // The Book buttons render only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const paths = [
      "/",
      `/work/${projects.freelance[0].slug}`,
      "/privacy",
      "/blog/no-such-post",
    ]
    for (const viewport of [MOBILE_VIEWPORT, DESKTOP_VIEWPORT]) {
      const page: Page = await newPage(browser, { viewport })
      try {
        for (const path of paths) {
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
          // The footer's `content-visibility: auto` clips overflow, so the
          // scroll check above cannot see it: check each element's edge.
          const past = await page.evaluate(
            (width) =>
              [...document.querySelectorAll("footer, footer *")]
                .filter((el) => el.getBoundingClientRect().right > width + 0.5)
                .map((el) => el.tagName + "." + el.className),
            viewport.width,
          )
          assertEquals(
            past,
            [],
            `${where}: footer element past the right edge`,
          )
          assertEquals(
            await page.locator("footer").count(),
            1,
            `${where}: footer`,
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

Deno.test("the footer's text starts at the page's left edge at every width", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 768, 1024, 1440, 1920]) {
      const page: Page = await newPage(browser, {
        viewport: { width, height: 900 },
      })
      try {
        await page.goto(`${site.origin}/about`, { waitUntil: "networkidle" })
        const off = await page.evaluate(() => {
          const left = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect().left
          return left("footer p") - left("#main-content h1")
        })
        assert(Math.abs(off) <= 1, `at ${width}px the footer is ${off}px off`)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 390px the footer and its last line clear the tab bar", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, { viewport: MOBILE_VIEWPORT })
    try {
      await page.goto(`${site.origin}/privacy`, { waitUntil: "networkidle" })
      // The footer's `content-visibility: auto` swaps its placeholder size for
      // its real one once it scrolls into view, which lengthens the page after
      // a scroll; on a long page (the privacy page) one scroll stops short.
      // Scroll again on every frame until the footer is drawn, the page is at
      // its end and its height has held for five frames.
      await page.waitForFunction(
        () => {
          scrollTo({ top: document.body.scrollHeight, behavior: "instant" })
          const state = globalThis as unknown as {
            __height?: number
            __steady?: number
          }
          const height = document.body.scrollHeight
          const drawn = document.querySelector("footer p")!.checkVisibility({
            contentVisibilityAuto: true,
          })
          state.__steady = drawn && height === state.__height
            ? (state.__steady ?? 0) + 1
            : 0
          state.__height = height
          return state.__steady >= 5
        },
        undefined,
        { polling: "raf", timeout: WAIT_MS },
      )
      const { gap, under } = await page.evaluate(() => {
        const last = [...document.querySelectorAll("footer p")]
          .find((p) => p.textContent!.startsWith("©"))!
          .getBoundingClientRect()
        const bar = document.querySelector('[data-e2e="rail-shell-tabbar"]')!
          .getBoundingClientRect()
        const dock = document.querySelector('[data-e2e="rail-shell-dock"]')!
          .getBoundingClientRect()
        const footer = document.querySelector("footer")!.getBoundingClientRect()
        return { gap: bar.top - last.bottom, under: footer.bottom - dock.top }
      })
      assert(
        gap >= 0,
        `the tab bar covers the footer's last line by ${-gap}px`,
      )
      // The dock is fixed (assets/styles.css), so the shell's padding must
      // keep its place: at the end of the page the whole footer sits above it.
      assert(under <= 0.5, `the dock covers the footer's foot by ${under}px`)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the back link sits at the same top offset on a tool page as on a case study", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (
      const viewport of [MOBILE_VIEWPORT, { width: 1024, height: 900 }]
    ) {
      const page: Page = await newPage(browser, { viewport })
      try {
        const offsets: Record<string, { top: number; left: number }> = {}
        for (const path of ["/work/foodrazor", "/tools/mig"]) {
          await page.goto(`${site.origin}${path}`, { waitUntil: "load" })
          const main = page.locator("main")
          const link = page.locator('nav[aria-label="Breadcrumb"] a')
          const [m, l] = [await main.boundingBox(), await link.boundingBox()]
          assert(m && l, `${path}: no <main> or no back link on screen`)
          offsets[path] = { top: l.y - m.y, left: l.x }
        }
        // The tool column is narrower and centred, so only the top offset (and,
        // on a phone where both fill the screen, the left one) must match.
        assertEquals(
          offsets["/tools/mig"].top,
          offsets["/work/foodrazor"].top,
          `${viewport.width}px: the tool page's back link sits lower`,
        )
        if (viewport.width < 768) {
          assertEquals(
            offsets["/tools/mig"].left,
            offsets["/work/foodrazor"].left,
            `${viewport.width}px: the tool page's back link is inset further`,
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

// @axe-core/playwright types its page with its own playwright-core, a minor
// version ahead of the site's; the methods it calls are the same.
type AxePage = ConstructorParameters<typeof AxeBuilder>[0]["page"]

/** Two phones, and Lighthouse's mobile window (412×823), where /about's Upwork link sits under the bar (PR #749). */
const PHONES = [
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 412, height: 823 },
]
/** An iPhone's bottom safe-area inset, as test/safe-area.browser.test.ts emulates it. */
const INSET_BOTTOM = 34

Deno.test("no link under the phone tab bar is too small a tap target on first load, on three phone windows, with and without a bottom inset", async () => {
  // Without a calendar: /book then leads with the brief, which puts its email
  // link at the bar's edge on a 412×915 screen (#531). A link under the bar,
  // even one that peeks out past the window's foot, must pass axe's rule: the
  // bar's box is fixed (assets/styles.css), so axe treats it as an overlay.
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of PHONES) {
      for (const inset of [0, INSET_BOTTOM]) {
        // AxeBuilder needs a page from an explicit context, not
        // browser.newPage()'s implicit one; service workers stay blocked.
        const context = await browser.newContext({
          viewport,
          serviceWorkers: "block",
        })
        try {
          const page = await context.newPage()
          const cdp = await context.newCDPSession(page)
          // Experimental CDP method, missing from Playwright's protocol types.
          await cdp.send(
            "Emulation.setSafeAreaInsetsOverride" as never,
            { insets: { bottom: inset } } as never,
          )
          const problems = watchProblems(page, site.origin)
          for (const path of ["/", "/book", "/tools", "/about"]) {
            await page.goto(`${site.origin}${path}`, {
              waitUntil: "networkidle",
            })
            // axe skips the copy buttons on /tools while they are disabled.
            await waitUntilReady(page, COPY_BUTTONS_READY, problems)
            const { violations } = await new AxeBuilder({
              page: page as unknown as AxePage,
            }).withRules(["target-size"]).analyze()
            assertEquals(
              violations.flatMap((v) => v.nodes).map((n) =>
                n.html.slice(0, 120)
              ),
              [],
              `${path} at ${viewport.width}×${viewport.height}, ${inset}px inset`,
            )
          }
        } finally {
          await context.close()
        }
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("data-hydrated is absent from the server HTML and set by the island once it hydrated", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const html = await (await fetch(`${site.origin}/privacy`)).text()
      assert(html.includes("data-analytics-opt-out"), "the island is missing")
      assert(!html.includes("data-hydrated"), "the server HTML has the marker")
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/privacy`, { waitUntil: "networkidle" })
      await waitUntilHydrated(page, "[data-analytics-opt-out] button", problems)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("waitUntilHydrated keeps waiting for an element until it or an ancestor has the marker", async () => {
  const browser = await launchChromium()
  try {
    const page = await newPage(browser)
    try {
      await page.setContent(`<div id="root"><button>Go</button></div>`)
      let done = false
      const waiting = waitUntilHydrated(page, "#root button", []).then(() => {
        done = true
      })
      // The wait looks on every frame, so a few frames show what it decides.
      await rendered(page)
      assert(!done, "it passed with no marker on the button or an ancestor")
      await page.evaluate(() => {
        document.getElementById("root")!.setAttribute("data-hydrated", "")
      })
      await waiting
    } finally {
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

Deno.test("watchProblems records a request that failed, not one the page cancelled", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      // `/hang` never answers, so the page's abort is what ends it.
      await page.route("**/hang", () => {})
      await page.route(
        "**/refused",
        (route) => route.abort("connectionrefused"),
      )
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/privacy`)
      // The page aborts only once the request is on its way.
      const asked = page.waitForRequest("**/hang")
      const abort = await page.evaluateHandle(() => {
        const controller = new AbortController()
        const hung = fetch(`/hang`, { signal: controller.signal })
          .catch(() => {})
        return { controller, hung }
      })
      await asked
      await abort.evaluate(async ({ controller, hung }) => {
        controller.abort()
        await hung
        await fetch(`/refused`).catch(() => {})
      })
      assertEquals(problems, [
        `failed: ${site.origin}/refused net::ERR_CONNECTION_REFUSED`,
      ])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
