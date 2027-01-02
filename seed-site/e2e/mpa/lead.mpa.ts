/// <reference lib="deno.ns" />
import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page, test } from "@playwright/test"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { watchCspViolations } from "../fixtures/csp.ts"

/** The app's origin, another host than the website's (`e2e/mpa/run.sh`). */
const SPA = new URL(Deno.env.get("SPA_BASE_URL")!).origin
/** Who the briefs are mailed to, as `run.sh` sets it. */
const OWNER = Deno.env.get("CONTACT_EMAIL")!

// The booking calendar's stand-in has a certificate made for the run.
test.use({ ignoreHTTPSErrors: true })

const SEND = { name: "Send my brief" }

/** Opens `path` and waits until the form's code runs. */
async function openForm(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.locator("[data-lead-form][data-hydrated=true]")).toBeVisible()
}

async function fillForm(page: Page, description: string): Promise<void> {
  await page.getByLabel("Your name").fill("Ada Example")
  await page.getByLabel("Your email").fill("ada@example.com")
  await page.getByLabel("What do you need help with?").fill(description)
}

/** What the page posted to `/api/lead`, in order. */
interface Posts {
  keys: (string | undefined)[]
  bodies: Record<string, unknown>[]
}

/** Answers the form's posts with `statuses` in turn (the last one repeats); 0 never answers. */
async function answerPosts(page: Page, ...statuses: number[]): Promise<Posts> {
  const posts: Posts = { keys: [], bodies: [] }
  await page.route("**/api/lead", async (route) => {
    const status = statuses[Math.min(posts.keys.length, statuses.length - 1)]
    posts.keys.push(route.request().headers()["idempotency-key"])
    posts.bodies.push(route.request().postDataJSON())
    if (status === 0) return
    await route.fulfill({ status, json: status === 200 ? { ok: true } : { error: "No." } })
  })
  return posts
}

test("a brief sent from the home page reaches the owner, and only then is a calendar offered", async ({ page, request, context }) => {
  const violations = await watchCspViolations(context)
  const text = `A booking app, run ${uuidV7()}`
  await openForm(page, "/")
  await expect(page.locator("[data-meet-embed]")).toHaveCount(0)

  await page.locator("main [data-umami-event=brief]").first().click()
  await expect(page.getByLabel("Your name")).toBeInViewport()
  await fillForm(page, text)
  await page.getByLabel("Where did you find me?").selectOption("other")
  await page.getByLabel("Where else did you find me?").fill("A podcast")
  // The server refuses a form open for less than three seconds.
  await page.waitForTimeout(3_000)
  await page.getByRole("button", SEND).click()

  const heading = page.getByRole("heading", { name: "Your brief is queued" })
  await expect(heading).toBeFocused()
  await expect(page.locator("[data-lead-success] [data-meet-embed=ready]")).toBeVisible()
  await expect.poll(async () => {
    const response = await request.post(`${SPA}/api/test/last-mail`, { data: { email: OWNER } })
    return response.ok() ? ((await response.json()) as { text: string }).text : ""
  }, { timeout: 20_000, message: "the worker mails the brief" }).toContain(text)
  expect(violations).toEqual([])
})

test("a brief whose answer never comes stays in the form and is sent again from the keyboard with the same key", async ({ page }) => {
  test.slow()
  const posts = await answerPosts(page, 0, 200)
  await openForm(page, "/book")
  await fillForm(page, "A stalled brief")
  await page.getByRole("button", SEND).focus()
  await page.keyboard.press("Enter")

  // The form gives up after fifteen seconds.
  const alert = page.getByRole("alert").filter({ hasText: "I couldn't confirm your brief arrived" })
  await expect(alert).toBeVisible({ timeout: 20_000 })
  await expect(alert.getByRole("link", { name: "email me" })).toHaveAttribute("href", /^mailto:/)
  await expect(page.getByLabel("What do you need help with?")).toHaveValue("A stalled brief")
  await expect(page.getByLabel("What do you need help with?")).toBeEditable()

  // The focus never left the button, so Enter alone tries again.
  await expect(page.getByRole("button", SEND)).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: "Your brief is queued" })).toBeFocused()
  expect(posts.keys).toHaveLength(2)
  expect(posts.keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
  expect(posts.keys[1]).toBe(posts.keys[0])
})

