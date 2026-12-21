// #460: /tools/dotfiles in a browser. The shared tool page check (axe, no
// sideways scroll, one h1 at 390 and 1440px), and "Where each file goes":
// the table from 1024px, the disclosures below it, never both. Needs a built
// site and Chromium; see docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import { launchChromium, newPage, WAIT_MS } from "../browser.ts"
import { toolPageProblems } from "../tool-frame-browser.ts"
import { HARNESS_MAP } from "../../components/tools/dotfiles/content.ts"

Deno.test("the dotfiles page has no axe violation, sideways scroll or extra h1 at 390 and 1440px", async () => {
  const site = await startSite({
    // Book renders only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      assertEquals(
        await toolPageProblems(page, site.origin, "/tools/dotfiles"),
        [],
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 1440px the Source column's paths start at the same x as its header", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/tools/dotfiles`)
      // The left edge of each cell's text: the header's text node, each row
      // header's <code>.
      const [head, ...rows] = await page.evaluate(() => {
        const table = document.querySelector("[data-harness-map] table")!
        const th = table.querySelector("thead th")!
        const range = document.createRange()
        range.selectNodeContents(th.firstChild!)
        return [
          range.getBoundingClientRect().left,
          ...[...table.querySelectorAll("tbody th code")].map((c) =>
            c.getBoundingClientRect().left
          ),
        ]
      })
      assertEquals(rows.length, HARNESS_MAP.length)
      for (const left of rows) {
        assert(
          Math.abs(left - head) <= 1,
          `row text at ${left}, header text at ${head}`,
        )
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 390px Tab walks the Where each file goes summaries in order and Enter opens a closed one", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await page.goto(`${site.origin}/tools/dotfiles`, {
        waitUntil: "networkidle",
      })
      const summaries = page.locator("[data-harness-map] summary")
      assertEquals(await summaries.count(), HARNESS_MAP.length)
      await summaries.first().focus()
      for (const [i, row] of HARNESS_MAP.entries()) {
        if (i > 0) await page.keyboard.press("Tab")
        assertEquals(
          (await page.evaluate(() => document.activeElement?.textContent))
            ?.trim(),
          row.source,
          `focus ${i}`,
        )
      }
      // The focus is on the last one, which starts closed.
      const last = page.locator("[data-harness-map] details").last()
      assertEquals(await last.getAttribute("open"), null)
      await page.keyboard.press("Enter")
      assertEquals(await last.getAttribute("open"), "")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Where each file goes is a table at 1440px and disclosures that open on a press at 390px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      const map = page.locator("[data-harness-map]")
      await page.goto(`${site.origin}/tools/dotfiles`, {
        waitUntil: "networkidle",
      })
      assert(await map.locator("table").isVisible(), "1440: no table")
      assertEquals(await map.locator("details:visible").count(), 0)

      await page.setViewportSize({ width: 390, height: 844 })
      assert(!await map.locator("table").isVisible(), "390: table shows")
      const details = map.locator("details")
      assertEquals(
        await map.locator("details:visible").count(),
        HARNESS_MAP.length,
      )
      const last = details.last()
      assertEquals(await last.getAttribute("open"), null)
      await last.locator("summary").click({ timeout: WAIT_MS })
      assertEquals(await last.getAttribute("open"), "")
      assert(
        await last.getByText("not rendered").isVisible(),
        "DSH's mcp.jsonc cell",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
