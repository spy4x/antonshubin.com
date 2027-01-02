/// <reference lib="deno.ns" />
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

/** The profiles the footer leads to elsewhere, which this test does not visit. */
const PROFILES = [
  "mailto:hi@antonshubin.com",
  "https://t.me/spy4x",
  "https://github.com/spy4x",
  "https://www.linkedin.com/in/anton-shubin",
  "https://dev.to/anton_shubin_f26b3cb5a572",
  "https://www.youtube.com/@anton-shubin",
  "https://www.upwork.com/freelancers/ashubin",
  "https://x.com/spy4x",
]

// This stack has no post, and without one the site links to neither the blog nor its feed
// (apps/mpa/site.test.ts covers those links).

test("every header and footer link answers 200 here, or is a profile of Anton's", async ({ page, request }) => {
  await page.goto("/")
  const hrefs = await page.locator("header:not(main header) a[href], footer a[href]")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")!))
  expect(hrefs.length).toBeGreaterThan(20)

  const broken: string[] = []
  for (const href of new Set(hrefs)) {
    if (PROFILES.includes(href)) continue
    const response = await request.get(href)
    if (response.status() !== 200) broken.push(`${href} answered ${response.status()}`)
  }
  expect(broken).toEqual([])
})

// The footer's Subscribe link leads here. It is drawn once a post is live (apps/mpa/site.test.ts).
for (const width of [390, 1440]) {
  test(`Subscribe's address shows the blog's signup at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto("/blog#newsletter-heading")

    await expect(page.locator("#newsletter-heading input[type=email]")).toBeInViewport()
  })
}

test("the phone menu opens, leads on and closes from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  const menu = page.locator("header summary")
  await menu.focus()
  await page.keyboard.press("Enter")

  const panel = page.locator("header details")
  await expect(panel).toHaveAttribute("open", "")
  const names = ["Home", "About", "Work", "Services", "Tools", "How I work"]
  for (const name of [...names, "Infrastructure", "Contact"]) {
    await expect(panel.getByRole("link", { name, exact: true })).toBeVisible()
  }
  expect((await new AxeBuilder({ page }).include("header").include("footer").analyze()).violations)
    .toEqual([])

  // From a link inside the menu, so that focus has to move back.
  await page.keyboard.press("Tab")
  await expect(panel.getByRole("link", { name: "Home", exact: true })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(panel).not.toHaveAttribute("open", "")
  await expect(menu).toBeFocused()

  await page.keyboard.press("Enter")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await expect(panel.getByRole("link", { name: "About", exact: true })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/about$/)
})

test("the open phone menu never covers the focused link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  const menu = page.locator("header summary")
  const panel = page.locator("header details")
  await menu.click()
  await panel.getByRole("link", { name: "Contact", exact: true }).focus()
  await page.keyboard.press("Tab")
  await expect(panel).not.toHaveAttribute("open", "")
  expect(await page.evaluate(() => document.activeElement?.closest("main") !== null)).toBe(true)

  // A press on the page closes it too, and Escape does with the focus on no link at all.
  await menu.click()
  await page.mouse.click(195, 820)
  await expect(panel).not.toHaveAttribute("open", "")
  await menu.click()
  await menu.blur()
  await page.keyboard.press("Escape")
  await expect(panel).not.toHaveAttribute("open", "")
  await expect(menu).toBeFocused()

  // The search opens over the menu and gives it back.
  await menu.click()
  await page.keyboard.press("Control+k")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(panel).toHaveAttribute("open", "")
})

test("the wide screen's row holds today's pages, without the phone menu's own", async ({ page }) => {
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/")
    const nav = page.getByRole("navigation", { name: "Main navigation" }).first()

    const links = nav.getByRole("link")
    await expect(links).toHaveText([
      "Work",
      "Services",
      "Tools",
      "How I work",
      "Contact",
    ])
    // One row, inside the header and the screen.
    const tops = await links.evaluateAll((all) => all.map((a) => a.getBoundingClientRect().top))
    expect(new Set(tops).size, `${width}`).toBe(1)
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow, `${width}`).toBe(0)
  }
})
