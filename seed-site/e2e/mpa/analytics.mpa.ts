/// <reference lib="deno.ns" />
import { expect, type Page, test } from "@playwright/test"
import { watchCspViolations } from "../fixtures/csp.ts"

/**
 * The website's analytics against the stand-in tracker `spa-shell.ts` serves at
 * `MPA_UMAMI_ORIGIN` (`e2e/mpa/run.sh`), which keeps every `umami.track` call in `__umamiEvents`.
 * Clicks and submits are stopped before they navigate, so the calls stay readable.
 */

const UMAMI = Deno.env.get("MPA_UMAMI_ORIGIN")!

interface Tracked {
  name: string
  data?: Record<string, unknown>
}

function events(page: Page): Promise<Tracked[]> {
  return page.evaluate(() =>
    (globalThis as unknown as { __umamiEvents?: Tracked[] }).__umamiEvents ?? []
  )
}

/**
 * Keeps the page where it is after a click on a link, or after a submit, once the website's own
 * listeners (which run first, in the capture phase) have seen it.
 */
function stayOnPage(page: Page, type: "click" | "submit"): Promise<void> {
  return page.evaluate((type) => {
    document.addEventListener(type, (event) => event.preventDefault())
  }, type)
}

test("a page loads the tracker from the Umami origin and the website's own events, with no refusal", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  await page.goto("/")

  const tracker = page.locator(`script[src="${UMAMI}/script.js"]`)
  await expect(tracker).toHaveAttribute("data-do-not-track", "true")
  await expect(tracker).toHaveAttribute("data-domains", new URL(page.url()).hostname)
  await expect(page.locator(`script[src="/analytics.js"]`)).toHaveCount(1)
  // The stand-in ran, so the policy let the tracker in.
  await expect.poll(() =>
    page.evaluate(() => typeof (globalThis as unknown as { umami?: unknown }).umami)
  ).toBe("object")
  expect(violations).toEqual([])
})

// The shared footer takes no event on most links, so `/analytics.js` names the ones that leave the
// site, and sends nothing for a link within it or for one Umami counts by its own attribute.
test("names the footer's links to other sites and to email, and no link within the site", async ({ page }) => {
  await page.goto("/")
  await stayOnPage(page, "click")
  const footer = page.getByRole("contentinfo")
  for (const name of ["GitHub", "Dev.to", "Email", "Work", "sitemap.xml"]) {
    await footer.getByRole("link", { name, exact: true }).click()
  }
  await page.getByRole("navigation", { name: "Main navigation" }).first()
    .getByRole("link", { name: "Contact" }).click()

  expect(await events(page)).toEqual([
    { name: "outbound", data: { to: "github" } },
    { name: "outbound", data: { to: "devto" } },
    { name: "outbound", data: { to: "email" } },
  ])
})

test("counts the 404 page once it has loaded", async ({ page }) => {
  await page.goto("/no-such-page")

  await expect.poll(() => events(page)).toEqual([
    { name: "not-found", data: { path: "/no-such-page" } },
  ])
})

test("does not count the 404 page again on a reload", async ({ page }) => {
  await page.goto("/no-such-page")
  await expect.poll(() => events(page)).toEqual([
    { name: "not-found", data: { path: "/no-such-page" } },
  ])

  await page.reload()

  expect(await events(page)).toEqual([])
})

// The island swaps the link for the player once pressed, so each way of pressing gets a fresh page.
for (const how of ["a click", "Space"] as const) {
  test(`counts a play of the home page's video pressed with ${how}, and not as a link`, async ({ page }) => {
    await page.goto("/")
    await stayOnPage(page, "click")
    const play = page.locator("[data-home-video-play]")
    if (how === "a click") await play.click()
    else {
      await play.focus()
      await page.keyboard.press("Space")
    }
    expect(await events(page)).toEqual([{ name: "video", data: { from: "page" } }])
  })
}

for (const how of ["a click", "Space"] as const) {
  test(`counts a play of FoodRazor's video pressed with ${how} as a demo play`, async ({ page }) => {
    await page.goto("/work/foodrazor")
    await stayOnPage(page, "click")
    const play = page.getByRole("link", { name: /Play video/ })
    if (how === "a click") await play.click()
    else {
      await play.focus()
      await page.keyboard.press("Space")
    }
    expect(await events(page)).toEqual([{ name: "demo-play", data: { from: "case-video" } }])
  })
}

test("counts each device FoodRazor's screens are switched to once, with the part it came from", async ({ page }) => {
  await page.goto("/work/foodrazor")
  const chip = (name: string) => page.locator(`label`, { hasText: name })

  await expect(page.getByRole("radio", { name: "Desktop" })).toBeEnabled()
  await chip("Desktop").click()
  await chip("Phone").click()
  await chip("Desktop").click()

  expect(await events(page)).toEqual([
    { name: "case-try", data: { item: "foodrazor", part: "device", step: "desktop" } },
    { name: "case-try", data: { item: "foodrazor", part: "device", step: "phone" } },
  ])
})

test("loads no tracker on a page whose address carries a newsletter token", async ({ page }) => {
  await page.goto("/unsubscribe?list=news&token=not-a-real-token")

  await expect(page.locator(`script[src="${UMAMI}/script.js"]`)).toHaveCount(0)
  await expect(page.locator(`script[src="/analytics.js"]`)).toHaveCount(0)
})
