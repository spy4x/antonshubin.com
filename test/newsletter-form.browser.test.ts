// Browser-driven guards for #733 and #782: the newsletter form a visitor fills in on
// /blog posts its honeypot field, empty, next to the address, since
// /api/subscribe refuses a body without it. Runs under `deno task test:browser`
// (docs/testing.md, "Rendered-page tests").
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Locator, Page, Route } from "playwright"
import { startSite } from "./harness.ts"
import {
  launchChromium,
  newPage,
  ringSides,
  WAIT_MS,
  waitUntilHydrated,
  watchProblems,
  WHOLE_RING,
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

Deno.test("the newsletter names the posted address and lets the reader correct it by keyboard", async () => {
  await withNewsletterForm(async (page, form) => {
    const posted: unknown[] = []
    await page.route("**/api/subscribe", (route) => {
      posted.push(route.request().postDataJSON())
      return route.fulfill({ json: { ok: true } })
    })
    const address = `${"w".repeat(60)}@example.com`
    const field = form.getByLabel("Email address")
    await field.fill(address)
    await field.press("Enter")
    await form.getByText("Check your inbox to confirm your address.")
      .waitFor({ timeout: WAIT_MS })
    const status = form.getByRole("status")
    assert(await status.getByText(address, { exact: true }).isVisible())
    assert(await form.evaluate((el) => el.scrollWidth <= el.clientWidth))

    await form.getByRole("button", { name: "Use a different email" })
      .press("Enter")
    assertEquals(await field.inputValue(), address)
    assert((await fieldState(form)).focused)
    await page.keyboard.type("corrected@example.com")
    await page.keyboard.press("Enter")
    await status.getByText("corrected@example.com", { exact: true })
      .waitFor({ timeout: WAIT_MS })
    assertEquals(posted, [
      { email: address, "hp-field": "" },
      { email: "corrected@example.com", "hp-field": "" },
    ])
  })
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
      const alert = form.locator("#newsletter-email-error")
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
      assertEquals(await field.inputValue(), "reader@example.com")
      assert(await field.isEditable())

      await field.fill("reader@example.org")
      assertEquals(await alert.count(), 0, "an edit leaves the error up")

      await form.getByRole("button", { name: "Subscribe" }).click()
      const done = form.getByText("Check your inbox to confirm your address.")
      await done.waitFor({ timeout: WAIT_MS })
      await page.waitForTimeout(PAST_OLD_TIMER_MS)
      assert(await done.isVisible(), "the success note was wiped")
      assert(
        await form.getByRole("status").getByText("reader@example.org")
          .isVisible(),
      )
      assertEquals(posts, 2)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** Runs `test` on the hydrated newsletter form of /blog on a 360px phone. */
async function withNewsletterForm(
  test: (page: Page, form: Locator) => Promise<void>,
): Promise<void> {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 360, height: 800 },
    })
    const problems = watchProblems(page, site.origin)
    await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
    await waitUntilHydrated(page, "[data-newsletter-ask] form", problems)
    await test(page, page.locator("[data-newsletter-ask] form"))
  } finally {
    await browser?.close()
    await site.stop()
  }
}

/**
 * The address field as a visitor meets it: the error its `aria-describedby`
 * names, whether it is marked invalid, whether its border is Brick, and
 * whether it has the focus.
 */
function fieldState(form: Locator) {
  return form.locator("input[type=email]").evaluate((field) => ({
    error: document.getElementById(
      field.getAttribute("aria-describedby") ?? "",
    )?.textContent,
    invalid: field.getAttribute("aria-invalid") === "true",
    brick: getComputedStyle(field).borderColor === "rgb(248, 126, 119)",
    focused: document.activeElement === field,
  }))
}

Deno.test("the newsletter form names an empty or malformed address under the field, focuses it and sends nothing", async () => {
  await withNewsletterForm(async (page, form) => {
    let posts = 0
    await page.route("**/api/subscribe", (route: Route) => {
      posts++
      return route.abort()
    })
    const submit = async () => {
      await form.getByRole("button", { name: "Subscribe" }).click()
      await page.evaluate(() =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done))
        )
      )
    }
    assertEquals(await form.locator("label.pc-label").allInnerTexts(), [
      "Email address",
    ])
    await submit()
    assertEquals(await fieldState(form), {
      error: "Enter your email",
      invalid: true,
      brick: true,
      focused: true,
    })

    await form.getByLabel("Email address").fill("reader@example")
    assertEquals((await fieldState(form)).invalid, false)
    await submit()
    assertEquals(await fieldState(form), {
      error: "Enter an email like name@example.com",
      invalid: true,
      brick: true,
      focused: true,
    })
    assertEquals(posts, 0, "a refused address reached the server")
  })
})

