// Shared setup for the browser-driven tests (test/**/*.browser.test.ts, run by
// deno.json's test:browser task through scripts/browser-shard.ts) — every one
// launches Chromium through the same pinned Playwright version. An upgrade
// changes that version here, in deno.json's import map and in the Playwright
// image tag in .woodpecker/woodpecker.yml (docs/testing.md cites it too). See docs/testing.md "Browser-driven tests"
// for why these tests need Chromium and their own `-A` task instead of the
// plain `deno task test` glob.
import { chromium } from "playwright"
import type { Browser, BrowserContextOptions, Page } from "playwright"

/**
 * Must match the `"playwright"` entry in deno.json's import map and the
 * Playwright image tag in .woodpecker/woodpecker.yml — on a mismatch the image holds a
 * different Chromium build than the one these tests launch.
 */
export const PLAYWRIGHT_VERSION = "1.63.0"

/**
 * Launches Chromium, or throws an error naming the exact install command,
 * so a missing browser fails the build instead of silently skipping the
 * test that called this.
 */
export async function launchChromium(): Promise<Browser> {
  try {
    // CI (Woodpecker, the Playwright image) runs this container as root, and
    // Chromium's own sandbox refuses to start as root without this flag.
    // Harmless here: the browser only ever loads the site the calling test
    // just booted, never third-party content.
    return await chromium.launch({ args: ["--no-sandbox"] })
  } catch (cause) {
    const installCmd =
      `deno run -A npm:playwright@${PLAYWRIGHT_VERSION} install --with-deps chromium`
    const reason = cause instanceof Error ? cause.message : String(cause)
    throw new Error(
      `chromium.launch() failed — no compatible Chromium build found. ` +
        `Install one with \`${installCmd}\` ` +
        `(see docs/testing.md "Rendered-page tests" for why this test needs its ` +
        `own task). Original error: ${reason}`,
      { cause },
    )
  }
}

/**
 * Opens a page with service workers blocked. The site used to register
 * `/sw.js` on every page, and that worker reloaded the page once it took
 * control, which landed mid-test and failed the next `page.evaluate` with
 * "Execution context was destroyed" (#219). The site registers no worker
 * any more (#285); blocking keeps any future one out of tests that are not
 * about it. Every browser test that isn't about the service worker opens its
 * pages through this; test/sw-retired.browser.test.ts is, and uses
 * `browser.newContext()`.
 */
export function newPage(
  browser: Browser,
  options: BrowserContextOptions = {},
): Promise<Page> {
  return browser.newPage({ ...options, serviceWorkers: "block" })
}

/**
 * How long a browser test waits for something that should happen: a navigation,
 * a click that must hit its target, a focus move. Playwright's own default is
 * 30 s, but a bare 2-5 s on one call is what failed under CPU load: the page
 * was only slow, and the timeout threw, so the test's `finally` closed the
 * browser mid-wait. Use this for any wait on an expected event; a wait that
 * proves something does NOT happen is a fixed sleep, not a timeout.
 */
export const WAIT_MS = 30_000

/**
 * Starts recording what can stop a page from hydrating: uncaught script
 * errors, failed requests and responses of 400 or more from `origin`. Call it
 * before `goto` and pass the list to {@link waitUntilReady}, so a hydration
 * timeout names its cause.
 */
export function watchProblems(page: Page, origin: string): string[] {
  const problems: string[] = []
  page.on("pageerror", (error) => problems.push(`error: ${error.message}`))
  page.on("requestfailed", (request) => {
    problems.push(`failed: ${request.url()} ${request.failure()?.errorText}`)
  })
  page.on("response", (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) {
      problems.push(`${response.status()}: ${response.url()}`)
    }
  })
  return problems
}

/**
 * Waits up to {@link WAIT_MS} until `selector` matches a visible element,
 * which the caller picks to exist only once the island behind it has
 * hydrated (an enabled control, a control the island un-hides).
 * `waitUntil: "networkidle"` is not that signal: it means 500 ms without
 * requests, not that the island's code has run (#652, #671). On a timeout the
 * error lists the page's `problems` from {@link watchProblems}, so it tells a
 * slow page from one whose scripts failed.
 */
export async function waitUntilReady(
  page: Page,
  selector: string,
  problems: string[],
): Promise<void> {
  try {
    await page.locator(selector).first().waitFor({
      state: "visible",
      timeout: WAIT_MS,
    })
  } catch (error) {
    throw new Error(
      `${selector} was not ready within ${WAIT_MS}ms; the page's problems: ${
        problems.join("; ") || "none"
      }`,
      { cause: error },
    )
  }
}

/** One `umami.track()` call the page made: the event name and its data, if any. */
export type TrackedCall = [string, Record<string, string>?]

/**
 * Stands in for Umami's tracker on `page` before any page script runs, so a
 * test can read back every `umami.track()` call with `trackedCalls()`. The
 * site loads no real tracker in tests (no `UMAMI_URL`), so nothing else
 * defines `window.umami`.
 */
export async function recordUmami(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const calls: unknown[][] = []
    const g = globalThis as unknown as {
      umami: { track: (...args: unknown[]) => void }
      __umamiCalls: unknown[][]
    }
    g.__umamiCalls = calls
    g.umami = { track: (...args: unknown[]) => calls.push(args) }
  })
}

/** Every `umami.track()` call recorded by `recordUmami()` so far. */
export function trackedCalls(page: Page): Promise<TrackedCall[]> {
  return page.evaluate(() =>
    (globalThis as unknown as { __umamiCalls: TrackedCall[] }).__umamiCalls
  )
}
