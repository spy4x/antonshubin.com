import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"

// The public website is plain links and forms: a visitor needs no script to get through it.
test.use({ javaScriptEnabled: false })

test("a visitor without JavaScript goes from the home page to the terms page and subscribes", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "I take the whole software side off your plate.",
  )

  // A fresh address each run: the per-address limit allows three confirm mails an hour.
  const email = `mpa-site-${uuidV7().slice(-8)}@example.com`
  await page.goto("/terms")
  await page.locator("[data-e2e=footer-subscribe-email]").fill(email)
  await page.locator("[data-e2e=footer-subscribe-submit]").click()
  // The website answered the post with a redirect, so a reload asks for no second mail.
  await expect(page).toHaveURL("/subscribe?state=sent")
  await expect(page.locator("[data-e2e=subscribe-sent]")).toBeVisible()
})

test("robots.txt points crawlers at a sitemap that lists the privacy page", async ({ request, baseURL }) => {
  const robots = await request.get("/robots.txt")
  expect(robots.ok()).toBe(true)
  expect(await robots.text()).toContain(`Sitemap: ${new URL(baseURL!).origin}/sitemap.xml`)

  const sitemap = await request.get("/sitemap.xml")
  expect(sitemap.ok()).toBe(true)
  expect(await sitemap.text()).toContain(`<loc>${new URL(baseURL!).origin}/privacy</loc>`)
})

test.describe("the home page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const width of [360, 390, 1440]) {
    test(`fits ${width} px with no sideways scroll, and the hero links have 44 px tap areas`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/")

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      // The tap area is an invisible box around the link: a tap 21 px above or below the
      // link's centre must still land on it.
      for (const selector of ["[data-home-upwork] a", "[data-home-promises] a"]) {
        const link = page.locator(selector).first()
        await link.scrollIntoViewIfNeeded()
        const hits = await link.evaluate((a) => {
          const { x, y, width, height } = a.getBoundingClientRect()
          return [-21, 21].map((dy) =>
            a.contains(document.elementFromPoint(x + width / 2, y + height / 2 + dy))
          )
        })
        expect(hits, selector).toEqual([true, true])
      }
    })
  }

  test("has no accessibility violations", async ({ page }) => {
    await page.goto("/")

    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
  })
})

test.describe("the about page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const width of [390, 1440]) {
    test(`fits ${width} px with no sideways scroll and has no accessibility violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/about")

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
    })
  }
})

test.describe("the why-not-just-ai page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const width of [390, 1440]) {
    test(`fits ${width} px with no sideways scroll and has no accessibility violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/why-not-just-ai")

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])

      // A tap 21 px above or below a link's centre must still land on it: a price row, and
      // the first of the two stacked links under the comparison table.
      for (
        const selector of ["[data-price-rows] a", `a[href="/blog/what-a-developer-adds-to-ai"]`]
      ) {
        const link = page.locator(selector).first()
        await link.scrollIntoViewIfNeeded()
        const hits = await link.evaluate((a) => {
          const { x, y, width, height } = a.getBoundingClientRect()
          return [-21, 21].map((dy) =>
            a.contains(document.elementFromPoint(x + width / 2, y + height / 2 + dy))
          )
        })
        expect(hits, selector).toEqual([true, true])
      }
    })
  }
})

test.describe("the how-i-work page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const width of [390, 1440]) {
    test(`fits ${width} px with no sideways scroll and has no accessibility violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/how-i-work")

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
    })
  }
})

test.describe("the infrastructure page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const width of [390, 1440]) {
    test(`fits ${width} px with no sideways scroll and has no accessibility violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/infrastructure")

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
    })
  }

  for (const width of [1024, 1280, 1440]) {
    test(`keeps the map lanes inside the content column and breaks labels only after a dot at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/infrastructure")

      const overflow = await page.evaluate(() => {
        const map = document.querySelector("[data-infra-map]")!.getBoundingClientRect()
        return [...document.querySelectorAll("[data-infra-lane]")]
          .map((lane) => lane.getBoundingClientRect().right - map.right)
          .filter((distance) => distance > 1)
      })
      expect(overflow).toEqual([])
      const split = await page.evaluate(() =>
        [...document.querySelectorAll("[data-infra-node] [data-label-part]")]
          .filter((part) => !/\s/.test(part.textContent!) && part.getClientRects().length > 1)
          .map((part) => part.textContent)
      )
      expect(split).toEqual([])
    })
  }
})

test.describe("the work page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const width of [390, 1440]) {
    test(`fits ${width} px with no sideways scroll, and the links alone on a line have 44 px tap areas`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/work")

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      // A tap 21 px above or below a link's centre must still land on it.
      for (
        const selector of [
          // Not the Book button, which a stack with a `SCHEDULE_URL` shows first.
          "#cta-bottom ul ~ div a:not([data-primary-cta])",
          "[data-tools-line] a",
        ]
      ) {
        const link = page.locator(selector).first()
        await link.scrollIntoViewIfNeeded()
        const hits = await link.evaluate((a) => {
          const { x, y, width, height } = a.getBoundingClientRect()
          return [-21, 21].map((dy) =>
            a.contains(document.elementFromPoint(x + width / 2, y + height / 2 + dy))
          )
        })
        expect(hits, selector).toEqual([true, true])
      }
    })
  }

  test("has no accessibility violations", async ({ page }) => {
    await page.goto("/work")

    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
  })
})

test.describe("a client case page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const slug of ["connectful", "code-review", "sogroya", "roley", "smartlite", "corecircle"]) {
    for (const width of [390, 1440]) {
      test(`/work/${slug} fits ${width} px with no sideways scroll and no accessibility violations`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`/work/${slug}`)

        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
        const result = await new AxeBuilder({ page }).analyze()
        expect(result.violations.map((v) => v.id)).toEqual([])
      })
    }
  }

  const TOURS = [
    { slug: "sogroya", name: "The four steps", second: "Consent" },
    { slug: "roley", name: "Make a movie in four steps", second: "Record scene by scene" },
    { slug: "smartlite", name: "What an operator sees", second: "Alerts" },
    { slug: "corecircle", name: "Corecircle screens", second: "Screen 2" },
  ]
  for (const { slug, name, second } of TOURS) {
    test(`/work/${slug}'s tour steps to the next screen with ArrowRight and back with Home`, async ({ page }) => {
      await page.goto(`/work/${slug}`)
      const tabs = page.getByRole("tablist", { name }).getByRole("tab")

      await tabs.first().focus()
      await page.keyboard.press("ArrowRight")

      await expect(tabs.nth(1)).toBeFocused()
      await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true")
      await expect(tabs.nth(1)).toContainText(second)
      await page.keyboard.press("Home")
      await expect(tabs.first()).toHaveAttribute("aria-selected", "true")
    })
  }
})

