// Browser-driven guard for issue #157: after the lead form's `/api/lead`
// submit succeeds, a screen reader must be told, the two `inert` panels
// (islands/LeadForm.tsx) must swap — the form panel becomes inert, the
// success panel stops being inert — and the page must not visibly jump while
// that happens. None of that is visible in the server-rendered HTML the other
// rendered-page tests read (the form there has never succeeded), so it needs
// a real browser driving real hydrated JS.
//
// Runs under its own task, `deno task test:browser`, with its own permission
// set — see docs/testing.md "Rendered-page tests" for why this file is excluded
// from the plain `deno task test` glob instead of widening that task's
// permissions for every test file.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { UUID_V7_PATTERN } from "@spy4x/platform/universal/uuid"
import type { Browser, Page, Route } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  recordUmami,
  rendered,
  ringSides,
  trackedCalls,
  WAIT_MS,
  waitUntilHydrated,
  watchProblems,
  WHOLE_RING,
} from "./browser.ts"
import { catalogItem } from "../lib/catalog.ts"
import { EMAIL_ADDRESS } from "../lib/profiles.ts"
import { createLeadOutbox } from "../lib/lead-outbox.ts"
import { createLeadStore } from "../lib/lead-store.ts"
import { leadOutbox } from "../lib/site-outbox.ts"
import { handler } from "../routes/api/lead.ts"
import { fakeRelay, fakeSender, recordingLog } from "./fake-mail.ts"

const FOCUS_TIMEOUT_MS = WAIT_MS
const SUBMIT_SELECTOR = '[data-lead-form] button[type="submit"]'

/** Opens `url` and waits until the lead form enables submission. */
async function openLeadForm(page: Page, url: string): Promise<void> {
  const problems = watchProblems(page, new URL(url).origin)
  await page.goto(url, { waitUntil: "networkidle" })
  await waitUntilHydrated(page, "[data-lead-form] form", problems)
}

/**
 * True if the element matched by `selector` has the `inert` IDL property set,
 * read as a live DOM property rather than an HTML attribute string — Preact
 * reflects the boolean `inert` prop directly onto the element, so reading the
 * attribute back would miss a hydration-time toggle that never touches the
 * markup.
 */
function isInert(page: Page, selector: string): Promise<boolean> {
  return page.$eval(selector, (el) => (el as HTMLElement).inert)
}

/**
 * Scrolls so the submit button sits at the very bottom edge of the viewport.
 * The scroll jump this test guards against only shows up when the button
 * (and the collapsed success panel right after it) starts at the bottom of
 * the screen — with the button mid-viewport there's already room to reveal
 * the panel without any scrolling, so `focus()` never needs to move the page
 * and a dropped `preventScroll` goes unnoticed. This is done with
 * `window.scrollBy` inside `page.evaluate`, not a Playwright scroll helper,
 * so the position is exact and nothing auto-corrects it afterwards.
 */
async function scrollSubmitButtonToViewportBottom(page: Page): Promise<void> {
  await page.locator(SUBMIT_SELECTOR).evaluate((el) => {
    globalThis.scrollBy(
      0,
      el.getBoundingClientRect().bottom - globalThis.innerHeight,
    )
  })
}

/**
 * Clicks the submit button via `element.click()` inside `page.evaluate`,
 * instead of Playwright's own `locator.click()`. Playwright's click scrolls
 * its target into view as part of its actionability checks — which would
 * silently undo the positioning `scrollSubmitButtonToViewportBottom` just
 * did (confirmed: at 390x844, `page.click()` scrolls even against the fixed,
 * already-correct main branch). A plain DOM `click()` fires the same
 * `onSubmit` handler without touching scroll position at all.
 */
async function clickSubmitButtonWithoutScrolling(page: Page): Promise<void> {
  await page.locator(SUBMIT_SELECTOR).evaluate((el) => {
    ;(el as HTMLElement).click()
  })
}

/**
 * Starts sampling `window.scrollY` on every animation frame, until
 * `readScrollSamples()`, into `window.__scrollSamples`. Call right
 * before the click so the very first frames — where an unguarded `.focus()`
 * yanks the page down as the still-collapsed success panel is scrolled into
 * view — are captured.
 */
