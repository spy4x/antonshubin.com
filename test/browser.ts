// Shared setup for the browser-driven tests (**/*.browser.test.ts, run by
// deno.json's test:browser task through scripts/browser-shard.ts) — every one
// launches Chromium through the same pinned Playwright version. An upgrade
// changes that version here, in deno.json's import map and in the Playwright
// image tag in both CI files, .woodpecker/woodpecker.yml and
// .github/workflows/browser.yml (docs/testing.md cites it too). See docs/testing.md "Browser-driven tests"
// for why these tests need Chromium and their own `-A` task instead of the
// plain `deno task test` glob.
import { chromium } from "playwright"
import type {
  Browser,
  BrowserContextOptions,
  Page,
  PageScreenshotOptions,
} from "playwright"
import { encodeBase64 } from "jsr:@std/encoding@^1.0.0/base64"

/** The site's Parchment, the focus ring's colour (`--color-ring`). */
export const PARCHMENT = [0xef, 0xeb, 0xe2]

/** The site's Ink, the dark line a focus ring pairs with Parchment. */
export const INK = [0x15, 0x12, 0x0f]

/** The share of pixels in a PNG screenshot within 24 per channel of `rgb`, decoded on a canvas in `page`. */
export async function colourShare(
  page: Page,
  png: Uint8Array,
  rgb: number[],
): Promise<number> {
  const url = `data:image/png;base64,${encodeBase64(new Uint8Array(png))}`
  return await page.evaluate(async ([src, ring]) => {
    const img = new Image()
    img.src = src as string
    await img.decode()
    const canvas = document.createElement("canvas")
    canvas.width = img.width
    canvas.height = img.height
    const context = canvas.getContext("2d")!
    context.drawImage(img, 0, 0)
    const { data } = context.getImageData(0, 0, img.width, img.height)
    let near = 0
    for (let i = 0; i < data.length; i += 4) {
      if (
        (ring as number[]).every((c, k) => Math.abs(data[i + k] - c) <= 24)
      ) near++
    }
    return near / (data.length / 4)
  }, [url, rgb] as const)
}

/** What {@link ringSides} returns for a ring nothing cuts off. */
export const WHOLE_RING = { left: true, right: true, top: true, bottom: true }

/**
 * Which sides of the focused element's ring are drawn in Parchment: 2px wide
 * and 2px off the element, the site's ring. A side an `overflow: hidden`
 * ancestor cuts off, or one in another colour, is `false`.
 */
export async function ringSides(page: Page): Promise<typeof WHOLE_RING> {
  const { x, y, right, bottom } = await page.evaluate(async () => {
    const focused = document.activeElement!
    // Scrolling draws `content-visibility: auto` sections, which moves the
    // element for a few frames: measure once it has held still for five.
    let box = focused.getBoundingClientRect()
    for (let frame = 0, still = 0; frame < 120 && still < 5; frame++) {
      focused.scrollIntoView({ block: "center" })
      await new Promise((done) => requestAnimationFrame(done))
      const now = focused.getBoundingClientRect()
      still = now.y === box.y && now.x === box.x ? still + 1 : 0
      box = now
    }
    return { x: box.x, y: box.y, right: box.right, bottom: box.bottom }
  })
  const midX = Math.round((x + right) / 2) - 4
  const midY = Math.round((y + bottom) / 2) - 4
  const drawn = async (clip: PageScreenshotOptions["clip"]) =>
    await colourShare(page, await page.screenshot({ clip }), PARCHMENT) >= 0.5
  return {
    left: await drawn({ x: Math.round(x) - 4, y: midY, width: 2, height: 8 }),
    right: await drawn({
      x: Math.round(right) + 2,
      y: midY,
      width: 2,
      height: 8,
    }),
    top: await drawn({ x: midX, y: Math.round(y) - 4, width: 8, height: 2 }),
    bottom: await drawn({
      x: midX,
      y: Math.round(bottom) + 2,
      width: 8,
      height: 2,
    }),
  }
}

/**
 * Must match the `"playwright"` entry in deno.json's import map and the
 * Playwright image tag in the CI files — on a mismatch the image holds a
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
    // CI (the Playwright image) runs this container as root, and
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
 * browser mid-wait. Use this for any wait on an expected event. A proof that
 * something does NOT happen waits for a later event instead (`rendered`).
 */
export const WAIT_MS = 30_000

/**
 * Returns once the page has drawn two more frames, each followed by a task of
 * its own: what the last action changed is laid out, and Preact's effects,
 * which follow a frame, have run. For a check that nothing happens.
 */
export function rendered(page: Page): Promise<void> {
  return page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) {
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
    }
  })
}

/**
 * Starts recording what can stop a page from hydrating: uncaught script
 * errors, failed requests (not ones the page or a navigation cancelled) and
 * responses of 400 or more from `origin`. Call it
 * before `goto` and pass the list to {@link waitUntilReady}, so a hydration
 * timeout names its cause. The listeners go on a page once; a later call for
 * the same page empties and returns the same list, so it holds only what
 * happened since that call, never an earlier load's problems.
 */
