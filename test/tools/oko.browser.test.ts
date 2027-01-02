// #464: /tools/oko in a browser: the frame's shared check, and "From config
// to card" swapping the card's picture and note by state without fetching a
// picture before it is chosen. Needs a built site and Chromium; see
// docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import { launchChromium, newPage, WAIT_MS } from "../browser.ts"
import { toolPageProblems } from "../tool-frame-browser.ts"

Deno.test("the oko page has no axe violation, sideways scroll or extra h1 at 390 and 1440px", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      assertEquals(
        await toolPageProblems(page, site.origin, "/tools/oko"),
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

for (const javaScript of [true, false]) {
  Deno.test(`choosing Down or "Gatus didn't answer" swaps the card picture and note, ${javaScript ? "fetching each picture only once chosen" : "with JavaScript off"}`, async () => {
    const site = await startSite()
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      const page = await newPage(browser, {
        viewport: { width: 1440, height: 900 },
        javaScriptEnabled: javaScript,
      })
      try {
        const fetched: string[] = []
        page.on("request", (r) => {
          const m = r.url().match(/card-(\w+)\.webp/)
          if (m) fetched.push(m[1])
        })
        await page.goto(`${site.origin}/tools/oko`, {
          waitUntil: "networkidle",
        })
        await page.locator("#config-to-card").scrollIntoViewIfNeeded()
        const shown = page.locator(
          "section[aria-labelledby=config-to-card] img:visible",
        )
        await page.waitForLoadState("networkidle")
        assertEquals(await shown.count(), 1)
        const first = await shown.getAttribute("src")
        assert(first?.includes("card-up.webp"), `shown first: ${first}`)
        // Browsers load every lazy image at once when scripting is off, so
        // the "only once chosen" half holds with JavaScript on.
        if (javaScript) {
          assertEquals(fetched, ["up"], "pictures fetched before a choice")
        }

        for (
          const [label, state, note] of [
            ["Down", "down", "red border"],
            ["Gatus didn't answer", "unknown", "dashed"],
          ]
        ) {
          await page.locator("label", { hasText: label }).click({
            timeout: WAIT_MS,
          })
          // The picture starts loading only after the click restyles it, so
          // "networkidle" can resolve before its request; wait for the image.
          await page.waitForFunction(
            () => {
              const img = [
                ...document.querySelectorAll<HTMLImageElement>(
                  "section[aria-labelledby=config-to-card] img",
                ),
              ].find((i) => i.checkVisibility())
              return img?.complete && img.naturalWidth > 0
            },
            undefined,
            { timeout: WAIT_MS },
          )
          assertEquals(await shown.count(), 1)
          assert(
            (await shown.getAttribute("src"))?.includes(`card-${state}.webp`),
            `${label}: wrong picture`,
          )
          const notes = await page.locator(
            "section[aria-labelledby=config-to-card] p:visible",
          ).allTextContents()
          assert(
            notes.some((n) => n.includes(note)),
            `${label}: note ${JSON.stringify(notes)}`,
          )
        }
        assertEquals(fetched.sort(), ["down", "unknown", "up"])
      } finally {
        await page.close()
      }
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("the card states take one tab stop, and the arrow keys move the choice and swap the picture", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/tools/oko`)
      const shown = page.locator(
        "section[aria-labelledby=config-to-card] img:visible",
      )
      await page.locator("#oko-state-up").focus()
      await page.keyboard.press("ArrowRight")
      assert(await page.locator("#oko-state-down").isChecked(), "Down")
      assert(
        (await shown.getAttribute("src"))?.includes("card-down.webp"),
        "ArrowRight: wrong picture",
      )
      await page.keyboard.press("Tab")
      const left = await page.evaluate(() =>
        !document.activeElement?.closest(
          "section[aria-labelledby=config-to-card] fieldset",
        )
      )
      assert(left, "Tab stayed in the card states")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

for (const width of [390, 1440]) {
  Deno.test(`every config line reads in full beside its marker, with no sideways scroll, at ${width}px (#765)`, async () => {
    const site = await startSite()
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      const page = await newPage(browser, { viewport: { width, height: 900 } })
      try {
        await page.goto(`${site.origin}/tools/oko`, { waitUntil: "load" })
        const hint = page.locator("#oko-config-hint")
        assert(await hint.isVisible(), "#oko-config-hint is not visible")
        assertEquals(
          (await hint.textContent())?.trim(),
          "Hover or focus a line to see its field on the card.",
        )
        const hintBox = await hint.boundingBox()
        const entryBox = await page.locator("#oko-config-entry").boundingBox()
        assert(
          hintBox && entryBox && hintBox.y + hintBox.height <= entryBox.y,
          "#oko-config-hint is not above #oko-config-entry",
        )
        const found = await page.locator("#oko-config-entry").evaluate(
          (code) => {
            const pre = code.closest("pre")!
            const lines = [...code.querySelectorAll("[data-line]")]
            const covered = lines.flatMap((line) => {
              const box = line.getBoundingClientRect()
              const marker = getComputedStyle(line, "::after")
              // The marker is the line's last grid column, at its right edge.
              const markerLeft = box.right - parseFloat(marker.width)
              const markerTop = box.top + parseFloat(marker.marginTop)
              const range = document.createRange()
              range.selectNodeContents(line)
              const text = [...range.getClientRects()]
              const right = Math.max(...text.map((r) => r.right))
              const problems: string[] = []
              // The text is the grid's one item: Firefox would make a bare
              // <wbr> a cell of its own and split a URL over two rows (#768).
              if (line.childNodes.length !== 1) {
                problems.push(`${line.textContent}: not one grid item`)
              }
              // The number, then the empty text a screen reader reads instead.
              if (
                !marker.content.startsWith(
                  `"${line.getAttribute("data-line")}"`,
                )
              ) {
                problems.push(`${line.textContent}: marker ${marker.content}`)
              }
              if (right > markerLeft) {
                problems.push(`${line.textContent}: text runs under its marker`)
              }
              // The marker sits on the line's first row of text.
              if (Math.abs(markerTop - text[0].top) > 6) {
                problems.push(`${line.textContent}: marker off its line`)
              }
              return problems
            })
            return {
              lines: lines.length,
              covered,
              scroll: [pre.scrollWidth, pre.clientWidth],
            }
          },
        )
        assertEquals(found.lines, 8)
        assertEquals(found.covered, [])
        assert(
          found.scroll[0] <= found.scroll[1],
          `the sample scrolls sideways: ${found.scroll[0]}px in ${
            found.scroll[1]
          }px`,
        )
      } finally {
        await page.close()
      }
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("hovering a config line, or focusing it from the keyboard, outlines its marker on the card", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/tools/oko`)
      const marker = page.locator(
        "section[aria-labelledby=config-to-card] [data-oko-marker='6']",
      )
      const outline = () =>
        marker.evaluate((el) => getComputedStyle(el).outlineStyle)
      assertEquals(await outline(), "none")
      const line = page.locator("#oko-config-entry [data-line='6']").first()
      await line.hover()
      assertEquals(await outline(), "solid", "hover")
      await page.mouse.move(0, 0)
      assertEquals(await outline(), "none", "after the pointer leaves")
      await line.focus()
      await page.keyboard.press("Shift+Tab")
      await page.keyboard.press("Tab")
      assertEquals(await outline(), "solid", "focus")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("opening the card lightbox counts only the visible state image and never pages to hidden states (#837)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/tools/oko`, { waitUntil: "networkidle" })
      await page.locator("#config-to-card").scrollIntoViewIfNeeded()
      await page.locator(
        "section[aria-labelledby=config-to-card] img[data-oko-state=up]",
      ).click({ timeout: WAIT_MS })
      const dialog = page.getByRole("dialog", { name: "Screenshot viewer" })
      await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
      const dialogImg = dialog.locator("img")
      assert(
        (await dialogImg.getAttribute("src"))?.includes("card-up.webp"),
        `Up lightbox showed ${await dialogImg.getAttribute("src")}`,
      )
      assertEquals(
        await dialog.getByRole("button", { name: "Next screenshot" }).count(),
        0,
        "Up lightbox should not offer Next screenshot for hidden states",
      )
      assert(
        !(await dialog.textContent())?.includes(" of "),
        `Up lightbox showed a multi-image counter: ${await dialog
          .textContent()}`,
      )
      await dialog.getByRole("button", { name: "Close" }).click()
      await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })

      await page.locator("label", { hasText: "Down" }).click({
        timeout: WAIT_MS,
      })
      await page.waitForFunction(
        () => {
          const img = document.querySelector<HTMLImageElement>(
            "section[aria-labelledby=config-to-card] img[data-oko-state=down]",
          )
          return img?.complete && img.naturalWidth > 0 && img.checkVisibility()
        },
        undefined,
        { timeout: WAIT_MS },
      )
      await page.locator(
        "section[aria-labelledby=config-to-card] img[data-oko-state=down]",
      ).click({ timeout: WAIT_MS })
      await dialog.waitFor({ state: "visible", timeout: WAIT_MS })
      assert(
        (await dialogImg.getAttribute("src"))?.includes("card-down.webp"),
        `Down lightbox showed ${await dialogImg.getAttribute("src")}`,
      )
      assertEquals(
        await dialog.getByRole("button", { name: "Next screenshot" }).count(),
        0,
        "Down lightbox should not offer Next screenshot for hidden states",
      )
      assert(
        !(await dialog.textContent())?.includes(" of "),
        `Down lightbox showed a multi-image counter: ${await dialog
          .textContent()}`,
      )
      await dialog.getByRole("button", { name: "Close" }).click()
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a screen reader does not read the config lines' marker numbers (#765)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await page.goto(`${site.origin}/tools/oko`)
      const entry = page.locator("#oko-config-entry")
      const tree = await entry.ariaSnapshot()
      // The markers are CSS content, so textContent has only the config's own
      // numbers; any extra digit run in the tree is a marker read aloud.
      const digits = (s: string | null) => (s ?? "").match(/\d+/g)
      assertEquals(digits(tree), digits(await entry.textContent()), tree)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