function startScrollSampling(page: Page): Promise<void> {
  return page.evaluate(() => {
    const samples: number[] = []
    ;(globalThis as unknown as { __scrollSamples: number[] }).__scrollSamples =
      samples
    const tick = () => {
      samples.push(globalThis.scrollY)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

/**
 * The samples up to the end of the panels' CSS transitions, past which no
 * scroll jump can follow.
 */
async function readScrollSamples(page: Page): Promise<number[]> {
  await page.waitForFunction(
    () => !document.getAnimations().some((a) => a instanceof CSSTransition),
    undefined,
    { timeout: WAIT_MS },
  )
  await rendered(page)
  return page.evaluate(() =>
    (globalThis as unknown as { __scrollSamples: number[] }).__scrollSamples
  )
}

Deno.test("lead form announces success, swaps inert panels, and does not scroll", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()

    // Default 1280x720 viewport, deliberately not overridden: it's one of
    // the two sizes (the other being 390x844) confirmed to reproduce the
    // scroll jump against an unfixed heading focus.
    const page: Page = await newPage(browser)
    try {
      await page.route(
        "**/api/lead",
        (route: Route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: true }),
          }),
      )

      // The submit button stays disabled until the island hydrates.
      await openLeadForm(page, `${site.origin}/`)

      assertEquals(
        await isInert(page, "[data-lead-form]"),
        false,
        "form panel must not be inert before submit",
      )
      assertEquals(
        await isInert(page, "[data-lead-success]"),
        true,
        "success panel must be inert before submit",
      )

      await page.fill("#lead-name", "Ada Lovelace")
      await page.fill("#lead-email", "ada@example.com")
      await page.fill("#lead-stack", "Deno + Fresh, looking for a review")

      await scrollSubmitButtonToViewportBottom(page)
      const preSubmitScrollY = await page.evaluate(() => globalThis.scrollY)
      await startScrollSampling(page)
      await clickSubmitButtonWithoutScrolling(page)

      try {
        await page.waitForFunction(
          () => document.activeElement?.id === "lead-success-heading",
          undefined,
          { timeout: FOCUS_TIMEOUT_MS },
        )
      } catch (cause) {
        throw new Error(
          `focus never landed on #lead-success-heading within ` +
            `${FOCUS_TIMEOUT_MS}ms of submit — the success heading's ` +
            `useEffect focus() call in islands/LeadForm.tsx may be missing ` +
            `or broken`,
          { cause },
        )
      }

      // The actual regression guard: with the submit button pinned to the
      // bottom of the viewport, a focus() call without { preventScroll: true }
      // scrolls the page down to the heading's still-collapsed position and
      // back as the success panel expands. Confirmed against this exact test
      // (mutation: drop preventScroll) at all three sizes the bug was found
      // at — 1280x720, 1280x800, 390x844 — and confirmed silent on main and
      // on the fixed code.
      const scrollSamples = await readScrollSamples(page)
      assert(
        scrollSamples.length > 0,
        "no scroll samples were collected — the sampler in the test itself " +
          "never started",
      )
      for (const sample of scrollSamples) {
        assert(
          sample <= preSubmitScrollY,
          `scrollY rose to ${sample} (from ${preSubmitScrollY})`,
        )
      }

      assertEquals(
        await page.evaluate(() => document.activeElement?.id),
        "lead-success-heading",
        "focus must land on the success heading after a successful submit",
      )

      assertEquals(
        await isInert(page, "[data-lead-form]"),
        true,
        "form panel must become inert after a successful submit",
      )
      assertEquals(
        await isInert(page, "[data-lead-success]"),
        false,
        "success panel must stop being inert after a successful submit",
      )

      assert(
        (await page.textContent("#lead-success-heading"))?.includes(
          "Your brief is queued",
        ),
        "the focused heading must carry the success text a screen reader announces",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** RFC 2606 host: the calendar's frame never loads, which these tests don't need. */
const PLACEHOLDER_SCHEDULE_URL = "https://meet.example.com"

/** Fills the three fields (keeping any prefilled brief), submits, and waits for the success heading. */
async function submitBrief(page: Page): Promise<void> {
  await page.fill("#lead-name", "Ada Lovelace")
  await page.fill("#lead-email", "ada@example.com")
  await page.locator("#lead-stack").pressSequentially("Deno + Fresh")
  await clickSubmitButtonWithoutScrolling(page)
  await page.waitForFunction(
    () => document.activeElement?.id === "lead-success-heading",
    undefined,
    { timeout: FOCUS_TIMEOUT_MS },
  )
}

for (const scheduleUrl of ["", PLACEHOLDER_SCHEDULE_URL]) {
  const mode = scheduleUrl ? "on" : "off"
  Deno.test(`the paid confirmation is visible and correctly nested with scheduling ${mode} (#1207)`, async () => {
    const site = await startSite({
      env: { SCHEDULE_URL: scheduleUrl },
    })
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      const page = await newPage(browser, {
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      })
      const problems = watchProblems(page, site.origin)
      await page.route(
        "**/api/lead",
        (route) => route.fulfill({ json: { ok: true } }),
      )
      await page.goto(`${site.origin}/catalog/strategy-call`)
      await page.locator('a[href="/book?service=strategy-call#brief"]').first()
        .press("Enter")
      await page.waitForURL("**/book?service=strategy-call#brief", {
        waitUntil: "networkidle",
      })
      await waitUntilHydrated(page, "[data-lead-form] form", problems)
      assert(
        (await page.inputValue("#lead-stack")).startsWith(
          "About: Should I build this?",
        ),
      )
      await page.focus("#lead-name")
      await page.keyboard.type("Ada Lovelace")
      await page.keyboard.press("Tab")
      await page.keyboard.type("ada@example.com")
      await page.keyboard.press("Tab")
      await page.keyboard.press("Control+End")
      await page.keyboard.type("How do I scale my site?")
      await page.keyboard.press("Tab")
      await page.keyboard.press("Tab")
      await page.keyboard.press("Enter")
      const heading = page.locator("#lead-success-heading:focus")
      await heading.waitFor({ timeout: FOCUS_TIMEOUT_MS })
      await page.waitForFunction(
        () =>
          document.querySelector("[data-lead-success]")?.parentElement
            ?.getAnimations({ subtree: true }).length === 0,
        undefined,
        { timeout: FOCUS_TIMEOUT_MS },
      )
      await heading.evaluate(() =>
        new Promise((resolve) =>
          requestAnimationFrame(() => resolve(undefined))
        )
      )
      assertEquals(
        await heading.evaluate((el) => {
          const { top, bottom } = el.getBoundingClientRect()
          return { tag: el.tagName, visible: top >= 0 && bottom <= innerHeight }
        }),
        { tag: scheduleUrl ? "H3" : "H2", visible: true },
      )
      const success = await page.locator("[data-lead-success]").innerText()
      assert(success.includes("Your request is in"), success)
      assert(
        success.includes(
          "Within one working day, I'll email you a Stripe invoice for $150 and available times for your 60-minute session.",
        ),
        success,
      )
      assert(
        !/free|architectural improvements|calendar/i.test(success),
        success,
      )
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("on the booking page a brief carries its ?service= slug and its success points up to the one calendar", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const posted: unknown[] = []
      await page.route("**/api/lead", (route: Route) => {
        posted.push(route.request().postDataJSON())
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        })
      })
      const slug = "codebase-health-audit"
      await openLeadForm(page, `${site.origin}/book?service=${slug}`)
      const about = `About: ${catalogItem(slug).shortTitle}`
      assert(
        (await page.inputValue("#lead-stack")).startsWith(about),
        `the brief is not prefilled with "${about}"`,
      )

      await submitBrief(page)
      assertEquals(posted.length, 1)
      const body = posted[0] as Record<string, unknown>
      assertEquals(body.service, slug)
      assert(String(body.techStack).startsWith(about))

      assertEquals(
        await page.locator("[data-meet-embed]").count(),
        1,
        "a second calendar appeared after the brief was sent",
      )
      assertEquals(
        await page.locator("[data-lead-success] a[href='#book']").count(),
        1,
        "the success panel does not point up to the calendar",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the home page loads the calendar's script and mounts it only after a successful brief", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      await page.route(
        "**/api/lead",
        (route: Route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: true }),
          }),
      )
      const calendarScripts: string[] = []
      page.on("request", (req) => {
        if (req.url().includes("fresh-island__MeetEmbed")) {
          calendarScripts.push(req.url())
        }
      })
      await openLeadForm(page, `${site.origin}/`)
      assertEquals(
        calendarScripts,
        [],
        "the calendar's script loaded before a submit",
      )
      assertEquals(await page.locator("iframe").count(), 0)
      assertEquals(await page.locator("[data-meet-embed]").count(), 0)

      await submitBrief(page)
      await page.locator("[data-lead-success] [data-meet-embed]").waitFor({
        state: "attached",
      })
      // The calendar's code arrived with the submit, not with the page.
      assert(
        calendarScripts.length > 0,
        "the calendar mounted without fetching its script after the submit",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the booking page's brief refuses to send only the prefilled About line", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      let posts = 0
      await page.route("**/api/lead", (route: Route) => {
        posts++
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        })
      })
      await openLeadForm(
        page,
        `${site.origin}/book?service=codebase-health-audit`,
      )
      await page.fill("#lead-name", "Ada Lovelace")
      await page.fill("#lead-email", "ada@example.com")
      await clickSubmitButtonWithoutScrolling(page)
      const error = page.locator("#lead-stack-error")
      await error.waitFor({ state: "visible" })
      assertEquals(
        await error.innerText(),
        "Tell me what you need help with",
      )
      assertEquals(
        await page.getAttribute("#lead-stack", "aria-invalid"),
        "true",
      )
      assertEquals(posts, 0, "a brief with only the prefill was sent")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The brief events a page sent, in order; the calendar's own are left out. */
async function briefEvents(page: Page) {
  return (await trackedCalls(page)).filter(([name]) => name.startsWith("brief"))
}

Deno.test("a brief counts as sent only once the server accepts it, with its service", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      await recordUmami(page)
      let answer = 500
      await page.route("**/api/lead", (route: Route) =>
        route.fulfill({
          status: answer,
          contentType: "application/json",
          body: JSON.stringify(answer === 200 ? { ok: true } : { error: "x" }),
        }))
      const slug = "codebase-health-audit"
      await openLeadForm(page, `${site.origin}/book?service=${slug}`)
      // The submit button's click is not an event any more.
      assertEquals(
        await page.getAttribute(SUBMIT_SELECTOR, "data-umami-event"),
        null,
        "the submit click is still counted",
      )

      await page.fill("#lead-name", "Ada Lovelace")
      await page.fill("#lead-email", "ada@example.com")
      await page.locator("#lead-stack").pressSequentially("Deno + Fresh")
      await clickSubmitButtonWithoutScrolling(page)
      await page.locator("#lead-form-error").waitFor({ state: "visible" })
      assertEquals(await briefEvents(page), [
        ["brief-error", { reason: "server" }],
      ])
      // Where the visitor found me is optional: the first send went without
      // it. "Other" reveals a text box, and both reach the server (#729).
      assertEquals(await page.locator("#lead-source-other").count(), 0)
      await page.selectOption("#lead-source", "other")
      await page.fill("#lead-source-other", "A podcast")
      const posted = page.waitForRequest("**/api/lead")

      answer = 200
      await clickSubmitButtonWithoutScrolling(page)
      await page.waitForFunction(
        () => document.activeElement?.id === "lead-success-heading",
        undefined,
        { timeout: FOCUS_TIMEOUT_MS },
      )
      assertEquals(await briefEvents(page), [
        ["brief-error", { reason: "server" }],
        ["brief-sent", { service: slug }],
      ])
      const body = (await posted).postDataJSON()
      assertEquals([body.source, body.sourceOther], ["other", "A podcast"])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a brief the form refuses counts as invalid and never as sent", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      await recordUmami(page)
      let posts = 0
      await page.route("**/api/lead", (route: Route) => {
        posts++
        return route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ error: "Invalid email" }),
        })
      })
      // Only the prefilled About line: the form's own check refuses it.
      await openLeadForm(
        page,
        `${site.origin}/book?service=codebase-health-audit`,
      )
      await page.fill("#lead-name", "Ada Lovelace")
      await page.fill("#lead-email", "ada@example.com")
      await clickSubmitButtonWithoutScrolling(page)
      await page.locator("#lead-stack-error").waitFor({ state: "visible" })
      assertEquals(
        posts,
        0,
        "a brief with only the prefill reached the server",
      )
      assertEquals(await briefEvents(page), [
        ["brief-error", { reason: "invalid" }],
      ])

      // The server refusing what was typed (400) is invalid too.
      await page.locator("#lead-stack").pressSequentially("Deno + Fresh")
      await clickSubmitButtonWithoutScrolling(page)
      await page.waitForFunction(() =>
        document.querySelector("#lead-form-error")?.textContent ===
          "Invalid email"
      )
      assertEquals(posts, 1)
      assertEquals(await briefEvents(page), [
        ["brief-error", { reason: "invalid" }],
        ["brief-error", { reason: "invalid" }],
      ])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