export function watchProblems(page: Page, origin: string): string[] {
  const watched = watchedPages.get(page)
  if (watched) {
    watched.origin = origin
    watched.problems.length = 0
    return watched.problems
  }
  const state = { origin, problems: [] as string[] }
  watchedPages.set(page, state)
  const { problems } = state
  page.on("pageerror", (error) => problems.push(`error: ${error.message}`))
  page.on("requestfailed", (request) => {
    const error = request.failure()?.errorText
    // A request the page or a navigation cancelled is not a failure.
    if (error !== "net::ERR_ABORTED") {
      problems.push(`failed: ${request.url()} ${error}`)
    }
  })
  page.on("response", (response) => {
    if (response.url().startsWith(state.origin) && response.status() >= 400) {
      problems.push(`${response.status()}: ${response.url()}`)
    }
  })
  return problems
}

/** Each page {@link watchProblems} listens on, with its origin and list. */
const watchedPages = new WeakMap<Page, { origin: string; problems: string[] }>()

/**
 * Waits up to {@link WAIT_MS} until `selector` matches a visible element (or,
 * with `state: "attached"`, any element, for a control the page keeps
 * visually hidden), which the caller picks to exist only once the island
 * behind it has hydrated (an enabled control, a control the island un-hides).
 * `waitUntil: "networkidle"` is not that signal: it means 500 ms without
 * requests, not that the island's code has run (#652, #671). On a timeout the
 * error lists the page's `problems` from {@link watchProblems}, so it tells a
 * slow page from one whose scripts failed.
 */
export async function waitUntilReady(
  page: Page,
  selector: string,
  problems: string[],
  state: "visible" | "attached" = "visible",
): Promise<void> {
  try {
    await page.locator(selector).first().waitFor({ state, timeout: WAIT_MS })
  } catch (error) {
    throw notReady(selector, problems, error)
  }
}

/**
 * Waits up to {@link WAIT_MS} until the first element `selector` matches has
 * its island's `data-hydrated` marker, on the element itself or an ancestor
 * (`useHydrated()`, set once the island's handlers are attached), for a
 * control whose markup does not change when it hydrates (a form, a link the
 * island turns into a button). The server HTML never has the marker. On a
 * timeout the error lists the page's `problems`, as {@link waitUntilReady}
 * does.
 */
export async function waitUntilHydrated(
  page: Page,
  selector: string,
  problems: string[],
): Promise<void> {
  try {
    await page.waitForFunction(
      (selector) => {
        return Boolean(
          document.querySelector(selector)?.closest("[data-hydrated]"),
        )
      },
      selector,
      { timeout: WAIT_MS },
    )
  } catch (error) {
    throw notReady(selector, problems, error)
  }
}

/** The error {@link waitUntilReady} and {@link waitUntilHydrated} throw. */
export function notReady(selector: string, problems: string[], cause: unknown) {
  return new Error(
    `${selector} was not ready within ${WAIT_MS}ms; the page's problems: ${
      problems.join("; ") || "none"
    }`,
    { cause },
  )
}

/**
 * Ends every CSS transition on `page`, so an axe run reads final colours. Call
 * it right before a run with the colour-contrast rule: in a section
 * `content-visibility: auto` skips, a transition can stay at its start for as
 * long as the page is open, for example on a Book button styled after its
 * first paint (#1083). The sheet that ends them is removed again.
 */
export function settleTransitions(page: Page): Promise<void> {
  return page.evaluate(() => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync("*,*::before,*::after{transition:none!important}")
    document.adoptedStyleSheets.push(sheet)
    // The transitions end only once the style is read.
    for (const el of document.querySelectorAll("*")) getComputedStyle(el).color
    document.adoptedStyleSheets = document.adoptedStyleSheets
      .filter((other) => other !== sheet)
  })
}

/**
 * Matches `<body>` once no copy button on the page is disabled: `CopyButton`
 * renders disabled and enables itself after it hydrates, and marks its button
 * with `data-copy-button`. Wait for it with {@link waitUntilReady} before an
 * axe run, since axe's contrast rule skips disabled controls. A page without
 * copy buttons matches at once.
 */
export const COPY_BUTTONS_READY = `body:not(:has([data-copy-button]:disabled))`

/**
 * Matches once the library's `ScreenTour` has hydrated: it then takes every
 * panel but the selected one out of the Tab order, which the server markup
 * does not. The panel is hidden, so wait for it with `state: "attached"`.
 */
export const SCREEN_TOUR_READY = `[role="tabpanel"][tabindex="-1"]`

/** One `umami.track()` call the page made: the event name and its data, if any. */
export type TrackedCall = [string, Record<string, string>?]

/**
 * Stands in for Umami's tracker on `page` before any page script runs, so a
 * test can read back every `umami.track()` call with `trackedCalls()`. Most
 * tests set no `UMAMI_URL`, so no tracker loads and nothing else defines
 * `window.umami`.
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
