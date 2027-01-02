// When site search's JavaScript arrives (#485): never before a page's `load`
// event, and a press that comes before it is not lost. The module is held or
// blocked with `page.route`, so "before it is loaded" does not depend on timing.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  rendered,
  WAIT_MS,
  waitUntilHydrated,
  watchProblems,
} from "./browser.ts"

const DESKTOP = { width: 1440, height: 900 }
const MODULE = "**/assets/search-mount.js*"
const RAIL = '[data-e2e="rail-shell-top"] a[data-nav-search]'
const SITE_INPUT = 'dialog[open] input[placeholder="Search the site…"]'

/**
 * Marks the document once the loader has handed over to the dialog: it drops
 * its `focusin` listener there, and opens any waiting press in the same task.
 */
async function watchHandOn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const remove = document.removeEventListener.bind(document)
    document.removeEventListener = (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ) => {
      if (type === "focusin") Object.assign(globalThis, { __handedOn: true })
      remove(type, listener, options)
    }
  })
}

/**
 * A desktop page that records CSP violations, with the module held back; `end`
 * is what releasing it does.
 */
async function heldPage(
  browser: Browser,
  end: "continue" | "abort" = "continue",
) {
  const page = await newPage(browser, { viewport: DESKTOP })
  await watchHandOn(page)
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
    await route[end]()
  })
  return { page, release: () => gate.resolve() }
}

/**
 * Waits until search is ready: rendered, its stylesheet applied, and so any
 * waiting press handed on to the dialog.
 */
async function mounted(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      document.querySelector("[data-site-search] button") !== null &&
      [...document.styleSheets].some((sheet) =>
        sheet.href?.includes("/assets/palette-demo-")
      ),
    undefined,
    { timeout: WAIT_MS },
  )
  // The hand-on follows the stylesheet's load event.
  await page.waitForFunction(() => "__handedOn" in globalThis, undefined, {
    timeout: WAIT_MS,
  })
  await rendered(page)
}

/** Releases the module, then checks that one site search dialog opened. */
async function opensOnce(page: Page, release: () => void): Promise<void> {
  assertEquals(await page.locator("dialog[open]").count(), 0)
  release()
  await mounted(page)
  await page.locator(SITE_INPUT).waitFor({ timeout: WAIT_MS })
  // The library focuses its field after showing it: keys go there from then on.
  await page.waitForFunction(
    (selector) => document.activeElement?.matches(selector),
    SITE_INPUT,
    { timeout: WAIT_MS },
  )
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
      await watchHandOn(page)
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
        to: /\/search$/,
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
    await watchHandOn(page)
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

/** Runs `run` on a fresh site and browser, and closes both. */
async function withSite(
  run: (origin: string, browser: Browser) => Promise<void>,
): Promise<void> {
  const site = await startSite()
  const browser = await launchChromium()
  try {
    await run(site.origin, browser)
  } finally {
    await browser.close()
    await site.stop()
  }
}

/** The paths of the pages this one asks to navigate to, from now on. */
function navigations(page: Page): string[] {
  const paths: string[] = []
  page.on("request", (request) => {
    if (!request.isNavigationRequest()) return
    const { pathname, search } = new URL(request.url())
    paths.push(pathname + search)
  })
  return paths
}

/** Lets the held import fail, and returns once the page has seen it. */
async function fail(page: Page, release: () => void): Promise<void> {
  release()
  await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>("[data-site-search]")!
    await import(root.dataset.module!).catch(() => {})
    // The loader sees the failure in this task, so a task later any page it
    // asks for is requested, and that request precedes this one.
    await new Promise((done) => setTimeout(done))
    await fetch("/robots.txt")
  })
}

const busy = (page: Page) => page.locator('[aria-busy="true"]').count()

/** Focuses the first link of the page's content that is on screen. */
async function focusLink(page: Page): Promise<void> {
  const link = page.locator('main a[href^="/"]:visible').first()
  await link.focus()
  assert(await link.evaluate((a) => a === document.activeElement))
}

