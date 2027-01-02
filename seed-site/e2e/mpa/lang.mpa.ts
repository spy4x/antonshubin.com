import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"

test.describe(`the website, English only, without JavaScript`, () => {
  test.use({ javaScriptEnabled: false })

  test(`/privacy answers in English, with its own canonical address and no other version`, async ({ page }) => {
    const response = await page.goto(`/privacy`)

    expect(response?.status()).toBe(200)
    await expect(page.locator(`html`)).toHaveAttribute(`lang`, `en`)
    await expect(page.locator(`html`)).toHaveAttribute(`dir`, `ltr`)
    await expect(page.getByRole(`heading`, { level: 1 })).toBeVisible()
    const canonical = await page.locator(`link[rel=canonical]`).getAttribute(`href`)
    expect(new URL(canonical!).pathname).toBe(`/privacy`)
    await expect(page.locator(`link[rel=alternate][hreflang]`)).toHaveCount(0)
  })

  test(`no page draws a language menu or a language link`, async ({ page }) => {
    await page.goto(`/privacy`)

    await expect(page.locator(`[data-e2e=site-languages]`)).toHaveCount(0)
    await expect(page.locator(`[data-e2e=site-header-languages]`)).toHaveCount(0)
    await expect(page.locator(`a[hreflang]`)).toHaveCount(0)
  })

  test(`/en/privacy answers 301 to /privacy, and every other language's address answers 404`, async ({ request }) => {
    const english = await request.get(`/en/privacy`, { maxRedirects: 0 })
    expect(english.status()).toBe(301)
    expect(english.headers()[`location`]).toBe(`/privacy`)

    for (const path of [`/xx/privacy`, `/de`, `/de/privacy`, `/zh-CN/privacy`, `/ar/privacy`]) {
      expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404)
    }
  })

  test(`an address with a trailing slash answers 301 to the address without it`, async ({ request }) => {
    const answer = await request.get(`/privacy/`, { maxRedirects: 0 })

    expect(answer.status()).toBe(301)
    expect(answer.headers()[`location`]).toBe(`/privacy`)
    expect((await request.get(`/privacy`, { maxRedirects: 0 })).status()).toBe(200)
  })
})

// axe-core runs in the page, so this check needs JavaScript.
test(`the privacy page has no accessibility violations`, async ({ page }) => {
  await page.goto(`/privacy`)

  const result = await new AxeBuilder({ page }).analyze()
  expect(result.violations.map((v) => v.id)).toEqual([])
})