const SEND_FAILED =
  "Your brief didn't send. Try again in a minute, or email me directly."

/**
 * Opens the home page in a fresh page, answers `/api/lead` with `answer`,
 * fills the form with `fields`, submits it and returns the error it shows.
 * It clicks the button, so the browser's own `required`/`type="email"` checks
 * would show here if the form did not turn them off.
 */
async function briefErrorFor(
  browser: Browser,
  origin: string,
  fields: { name: string; email: string; stack: string },
  answer: (route: Route) => Promise<void> = (route) =>
    route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) }),
): Promise<string> {
  const page = await newPage(browser)
  try {
    await page.route("**/api/lead", answer)
    await openLeadForm(page, `${origin}/`)
    await page.fill("#lead-name", fields.name)
    await page.fill("#lead-email", fields.email)
    await page.fill("#lead-stack", fields.stack)
    await clickSubmitButtonWithoutScrolling(page)
    const error = page.locator("[data-lead-form] [id$='-error']")
    await error.waitFor({ state: "visible" })
    return await error.innerText()
  } finally {
    await page.close()
  }
}

Deno.test("the brief form says which field to fix in plain words", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const filled = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      stack: "Deno + Fresh",
    }
    const cases: [Partial<typeof filled>, string][] = [
      [{ name: "  " }, "Enter your name"],
      [{ email: "" }, "Enter your email"],
      [{ email: "ada@example" }, "Enter an email like name@example.com"],
      [{ stack: "" }, "Tell me what you need help with"],
    ]
    for (const [change, message] of cases) {
      const fields = { ...filled, ...change }
      assertEquals(
        await briefErrorFor(browser, site.origin, fields),
        message,
        JSON.stringify(change),
      )
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a brief that fails to send says so and offers email, whatever the server said", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const fields = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      stack: "Deno + Fresh",
    }
    const answers: [string, (route: Route) => Promise<void>][] = [
      ["a 500 with an error", (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Internal detail" }),
        })],
      [
        "a 400 without an error",
        (route) => route.fulfill({ status: 400, body: "" }),
      ],
      ["a network failure", (route) => route.abort("failed")],
    ]
    for (const [label, answer] of answers) {
      assertEquals(
        await briefErrorFor(browser, site.origin, fields, answer),
        SEND_FAILED,
        label,
      )
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a brief refused for too many tries says how long to wait", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const fields = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      stack: "Deno + Fresh",
    }
    const wait = (time: string) =>
      `Your brief didn't send. Try again in ${time}, or email me directly.`
    const cases: [string | undefined, string][] = [
      ["42", wait("1 minute")],
      ["2461", wait("42 minutes")],
      ["3540", wait("59 minutes")],
      ["3600", wait("1 hour")],
      ["3601", wait("2 hours")],
      [undefined, SEND_FAILED],
      ["soon", SEND_FAILED],
      ["0", SEND_FAILED],
    ]
    for (const [retryAfter, message] of cases) {
      const answer = (route: Route) =>
        route.fulfill({
          status: 429,
          headers: retryAfter === undefined
            ? {}
            : { "Retry-After": retryAfter },
        })
      assertEquals(
        await briefErrorFor(browser, site.origin, fields, answer),
        message,
        `Retry-After: ${retryAfter}`,
      )
    }
    // A brief neither stored nor mailed is a 503, and the typed text stays.
    const page = await newPage(browser)
    try {
      await page.route("**/api/lead", (route) => route.fulfill({ status: 503 }))
      await openLeadForm(page, `${site.origin}/`)
      await page.fill("#lead-name", fields.name)
      await page.fill("#lead-email", fields.email)
      await page.fill("#lead-stack", fields.stack)
      await clickSubmitButtonWithoutScrolling(page)
      const error = page.locator("[data-lead-form] [id$='-error']")
      await error.waitFor({ state: "visible" })
      assertEquals(await error.innerText(), SEND_FAILED)
      assertEquals(await page.inputValue("#lead-stack"), fields.stack)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a brief posts how long the page was open, whatever the wall clock says", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      // A visitor whose clock runs five minutes fast.
      await page.addInitScript(() => {
        const real = Date.now
        Date.now = () => real() + 5 * 60_000
      })
      const posted: Record<string, unknown>[] = []
      await page.route("**/api/lead", (route: Route) => {
        posted.push(route.request().postDataJSON())
        return route.fulfill({ status: 200, body: "{}" })
      })
      await openLeadForm(page, `${site.origin}/book`)
      // The page has been open 500 ms by its own clock, which the fake wall
      // clock above does not move.
      await page.waitForFunction(() => performance.now() >= 500)
      await submitBrief(page)
      const elapsed = posted[0]._elapsed as number
      // Under the 60 s a slow machine could take, far under the clock's skew.
      assert(elapsed >= 500 && elapsed < 60_000, `_elapsed: ${elapsed}`)
      assert(!("_t" in posted[0]), "_t is no longer sent")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** Runs `test` on the hydrated lead form of `path`, in a page `width` px wide. */
async function withLeadForm(
  path: string,
  test: (page: Page) => Promise<void>,
  width = 1280,
): Promise<void> {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, { viewport: { width, height: 800 } })
    await openLeadForm(page, `${site.origin}${path}`)
    await test(page)
  } finally {
    await browser?.close()
    await site.stop()
  }
}