test("a keyboard user skips the header: the first Tab shows the skip link and Enter lands on the content", async ({ page }) => {
  await page.goto("/privacy")

  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Skip to content" })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/#main$/)
  await expect(page.getByRole("main")).toBeFocused()
})

for (const path of ["/terms"]) {
  test(`${path} keeps "On this page" in view below the sticky header at 1440 px, and in the text's flow at 390 px (#832)`, async ({ page }) => {
    const toc = page.locator(`nav[data-e2e="on-this-page"]`)
    const article = page.locator("main article")

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(path)
    await article.evaluate((el) => el.lastElementChild!.scrollIntoView({ block: "end" }))
    await expect(toc).toBeInViewport({ ratio: 1 })
    const header = (await page.getByRole("banner").boundingBox())!
    expect((await toc.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    expect(await toc.evaluate((el) => getComputedStyle(el.parentElement!).position)).toBe("static")
    const tocBox = (await toc.boundingBox())!
    expect(tocBox.y + tocBox.height).toBeLessThanOrEqual((await article.boundingBox())!.y)
  })
}

test("a legal page underlines links in its text but not a heading's anchor or a link inside a heading (#832)", async ({ page }) => {
  await page.goto("/terms")
  // Prose with `anchors` puts `<a data-prose-anchor>` right after each heading, outside it.
  await page.evaluate(() => {
    const heading = document.querySelector("main article h2")!
    heading.insertAdjacentHTML(
      "afterend",
      `<a data-prose-anchor="" href="#x" data-e2e="anchor">#</a>`,
    )
    heading.insertAdjacentHTML("beforeend", ` <a href="#x" data-e2e="heading-link">link</a>`)
  })
  const line = (selector: string) =>
    page.locator(selector).first().evaluate((el) => getComputedStyle(el).textDecorationLine)

  expect(await line(`main article p a[href*="antonshubin.com"]`)).toBe("underline")
  expect(await line(`[data-e2e="anchor"]`)).not.toBe("underline")
  expect(await line(`[data-e2e="heading-link"]`)).not.toBe("underline")
})

test.describe("the privacy, payment and not-found pages with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (
    const [path, status] of [["/privacy", 200], ["/pay", 200], ["/no-such-page", 404]] as const
  ) {
    for (const width of [360, 390, 1440]) {
      test(`${path} fits ${width} px with no sideways scroll and has no accessibility violations`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        const response = await page.goto(path)

        expect(response!.status()).toBe(status)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
        const result = await new AxeBuilder({ page }).analyze()
        expect(result.violations.map((v) => v.id)).toEqual([])
      })
    }
  }

  test("the analytics switch keeps the choice across a reload, and says so when the browser refuses it", async ({ page }) => {
    await page.goto("/privacy")
    const status = page.locator("[data-analytics-opt-out] [role=status]")
    await expect(status).toHaveText("Visits from this browser are counted.")

    await page.getByRole("button", { name: "Stop counting my visits" }).click()
    await expect(status).toHaveText("Visits from this browser are not counted.")
    await page.reload()
    await expect(status).toHaveText("Visits from this browser are not counted.")
    await page.getByRole("button", { name: "Count my visits again" }).click()
    await expect(status).toHaveText("Visits from this browser are counted.")

    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error("blocked")
      }
    })
    await page.getByRole("button", { name: "Stop counting my visits" }).click()
    await expect(status).toHaveText("This browser refused to save the choice, so nothing changed.")
  })
})
