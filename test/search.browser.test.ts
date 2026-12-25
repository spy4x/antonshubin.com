// Browser-driven guards for #485: desktop rail & phone tab bar search
// triggers, Ctrl+K & `/` hotkeys, Escape focus return, <mark> highlighting,
// no-results fallback + analytics event, 404 search button, zero CSP
// violations, the no-JS 404 and /search pages, zero axe-core violations, and zero horizontal overflow at 390px and 1440px.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { AxeBuilder } from "@axe-core/playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  settleTransitions,
  WAIT_MS,
} from "./browser.ts"
import { BOOK_LABEL } from "../lib/nav.ts"

const DESKTOP = { width: 1440, height: 900 }
const MOBILE = { width: 390, height: 844 }

async function checkAxeAndOverflow(
  page: Awaited<ReturnType<typeof newPage>>,
  label: string,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > globalThis.innerWidth,
  )
  assert(!overflow, `${label}: horizontal overflow`)
  await settleTransitions(page)
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
  assertEquals(
    results.violations.map((v) => `${v.id}: ${v.help}`),
    [],
    `${label}: axe violations`,
  )
}

/** Classes in the open dialog that no stylesheet rule styles (a missing `@source inline`). */
function unstyledClasses(
  page: Awaited<ReturnType<typeof newPage>>,
): Promise<string[]> {
  return page.evaluate(() => {
    let selectors = ""
    const walk = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        selectors += (rule as CSSStyleRule).selectorText ?? ""
        const nested = (rule as CSSGroupingRule).cssRules
        if (nested) walk(nested)
      }
    }
    for (const sheet of Array.from(document.styleSheets)) walk(sheet.cssRules)
    const dialog = document.querySelector("dialog[open]")!
    const classes = [dialog, ...Array.from(dialog.querySelectorAll("*"))]
      .flatMap((el) => Array.from(el.classList))
    return [...new Set(classes)].filter((c) =>
      !selectors.includes("." + CSS.escape(c))
    ).sort()
  })
}

