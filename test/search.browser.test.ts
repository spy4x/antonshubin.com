// Browser-driven guards for #485: desktop rail & phone tab bar search
// triggers, Ctrl+K & `/` hotkeys, Escape focus return, <mark> highlighting,
// no-results fallback + analytics event, 404 search button, zero CSP
// violations (including dynamic import of arktype check module), zero axe-core
// violations, and zero horizontal overflow at 390px and 1440px.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { AxeBuilder } from "@axe-core/playwright"
import { startSite } from "./harness.ts"
import { launchChromium, newPage, WAIT_MS } from "./browser.ts"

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
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
  assertEquals(
    results.violations.map((v) => `${v.id}: ${v.help}`),
    [],
    `${label}: axe violations`,
  )
}

Deno.test("site search works across desktop, mobile, hotkeys, CSP, analytics and a11y", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  const browser = await launchChromium()
  try {
    // 1. Desktop 1440px: rail trigger, Ctrl+K, `/`, CSP, queries, <mark>,
    //    no-results fallback + analytics event, Escape focus return, axe.
    const page = await newPage(browser, { viewport: DESKTOP })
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

    // Verify key queries return hits with <mark> highlight.
    for (
      const query of ["saas", "self-hosting", "аудит кода", "mvp cost", "CTO"]
    ) {
      await input.fill(query)
      await dialog.locator("mark").first().waitFor({
        state: "visible",
        timeout: WAIT_MS,
      })
      const marks = await dialog.locator("mark").count()
      assert(marks > 0, `query "${query}" rendered no <mark> highlight`)
    }

    // Axe on open palette (with results showing).
    await input.fill("saas")
    await page.waitForSelector('dialog[open] [role="option"]', {
      timeout: WAIT_MS,
    })
    await checkAxeAndOverflow(page, "open palette (desktop)")

    // No-results fallback + search-no-results event.
    await input.fill("zzzzznonexistent999")
    await page.waitForTimeout(300)
    const dialogText = await dialog.innerText()
    assert(
      dialogText.includes("Email me") || dialogText.includes("Book a free"),
      `no-results fallback missing: ${dialogText}`,
    )
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })

    const events = await page.evaluate(() =>
      (globalThis as unknown as {
        __events: Array<{ name: string; data?: Record<string, string> }>
      }).__events
    )
    assert(
      events.some((e) => e.name === "search-no-results" && e.data?.query),
      `expected search-no-results event, got: ${JSON.stringify(events)}`,
    )

    // Clicking rail Search opens palette, Escape returns focus to rail Search.
    await railSearch.click()
    await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
    await page.waitForTimeout(100)
    const focusedIsRailSearch = await page.evaluate(() =>
      document.activeElement?.matches(
        '[data-e2e="rail-shell-top"] a[data-nav-search]',
      ) ?? false
    )
    assert(focusedIsRailSearch, "Escape did not return focus to rail Search")

    // `/` hotkey opens palette.
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await page.keyboard.press("/")
    await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })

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
    const mobile = await newPage(browser, { viewport: MOBILE })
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

    await mobile.goto(`${site.origin}/search?q=saas`, {
      waitUntil: "networkidle",
    })
    await checkAxeAndOverflow(mobile, "/search?q=saas (mobile)")

    await mobile.goto(`${site.origin}/blog/smartlite-iot`, {
      waitUntil: "networkidle",
    })
    await checkAxeAndOverflow(mobile, "404 (mobile)")
    await mobile.close()
  } finally {
    await browser.close()
    await site.stop()
  }
})