test("a failed brief keeps its key until the draft changes, and each answer has its own message", async ({ page }) => {
  // A clock that jumps back an hour at each look: the time the form was open must not follow it.
  await page.addInitScript(() => {
    const start = Date.now()
    let looks = 0
    Date.now = () => start - 3_600_000 * looks++
  })
  const posts = await answerPosts(page, 503, 504, 503)
  await openForm(page, "/book")
  await fillForm(page, "First draft")
  await page.getByRole("button", SEND).click()
  await expect(page.locator("#lead-form-error")).toHaveText(
    "Your brief didn't send. Try again in a minute, or email me directly.",
  )
  await page.getByRole("button", SEND).click()
  await expect(page.locator("#lead-form-error")).toContainText("I couldn't confirm your brief")
  await page.getByLabel("What do you need help with?").fill("Second draft")
  await page.getByRole("button", SEND).click()
  await expect(page.locator("#lead-form-error")).toContainText("Your brief didn't send")

  expect(posts.keys[1]).toBe(posts.keys[0])
  expect(posts.keys[2]).not.toBe(posts.keys[0])
  const elapsed = posts.bodies.map((body) => Number(body["_elapsed"]))
  expect(elapsed[0]).toBeGreaterThan(0)
  expect(elapsed[2]).toBeGreaterThan(elapsed[0])
  expect(elapsed[2]).toBeLessThan(120_000)
})

/** How far the top of `target` is below the header's bottom edge, which stays on screen. */
async function gapBelowHeader(page: Page, target: string): Promise<number> {
  const header = (await page.getByRole("banner").boundingBox())!
  return (await page.locator(target).boundingBox())!.y - header.y - header.height
}

test.describe("under the header that stays on screen", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the whole confirmation shows below the header after a send from the middle of the screen", async ({ page }) => {
    await answerPosts(page, 200)
    await openForm(page, "/")
    await fillForm(page, "A brief")
    const button = page.getByRole("button", SEND)
    await button.evaluate((element) =>
      element.scrollIntoView({ block: "center", behavior: "instant" })
    )
    await button.click()
    await expect(page.getByRole("heading", { name: "Your brief is queued" })).toBeFocused()

    await expect.poll(() => gapBelowHeader(page, "[data-lead-success]")).toBeGreaterThan(0)
    await expect(page.locator("[data-lead-success]")).toBeInViewport()
  })

  for (const [path, target] of [["/book#brief", "#brief"], ["/#audit-form", "#audit-form"]]) {
    test(`a link to ${path} leaves the brief clear of the header`, async ({ page }) => {
      await openForm(page, path)
      await expect(page.locator(target)).toBeInViewport()
      await expect.poll(() => gapBelowHeader(page, target)).toBeGreaterThan(0)
    })
  }
})

test("no field of a brief changes while it is being sent", async ({ page }) => {
  await answerPosts(page, 0)
  await openForm(page, "/book")
  await fillForm(page, "A brief")
  const source = page.getByLabel("Where did you find me?")
  await source.selectOption("upwork")
  await page.getByRole("button", SEND).click()

  await expect(page.getByRole("button", { name: "Sending…" })).toBeFocused()
  await expect(page.getByLabel("What do you need help with?")).not.toBeEditable()
  await expect(source).toBeDisabled()
  await expect(source).toHaveValue("upwork")
})

test("an incomplete brief is not sent: each field says what is wrong, the first takes the focus, and an edit clears its own message", async ({ page }) => {
  const posts = await answerPosts(page, 200)
  await openForm(page, "/book?service=codebase-health-audit")
  await page.getByLabel("Your email").fill("ada@")
  await page.getByRole("button", SEND).click()

  await expect(page.getByLabel("Your name")).toBeFocused()
  await expect(page.getByText("Enter your name")).toBeVisible()
  await expect(page.getByText("Enter an email like name@example.com")).toBeVisible()
  // The prefilled first line alone describes no project.
  await expect(page.getByText("Tell me what you need help with")).toBeVisible()
  await page.keyboard.type("Ada")
  await expect(page.getByText("Enter your name")).toHaveCount(0)
  await expect(page.getByText("Enter an email like name@example.com")).toBeVisible()
  expect(posts.keys).toEqual([])
})