Deno.test("Enter before search has loaded keeps the typed words", () =>
  withSite(async (origin, browser) => {
    // After a click, the trigger has focus: Enter must not click it again.
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/about`)
    await page.locator(RAIL).click()
    await page.keyboard.type("react")
    await page.keyboard.press("Enter")
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "react")
    assertEquals(new URL(page.url()).pathname, "/about")
    await page.close() // After Ctrl+K, a focused link must not be followed.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${origin}/about`)
    await focusLink(page)
    const asked = navigations(page)
    await page.keyboard.press("Control+k")
    await page.keyboard.type("react")
    await page.keyboard.press("Shift+Enter")
    await page.keyboard.press("Enter")
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "react")
    assertEquals(asked, [])
    await page.close()
  }))

Deno.test("Escape before search has loaded cancels the press", () =>
  withSite(async (origin, browser) => {
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/about`)
    await page.keyboard.press("Control+k")
    await page.keyboard.type("react")
    await page.keyboard.press("Escape")
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 0)
    await page.keyboard.press("Control+k")
    await page.locator(SITE_INPUT).waitFor({ timeout: WAIT_MS })
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "")
    await page.close() // And a cancelled press goes nowhere on failure.
    ;({ page, release } = await heldPage(browser, "abort"))
    await page.goto(`${origin}/about`)
    const asked = navigations(page)
    await page.locator(RAIL).click()
    await page.keyboard.press("Escape")
    await fail(page, release)
    assertEquals(asked, [])
    await page.close()
  }))

Deno.test("Backspace before search has loaded edits the words", () =>
  withSite(async (origin, browser) => {
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/about`)
    await page.keyboard.press("Control+k")
    await page.keyboard.press("Backspace")
    await page.keyboard.type("reactt")
    await page.keyboard.press("Backspace")
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "react")
    await page.close() // A trigger's own query: whole characters, and the
     // fallback takes the edited words, not the link.
    ;({ page, release } = await heldPage(browser, "abort"))
    await page.goto(`${origin}/blog`)
    const trigger = page.locator("a[data-search-trigger]").first()
    await trigger.evaluate((link) => link.dataset.searchQuery = "ab😀")
    await trigger.click()
    await page.keyboard.press("Backspace")
    release()
    await page.waitForURL(`${origin}/search?q=ab`, { timeout: WAIT_MS })
    await page.close()
  }))

Deno.test("with no press waiting, Enter and Backspace stay the browser's", () =>
  withSite(async (origin, browser) => {
    const { page, release } = await heldPage(browser)
    await page.goto(`${origin}/blog`)
    const email = page.locator('main input[type="email"]').first()
    await email.fill("ab")
    await email.press("Backspace")
    assertEquals(await email.inputValue(), "a")
    // /about's links are ordinary ones; /blog's first is the search field.
    await page.goto(`${origin}/about`)
    await focusLink(page)
    await page.keyboard.press("Enter")
    await page.waitForURL((url) => url.pathname !== "/about", {
      timeout: WAIT_MS,
    })
    release()
    await page.close()
  }))

