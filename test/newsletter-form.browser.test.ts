// Browser-driven guards for #733 and #782: the newsletter form a visitor fills in on
// /blog posts its honeypot field, empty, next to the address, since
// /api/subscribe refuses a body without it. Runs under `deno task test:browser`
// (docs/testing.md, "Rendered-page tests").
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Route } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  WAIT_MS,
  waitUntilHydrated,
  watchProblems,
} from "./browser.ts"

Deno.test("the newsletter form posts its empty honeypot field with the address and shows the confirm note", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const posted: unknown[] = []
      await page.route("**/api/subscribe", (route: Route) => {
        posted.push(route.request().postDataJSON())
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        })
      })
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
      // Wait for the island's handler, so submit runs its fetch instead of
      // the browser's own form post.
      await waitUntilHydrated(page, "[data-newsletter-ask] form", problems)
      const form = page.locator("[data-newsletter-ask] form")
      await form.getByLabel("Email address").fill("reader@example.com")
      await form.getByRole("button", { name: "Subscribe" }).click()
      await form.getByText("Check your inbox to confirm your address.")
        .waitFor({ timeout: WAIT_MS })

      assertEquals(posted, [{ email: "reader@example.com", "hp-field": "" }])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// #782: the old form auto-cleared its error after 3 s, and that timer also
// wiped a later success; past that window both must still show.
const PAST_OLD_TIMER_MS = 3_500

Deno.test("the newsletter form keeps a non-JSON server error until an edit, and a retry keeps its success", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const answers = [
        { status: 502, contentType: "text/html", body: "<h1>Bad Gateway</h1>" },
        {
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        },
      ]
      let posts = 0
      await page.route(
        "**/api/subscribe",
        (route: Route) =>
          route.fulfill(answers[Math.min(posts++, answers.length - 1)]),
      )
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
      await waitUntilHydrated(page, "[data-newsletter-ask] form", problems)
      const form = page.locator("[data-newsletter-ask] form")
      const field = form.getByLabel("Email address")
      const alert = form.locator("#newsletter-form-error")
      await field.fill("reader@example.com")
      await form.getByRole("button", { name: "Subscribe" }).click()
      await alert.waitFor({ timeout: WAIT_MS })

      const text = await alert.textContent()
      assertEquals(
        text,
        "Could not subscribe right now. Please try again later.",
      )
      await page.waitForTimeout(PAST_OLD_TIMER_MS)
      assert(await alert.isVisible(), "the error vanished on its own")

      await field.fill("reader@example.org")
      assertEquals(await alert.count(), 0, "an edit leaves the error up")

      await form.getByRole("button", { name: "Subscribe" }).click()
      const done = form.getByText("Check your inbox to confirm your address.")
      await done.waitFor({ timeout: WAIT_MS })
      await page.waitForTimeout(PAST_OLD_TIMER_MS)
      assert(await done.isVisible(), "the success note was wiped")
      assertEquals(posts, 2)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the newsletter form sends one request for two submits in a row", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      let posts = 0
      const held = Promise.withResolvers<void>()
      await page.route("**/api/subscribe", async (route: Route) => {
        posts++
        await held.promise
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        })
      })
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
      await waitUntilHydrated(page, "[data-newsletter-ask] form", problems)
      const form = page.locator("[data-newsletter-ask] form")
      await form.getByLabel("Email address").fill("reader@example.com")
      // Both in one task, before Preact re-renders the disabled button.
      await form.evaluate((el: HTMLFormElement) => {
        el.requestSubmit()
        el.requestSubmit()
      })
      await form.getByRole("button", { name: "..." }).waitFor({
        timeout: WAIT_MS,
      })
      held.resolve()
      await form.getByText("Check your inbox to confirm your address.")
        .waitFor({ timeout: WAIT_MS })
      assertEquals(posts, 1)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