test("a brief about a service carries it, and the confirmation points up at the page's own calendar", async ({ page }) => {
  const posts = await answerPosts(page, 200)
  await openForm(page, "/book?service=codebase-health-audit")
  const description = page.getByLabel("What do you need help with?")
  await expect(description).toHaveValue(/^About: .+\n\n$/)
  // The caret waits after the first line.
  await description.focus()
  await page.keyboard.type("An old app")
  await expect(description).toHaveValue(/^About: .+\n\nAn old app$/)
  await page.getByLabel("Your name").fill("Ada Example")
  await page.getByLabel("Your email").fill("ada@example.com")
  await page.getByRole("button", SEND).click()

  const done = page.locator("[data-lead-success]")
  await expect(done.getByRole("link", { name: "book a free 30-minute call" }))
    .toHaveAttribute("href", "#book")
  await expect(page.locator("[data-meet-embed]")).toHaveCount(1)
  expect(posts.bodies[0]).toMatchObject({ service: "codebase-health-audit" })
})

test("what is typed before the form's code runs stays, and Enter before that sends nothing", async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => release = resolve)
  // The theme's script stops the page from showing until it runs, so that one passes.
  await page.route(/\.js$/, async (route) => {
    if (!route.request().url().endsWith("/theme.js")) await held
    await route.continue()
  })
  await page.goto("/book", { waitUntil: "commit" })
  await fillForm(page, "Typed early")
  await page.getByLabel("Where did you find me?").selectOption("other")
  await page.getByLabel("Your name").press("Enter")
  await expect(page).toHaveURL(/\/book$/)
  release()

  await expect(page.locator("[data-lead-form][data-hydrated=true]")).toBeVisible()
  await expect(page.getByLabel("What do you need help with?")).toHaveValue("Typed early")
  await expect(page.getByLabel("Where else did you find me?")).toBeVisible()
})

for (const width of [360, 1440]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`the form with every message fits ${width} px and has no accessibility violations, ${colorScheme}`, async ({ page }) => {
      await answerPosts(page, 504)
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await openForm(page, "/")
      await page.getByLabel("Where did you find me?").selectOption("other")
      await page.getByRole("button", SEND).click()
      await expect(page.getByText("Enter your name")).toBeVisible()
      const check = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width)
        const result = await new AxeBuilder({ page }).include("#audit-form").analyze()
        expect(result.violations.map((v) => v.id)).toEqual([])
      }
      await check()
      await fillForm(page, "A brief")
      await page.getByRole("button", SEND).click()
      await expect(page.locator("#lead-form-error")).toBeVisible()
      await check()
    })
  }
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  for (const path of ["/", "/book"]) {
    test(`${path} offers a working email link in place of the brief form`, async ({ page }) => {
      await page.goto(path)
      const form = page.locator("[data-lead-form]")

      await expect(form).toContainText("Email me your brief at")
      await expect(form.getByRole("link")).toBeVisible()
      await expect(form.getByRole("link")).toHaveAttribute("href", "mailto:hi@antonshubin.com")
      await expect(form.getByLabel("Your name")).toBeHidden()
    })
  }
})

test.describe("the old site's addresses under /api", () => {
  const json = (data: unknown, origin: string) => ({
    data: data as Record<string, unknown>,
    headers: { origin, "sec-fetch-site": "same-origin" },
  })

  test("/api/unsubscribe moves to the unsubscribe page with its token", async ({ request }) => {
    const response = await request.get("/api/unsubscribe?token=a.b&next=//example.net", {
      maxRedirects: 0,
    })
    expect(response.status()).toBe(301)
    expect(response.headers()["location"]).toMatch(/\/unsubscribe\?token=a\.b$/)
  })

  test("/api/subscribe asks for the same confirm mail as the newsletter page", async ({ request, baseURL }) => {
    const email = `old-form-${uuidV7().slice(-8)}@example.com`
    const response = await request.post(
      "/api/subscribe",
      json({ email, "hp-field": "" }, new URL(baseURL!).origin),
    )
    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    await expect.poll(async () => {
      const mail = await request.post(`${SPA}/api/test/last-mail`, { data: { email } })
      return mail.ok() ? ((await mail.json()) as { subject: string }).subject : ""
    }, { timeout: 20_000 }).toContain("Confirm your subscription")
  })

  test("/api/lead answers a bad brief with a sentence, and refuses a post from another site", async ({ request, baseURL }) => {
    const bad = await request.post("/api/lead", json({ name: "" }, new URL(baseURL!).origin))
    expect(bad.status()).toBe(400)
    expect(typeof (await bad.json()).error).toBe("string")
    const foreign = await request.post("/api/lead", json({ name: "" }, "https://example.net"))
    expect(foreign.status()).toBe(403)
  })
})