Deno.test("a waiting press shows on its trigger until the dialog opens", () =>
  withSite(async (origin, browser) => {
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/about`)
    // In one task with the click, so no clock is involved.
    const pressed = await page.evaluate((rail) => {
      const link = document.querySelector<HTMLElement>(rail)!
      const size = () => JSON.stringify(link.getBoundingClientRect())
      const before = size()
      link.click()
      return {
        busy: link.getAttribute("aria-busy"),
        icon: getComputedStyle(link.querySelector("svg")!).animationName,
        cursor: getComputedStyle(link).cursor,
        moved: size() !== before,
      }
    }, RAIL)
    assertEquals(pressed.busy, "true")
    assert(pressed.icon !== "none", "the icon does not turn")
    assertEquals(pressed.cursor, "progress")
    assertEquals(pressed.moved, false)
    assertEquals(await busy(page), 1)
    await page.keyboard.press("Escape")
    assertEquals(await busy(page), 0)
    await page.locator(RAIL).click()
    await opensOnce(page, release)
    await page.waitForFunction(
      () => !document.querySelector("[aria-busy]"),
      undefined,
      { timeout: WAIT_MS },
    )
    await page.close()
    // A hotkey marks the search entry a visitor can see.
    for (const width of [1440, 390]) {
      ;({ page } = await heldPage(browser))
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`${origin}/about`)
      await page.keyboard.press("Control+k")
      assertEquals(
        await page.locator('[data-nav-search][aria-busy="true"]:visible')
          .count(),
        1,
        `${width}px`,
      )
      await page.keyboard.press("Escape")
      assertEquals(await busy(page), 0, `${width}px`)
      await page.close()
    } // A failed import leaves no trigger busy: a 204 keeps this page, as the
    // back-forward cache would bring it back.

    ;({ page, release } = await heldPage(browser, "abort"))
    await page.route(
      (url) => url.pathname === "/search",
      (route) => route.fulfill({ status: 204 }),
    )
    await page.goto(`${origin}/about`)
    const asked = navigations(page)
    await page.locator(RAIL).click()
    await fail(page, release)
    assertEquals(asked, ["/search"])
    assertEquals(await busy(page), 0)
    await page.close()
  }))

Deno.test("the dialog waits for its stylesheet, but not for ever", () =>
  withSite(async (origin, browser) => {
    const STYLESHEET = "**/assets/palette-demo-*.css"
    for (const stylesheet of ["late", "failed", "never"]) {
      const { page, release } = await heldPage(browser)
      // Whether the stylesheet applied when the dialog first showed.
      await page.addInitScript(() => {
        new MutationObserver((_, observer) => {
          if (!document.querySelector("dialog[open]")) return
          observer.disconnect()
          Object.assign(globalThis, {
            __styled: [...document.styleSheets].some((sheet) =>
              sheet.href?.includes("/assets/palette-demo-")
            ),
          })
        }).observe(document, { subtree: true, attributes: true })
      })
      const asked = Promise.withResolvers<void>()
      const gate = Promise.withResolvers<void>()
      await page.route(STYLESHEET, async (route) => {
        asked.resolve()
        if (stylesheet === "failed") return await route.abort()
        await gate.promise
        await route.continue()
      })
      await page.goto(`${origin}/about`)
      await page.locator(RAIL).click()
      release()
      await asked.promise
      if (stylesheet === "late") {
        // The dialog is rendered, and would be open by now without the wait.
        await page.locator("[data-site-search] dialog").first().waitFor({
          state: "attached",
          timeout: WAIT_MS,
        })
        await rendered(page)
        assertEquals(await page.locator("dialog[open]").count(), 0)
        gate.resolve()
      }
      await page.locator(SITE_INPUT).waitFor({ timeout: WAIT_MS })
      if (stylesheet === "late") {
        assert(
          await page.evaluate(() =>
            (globalThis as { __styled?: boolean }).__styled
          ),
          "the dialog showed before its stylesheet applied",
        )
      }
      gate.resolve()
      await page.close()
    }
  }))

Deno.test("a second press keeps the typed words", () =>
  withSite(async (origin, browser) => {
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/about`)
    await page.locator(RAIL).click()
    await page.keyboard.type("react")
    await page.locator(RAIL).click()
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "react")
    await page.close() // And they reach /search when search cannot load.
    ;({ page, release } = await heldPage(browser, "abort"))
    await page.goto(`${origin}/about`)
    await page.locator(RAIL).click()
    await page.keyboard.type("react")
    await page.locator(RAIL).click()
    release()
    await page.waitForURL(`${origin}/search?q=react`, { timeout: WAIT_MS })
    await page.close()
  }))

Deno.test("once the early press has opened the dialog, keys are its own", () =>
  withSite(async (origin, browser) => {
    const { page, release } = await heldPage(browser)
    await page.goto(`${origin}/about`)
    await page.keyboard.press("Control+k")
    await opensOnce(page, release)
    await page.keyboard.type("workx")
    await page.keyboard.press("Backspace")
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "work")
    await page.locator('dialog[open] [role="option"]').first().waitFor({
      timeout: WAIT_MS,
    })
    await page.keyboard.press("Enter")
    await page.waitForURL((url) => url.pathname !== "/about", {
      timeout: WAIT_MS,
    })
    await page.close()
  }))

