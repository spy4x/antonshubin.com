// When site search's JavaScript arrives (#485): never before a page's `load`
// event, and a press that comes before it is not lost. The module is held or
// blocked with `page.route`, so "before it is loaded" does not depend on timing.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  WAIT_MS,
  waitUntilHydrated,
  watchProblems,
} from "./browser.ts"

const DESKTOP = { width: 1440, height: 900 }
const MODULE = "**/assets/search-mount.js*"
const RAIL = '[data-e2e="rail-shell-top"] a[data-nav-search]'
const SITE_INPUT = 'dialog[open] input[placeholder="Search the site…"]'

/** A desktop page that records CSP violations, with the module held back. */
async function heldPage(browser: Browser) {
  const page = await newPage(browser, { viewport: DESKTOP })
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(globalThis, { __csp: seen })
    document.addEventListener(
      "securitypolicyviolation",
      (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`),
    )
  })
  const gate = Promise.withResolvers<void>()
  await page.route(MODULE, async (route) => {
    await gate.promise
    await route.continue()
  })
  return { page, release: () => gate.resolve() }
}

/** Waits until the module has rendered the search into its container. */
async function mounted(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      (document.querySelector("[data-site-search]")?.childElementCount ?? 0) >
        0,
    undefined,
    { timeout: WAIT_MS },
  )
}

/** Releases the module, then checks that one site search dialog opened. */
async function opensOnce(page: Page, release: () => void): Promise<void> {
  assertEquals(await page.locator("dialog[open]").count(), 0)
  release()
  await mounted(page)
  await page.locator(SITE_INPUT).waitFor({ timeout: WAIT_MS })
  assertEquals(await page.locator("dialog[open]").count(), 1)
  assertEquals(
    await page.evaluate(() => (globalThis as { __csp?: string[] }).__csp),
    [],
  )
}

Deno.test("search adds no JavaScript request before a page has loaded", async () => {
  const site = await startSite()
  const browser = await launchChromium()
  try {
    // /about has no island, so it asks for no script at all; /work/foodrazor
    // has two of its own, so only search's must wait there.
    const pages = [["/about", /./], ["/work/foodrazor", /search/i]] as const
    for (const [path, unwanted] of pages) {
      const response = await site.get(path)
      const preloads = [
        response.headers.get("link") ?? "",
        ...(await response.text()).match(/<link[^>]*modulepreload[^>]*>/g) ??
          [],
      ].join(", ").split(", ").filter((e) =>
        e.includes("modulepreload") && unwanted.test(e)
      )
      assertEquals(preloads, [], `${path}: modulepreload`)

      const page = await newPage(browser, { viewport: DESKTOP })
      // Slow images put `load` well after the parser is done.
      await page.route("**/img/**", async (route) => {
        await new Promise((done) => setTimeout(done, 500))
        await route.continue()
      })
      await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
      const early = await page.evaluate(() => {
        const [navigation] = performance.getEntriesByType(
          "navigation",
        ) as PerformanceNavigationTiming[]
        return performance.getEntriesByType("resource")
          .filter((r) =>
            /\.js(\?|$)/.test(r.name) &&
            r.startTime < navigation.loadEventStart
          )
          .map((r) => new URL(r.name).pathname)
      })
      assertEquals(
        early.filter((name) => unwanted.test(name)),
        [],
        `${path}: scripts asked for before load`,
      )
      // It does come, once the page has loaded.
      await mounted(page)
      await page.close()
    }
  } finally {
    await browser.close()
    await site.stop()
  }
})

Deno.test("a press before search has loaded opens it once, with its words", async () => {
  const site = await startSite()
  const browser = await launchChromium()
  try {
    // A click on a trigger, and closing gives focus back to it.
    let { page, release } = await heldPage(browser)
    await page.goto(`${site.origin}/about`)
    await page.locator(RAIL).click()
    await opensOnce(page, release)
    await page.keyboard.press("Escape")
    await page.waitForFunction(
      (rail) => document.activeElement?.matches(rail),
      RAIL,
      { timeout: WAIT_MS },
    )
    await page.close() // A trigger with its own query.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${site.origin}/blog/smartlite-iot`)
    await page.locator("a[data-search-trigger]").first().click()
    await opensOnce(page, release)
    const query = await page.locator(SITE_INPUT).inputValue()
    assert(query.includes("smartlite"), `lost the query: "${query}"`)
    await page.close() // Ctrl+K, and what is typed after it.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${site.origin}/about`)
    await page.keyboard.press("Control+k")
    await page.keyboard.type("saas mvp")
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "saas mvp")
    await page.close() // Two presses, one dialog.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${site.origin}/about`)
    await page.keyboard.press("/")
    await page.keyboard.press("Control+k")
    await page.locator(RAIL).click()
    await opensOnce(page, release)
    await page.close() // "/" in a field is text.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${site.origin}/blog`)
    const email = page.locator('main input[type="email"]').first()
    await email.focus()
    await page.keyboard.press("/")
    assertEquals(await email.inputValue(), "/")
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 0)
    await page.close() // A modified click stays the browser's.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${site.origin}/about`)
    await page.evaluate(() => {
      globalThis.addEventListener("click", (event) => {
        Object.assign(globalThis, { __prevented: event.defaultPrevented })
        event.preventDefault()
      })
    })
    await page.locator(RAIL).click({ modifiers: ["Control"] })
    assertEquals(
      await page.evaluate(() =>
        (globalThis as { __prevented?: boolean }).__prevented
      ),
      false,
    )
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 0)
    await page.close()
    ;({ page, release } = await heldPage(browser))
    // The palette demo's page keeps its own keys.
    await page.goto(`${site.origin}/tools/preact-components`)
    await page.locator(
      "[data-palette-demo] [aria-haspopup=dialog]:enabled",
    ).waitFor({ timeout: WAIT_MS })
    await page.keyboard.press("Control+k")
    await page.locator("dialog[open]").waitFor({ timeout: WAIT_MS })
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 1)
    assertEquals(await page.locator(SITE_INPUT).count(), 0)
    await page.close()
  } finally {
    await browser.close()
    await site.stop()
  }
})

