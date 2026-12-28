import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { launchChromium, newPage } from "./browser.ts"
import { startSite } from "./harness.ts"

Deno.test("Home and Work product links follow the visible order by keyboard and fit the viewport", async () => {
  const site = await startSite()
  let browser
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    const names = ["Pursekin", "Seed", "Issuemill"]
    for (const name of names) await site.html(`/tools/${name.toLowerCase()}`)
    for (const path of ["/", "/work"]) {
      await page.goto(site.origin + path, { waitUntil: "networkidle" })
      const section = page.getByRole("region", {
        name: "Products I build and run",
      })
      assertEquals(await section.count(), 1, `${path} product section`)
      const links = section.getByRole("list").getByRole("link")
      assertEquals(await links.allTextContents(), names)
      for (const width of [360, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 })
        await section.evaluate((el) => el.scrollIntoView({ block: "center" }))
        await links.first().focus()
        const boxes = await links.evaluateAll((elements) =>
          elements.map((el) => {
            const { x, y, height } = el.getBoundingClientRect()
            return { x, y, height }
          })
        )
        await page.keyboard.press("Shift+Tab")
        for (const [i, name] of names.entries()) {
          await page.keyboard.press("Tab")
          const link = links.nth(i)
          assertEquals(
            await link.getAttribute("href"),
            `/tools/${name.toLowerCase()}`,
          )
          assert(
            await link.evaluate((el) => el.matches(":focus-visible")),
            `${name} focus at ${width}`,
          )
          const box = boxes[i]
          const previous = boxes[i - 1]
          if (width < 400) assert(box.height >= 44, `${name} touch target`)
          if (previous) {
            assert(
              width < 400
                ? box.y > previous.y && box.x === previous.x
                : box.y === previous.y && box.x > previous.x,
              `${name} layout at ${width}`,
            )
          }
        }
        assert(
          await page.evaluate(() =>
            document.documentElement.scrollWidth <= innerWidth
          ),
          `${path} overflow at ${width}`,
        )
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