Deno.test("a slash typed while a press waits is text", () =>
  withSite(async (origin, browser) => {
    for (const opener of ["Control+k", "/"]) {
      const { page, release } = await heldPage(browser)
      await page.goto(`${origin}/about`)
      await page.keyboard.press(opener)
      await page.keyboard.type("ci/cd")
      await opensOnce(page, release)
      assertEquals(
        await page.locator(SITE_INPUT).inputValue(),
        "ci/cd",
        opener,
      )
      await page.close()
    }
  }))

Deno.test("focus moving to a field or a link drops the waiting press", () =>
  withSite(async (origin, browser) => {
    const field = 'main input[type="email"]'
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/blog`)
    await page.locator(RAIL).click()
    await page.locator(field).first().focus()
    await page.keyboard.type("me@x.io")
    assertEquals(await page.locator(field).first().inputValue(), "me@x.io")
    assertEquals(await busy(page), 0)
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 0)
    await page.close()
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${origin}/about`)
    await page.locator(RAIL).click()
    await focusLink(page)
    assertEquals(await busy(page), 0, "a link")
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 0)
    await page.close() // Every other kind of control.
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${origin}/about`)
    for (
      const html of [
        "<textarea></textarea>",
        "<select><option>a</option></select>",
        "<button>b</button>",
        '<div contenteditable="true">c</div>',
        '<div contenteditable="true"><span tabindex="0">d</span></div>',
      ]
    ) {
      await page.evaluate(() =>
        (document.activeElement as HTMLElement | null)?.blur()
      )
      await page.keyboard.press("Control+k")
      assert(await busy(page) > 0, `${html}: no press waiting`)
      await page.evaluate((html) => {
        const main = document.querySelector("main")!
        main.insertAdjacentHTML("afterbegin", html)
        const added = main.firstElementChild!
        ;((added.querySelector("span") ?? added) as HTMLElement).focus()
      }, html)
      assertEquals(await busy(page), 0, html)
    }
    release()
    await mounted(page)
    assertEquals(await page.locator("dialog[open]").count(), 0)
    await page.close() // A dropped press goes nowhere on failure.
    ;({ page, release } = await heldPage(browser, "abort"))
    await page.goto(`${origin}/blog`)
    const asked = navigations(page)
    await page.locator(RAIL).click()
    await page.locator(field).first().focus()
    await fail(page, release)
    assertEquals(asked, [])
    await page.close()
  }))

Deno.test("focus on a search trigger or a plain container keeps the words", () =>
  withSite(async (origin, browser) => {
    let { page, release } = await heldPage(browser)
    await page.goto(`${origin}/blog`)
    await page.locator(RAIL).click()
    await page.keyboard.type("react")
    await page.locator("a[data-search-trigger]").first().click()
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "react")
    await page.close()
    ;({ page, release } = await heldPage(browser))
    await page.goto(`${origin}/about`)
    await page.keyboard.press("Control+k")
    await page.locator("main").evaluate((main) => {
      main.tabIndex = -1
      main.focus()
    })
    await page.keyboard.type("react")
    await opensOnce(page, release)
    assertEquals(await page.locator(SITE_INPUT).inputValue(), "react")
    await page.close()
  }))

Deno.test("only the latest pressed trigger shows that it is waiting", () =>
  withSite(async (origin, browser) => {
    const { page, release } = await heldPage(browser)
    await page.goto(`${origin}/blog`)
    const second = page.locator("a[data-search-trigger]").first()
    await page.locator(RAIL).click()
    await second.click()
    assertEquals(await page.locator(RAIL).getAttribute("aria-busy"), null)
    assertEquals(await second.getAttribute("aria-busy"), "true")
    release()
    await page.close()
  }))

/** The built name of the dialog's own code, which the library imports. */
function paletteChunk(): string {
  const assets = new URL("../_fresh/client/assets", import.meta.url)
  const chunk = [...Deno.readDirSync(assets)].map((entry) => entry.name)
    .find((name) => /^site-search-palette-.*\.js$/.test(name))
  assert(chunk, "no built chunk for the dialog's code")
  return chunk
}

/**
 * Holds the dialog's stylesheet, and stops the module giving up on it after
 * STYLE_LIMIT. `asked` resolves when the module asks for it.
 */
async function holdStylesheet(page: Page) {
  await page.addInitScript(() => {
    const real = globalThis.setTimeout
    globalThis.setTimeout = ((run: () => void, ms?: number) =>
      real(run, ms === 3000 ? 600_000 : ms)) as typeof setTimeout
  })
  const asked = Promise.withResolvers<void>()
  const gate = Promise.withResolvers<void>()
  await page.route("**/assets/palette-demo-*.css", async (route) => {
    asked.resolve()
    await gate.promise
    await route.continue()
  })
  return { asked: asked.promise, release: () => gate.resolve() }
}

/** Whether the page asks for `file` within a few seconds. */
const asksFor = (page: Page, file: string): Promise<boolean> =>
  page.waitForRequest((request) => request.url().endsWith(file), {
    timeout: 5000,
  }).then(() => true, () => false)

/**
 * With the dialog's code in and its stylesheet still held: no press opens it,
 * and releasing the stylesheet opens one.
 */
async function opensWithStylesheet(page: Page, release: () => void) {
  await page.locator("[data-site-search] dialog").first().waitFor({
    state: "attached",
    timeout: WAIT_MS,
  })
  await page.keyboard.press("Control+k")
  await rendered(page)
  assertEquals(await page.locator("dialog[open]").count(), 0, "Ctrl+K")
  await page.locator(RAIL).click()
  await rendered(page)
  assertEquals(await page.locator("dialog[open]").count(), 0, "a click")
  release()
  await page.locator(SITE_INPUT).waitFor({ timeout: WAIT_MS })
  assertEquals(await page.locator("dialog[open]").count(), 1)
}

Deno.test("an early press fetches the dialog's code beside its stylesheet", () =>
  withSite(async (origin, browser) => {
    const { page, release } = await heldPage(browser)
    const stylesheet = await holdStylesheet(page)
    await page.goto(`${origin}/about`)
    await page.locator(RAIL).click()
    const fetched = asksFor(page, paletteChunk())
    release()
    await stylesheet.asked
    assert(await fetched, "the dialog's code waited for the stylesheet")
    await opensWithStylesheet(page, stylesheet.release)
    await page.close()
  }))

Deno.test("a press during the stylesheet wait fetches the dialog's code", () =>
  withSite(async (origin, browser) => {
    const page = await newPage(browser, { viewport: DESKTOP })
    const stylesheet = await holdStylesheet(page)
    const chunk = paletteChunk()
    const requests: string[] = []
    page.on("request", (request) => requests.push(request.url()))
    await page.goto(`${origin}/about`)
    await stylesheet.asked
    // After the render, a fetch nobody asked for would have left the page
    // before this one.
    await page.locator("[data-site-search] button").first().waitFor({
      state: "attached",
      timeout: WAIT_MS,
    })
    await rendered(page)
    await page.evaluate(() => fetch("/robots.txt"))
    assertEquals(
      requests.filter((url) => url.endsWith(chunk)),
      [],
      "a visitor who never searches paid for the dialog's code",
    )
    const fetched = asksFor(page, chunk)
    await page.locator(RAIL).click()
    assert(await fetched, "the dialog's code waited for the stylesheet")
    await opensWithStylesheet(page, stylesheet.release)
    await page.close()
  }))

Deno.test("while the dialog's code is still coming, its trigger stays busy", () =>
  withSite(async (origin, browser) => {
    const { page, release } = await heldPage(browser)
    const gate = Promise.withResolvers<void>()
    await page.route(`**/assets/${paletteChunk()}`, async (route) => {
      await gate.promise
      await route.continue()
    })
    await page.goto(`${origin}/blog`)
    await page.locator(RAIL).click()
    release()
    await mounted(page)
    // The press is the library's now: focus elsewhere no longer drops it.
    await page.locator('main input[type="email"]').first().focus()
    assertEquals(await page.locator(RAIL).getAttribute("aria-busy"), "true")
    gate.resolve()
    await page.locator(SITE_INPUT).waitFor({ timeout: WAIT_MS })
    await page.close()
  }))