Deno.test("when search cannot load, a press goes where the link goes", async () => {
  const site = await startSite()
  const browser = await launchChromium()
  try {
    const presses = [
      {
        from: "/about",
        press: (page: Page) => page.locator(RAIL).click(),
        to: /\/search(\?q=)?$/,
      },
      {
        from: "/blog/smartlite-iot",
        press: (page: Page) =>
          page.locator("a[data-search-trigger]").first().click(),
        to: /\/search\?q=.*smartlite/,
      },
      {
        from: "/about",
        press: (page: Page) => page.keyboard.press("Control+k"),
        to: /\/search\?q=$/,
      },
    ]
    for (const { from, press, to } of presses) {
      const page = await newPage(browser, { viewport: DESKTOP })
      await page.route(MODULE, (route) => route.abort())
      await page.goto(`${site.origin}${from}`, { waitUntil: "networkidle" })
      await press(page)
      await page.waitForURL(to, { timeout: WAIT_MS })
      await page.close()
    }
  } finally {
    await browser.close()
    await site.stop()
  }
})

Deno.test("pages with islands still hydrate them beside search", async () => {
  const site = await startSite()
  const browser = await launchChromium()
  try {
    const page = await newPage(browser, { viewport: DESKTOP })
    for (
      const [path, island] of [
        ["/", "[data-home-video]"],
        ["/blog", 'main input[type="email"]'],
      ]
    ) {
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}${path}`)
      await waitUntilHydrated(page, island, problems)
      await mounted(page)
      assertEquals(problems, [], path)
    }
  } finally {
    await browser.close()
    await site.stop()
  }
})