/** Presses submit and waits until the form has drawn its own refusal, if any. */
async function submitAndSettle(page: Page): Promise<void> {
  await clickSubmitButtonWithoutScrolling(page)
  await page.evaluate(() =>
    new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done))
    )
  )
}

/** What a screen reader reads out as the description of each invalid field, by field id. */
function invalidFields(page: Page): Promise<Record<string, string>> {
  return page.$$eval(
    "[data-lead-form] [aria-invalid='true']",
    (fields) =>
      Object.fromEntries(fields.map((field) => [
        field.id,
        (field.getAttribute("aria-describedby") ?? "").split(" ")
          .map((id) => document.getElementById(id)?.textContent).join(" | "),
      ])),
  )
}

const focusedId = (page: Page) =>
  page.evaluate(() => document.activeElement?.id)

const STACK_ERROR =
  "Tell me what you need help with | Your idea, your current app, or a problem you're stuck on."

Deno.test("every brief field shows its label above it, and the required ones a star", async () => {
  await withLeadForm("/", async (page) => {
    await page.selectOption("#lead-source", "other")
    const labels = await page.$$eval(
      "[data-lead-form] label[for^='lead-']",
      (els) =>
        els.map((el) => {
          const label = el as HTMLLabelElement
          const box = label.getBoundingClientRect()
          const control = label.control as HTMLInputElement | null
          return [
            label.textContent,
            box.width > 1 &&
            box.bottom <= (control?.getBoundingClientRect().top ?? 0),
            control?.required,
          ]
        }),
    )
    assertEquals(labels, [
      ["Your name*", true, true],
      ["Your email*", true, true],
      ["What do you need help with?*", true, true],
      ["Where did you find me? (optional)", true, false],
      ["Where else did you find me? (optional)", true, false],
    ])
  })
})