Deno.test("site search works across desktop, mobile, hotkeys, CSP, analytics and a11y", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  const browser = await launchChromium()
  // Axe needs a context of its own, not the implicit one `browser.newPage` makes.
  const axePage = async (viewport: typeof DESKTOP) =>
    await (await browser.newContext({ viewport, serviceWorkers: "block" }))
      .newPage()
  try {
    // 1. Desktop 1440px: rail trigger, Ctrl+K, `/`, CSP, queries, <mark>,
    //    no-results fallback + analytics event, Escape focus return, axe.
    const page = await axePage(DESKTOP)
    const cspViolations: string[] = []
    await page.addInitScript(() => {
      ;(globalThis as unknown as { __csp: string[] }).__csp = []
      document.addEventListener("securitypolicyviolation", (e) => {
        ;(globalThis as unknown as { __csp: string[] }).__csp.push(
          `${e.violatedDirective} ${e.blockedURI}`,
        )
      })
      ;(globalThis as unknown as {
        __events: Array<{ name: string; data?: Record<string, string> }>
      }).__events = []
      ;(globalThis as unknown as {
        umami: {
          track: (name: string, data?: Record<string, string>) => void
        }
      }).umami = {
        track: (name, data) => {
          ;(globalThis as unknown as {
            __events: Array<{ name: string; data?: Record<string, string> }>
          }).__events.push({ name, data })
        },
      }
    })

    await page.goto(`${site.origin}/`, { waitUntil: "networkidle" })

    // Desktop rail Search is visible under portrait, tab-only Search is hidden.
    const railSearch = page.locator(
      '[data-e2e="rail-shell-top"] a[data-nav-search]',
    )
    assert(await railSearch.isVisible(), "desktop rail Search not visible")
    const hiddenTab = page.locator(
      '[data-e2e="rail-shell-rail"] a[data-nav-search-tab]',
    )
    assert(!(await hiddenTab.isVisible()), "tab-only Search visible on desktop")

    // Open via Ctrl+K.
    await page.keyboard.press("Control+k")
    const dialog = page.locator("dialog[open]")
    await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
    const input = dialog.locator("input")
    await input.waitFor({ state: "visible", timeout: WAIT_MS })

    // The page a query is after is among the first three rows, and shows why.
    const options = dialog.locator('[role="option"]')
    for (
      const [query, row, why] of [
        ["react native", "How I work", "react native app"],
        ["mvp cost", "SaaS MVP", "mvp cost"],
        ["аудит кода", "Code & security audit", "аудит кода"],
      ]
    ) {
      await input.fill(query)
      const hit = options.filter({ hasText: row }).filter({ hasText: why })
      await hit.first().waitFor({ state: "visible", timeout: WAIT_MS })
      const first = await options.allInnerTexts()
      assert(
        first.slice(0, 3).some((text) =>
          text.includes(row) && text.includes(why)
        ),
        `"${query}": ${row} not in the first three rows: ${
          first.slice(0, 3).join(" | ")
        }`,
      )
    }
    await input.fill("smatlite")
    await options.filter({ hasText: "SmartLite" }).locator("mark").first()
      .waitFor({
        state: "visible",
        timeout: WAIT_MS,
      })
    // One dialog holds the search, whatever opened it.
    assertEquals(await page.locator("dialog[open]").count(), 1)
    assertEquals(await page.locator('[role="combobox"]').count(), 1)

    // Axe on open palette (with results showing).
    await input.fill("saas")
    await page.waitForSelector('dialog[open] [role="option"]', {
      timeout: WAIT_MS,
    })
    assertEquals(await unstyledClasses(page), [], "palette classes with no CSS")
    await checkAxeAndOverflow(page, "open palette (desktop)")

    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })

    // One no-match session: both fallbacks, and exactly one event with the query capped.
    // The session above reports a moment after its dialog closes.
    await page.waitForFunction(
      () =>
        (globalThis as unknown as { __events: unknown[] }).__events.length > 0,
      undefined,
      { timeout: WAIT_MS },
    )
    await page.evaluate(() => {
      ;(globalThis as unknown as { __events: unknown[] }).__events.length = 0
    })
    await page.keyboard.press("Control+k")
    await input.fill("z".repeat(300))
    // Both are also listed before anything is typed, so wait for the other rows
    // to go: an Escape before the search has answered reports nothing.
    await page.waitForFunction(
      () =>
        document.querySelectorAll('dialog[open] [role="option"]').length === 2,
      undefined,
      { timeout: WAIT_MS },
    )
    const fallback = await options.allInnerTexts()
    for (const [i, name] of [BOOK_LABEL, "Email me"].entries()) {
      assert(fallback[i].includes(name), `no "${name}" row: ${fallback}`)
    }
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
    await page.waitForFunction(
      () =>
        (globalThis as unknown as { __events: unknown[] }).__events.length > 0,
      undefined,
      { timeout: WAIT_MS },
    )
    const events = await page.evaluate(() =>
      (globalThis as unknown as {
        __events: Array<{ name: string; data?: Record<string, string> }>
      }).__events
    )
    assertEquals(events, [{
      name: "search-no-results",
      data: { query: "z".repeat(64) },
    }])

    // Clicking rail Search opens palette, Escape returns focus to rail Search.
    await railSearch.click()
    await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
    await page.waitForFunction(
      () =>
        document.activeElement?.matches(
          '[data-e2e="rail-shell-top"] a[data-nav-search]',
        ),
      undefined,
      { timeout: WAIT_MS },
    )

    // `/` hotkey opens palette.
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await page.keyboard.press("/")
    await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })

    // A modified or middle click is the browser's: the site leaves it alone.
    // The listener reads the site's decision, then stops the new tab, which
    // headless Chromium does not open every time.
    await page.evaluate(() => {
      const seen: boolean[] = []
      ;(globalThis as unknown as { __prevented: boolean[] }).__prevented = seen
      for (const type of ["click", "auxclick"]) {
        globalThis.addEventListener(type, (event) => {
          seen.push(event.defaultPrevented)
          event.preventDefault()
        })
      }
    })
    await railSearch.click({ modifiers: ["Control"] })
    await railSearch.click({ button: "middle" })
    assertEquals(
      await page.evaluate(() =>
        (globalThis as unknown as { __prevented: boolean[] }).__prevented
      ),
      [false, false],
      "the site took over a modified click",
    )
    assertEquals(await dialog.count(), 0, "a modified click opened the palette")

    // Zero CSP violations across dynamic import + /search.json fetch.
    const violations = await page.evaluate(() =>
      (globalThis as unknown as { __csp: string[] }).__csp
    )
    cspViolations.push(...violations)
    assertEquals(
      cspViolations,
      [],
      `CSP violations during search: ${cspViolations.join("; ")}`,
    )

    // `/` typed in a field is text.
    await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
    const email = page.locator('input[type="email"]').first()
    await email.focus()
    await page.keyboard.press("/")
    assertEquals(await email.inputValue(), "/")
    assertEquals(await dialog.count(), 0, "`/` in a field opened the palette")

    // /blog and /work field-shaped triggers.
    for (const path of ["/blog", "/work"]) {
      await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
      const trigger = page.locator("a[data-search-trigger]").first()
      assert(await trigger.isVisible(), `${path}: search trigger not visible`)
      await trigger.click()
      await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
      await page.keyboard.press("Escape")
      await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
    }

    // On the palette demo's page the keys open the demo alone, and the rail
    // still opens the site search.
    await page.goto(`${site.origin}/tools/preact-components`, {
      waitUntil: "networkidle",
    })
    await page.locator("[data-palette-demo] [aria-haspopup=dialog]").waitFor({
      state: "visible",
      timeout: WAIT_MS,
    })
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await page.keyboard.press("Control+k")
    await dialog.first().waitFor({ state: "visible", timeout: WAIT_MS })
    assertEquals(await dialog.count(), 1, "Ctrl+K opened two palettes")
    assertEquals(await dialog.getByPlaceholder("Search the site…").count(), 0)
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
    await railSearch.click()
    await dialog.getByPlaceholder("Search the site…").waitFor({
      state: "visible",
      timeout: WAIT_MS,
    })
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })

    // /search?q=saas axe + overflow.
    await page.goto(`${site.origin}/search?q=saas`, {
      waitUntil: "networkidle",
    })
    await checkAxeAndOverflow(page, "/search?q=saas (desktop)")

    // 404 page search button pre-fills query.
    await page.goto(`${site.origin}/blog/smartlite-iot`, {
      waitUntil: "networkidle",
    })
    await checkAxeAndOverflow(page, "404 (desktop)")
    const notFoundTrigger = page.locator("a[data-search-trigger]").first()
    await notFoundTrigger.click()
    await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
    const prefilled = await input.inputValue()
    assert(
      prefilled.includes("smartlite"),
      `404 trigger did not prefill query, got: "${prefilled}"`,
    )
    await page.keyboard.press("Escape")
    await page.close()

    // 2. Mobile 390px: tab bar Search, Tools in More, /search & 404 axe.
    const mobile = await axePage(MOBILE)
    await mobile.goto(`${site.origin}/`, { waitUntil: "networkidle" })
    const tabSearch = mobile.locator(
      '[data-e2e="rail-shell-dock"] a[data-nav-search-tab]',
    )
    assert(await tabSearch.isVisible(), "mobile tab bar Search not visible")
    await tabSearch.click()
    const mDialog = mobile.locator("dialog[open]")
    await mDialog.waitFor({ state: "visible", timeout: WAIT_MS })
    await mobile.keyboard.press("Escape")
    await mDialog.waitFor({ state: "hidden", timeout: WAIT_MS })

    // The newsletter command brings its form on screen, below a long list.
    await tabSearch.click()
    await mDialog.locator("input").fill("subscribe")
    await mDialog.locator('[role="option"]').filter({
      hasText: "Subscribe to the newsletter",
    }).click()
    await mobile.waitForURL(/\/blog#/, { timeout: WAIT_MS })
    await mobile.waitForFunction(
      () => {
        const top = document.querySelector('main input[type="email"]')
          ?.getBoundingClientRect().top ?? -1
        return top > 0 && top < innerHeight
      },
      undefined,
      { timeout: WAIT_MS },
    )

    await mobile.goto(`${site.origin}/search?q=saas`, {
      waitUntil: "networkidle",
    })
    await checkAxeAndOverflow(mobile, "/search?q=saas (mobile)")

    await mobile.goto(`${site.origin}/blog/smartlite-iot`, {
      waitUntil: "networkidle",
    })
    await checkAxeAndOverflow(mobile, "404 (mobile)")
    await mobile.close()

    // 3. Without /search.json the palette still offers its commands, and says what failed.
    const offline = await newPage(browser, { viewport: DESKTOP })
    await offline.route("**/search.json", (route) => route.abort())
    await offline.goto(`${site.origin}/`, { waitUntil: "networkidle" })
    await offline.keyboard.press("Control+k")
    const offlineDialog = offline.locator("dialog[open]")
    await offlineDialog.locator('[role="option"]').filter({
      hasText: BOOK_LABEL,
    }).waitFor({
      state: "visible",
      timeout: WAIT_MS,
    })
    await offlineDialog.locator("input").fill("saas")
    await offlineDialog.getByText("Couldn't load search results").first()
      .waitFor({
        state: "visible",
        timeout: WAIT_MS,
      })
    await offline.close()

    // 4. JavaScript off: a misspelled post URL lists the post, and /search works.
    const noJs = await newPage(browser, {
      viewport: MOBILE,
      javaScriptEnabled: false,
    })
    const notFound = await noJs.goto(
      `${site.origin}/blog/how-much-does-a-saas-mvp-cots`,
    )
    assertEquals(notFound?.status(), 404)
    const main = noJs.locator("main")
    await main.locator('a[href="/blog/how-much-does-a-saas-mvp-cost"]').first()
      .waitFor({
        state: "visible",
        timeout: WAIT_MS,
      })
    await noJs.goto(`${site.origin}/search`)
    await noJs.locator("#site-search-input").fill("woodpecker secrets")
    await noJs.locator("#site-search-input").press("Enter")
    await noJs.waitForURL(/\/search\?q=woodpecker/, { timeout: WAIT_MS })
    await noJs.locator('main a[href^="/blog/self-hosted-ci-with-woodpecker"]')
      .first().waitFor({
        state: "visible",
        timeout: WAIT_MS,
      })
    await noJs.close()
  } finally {
    await browser.close()
    await site.stop()
  }
})

