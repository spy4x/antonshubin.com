import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { watchCspViolations } from "../fixtures/csp.ts"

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
  // The API mails only for a form opened at least two seconds before its post.
  await page.waitForTimeout(2_000)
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

  for (
    const slug of [
      "connectful",
      "code-review",
      "sogroya",
      "roley",
      "smartlite",
      "corecircle",
      "foodrazor",
      "truth-or-dare",
    ]
  ) {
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
    { slug: "corecircle", name: "Corecircle screens", second: "Create workout" },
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

  test("/work/foodrazor shows three phone steps, switches to two desktop steps with a note", async ({ page }) => {
    await page.goto(`/work/foodrazor`)
    const device = page.getByRole("radio", { name: "Desktop" })
    await expect(device).toBeEnabled()
    await expect(page.getByRole("radio", { name: "Phone" })).toBeChecked()
    await expect(page.locator(`[data-case-device="phone"]`).getByRole("tab")).toHaveCount(3)

    await page.locator(`label`, { hasText: `Desktop` }).click()

    const desktop = page.locator(`[data-case-device="desktop"]`)
    await expect(desktop.getByRole("tab")).toHaveText([
      /1\s*Digitize paper invoices/,
      /2\s*Tracking price fluctuations/,
    ])
    await expect(desktop).toContainText(`Automating orders to suppliers: no desktop screenshot.`)
    await expect(desktop.getByRole("img").first()).toHaveAttribute("alt", /Screenshot 1 of 2/)
  })

  test("/work/foodrazor loads no YouTube until the poster is pressed, then plays inside the CSP", async ({ page, context }) => {
    const violations = await watchCspViolations(context)
    const requests: string[] = []
    page.on("request", (r) => requests.push(r.url()))
    await page.goto(`/work/foodrazor`)
    expect(requests.filter((u) => /youtube\.com|youtube-nocookie|ytimg|googlevideo/.test(u)))
      .toEqual([])

    await page.getByRole("link", { name: /Play video/ }).click()

    const frame = page.locator(`iframe[title="FoodRazor video overview"]`)
    await expect(frame).toHaveAttribute(
      "src",
      `https://www.youtube-nocookie.com/embed/IL3M0A7g0SE?autoplay=1`,
    )
    await expect(frame).toBeFocused()
    expect(violations).toEqual([])
  })

  test("/work/foodrazor gives a 390 px phone with a 1.75 pixel ratio the 640 px poster", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 900 },
      deviceScaleFactor: 1.75,
    })
    const page = await context.newPage()
    const posters: string[] = []
    page.on("request", (r) => /video-poster/.test(r.url()) && posters.push(r.url()))
    await page.goto(`/work/foodrazor`)
    await page.waitForLoadState(`load`)
    await context.close()

    expect(posters.map((u) => new URL(u).pathname)).toEqual([
      `/img/projects/foodrazor/video-poster-640.webp`,
    ])
  })

  test("/work/truth-or-dare lights the requests flow first and the chat flow after ArrowRight", async ({ page }) => {
    await page.goto(`/work/truth-or-dare`)
    const lit = page.locator(`[data-dare-lit]:visible`)
    const sentence = page.locator(`[data-dare-sentence]:visible`)
    await expect(page.locator(`#dare-flow-requests`)).toBeChecked()
    await expect(lit).toHaveCount(4)
    await expect(sentence).toHaveAttribute(`data-dare-sentence`, `requests`)

    await page.locator(`#dare-flow-requests`).focus()
    await page.keyboard.press("ArrowRight")

    await expect(page.locator(`#dare-flow-chat`)).toBeChecked()
    await expect(page.locator(`[data-dare-node="socket"] [data-dare-lit]`)).toBeVisible()
    await expect(page.locator(`[data-dare-node="web"] [data-dare-lit]`)).toBeHidden()
    await expect(sentence).toHaveAttribute(`data-dare-sentence`, `chat`)
  })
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

test.describe("a tool page with JavaScript", () => {
  test.use({ javaScriptEnabled: true })

  for (const slug of ["air-quality-sensor", "pursekin", "toread-today"]) {
    for (const width of [390, 1440]) {
      test(`/tools/${slug} fits ${width} px with no sideways scroll and no accessibility violations`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`/tools/${slug}`)

        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
        const result = await new AxeBuilder({ page }).analyze()
        expect(result.violations.map((v) => v.id)).toEqual([])
      })
    }
  }

  test("/tools/pursekin shows the facts beside where it stands on a desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/tools/pursekin")
    const standing = (await page.getByRole("region", { name: "Where it stands" }).boundingBox())!
    const facts = (await page.getByLabel("Tool facts").boundingBox())!

    expect(facts.x).toBeGreaterThanOrEqual(standing.x + standing.width)
  })

  for (const slug of ["pursekin", "toread-today"]) {
    test(`/tools/${slug} puts every fact's label on the first line of its value`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(`/tools/${slug}`)
      const rows = await page.getByLabel("Tool facts").locator("dl > div").evaluateAll((all) =>
        all.map((row) => {
          const [label, value] = [...row.children].map((cell) => {
            const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
            while (texts.nextNode()) {
              if (texts.currentNode.parentElement!.closest(".sr-only")) continue
              const range = document.createRange()
              range.selectNodeContents(texts.currentNode)
              return range.getClientRects()[0].top
            }
            return NaN
          })
          return { term: row.children[0].textContent, off: Math.abs(label - value) }
        })
      )

      expect(rows.length).toBeGreaterThan(1)
      // A smaller type size on the same baseline starts up to 3 px lower.
      expect(rows.filter(({ off }) => !(off <= 4))).toEqual([])
    })
  }

  test("/tools/toread-today's hero and a screenshot open from the keyboard, though the tracker throws, and Escape returns focus", async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(window, {
        umami: {
          track: () => {
            throw new Error("blocked")
          },
        },
      })
    })
    await page.goto("/tools/toread-today")
    const pictures = page.getByRole("button", { name: /^Open full size/ })
    const viewer = page.getByRole("dialog", { name: "Screenshot viewer" })
    await expect(pictures).toHaveCount(3)

    for (const picture of [pictures.first(), pictures.nth(1)]) {
      await picture.focus()
      await page.keyboard.press("Enter")
      await expect(viewer).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(viewer).toBeHidden()
      await expect(picture).toBeFocused()
    }
  })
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
