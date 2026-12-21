import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"

test.describe(`the website, English only, without JavaScript`, () => {
  test.use({ javaScriptEnabled: false })

  test(`/terms answers in English, with its own canonical address and no other version`, async ({ page }) => {
    const response = await page.goto(`/terms`)

    expect(response?.status()).toBe(200)
    await expect(page.locator(`html`)).toHaveAttribute(`lang`, `en`)
    await expect(page.locator(`html`)).toHaveAttribute(`dir`, `ltr`)
    await expect(page.getByRole(`heading`, { level: 1 })).toBeVisible()
    const canonical = await page.locator(`link[rel=canonical]`).getAttribute(`href`)
    expect(new URL(canonical!).pathname).toBe(`/terms`)
    await expect(page.locator(`link[rel=alternate][hreflang]`)).toHaveCount(0)
  })

  test(`no page draws a language menu or a language link`, async ({ page }) => {
    await page.goto(`/terms`)

    await expect(page.locator(`[data-e2e=site-languages]`)).toHaveCount(0)
    await expect(page.locator(`[data-e2e=site-header-languages]`)).toHaveCount(0)
    await expect(page.locator(`a[hreflang]`)).toHaveCount(0)
  })

  test(`/en/terms answers 301 to /terms, and every other language's address answers 404`, async ({ request }) => {
    const english = await request.get(`/en/terms`, { maxRedirects: 0 })
    expect(english.status()).toBe(301)
    expect(english.headers()[`location`]).toBe(`/terms`)

    for (const path of [`/xx/terms`, `/de`, `/de/terms`, `/zh-CN/terms`, `/ar/terms`]) {
      expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404)
    }
  })

  test(`an address with a trailing slash answers 301 to the address without it`, async ({ request }) => {
    const answer = await request.get(`/terms/`, { maxRedirects: 0 })

    expect(answer.status()).toBe(301)
    expect(answer.headers()[`location`]).toBe(`/terms`)
    expect((await request.get(`/terms`, { maxRedirects: 0 })).status()).toBe(200)
  })
})

// axe-core runs in the page, so this check needs JavaScript.
test(`the terms page has no accessibility violations`, async ({ page }) => {
  await page.goto(`/terms`)

  const result = await new AxeBuilder({ page }).analyze()
  expect(result.violations.map((v) => v.id)).toEqual([])
})
