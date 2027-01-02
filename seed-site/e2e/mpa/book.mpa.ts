import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** The scheduler's stand-in (`e2e/mpa/scheduler.ts`), which `run.sh` names as `SCHEDULE_URL`. */
const SCHEDULE_URL = Deno.env.get("SCHEDULE_URL")!
const SCHEDULER_ORIGIN = new URL(SCHEDULE_URL).origin

// The stand-in's certificate is made for the run.
test.use({ ignoreHTTPSErrors: true })

test.describe("the booking page with JavaScript", () => {
  for (const width of [360, 390, 1440]) {
    test(`/book fits ${width} px with no sideways scroll and has no accessibility violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const response = await page.goto("/book")

      expect(response!.status()).toBe(200)
      await expect(page.locator("[data-meet-embed=ready]")).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
    })
  }

  test("the calendar loads under the page's policy: it frames the scheduler, takes its height and raises no violation or console error", async ({ page, context }) => {
    const violations = await watchCspViolations(context)
    const problems: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text())
    })
    page.on("pageerror", (error) => problems.push(error.message))

    const response = await page.goto("/book")
    expect(response!.headers()["content-security-policy"]).toContain(
      `frame-src 'self' ${SCHEDULER_ORIGIN}`,
    )
    await expect(page.locator("[data-meet-embed=ready]")).toBeVisible()

    const iframe = page.locator("[data-meet-embed] iframe")
    await expect(iframe).toHaveAttribute("src", `${SCHEDULER_ORIGIN}/embed?theme=light`)
    await expect.poll(async () => (await iframe.boundingBox())?.height).toBe(640)
    await expect(page.frameLocator("[data-meet-embed] iframe").getByRole("heading")).toHaveText(
      "Pick a time",
    )
    expect(violations).toEqual([])
    expect(problems).toEqual([])
  })

  for (const colorScheme of ["light", "dark"] as const) {
    test(`the calendar frame asks the scheduler for the ${colorScheme} theme when the page is ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto("/book")

      if (colorScheme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/)
      else await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
      await expect(page.locator("[data-meet-embed] iframe")).toHaveAttribute(
        "src",
        `${SCHEDULER_ORIGIN}/embed?theme=${colorScheme}`,
      )
    })
  }

  test("the calendar that never reports its height gives way to the new-tab link after the wait", async ({ page }) => {
    await page.route(`${SCHEDULER_ORIGIN}/embed*`, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html lang="en"><title>Calendar</title><p>Waiting</p></html>`,
      }))
    await page.goto("/book")
    const embed = page.locator("[data-meet-embed]")

    await expect(embed).toHaveAttribute("data-meet-embed", "failed", { timeout: 15_000 })
    await expect(embed.getByRole("status")).toHaveText("The calendar didn't load here.")
    const link = embed.getByRole("link", { name: /Open the calendar in a new tab/ })
    await expect(link).toHaveAttribute("href", new URL(SCHEDULE_URL).href)
    await expect(link).toHaveAttribute("target", "_blank")
    await expect(embed.getByRole("link", { name: "send a written brief" }))
      .toHaveAttribute("href", "#brief")
  })

  test("no other page may frame the scheduler", async ({ request }) => {
    for (const path of ["/privacy", "/how-i-work"]) {
      const csp = (await request.get(path)).headers()["content-security-policy"]
      expect(csp, path).not.toContain(SCHEDULER_ORIGIN)
    }
  })
})

test.describe("the booking page without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("tells the visitor the calendar needs JavaScript and links to it in a new tab", async ({ page }) => {
    await page.goto("/book")
    const embed = page.locator("[data-meet-embed]")

    await expect(embed).toContainText("The calendar needs JavaScript.")
    await expect(embed.getByRole("link", { name: /Open the calendar in a new tab/ }))
      .toHaveAttribute(
        "href",
        new URL(SCHEDULE_URL).href,
      )
  })
})