Deno.test("a refused brief shows every field's error under it, focuses the first, and an edit clears only its own", async () => {
  await withLeadForm("/", async (page) => {
    // Spaces alone are no name.
    await page.fill("#lead-name", "  ")
    await submitAndSettle(page)
    assertEquals(await invalidFields(page), {
      "lead-name": "Enter your name",
      "lead-email": "Enter your email",
      "lead-stack": STACK_ERROR,
    })
    assertEquals(await focusedId(page), "lead-name")

    await page.fill("#lead-name", "Ada Lovelace")
    assertEquals(await invalidFields(page), {
      "lead-email": "Enter your email",
      "lead-stack": STACK_ERROR,
    })

    await page.fill("#lead-email", "ada@example")
    await submitAndSettle(page)
    assertEquals(await invalidFields(page), {
      "lead-email": "Enter an email like name@example.com",
      "lead-stack": STACK_ERROR,
    })
    assertEquals(await focusedId(page), "lead-email")

    await page.fill("#lead-stack", "Deno + Fresh")
    assertEquals(Object.keys(await invalidFields(page)), ["lead-email"])
    await page.fill("#lead-email", "ada@example.com")
    assertEquals(await invalidFields(page), {})
  })
})

Deno.test("an overlong name or description is refused on its field, focused, and nothing is sent", async () => {
  await withLeadForm("/", async (page) => {
    let sent = 0
    await page.route("**/api/lead", (route: Route) => {
      sent++
      return route.fulfill({ status: 500 })
    })
    await page.fill("#lead-name", "n".repeat(201))
    await page.fill("#lead-email", "ada@example.com")
    await page.fill("#lead-stack", "d".repeat(10_001))
    await submitAndSettle(page)
    const errors = await invalidFields(page)
    assertEquals(Object.keys(errors), ["lead-name", "lead-stack"])
    assertEquals(
      errors["lead-name"],
      "Shorten your name to 200 characters or fewer",
    )
    assert(
      errors["lead-stack"].startsWith(
        "Shorten your description to 10,000 characters or fewer | ",
      ),
      errors["lead-stack"],
    )
    assertEquals(await focusedId(page), "lead-name")

    await page.fill("#lead-name", "Ada Lovelace")
    await submitAndSettle(page)
    assertEquals(await focusedId(page), "lead-stack")
    // Nothing was cut from what was typed.
    assertEquals((await page.inputValue("#lead-stack")).length, 10_001)
    assertEquals(sent, 0)
  })
})

Deno.test("the server's refusal of a brief and the form's own replace each other", async () => {
  await withLeadForm("/", async (page) => {
    await page.route("**/api/lead", (route: Route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: "Invalid email" }),
      }))
    const shown = () =>
      page.locator("[data-lead-form] [id$='-error']").allInnerTexts()
    await page.fill("#lead-name", "Ada Lovelace")
    await page.fill("#lead-email", "ada@example.com")
    await submitAndSettle(page)
    assertEquals(await shown(), ["Tell me what you need help with"])

    await page.fill("#lead-stack", "Deno + Fresh")
    await submitAndSettle(page)
    await page.locator("#lead-form-error").waitFor()
    assertEquals(await shown(), ["Invalid email"])
    assertEquals(await invalidFields(page), {})

    await page.fill("#lead-name", "")
    await submitAndSettle(page)
    assertEquals(await shown(), ["Enter your name"])
  })
})

Deno.test("two submits in a row send one brief, without the Other text of a source changed since", async () => {
  await withLeadForm("/", async (page) => {
    const posted: Record<string, unknown>[] = []
    await page.route("**/api/lead", (route: Route) => {
      posted.push(route.request().postDataJSON())
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      })
    })
    await page.fill("#lead-name", "Ada Lovelace")
    await page.fill("#lead-email", "ada@example.com")
    await page.fill("#lead-stack", "Deno + Fresh")
    await page.selectOption("#lead-source", "other")
    await page.fill("#lead-source-other", "A podcast")
    await page.selectOption("#lead-source", "upwork")
    assertEquals(await page.locator("#lead-source-other").count(), 0)
    // Both in one task, before Preact re-renders the disabled button.
    await page.locator("[data-lead-form] form").evaluate((el) => {
      const form = el as HTMLFormElement
      form.requestSubmit()
      form.requestSubmit()
    })
    await page.waitForFunction(() =>
      document.activeElement?.id === "lead-success-heading"
    )
    assertEquals(
      posted.map((body) => [body.source, body.sourceOther]),
      [["upwork", undefined]],
    )
  })
})

Deno.test("each brief control's focus ring is Parchment and whole on a 360px phone", async () => {
  await withLeadForm("/", async (page) => {
    await page.selectOption("#lead-source", "other")
    await page.focus("#lead-name")
    const ids = [
      "lead-name",
      "lead-email",
      "lead-stack",
      "lead-source",
      "lead-source-other",
      "", // The submit button.
    ]
    for (const id of ids) {
      assertEquals(await focusedId(page), id)
      assertEquals(await ringSides(page), WHOLE_RING, id || "submit")
      await page.keyboard.press("Tab")
    }
  }, 360)
})