Deno.test("only a refused address marks the newsletter field invalid, not a server or network failure", async () => {
  await withNewsletterForm(async (page, form) => {
    const json = (status: number, error: string) => (route: Route) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ error }),
      })
    const cases: [string, boolean, (route: Route) => Promise<void>][] = [
      [
        "Valid email is required",
        true,
        json(400, "Valid email is required"),
      ],
      ["Server misconfigured", false, json(500, "Server misconfigured")],
      [
        "Couldn't connect. Check your connection and try again.",
        false,
        (route) => route.abort("failed"),
      ],
    ]
    for (const [message, refused, answer] of cases) {
      await page.route("**/api/subscribe", answer)
      // An edit clears the last case's error, so the wait below sees this one.
      await form.getByLabel("Email address").fill("")
      await form.getByLabel("Email address").fill("reader@example.com")
      await form.getByRole("button", { name: "Subscribe" }).click()
      await form.locator("[id$='-error']").waitFor({ timeout: WAIT_MS })
      const { error, invalid, brick } = await fieldState(form)
      assertEquals([error, invalid, brick], [message, refused, refused])
      assertEquals(
        await form.getByLabel("Email address").inputValue(),
        "reader@example.com",
        `the address is gone after "${message}"`,
      )
    }
  })
})

Deno.test("the newsletter field's focus ring is Parchment and whole on a 360px phone", async () => {
  await withNewsletterForm(async (page, form) => {
    await form.getByLabel("Email address").focus()
    assertEquals(await ringSides(page), WHOLE_RING)
  })
})

Deno.test("the newsletter form locks the address and sends one request for two submits in a row", async () => {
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
      await form.getByRole("button", { name: "Sending…" }).waitFor({
        timeout: WAIT_MS,
      })
      const editable = await form.getByLabel("Email address").isEditable()
      const rss = page.locator("[data-newsletter-ask] a").first()
      await rss.focus()
      held.resolve()
      assert(!editable, "the address was editable while sending")
      await form.getByText("Check your inbox to confirm your address.")
        .waitFor({ timeout: WAIT_MS })
      assertEquals(posts, 1)
      assert(await rss.evaluate((el) => el === document.activeElement))
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/**
 * Runs `test` on /blog while every script is held, so the newsletter form is
 * the server's HTML only; `start` lets the scripts run and waits for its handler.
 */
async function withNewsletterFormBeforeCode(
  test: (
    page: Page,
    form: Locator,
    start: () => Promise<void>,
  ) => Promise<void>,
): Promise<void> {
  const site = await startSite()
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
    await page.goto(`${site.origin}/blog`, { waitUntil: "commit" })
    await test(page, page.locator("[data-newsletter-ask] form"), async () => {
      gate.resolve()
      await waitUntilHydrated(page, "[data-newsletter-ask] form", problems)
    })
  } finally {
    gate.resolve()
    await browser?.close()
    await site.stop()
  }
}

Deno.test("an address typed before the newsletter form's code starts stays and is what gets posted", async () => {
  await withNewsletterFormBeforeCode(async (page, form, start) => {
    const posted: unknown[] = []
    await page.route("**/api/subscribe", (route: Route) => {
      posted.push(route.request().postDataJSON())
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      })
    })
    await form.getByLabel("Email address").fill("reader@example.com")
    await start()
    assertEquals(
      await form.getByLabel("Email address").inputValue(),
      "reader@example.com",
    )
    await form.getByRole("button", { name: "Subscribe" }).click()
    await form.getByText("Check your inbox to confirm your address.")
      .waitFor({ timeout: WAIT_MS })
    assertEquals(posted, [{ email: "reader@example.com", "hp-field": "" }])
  })
})

Deno.test("before the newsletter form's code starts, neither Enter nor Subscribe submits it", async () => {
  await withNewsletterFormBeforeCode(async (page, form, start) => {
    // A submit now would be the browser's own, which reloads the page. It is
    // counted and stopped here, so a failure names it instead of timing out.
    await form.evaluate((el) =>
      el.addEventListener("submit", (e) => {
        e.preventDefault()
        el.setAttribute("data-native-submits", "yes")
      })
    )
    const field = form.getByLabel("Email address")
    const button = form.getByRole("button", { name: "Subscribe" })
    const url = page.url()
    await field.fill("reader@example.com")
    await field.press("Enter")
    assertEquals(
      await form.getAttribute("data-native-submits"),
      null,
      "Enter in the field submitted the form",
    )
    await button.click({ force: true })
    assertEquals(
      await form.getAttribute("data-native-submits"),
      null,
      "Subscribe submitted the form",
    )
    await start()
    assertEquals(page.url(), url)
    assertEquals(await field.inputValue(), "reader@example.com")
    assertEquals(await button.isEnabled(), true)
  })
})
