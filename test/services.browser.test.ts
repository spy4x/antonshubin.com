// Browser guards for the services pages (#547): a phone sees a service's
// promises once, the /catalog cards line up their checklists per row from
// 1024px, and each step of the compact promise timeline is a link named by its
// title alone. #890: the service lead keeps its 42rem line length. Needs a
// built site and Chromium; see docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { type Site, startSite } from "./harness.ts"
import { launchChromium, newPage } from "./browser.ts"
import { catalogItems, catalogPromises } from "../lib/catalog.ts"
import { promise, promises } from "../lib/promises.ts"
import { SAAS_MVP_SLUG } from "../lib/saas-mvp.ts"

const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1440, height: 900 }

/** Runs `fn` with a page at `viewport`, then closes the site, browser and page. */
async function withPage(
  viewport: { width: number; height: number },
  fn: (page: Page, site: Site) => Promise<void>,
) {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, { viewport })
    await fn(page, site)
  } finally {
    await browser?.close()
    await site.stop()
  }
}

/** The price card's Promises row: its `<dd>` list, hidden with the row. */
const PROMISES_ROW = "[data-service-promises]"
/** The main column's "What you can count on" section. */
const PROMISES_SECTION = 'section[aria-labelledby="service-promises"]'

for (const viewport of [PHONE, DESKTOP]) {
  Deno.test(`the price card's Promises row at ${viewport.width}px shows only where the page body doesn't list the promises`, async () => {
    await withPage(viewport, async (page, site) => {
      for (const item of catalogItems) {
        await page.goto(`${site.origin}/catalog/${item.slug}`)
        const inBody = catalogPromises(item.slug).length >= 2
        const rowVisible = await page.locator(PROMISES_ROW).isVisible()
        const expected = !inBody || viewport.width >= 1024
        assertEquals(
          rowVisible,
          expected,
          `${item.slug} at ${viewport.width}px: the card's Promises row is ${
            rowVisible ? "visible" : "hidden"
          }`,
        )
        if (inBody) {
          assert(
            await page.locator(PROMISES_SECTION).isVisible(),
            `${item.slug} at ${viewport.width}px: no "What you can count on"`,
          )
        }
      }
    })
  })
}

Deno.test("the two /catalog cards of each row start their checklists at the same height at 1440px", async () => {
  await withPage(DESKTOP, async (page, site) => {
    await page.goto(`${site.origin}/catalog`)
    const tops = await page.locator("[data-catalog-points]").evaluateAll((
      lists,
    ) => lists.map((l) => l.getBoundingClientRect().top))
    assertEquals(tops.length, catalogItems.length)
    for (let i = 0; i + 1 < tops.length; i += 2) {
      assert(
        Math.abs(tops[i] - tops[i + 1]) <= 1,
        `cards ${i + 1} and ${i + 2}: checklists start at ${tops[i]}px and ${
          tops[i + 1]
        }px`,
      )
    }
  })
})

for (
  const [path, titles] of [
    ["/", promises.map((p) => p.title)],
    [
      `/catalog/${SAAS_MVP_SLUG}`,
      catalogPromises(SAAS_MVP_SLUG).map((id) => promise(id).title),
    ],
  ] as const
) {
  Deno.test(`each compact promise link on ${path} is named by its promise title`, async () => {
    await withPage(DESKTOP, async (page, site) => {
      await page.goto(`${site.origin}${path}`)
      const timeline = page.locator('[data-promise-timeline="compact"]')
      assertEquals(
        await timeline.getByRole("link").count(),
        titles.length,
        `${path}: one link per promise`,
      )
      for (const title of titles) {
        assertEquals(
          await timeline.getByRole("link", { name: title, exact: true })
            .count(),
          1,
          `${path}: no link named exactly "${title}"`,
        )
      }
    })
  })
}

Deno.test("a service's lead keeps its 42rem line length at 1440px", async () => {
  // #890: `max-w-2xl` on `[data-service-lead]`; without it the lead runs the
  // width of the hero.
  await withPage(DESKTOP, async (page, site) => {
    await page.goto(`${site.origin}/catalog/${SAAS_MVP_SLUG}`)
    const maxWidth = await page.locator("[data-service-lead]").evaluate((el) =>
      getComputedStyle(el).maxWidth
    )
    assertEquals(maxWidth, "672px")
  })
})