for (const width of [360, 390]) {
  for (const path of ["/", "/book?service=codebase-health-audit"]) {
    Deno.test(`the form panel of ${path} is not cut off at ${width}px with every error and the Other box`, async () => {
      await withLeadForm(path, async (page) => {
        await page.selectOption("#lead-source", "other")
        await submitAndSettle(page)
        assertEquals(Object.keys(await invalidFields(page)), [
          "lead-name",
          "lead-email",
          "lead-stack",
        ])
        const [content, shown] = await page.$eval(
          "[data-lead-form]",
          (el) => [el.scrollHeight, el.clientHeight],
        )
        assert(
          content <= shown,
          `the panel's content is ${content}px tall and ${shown}px of it shows: raise its maxHeight in islands/LeadForm.tsx`,
        )
      }, width)
    })
  }
}

Deno.test("a brief posts what a bot typed into the off-screen website field, and an empty one for a person", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const posted: Record<string, unknown>[] = []
      await page.route("**/api/lead", (route: Route) => {
        posted.push(route.request().postDataJSON())
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        })
      })
      await openLeadForm(page, `${site.origin}/book`)
      await page.fill("#lead-name", "Ada Lovelace")
      await page.fill("#lead-email", "ada@example.com")
      await page.locator("#lead-stack").pressSequentially("Deno + Fresh")
      await page.locator("input[name=_website]").fill(
        "https://spam.example.com",
      )
      await clickSubmitButtonWithoutScrolling(page)
      await page.waitForFunction(() =>
        document.activeElement?.id === "lead-success-heading"
      )
      assertEquals(posted.length, 1)
      assertEquals(posted[0]._website, "https://spam.example.com")

      await openLeadForm(page, `${site.origin}/book`)
      await submitBrief(page)
      assertEquals(posted[1]._website, "")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/**
 * Runs `test` on `path` while every script is held, so the form is the server's
 * HTML only; `start` lets the scripts run and waits for the form's handler.
 */
async function withLeadFormBeforeCode(
  path: string,
  test: (page: Page, start: () => Promise<void>) => Promise<void>,
): Promise<void> {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  const gate = Promise.withResolvers<void>()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    const problems = watchProblems(page, site.origin)
    await page.route("**/*.js*", async (route: Route) => {
      await gate.promise
      await route.continue()
    })
    await page.goto(`${site.origin}${path}`, { waitUntil: "commit" })
    await test(page, async () => {
      gate.resolve()
      await waitUntilHydrated(page, "[data-lead-form] form", problems)
    })
  } finally {
    gate.resolve()
    await browser?.close()
    await site.stop()
  }
}

const SERVICE_SLUG = "codebase-health-audit"
const SERVICE_PATH = `/book?service=${SERVICE_SLUG}`
const PREFILL = "About: Code & security audit\n\n"

/** Stubs `/api/lead` with a success and returns the bodies it receives. */
async function acceptBriefs(page: Page): Promise<Record<string, unknown>[]> {
  const posted: Record<string, unknown>[] = []
  await page.route("**/api/lead", (route: Route) => {
    posted.push(route.request().postDataJSON())
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    })
  })
  return posted
}

async function sendAndWaitForSuccess(page: Page): Promise<void> {
  await clickSubmitButtonWithoutScrolling(page)
  await page.waitForFunction(() =>
    document.activeElement?.id === "lead-success-heading"
  )
}

Deno.test("what is typed into the brief before its code starts stays, is what gets sent, and counts its age from page open", async () => {
  await withLeadFormBeforeCode(SERVICE_PATH, async (page, start) => {
    const posted = await acceptBriefs(page)
    await page.fill("#lead-name", "Ada Lovelace")
    await page.fill("#lead-email", "ada@example.com")
    await page.locator("#lead-stack").press("Control+End")
    await page.locator("#lead-stack").pressSequentially("Deno review")
    await page.locator("#lead-stack").press("Control+Home")
    await page.focus("#lead-source")
    await page.selectOption("#lead-source", "other")
    // Pass the server's three-second bot check before releasing the scripts.
    await page.waitForFunction(() => performance.now() >= 3000)
    const releasedAt = await page.evaluate(() => performance.now())
    await start()
    assertEquals(
      await page.locator("#lead-stack").evaluate((el: HTMLTextAreaElement) =>
        el.selectionEnd
      ),
      0,
    )

    assertEquals(
      {
        name: await page.inputValue("#lead-name"),
        email: await page.inputValue("#lead-email"),
        stack: await page.inputValue("#lead-stack"),
        source: await page.inputValue("#lead-source"),
        otherBoxes: await page.locator("#lead-source-other").count(),
      },
      {
        name: "Ada Lovelace",
        email: "ada@example.com",
        stack: `${PREFILL}Deno review`,
        source: "other",
        otherBoxes: 1,
      },
    )

    await sendAndWaitForSuccess(page)
    assertEquals(posted.length, 1)
    const { _elapsed, ...body } = posted[0]
    assertEquals(body, {
      name: "Ada Lovelace",
      email: "ada@example.com",
      techStack: `${PREFILL}Deno review`,
      service: SERVICE_SLUG,
      source: "other",
      _website: "",
    })
    assert(
      typeof _elapsed === "number" && _elapsed >= releasedAt,
      `_elapsed ${_elapsed} missed time before hydration (${releasedAt} ms)`,
    )
  })
})

Deno.test("an untouched prefill keeps a selection when focus moves before scripts run", async () => {
  await withLeadFormBeforeCode(SERVICE_PATH, async (page, start) => {
    const stack = page.locator("#lead-stack")
    await stack.press("Control+Home")
    await stack.press("Shift+ArrowRight")
    await page.focus("#lead-name")
    await start()
    await page.keyboard.type("Ada")
    assertEquals(await page.inputValue("#lead-name"), "Ada")
    await stack.press("B")
    assertEquals(await stack.inputValue(), `B${PREFILL.slice(1)}`)
  })
})