/** Opens search (Ctrl+K, or a click on `opener`), types and picks a row. */
async function choose(
  page: Awaited<ReturnType<typeof newPage>>,
  opener: string | null,
  query: string,
  row: string,
): Promise<void> {
  const dialog = page.locator("dialog[open]")
  if (opener === null) await page.keyboard.press("Control+k")
  else await page.locator(opener).first().click()
  await dialog.locator("input").fill(query)
  await dialog.locator('[role="option"]').filter({ hasText: row }).first()
    .click({ timeout: WAIT_MS })
  await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
  // Two frames: the dialog's close event, which returns focus, comes a frame late.
  await page.evaluate(() =>
    new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done))
    )
  )
}

/** `#id` wears a focused link's ring, whole, with no sideways scroll. */
async function assertRing(
  page: Awaited<ReturnType<typeof newPage>>,
  id: string,
  label: string,
): Promise<void> {
  const seen = await page.evaluate((id) => {
    const probe = document.body.appendChild(document.createElement("span"))
    probe.style.color = "var(--color-ring)"
    const ring = getComputedStyle(probe).color
    probe.remove()
    const target = document.getElementById(id)!
    const style = getComputedStyle(target)
    const { left, right, top } = target.getBoundingClientRect()
    return {
      outline: [
        style.outlineStyle,
        style.outlineWidth,
        style.outlineOffset,
        style.outlineColor,
      ],
      ring,
      // The ring reaches 3px (1px offset, 2px line) past the box.
      whole: top >= 3 && left >= 3 && right <= innerWidth - 3 &&
        document.documentElement.scrollWidth <= innerWidth,
    }
  }, id)
  assertEquals(
    seen.outline,
    ["solid", "2px", "1px", seen.ring],
    `${label}: #${id} does not wear the focus ring`,
  )
  assert(seen.whole, `${label}: the ring of #${id} is cut off or scrolls`)
}

