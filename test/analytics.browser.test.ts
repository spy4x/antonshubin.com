// #318: the two events no click causes. `post-read` counts once per view when
// the end of a post's body has been on screen and the visitor has been on the
// page 15 s or more (islands/PostRead.tsx); `not-found` counts when the
// not-found page opens (islands/TrackPageEvent.tsx). Umami is replaced by a
// recorder (`recordUmami()`), and Playwright's fake clock stands in for the
// 15 seconds.
//
// Runs under `deno task test:browser` (its own -A task).
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Locator } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  recordUmami,
  trackedCalls,
  waitUntilHydrated,
  watchProblems,
} from "./browser.ts"
import { blogArticles } from "../lib/data.ts"
import { ANALYTICS_OPT_OUT_KEY } from "../lib/analytics.ts"
import { POST_READ_MIN_MS } from "../islands/PostRead.tsx"

/** The privacy page's opt-out toggle, which does nothing until it hydrates. */
const OPT_OUT_BUTTON = "[data-analytics-opt-out] button"

/**
 * Returns once the page's observers have seen where `marker` is now. A new
 * IntersectionObserver reports at the browser's next rendering, which the fake
 * clock does not drive, and after every observer made before it.
 */
const observed = (marker: Locator) =>
  marker.evaluate((el) =>
    new Promise<void>((done) => {
      const observer = new IntersectionObserver(() => {
        observer.disconnect()
        done()
      })
      observer.observe(el)
    })
  )

Deno.test("a post counts as read once, only after its end was on screen and 15 s passed", async () => {
  const slug = blogArticles[0].slug
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await recordUmami(page)
      await page.clock.install()
      await page.goto(`${site.origin}/blog/${slug}`, {
        waitUntil: "networkidle",
      })
      // Lets hydration's effects run on the fake clock.
      await page.clock.runFor(1000)
      const marker = page.locator("[data-post-end]")
      assertEquals(await marker.count(), 1, "the post has no end marker")
      // Zero height, so the body's bottom margin still collapses into the
      // author box's and the post keeps its spacing.
      assertEquals(
        await marker.evaluate((el) => el.getBoundingClientRect().height),
        0,
      )
      assert(
        await marker.evaluate((el) =>
          el.getBoundingClientRect().top >= globalThis.innerHeight
        ),
        "the end of the post is on the first screen, so the test proves nothing",
      )

      // Long enough, but the end was never on screen.
      await page.clock.runFor(POST_READ_MIN_MS + 5000)
      assertEquals(await trackedCalls(page), [], "counted without the end")

      // The end on screen after 15 s counts at once, and only once.
      await marker.scrollIntoViewIfNeeded()
      await page.waitForFunction(() =>
        (globalThis as unknown as { __umamiCalls: unknown[][] }).__umamiCalls
          .length > 0
      )
      // Away from the end and back again is the same view: still one.
      await page.evaluate(() => globalThis.scrollTo(0, 0))
      await observed(marker)
      await marker.scrollIntoViewIfNeeded()
      await observed(marker)
      await page.clock.runFor(POST_READ_MIN_MS)
      assertEquals(await trackedCalls(page), [["post-read", { item: slug }]])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("reaching the end of a post early counts it read only once 15 s have passed", async () => {
  const slug = blogArticles[0].slug
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await recordUmami(page)
      await page.clock.install()
      await page.goto(`${site.origin}/blog/${slug}`, {
        waitUntil: "networkidle",
      })
      await page.clock.runFor(1000)
      await page.locator("[data-post-end]").scrollIntoViewIfNeeded()
      await observed(page.locator("[data-post-end]"))
      await page.clock.runFor(1000)
      assertEquals(await trackedCalls(page), [], "counted before 15 s")
      await page.clock.runFor(POST_READ_MIN_MS)
      assertEquals(await trackedCalls(page), [["post-read", { item: slug }]])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the not-found page counts one not-found event", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      await recordUmami(page)
      const res = await page.goto(`${site.origin}/blog/no-such-post`, {
        waitUntil: "networkidle",
      })
      assertEquals(res?.status(), 404)
      await page.waitForFunction(() =>
        (globalThis as unknown as { __umamiCalls: unknown[][] }).__umamiCalls
          .length > 0
      )
      assertEquals(await trackedCalls(page), [["not-found"]])

      // A page that exists sends nothing on its own.
      await page.goto(`${site.origin}/work`, { waitUntil: "networkidle" })
      assertEquals(await trackedCalls(page), [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the privacy page's button switches Umami off for this browser and back on", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const stored = () =>
        page.evaluate(
          (key) => localStorage.getItem(key),
          ANALYTICS_OPT_OUT_KEY,
        )
      const box = page.locator("[data-analytics-opt-out]")
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/privacy`, { waitUntil: "networkidle" })
      await waitUntilHydrated(page, OPT_OUT_BUTTON, problems)
      assertEquals(await stored(), null)

      await box.getByRole("button", { name: "Stop counting my visits" })
        .click()
      await box.getByText("Visits from this browser are not counted.")
        .waitFor()
      assert(await stored() !== null, "the choice was not stored")

      // The choice survives a reload, and the button offers the way back.
      await page.reload({ waitUntil: "networkidle" })
      await waitUntilHydrated(page, OPT_OUT_BUTTON, problems)
      await box.getByRole("button", { name: "Count my visits again" }).click()
      await box.getByText("Visits from this browser are counted.").waitFor()
      assertEquals(await stored(), null)

      // A browser that refuses to store the choice is told so, and the
      // button keeps offering to switch off.
      await page.evaluate(() => {
        Storage.prototype.setItem = () => {
          throw new Error("storage is blocked")
        }
      })
      await box.getByRole("button", { name: "Stop counting my visits" })
        .click()
      await box.getByText("This browser refused to save the choice").waitFor()
      await box.getByRole("button", { name: "Stop counting my visits" })
        .waitFor()
      assertEquals(await stored(), null)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