Deno.test("an untouched prefill keeps the caret a visitor placed at the start before scripts ran", async () => {
  await withLeadFormBeforeCode(SERVICE_PATH, async (page, start) => {
    const stack = page.locator("#lead-stack")
    await stack.press("Control+Home")
    await start()
    await page.keyboard.type("Before ")
    assertEquals(await stack.inputValue(), `Before ${PREFILL}`)
  })
})

Deno.test("an untouched prefill keeps the caret at the start across a Tab away and back with or without hydration", async () => {
  for (const hydrate of [false, true]) {
    await withLeadFormBeforeCode(SERVICE_PATH, async (page, start) => {
      const stack = page.locator("#lead-stack")
      await stack.press("Control+Home")
      await page.keyboard.press("Tab")
      if (hydrate) await start()
      assertEquals(await focusedId(page), "lead-source")
      await page.keyboard.press("Shift+Tab")
      assertEquals(await focusedId(page), "lead-stack")
      await page.keyboard.type("Before ")
      assertEquals(await stack.inputValue(), `Before ${PREFILL}`)
    })
  }
})

Deno.test("an untouched prefill is there once the code starts, and is sent with a source chosen before it", async () => {
  await withLeadFormBeforeCode(SERVICE_PATH, async (page, start) => {
    const posted = await acceptBriefs(page)
    assertEquals(await page.inputValue("#lead-stack"), PREFILL)
    await page.selectOption("#lead-source", "upwork")
    await start()
    assertEquals(await page.inputValue("#lead-stack"), PREFILL)
    assertEquals(
      await page.locator("#lead-stack").evaluate((
        el: HTMLTextAreaElement,
      ) => [el.selectionStart, el.selectionEnd]),
      [PREFILL.length, PREFILL.length],
    )

    await page.fill("#lead-name", "Ada Lovelace")
    await page.fill("#lead-email", "ada@example.com")
    await page.locator("#lead-stack").pressSequentially("Deno review")
    await sendAndWaitForSuccess(page)
    assertEquals(
      posted.map((body) => [body.techStack, body.source]),
      [[`${PREFILL}Deno review`, "upwork"]],
    )
  })
})

Deno.test("a prefill cleared before the code starts stays cleared and is refused as empty", async () => {
  await withLeadFormBeforeCode(SERVICE_PATH, async (page, start) => {
    const posted = await acceptBriefs(page)
    assertEquals(await page.inputValue("#lead-stack"), PREFILL)
    await page.fill("#lead-name", "Ada Lovelace")
    await page.fill("#lead-email", "ada@example.com")
    await page.fill("#lead-stack", "")
    await start()
    assertEquals(await page.inputValue("#lead-stack"), "")

    await submitAndSettle(page)
    assertEquals(await invalidFields(page), { "lead-stack": STACK_ERROR })
    assertEquals(await page.inputValue("#lead-stack"), "")
    assertEquals(posted, [])
  })
})

Deno.test("before the brief form's code starts, neither Enter nor Send submits it", async () => {
  await withLeadFormBeforeCode("/book", async (page, start) => {
    // A submit now would be the browser's own, which reloads the page. It is
    // counted and stopped here, so a failure names it instead of timing out.
    const form = page.locator("[data-lead-form] form")
    await form.evaluate((el) =>
      el.addEventListener("submit", (e) => {
        e.preventDefault()
        el.setAttribute("data-native-submits", "yes")
      })
    )
    const url = page.url()
    await page.fill("#lead-name", "Ada Lovelace")
    await page.locator("#lead-name").press("Enter")
    assertEquals(
      await form.getAttribute("data-native-submits"),
      null,
      "Enter in a field submitted the form",
    )
    await page.locator(SUBMIT_SELECTOR).click({ force: true })
    assertEquals(
      await form.getAttribute("data-native-submits"),
      null,
      "Send submitted the form",
    )
    await start()
    assertEquals(page.url(), url)
    assertEquals(await page.inputValue("#lead-name"), "Ada Lovelace")
    assertEquals(await page.isEnabled(SUBMIT_SELECTOR), true)
  })
})

Deno.test("a lost brief response costs one save and mail across retries, but a new form sends again (#1193)", async () => {
  await withLeadForm("/book", async (page) => {
    const dir = await Deno.makeTempDir()
    const original = leadOutbox.deliver
    try {
      const relay = fakeRelay()
      const store = createLeadStore({ dir })
      let saves = 0
      const outbox = createLeadOutbox({
        store: {
          ...store,
          save(lead, now) {
            saves++
            return store.save(lead, now)
          },
        },
        sender: fakeSender(relay),
        log: recordingLog(),
        contactEmail: "owner@example.com",
        relay: "smtp.example.com:465",
        alert: null,
      })
      leadOutbox.deliver = async (...args) => {
        const answer = await outbox.deliver(...args)
        await answer.done
        return answer
      }
      const keys: string[] = []
      const elapsed: number[] = []
      const statuses: number[] = []
      await page.route("**/api/lead", async (route) => {
        const request = route.request()
        const headers = request.headers()
        keys.push(headers["idempotency-key"])
        elapsed.push(request.postDataJSON()._elapsed)
        const req = new Request(request.url(), {
          method: request.method(),
          headers,
          body: request.postData(),
        })
        const info = {
          remoteAddr: { transport: "tcp", hostname: "192.0.2.6", port: 1 },
        }
        const response =
          await (handler.POST as (ctx: unknown) => Promise<Response>)({
            req,
            info,
            state: {},
          })
        statuses.push(response.status)
        if (statuses.length === 1) return route.abort("failed")
        await route.fulfill({
          status: response.status,
          json: await response.json(),
        })
      })
      for (const first of [true, false]) {
        if (!first) await openLeadForm(page, page.url())
        // Move past the three-second bot check without sleeping.
        await page.evaluate(() => {
          const now = performance.now.bind(performance)
          performance.now = () => now() + 3000
        })
        await page.fill("#lead-name", "Ada Lovelace")
        await page.fill("#lead-email", "ada@example.com")
        await page.fill("#lead-stack", "Deno + Fresh")
        if (first) {
          await clickSubmitButtonWithoutScrolling(page)
          await page.locator("#lead-form-error").waitFor()
          assertEquals(statuses, [200])
        }
        await sendAndWaitForSuccess(page)
        assertEquals([saves, relay.mails.length], first ? [1, 1] : [2, 2])
      }
      assertEquals(statuses, [200, 200, 200])
      assert(elapsed[1] > elapsed[0])
      assertEquals(keys[1], keys[0])
      assert(keys[2] !== keys[0])
      for (const key of keys) assert(UUID_V7_PATTERN.test(key))
    } finally {
      leadOutbox.deliver = original
      await Deno.remove(dir, { recursive: true })
    }
  })
})