Deno.test("without a calendar, the brief command focuses the brief with the focus ring", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  const browser = await launchChromium()
  try {
    await Promise.all([DESKTOP, MOBILE].map(async (viewport) => {
      const page = await newPage(browser, { viewport })
      await page.goto(`${site.origin}/book`, { waitUntil: "networkidle" })
      await choose(page, null, "brief", "Send a written brief")
      const label = `/book without a calendar at ${viewport.width}px`
      assertEquals(
        await page.evaluate(() => document.activeElement?.id),
        "brief",
        `${label}: focus is not on the brief`,
      )
      await assertRing(page, "brief", label)
      await page.close()
    }))
  } finally {
    await browser.close()
    await site.stop()
  }
})

Deno.test("choosing a result further down the open page scrolls to it, and closing search keeps the place", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  const browser = await launchChromium()
  try {
    const post = "/blog/self-hosted-ci-with-woodpecker"
    // Page (null: stay, and jump again), what opens the dialog, what is typed,
    // the row chosen, the id it leads to.
    const jumps = [
      ["/book", null, "brief", "Send a written brief", "brief-heading"],
      ["/blog", null, "newsletter", "Subscribe to", "newsletter-heading"],
      [
        "/blog",
        "main [data-search-trigger]",
        "newsletter",
        "Subscribe to",
        "newsletter-heading",
      ],
      [null, null, "newsletter", "Subscribe to", "newsletter-heading"],
      [post, null, "what you get", "What you get", "what-you-get"],
      // A tap or click on the search button: no `:focus-visible` on the target.
      [
        post,
        "[data-nav-search]:visible",
        "what you get",
        "What you get",
        "what-you-get",
      ],
    ] as const
    await Promise.all([DESKTOP, MOBILE].map(async (viewport) => {
      const page = await newPage(browser, { viewport })
      const dialog = page.locator("dialog[open]")
      const scrollY = () => page.evaluate(() => Math.round(globalThis.scrollY))
      for (const [path, opener, query, row, id] of jumps) {
        const label = `${path ?? "again"} at ${viewport.width}px, ${
          opener ?? "Ctrl+K"
        }`
        if (path === null) await page.evaluate(() => globalThis.scrollTo(0, 0))
        else {
          await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        }
        await choose(page, opener, query, row)
        const seen = await page.evaluate((id) => {
          const { top } = document.getElementById(id)!.getBoundingClientRect()
          return {
            top,
            height: innerHeight,
            focused: document.activeElement?.id,
          }
        }, id)
        assert(
          seen.top >= 0 && seen.top < seen.height,
          `${label}: #${id} is not on screen, its top is at ${seen.top}`,
        )
        assert(await scrollY() > 0, `${label}: the page did not scroll`)
        assertEquals(seen.focused, id, `${label}: focus is not on the target`)
        await assertRing(page, id, label)
        assert(
          Math.round(seen.top) >= 16,
          `${label}: #${id} has no space above it, its top is at ${seen.top}`,
        )
      }

      await page.evaluate(() => globalThis.scrollTo(0, 3000))
      const before = await scrollY()
      assert(before > 1000, "the post is too short to scroll")
      await page.keyboard.press("Control+k")
      await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
      const open = await scrollY()
      await page.keyboard.press("Escape")
      await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
      assertEquals(
        [open, await scrollY()],
        [before, before],
        `${viewport.width}px: search moved the page behind it`,
      )
      await page.close()
    }))
  } finally {
    await browser.close()
    await site.stop()
  }
})