Deno.test("without JavaScript the brief offers email instead of inactive fields (#1164)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, { javaScriptEnabled: false })
    for (const path of ["/", "/book"]) {
      await page.goto(site.origin + path)
      const panel = page.locator("[data-lead-form]")
      const link = panel.getByRole("link", { name: EMAIL_ADDRESS })
      assert(await link.isVisible(), path)
      assertEquals(await link.getAttribute("href"), `mailto:${EMAIL_ADDRESS}`)
      assert(!await panel.locator("form").isVisible(), path)
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a stalled brief keeps the draft and retries with the same key (#1164)", async () => {
  await withLeadForm("/", async (page) => {
    // Shorten only the first deadline, keeping the browser's real abort.
    await page.evaluate(() => {
      const timeout = AbortSignal.timeout
      AbortSignal.timeout = (ms) => {
        AbortSignal.timeout = timeout
        return timeout(ms === 15_000 ? 1000 : ms)
      }
    })
    const keys: string[] = []
    await page.route("**/api/lead", (route) => {
      keys.push(route.request().headers()["idempotency-key"])
      if (keys.length === 1) return
      return route.fulfill({ json: { ok: true } })
    })
    await page.fill("#lead-name", "Ada")
    await page.fill("#lead-email", "ada@example.com")
    await page.fill("#lead-stack", "Deno + Fresh")
    await page.click(SUBMIT_SELECTOR)
    const alert = page.locator("#lead-form-error")
    await alert.waitFor({ timeout: 5000 }).catch(() => {})
    assert(await alert.isVisible(), "No retry guidance after a stalled brief")
    assertEquals(
      await alert.innerText(),
      "I couldn't confirm your brief arrived. Your draft is still here. Try again or email me.",
    )
    assertEquals(await page.inputValue("#lead-name"), "Ada")
    assertEquals(await page.inputValue("#lead-email"), "ada@example.com")
    assertEquals(await page.inputValue("#lead-stack"), "Deno + Fresh")
    await page.locator(SUBMIT_SELECTOR).press("Enter")
    await page.waitForFunction(() =>
      document.activeElement?.id === "lead-success-heading"
    )
    assert(UUID_V7_PATTERN.test(keys[0]))
    assertEquals(keys, [keys[0], keys[0]])
  })
})

Deno.test("a refused brief keeps its key until the submitted fields change (#1193)", async () => {
  await withLeadForm("/", async (page) => {
    const keys: string[] = []
    await page.route("**/api/lead", (route) => {
      keys.push(route.request().headers()["idempotency-key"])
      return route.fulfill({
        status: 400,
        json: { error: `Refused ${keys.length}` },
      })
    })
    await submitAndSettle(page)
    assertEquals(keys, [])
    await page.fill("#lead-name", "Ada Lovelace")
    await page.fill("#lead-email", "ada@example.com")
    await page.fill("#lead-stack", "Deno + Fresh")
    const submit = async () => {
      const next = keys.length + 1
      await page.locator("[data-lead-form] form").evaluate(
        (form: HTMLFormElement) => {
          form.requestSubmit()
          form.requestSubmit()
        },
      )
      await page.getByText(`Refused ${next}`, { exact: true }).waitFor()
    }
    await submit()
    await submit()
    assertEquals(keys, [keys[0], keys[0]])
    await page.fill("#lead-name", "Ada")
    await submit()
    await page.fill("#lead-email", "brief@example.com")
    await submit()
    await page.fill("#lead-stack", "Deno")
    await submit()
    await page.selectOption("#lead-source", "other")
    await submit()
    await page.fill("#lead-source-other", "A podcast")
    await submit()
    await page.locator('[name="_website"]').evaluate((el: HTMLInputElement) =>
      el.value = "trap"
    )
    await submit()
    assertEquals(keys.length, 8)
    for (const key of keys) assert(UUID_V7_PATTERN.test(key))
    assertEquals(new Set(keys).size, 7)
  })
})

Deno.test("a brief's text stays in its fields after a failed send and after a refused one", async () => {
  await withLeadForm("/", async (page) => {
    const posted: string[][] = []
    await page.route("**/api/lead", (route: Route) => {
      const { name, email, techStack } = route.request().postDataJSON()
      posted.push([name, email, techStack])
      return route.fulfill({
        status: [500, 400, 200][posted.length - 1],
        json: posted.length === 3 ? { ok: true } : { error: "Invalid email" },
      })
    })
    const typed = ["Ada Lovelace", "ada@example.com", "Deno + Fresh"]
    const ids = ["#lead-name", "#lead-email", "#lead-stack"]
    for (const [i, id] of ids.entries()) await page.fill(id, typed[i])

    for (const message of [SEND_FAILED, "Invalid email"]) {
      await clickSubmitButtonWithoutScrolling(page)
      await page.waitForFunction(
        (text) =>
          document.querySelector("#lead-form-error")?.textContent === text,
        message,
      )
      assertEquals(
        await Promise.all(ids.map((id) => page.inputValue(id))),
        typed,
        `after "${message}"`,
      )
    }
    await sendAndWaitForSuccess(page)
    assertEquals(posted, [typed, typed, typed])
  })
})
