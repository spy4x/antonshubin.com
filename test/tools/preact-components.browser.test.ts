// #458: /tools/preact-components in a browser: the shared page checks (axe,
// no sideways scroll, one h1 at 390 and 1440px), and the section's code opens
// from the keyboard with nothing for axe to find, and the theme preview
// switches by keyboard with scripts off. #522: the palette demo works from
// the keyboard. Needs a built site and Chromium; see docs/testing.md
// "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "../harness.ts"
import {
  launchChromium,
  newPage,
  recordUmami,
  trackedCalls,
  WAIT_MS,
} from "../browser.ts"
import { axeViolations, toolPageProblems } from "../tool-frame-browser.ts"

const PATH = "/tools/preact-components"

Deno.test("the preact-components page has no axe violation, sideways scroll or extra h1 at 390 and 1440px", async () => {
  const site = await startSite({
    // Book renders only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      assertEquals(await toolPageProblems(page, site.origin, PATH), [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Show the code opens from the keyboard at 390px, and the open code fits the page and passes axe", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
      const summary = page.locator("[data-palette-code] summary")
      await summary.focus({ timeout: WAIT_MS })
      await page.keyboard.press("Enter")
      const code = page.locator("[data-palette-code] pre")
      await code.waitFor({ state: "visible", timeout: WAIT_MS })
      assert(
        (await code.textContent())?.includes("<CommandPalette"),
        "the open code is not the palette's",
      )
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
      )
      assertEquals(overflow, 0, "the open code scrolls the page sideways")
      assertEquals(await axeViolations(page), [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The value of the focused radio, read by a selector so it works with scripts off. */
async function focusedRadio(page: Page): Promise<string | null> {
  const focused = page.locator("input[name=pc-theme]:focus")
  return await focused.count() ? await focused.getAttribute("value") : null
}

/** The preview frame's colours and the page's background, as computed. */
function previewColours(page: Page) {
  return page.evaluate(() => {
    const frame = getComputedStyle(
      document.querySelector("[data-preview-frame]")!,
    )
    return {
      frame: `${frame.backgroundColor} / ${frame.color}`,
      page: getComputedStyle(document.body).backgroundColor,
    }
  })
}

Deno.test("with scripts off, the search is disabled and says it needs JavaScript, and the preview's Dark and Light radios are one tab stop whose arrow keys repaint only the frame", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
      javaScriptEnabled: false,
    })
    try {
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "load" })
      const dark = await previewColours(page)
      assert(
        await page.locator("[data-palette-demo] [aria-haspopup=dialog]")
          .isDisabled(),
        "the search trigger is live with scripts off",
      )
      const noscript = page.locator("[data-palette-noscript]")
      assert(await noscript.isVisible(), "the no-script line is hidden")
      assert(
        (await noscript.innerText()).startsWith(
          "The search needs JavaScript.",
        ),
        "no line says the search needs JavaScript",
      )

      // Tab reaches the checked radio from the control before it, and the
      // next Tab leaves the pair.
      await page.locator("input[name=pc-theme][value=dark]").focus()
      await page.keyboard.press("Shift+Tab")
      assertEquals(
        await focusedRadio(page),
        null,
        "Shift+Tab stayed in the pair",
      )
      await page.keyboard.press("Tab")
      assertEquals(await focusedRadio(page), "dark")
      await page.keyboard.press("Tab")
      // The disabled search and examples take no stop; the no-script link does.
      assertEquals(
        await page.locator("[data-palette-noscript] a:focus").count(),
        1,
        "Tab did not leave the pair for the no-script link",
      )
      await page.keyboard.press("Shift+Tab")
      await page.keyboard.press("ArrowRight")
      assertEquals(await focusedRadio(page), "light")
      assert(
        await page.locator("input[name=pc-theme][value=light]").isChecked(),
        "the arrow key did not check Light",
      )
      const light = await previewColours(page)
      assert(light.frame !== dark.frame, "Light did not repaint the frame")
      assertEquals(light.page, dark.page, "Light repainted the page")

      await page.keyboard.press("ArrowLeft")
      assertEquals(await previewColours(page), dark, "Dark did not come back")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Light repaints the preview's frame and not the page, and axe finds nothing in either state", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
      // axe's contrast rule skips the search while its fieldset is disabled.
      await liveTrigger(page)
      const colours = () =>
        page.evaluate(() => ({
          frame: getComputedStyle(
            document.querySelector("[data-preview-frame]")!,
          ).backgroundColor,
          page: getComputedStyle(document.body).backgroundColor,
        }))
      const dark = await colours()
      assertEquals(await axeViolations(page), [], "dark preview")
      await page.locator("input[name=pc-theme][value=light]").check({
        force: true,
      })
      // The library's buttons fade their colours; axe must see the end state.
      await page.waitForFunction(() => document.getAnimations().length === 0)
      const light = await colours()
      assert(light.frame !== dark.frame, "Light did not repaint the frame")
      assertEquals(light.page, dark.page, "Light repainted the page")
      assertEquals(await axeViolations(page), [], "light preview")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 390px the first screen shows the h1, the lede and at least half of the clip's poster, and no clip bytes load before the press", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      const videos: string[] = []
      page.on("request", (request) => {
        if (/\.(webm|mp4)(\?|$)/.test(request.url())) {
          videos.push(request.url())
        }
      })
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
      // The page's four-line h1 leaves room for most of the poster, not all.
      for (
        const [selector, share] of [
          ["h1", 1],
          ["[data-tool-lede]", 1],
          ["[data-tool-media] img", 0.5],
        ] as const
      ) {
        const box = await page.locator(selector).first().boundingBox()
        assert(box, `${selector} is not drawn`)
        assert(
          box.y + box.height * share <= 844,
          `${selector} is not on the first screen`,
        )
      }
      assertEquals(videos, [], "the clip loaded before the press")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The search's trigger, once the island has enabled its fieldset. */
async function liveTrigger(page: Page) {
  const trigger = page.locator("[data-palette-demo] [aria-haspopup=dialog]")
  await page.waitForFunction(
    () =>
      // The server render disables the fieldset, not the button.
      document.querySelector(
        "[data-palette-demo] [aria-haspopup=dialog]:enabled",
      ) !== null,
    undefined,
    { timeout: WAIT_MS },
  )
  return trigger
}

/**
 * Waits for the open palette's first row, as listed on screen, to be named
 * `label` first. The name, not the row's text: "Show a toast" shows the hint
 * "Toastr" too. Since 19.0.0 a row's name is its whole text (label, then
 * description), so the label is matched at the start of it.
 */
async function firstResult(page: Page, label: string) {
  await page.locator("dialog[open] [role=option]").first()
    .and(page.getByRole("option", { name: new RegExp(`^${label}(\\s|$)`) }))
    .waitFor({ timeout: WAIT_MS })
}

Deno.test("Ctrl K and / open the palette, Escape closes it back on the field, and each example puts its component on the stage with why it matched", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await recordUmami(page)
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
      await liveTrigger(page)
      const dialog = page.locator("dialog[open]")

      for (const keys of ["Control+k", "/"]) {
        // Off the field: a key typed on the focused trigger opens it too.
        await page.evaluate(() =>
          (document.activeElement as HTMLElement)?.blur()
        )
        await page.keyboard.press(keys)
        await dialog.waitFor({ timeout: WAIT_MS })
        await page.keyboard.press("Escape")
        await dialog.waitFor({ state: "detached", timeout: WAIT_MS })
        // The dialog's close event, which moves focus, runs after `open` goes.
        await page.waitForFunction(
          () =>
            document.activeElement ===
              document.querySelector(
                "[data-palette-demo] [aria-haspopup=dialog]",
              ),
          undefined,
          { timeout: WAIT_MS },
        ).catch(() => {
          throw new Error(`${keys}: Escape did not put focus back on the field`)
        })
      }

      const examples: [string, string, string][] = [
        ["typo", "Combobox", "Matched “combobx” through a typo."],
        [
          "order",
          "DateRangePicker",
          "Matched “picker date” through words in any order.",
        ],
        [
          "layout",
          "Toastr",
          "Matched “ещфые” through the wrong keyboard layout.",
        ],
        ["cyrillic", "Toastr", "Matched “тостр” through Cyrillic and a typo."],
      ]
      for (const [part, name, reason] of examples) {
        await page.locator(`[data-palette-example=${part}]`).focus()
        await page.keyboard.press("Enter")
        await firstResult(page, name)
        await page.keyboard.press("Enter")
        await dialog.waitFor({ state: "detached", timeout: WAIT_MS })
        // Wait for the close event to move focus back, or it can land after
        // the next chip's focus and send its Enter to the field. Since 19.0.0
        // focus returns to the control that opened the palette: this chip.
        await page.waitForFunction(
          (part) =>
            document.activeElement ===
              document.querySelector(`[data-palette-example=${part}]`),
          part,
          { timeout: WAIT_MS },
        )
        const stage = page.locator("[data-palette-stage=filled]")
        assertEquals(await stage.locator("h3").textContent(), name, part)
        assertEquals(
          await stage.locator("[data-palette-reason]").textContent(),
          reason,
        )
        assert(
          (await page.locator("[data-palette-demo] [role=status]").last()
            .textContent())?.startsWith(`${name}, from preact-ui.`),
          `${part}: the pick is not announced`,
        )
      }

      const tried = (await trackedCalls(page))
        .filter(([name]) => name === "tool-try")
        .map(([, data]) => data?.part)
      assertEquals(tried, [
        "palette:open",
        "example:typo",
        "pick:forgiving",
        "example:order",
        "pick:forgiving",
        "example:layout",
        "pick:forgiving",
        "example:cyrillic",
        "pick:forgiving",
      ])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a component picked by hotkey from the top of the page brings the search and the stage into view, at 390 and 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      const page = await newPage(browser, { viewport: { width, height } })
      try {
        await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
        const trigger = await liveTrigger(page)
        const below = await trigger.evaluate((el) =>
          el.getBoundingClientRect().top >= innerHeight
        )
        assert(below, `${width}px: the search starts on the first screen`)
        await page.keyboard.press("Control+k")
        await page.locator("dialog[open] input").fill("toastr")
        await firstResult(page, "Toastr")
        await page.keyboard.press("Enter")
        await page.waitForFunction(
          () => {
            const inView = (el: Element | null) => {
              const box = el?.getBoundingClientRect()
              return !!box && box.top >= 0 && box.bottom <= innerHeight
            }
            return document.activeElement?.matches(
              "[data-palette-demo] [aria-haspopup=dialog]",
            ) && inView(document.activeElement) &&
              inView(document.querySelector("[data-palette-stage=filled] h3"))
          },
          undefined,
          { timeout: WAIT_MS },
        ).catch(() => {
          throw new Error(`${width}px: the search or the stage is off screen`)
        })
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** Presses Ctrl K and types `query` until `first` leads the results. */
async function searchFor(page: Page, query: string, first: string) {
  await page.keyboard.press("Control+k")
  await page.locator("dialog[open] input").fill(query)
  await firstResult(page, first)
}

/**
 * Waits for the whole stage card to be on screen, above the phone tab bar
 * where there is one, with focus on an element matching `focus`.
 */
async function cardInView(page: Page, focus: string, message: string) {
  await page.waitForFunction(
    (focus) => {
      const card = document.querySelector("[data-palette-stage=filled]")
        ?.getBoundingClientRect()
      const bar = document.querySelector("[data-e2e=rail-shell-tabbar]")
        ?.getBoundingClientRect()
      return !!card && card.top >= 0 &&
        card.bottom <= (bar?.height ? bar.top : innerHeight) &&
        !!document.activeElement?.matches(focus)
    },
    focus,
    { timeout: WAIT_MS },
  ).catch(() => {
    throw new Error(message)
  })
}

/**
 * Presses `key` in the open palette and asserts that the page has not
 * scrolled once the dialog's close event has been handled.
 */
async function closesWithoutScrolling(
  page: Page,
  key: string,
  message: string,
) {
  const before = await page.evaluate(() => {
    delete document.documentElement.dataset.closed
    // The task after the close event, so the demo's own handler has run.
    document.addEventListener(
      "close",
      () => setTimeout(() => document.documentElement.dataset.closed = ""),
      { capture: true, once: true },
    )
    return scrollY
  })
  await page.keyboard.press(key)
  await page.waitForFunction(
    () => "closed" in document.documentElement.dataset,
    undefined,
    { timeout: WAIT_MS },
  )
  assertEquals(await page.evaluate(() => scrollY), before, message)
}

Deno.test("a component picked by hotkey brings the whole stage card into view, clear of the phone tab bar and with focus on a link above the demo", async (t) => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    await t.step("the search behind the tab bar, 390px", async () => {
      const page = await newPage(browser!, {
        viewport: { width: 390, height: 844 },
      })
      try {
        await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
        const trigger = await liveTrigger(page)
        const putTriggerBehindBar = () =>
          trigger.evaluate((el) => {
            const bar = document.querySelector("[data-e2e=rail-shell-tabbar]")!
              .getBoundingClientRect()
            scrollBy(0, el.getBoundingClientRect().top - bar.top - 8)
            const { top, bottom } = el.getBoundingClientRect()
            return top >= bar.top && bottom <= innerHeight
          })
        const field = "[data-palette-demo] [aria-haspopup=dialog]"
        assert(await putTriggerBehindBar(), "the search is not behind the bar")
        await searchFor(page, "toastr", "Toastr")
        await page.keyboard.press("Enter")
        await cardInView(
          page,
          field,
          "the card is off screen or behind the tab bar",
        )

        // The card inside the window, but its foot behind the bar.
        await page.locator("[data-palette-stage]").evaluate((el) =>
          scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 10)
        )
        await searchFor(page, "toastr", "Toastr")
        await page.keyboard.press("Enter")
        await cardInView(
          page,
          field,
          "the card's foot stays behind the tab bar",
        )

        // No pick: the focused search alone clears the bar.
        assert(await putTriggerBehindBar(), "the search is not behind the bar")
        await searchFor(page, "toastr", "Toastr")
        await page.keyboard.press("Escape")
        await page.waitForFunction(
          (field) =>
            document.activeElement!.matches(field) &&
            document.activeElement!.getBoundingClientRect().bottom <=
              document.querySelector("[data-e2e=rail-shell-tabbar]")!
                .getBoundingClientRect().top,
          field,
          { timeout: WAIT_MS },
        ).catch(() => {
          throw new Error("Escape left the focused search behind the tab bar")
        })
      } finally {
        await page.close()
      }
    })
    await t.step("Escape from the page top, 1440px", async () => {
      const page = await newPage(browser!, {
        viewport: { width: 1440, height: 900 },
      })
      try {
        await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
        await liveTrigger(page)
        await searchFor(page, "toastr", "Toastr")
        await page.keyboard.press("Escape")
        await page.waitForFunction(
          () => {
            const el = document.activeElement!
            // The focus ring is drawn 4px outside the search.
            return el.matches("[data-palette-demo] [aria-haspopup=dialog]") &&
              el.getBoundingClientRect().bottom + 4 <= innerHeight
          },
          undefined,
          { timeout: WAIT_MS },
        ).catch(() => {
          throw new Error("the window's edge cuts the search's focus ring")
        })
      } finally {
        await page.close()
      }
    })
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await t.step(`a link above the demo focused, ${width}px`, async () => {
        const page = await newPage(browser!, { viewport: { width, height } })
        try {
          await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
          await liveTrigger(page)
          // The breadcrumb's way back to /tools.
          const link = page.locator("main a[href='/tools']:visible").first()
          await link.focus({ timeout: WAIT_MS })
          assert(
            await link.evaluate((el) =>
              el === document.activeElement &&
              el.compareDocumentPosition(
                  document.querySelector("[data-palette-demo]")!,
                ) === Node.DOCUMENT_POSITION_FOLLOWING &&
              document.querySelector("[data-palette-stage]")!
                  .getBoundingClientRect().top >= innerHeight
            ),
            "no focused link above a stage that starts off screen",
          )
          await link.evaluate((el) => el.setAttribute("data-test-link", ""))

          await searchFor(page, "toastr", "Toastr")
          await closesWithoutScrolling(page, "Escape", "Escape scrolled")
          await searchFor(page, "show a toast", "Show a toast")
          await closesWithoutScrolling(page, "Enter", "a command scrolled")

          await searchFor(page, "toastr", "Toastr")
          await page.keyboard.press("Enter")
          await cardInView(page, "[data-test-link]", "first pick: off screen")

          // Away again, focus still on the link.
          await page.evaluate(() => scrollTo(0, 0))
          await searchFor(page, "toastr", "Toastr")
          await closesWithoutScrolling(
            page,
            "Escape",
            "Escape after a pick scrolled",
          )
          await searchFor(page, "toastr", "Toastr")
          await page.locator("dialog[open] [role=option]").first().click()
          await cardInView(
            page,
            "[data-test-link]",
            "same pick again, by click",
          )
        } finally {
          await page.close()
        }
      })
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("from the keyboard, Show a toast shows Toastr with a working Undo and typing light then Enter switches the preview to Light, repainting only the frame, with nothing for axe to find open or closed at 390 and 1440px in both themes", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      const page = await newPage(browser, {
        viewport: { width, height: width === 390 ? 844 : 900 },
      })
      try {
        await recordUmami(page)
        await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
        const trigger = await liveTrigger(page)
        const dialog = page.locator("dialog[open]")
        const settled = () =>
          page.waitForFunction(() =>
            document.getAnimations().every((a) => a.playState !== "running")
          )
        assertEquals(await axeViolations(page), [], `${width}: dark, closed`)

        await trigger.focus()
        await page.keyboard.type("show a toast")
        await firstResult(page, "Show a toast")
        await settled()
        assertEquals(await axeViolations(page), [], `${width}: dark, open`)
        await page.keyboard.press("Enter")
        // Tab starts from the field only once the dialog has closed and
        // returned focus; and a toast with an action dismisses itself after
        // 10 s unless the pointer is over it or focus is in it, so hovering it
        // keeps Undo there however slowly the Tabs run.
        await dialog.waitFor({ state: "detached", timeout: WAIT_MS })
        const toast = page.getByText("This is Toastr. It closes by itself.")
        await toast.hover({ timeout: WAIT_MS })
        await settled()
        let onUndo = false
        for (let i = 0; i < 20 && !onUndo; i++) {
          await page.keyboard.press("Tab")
          onUndo = await page.evaluate(() =>
            document.activeElement?.textContent === "Undo"
          )
        }
        assert(onUndo, `${width}: Tab never reaches Undo`)
        await page.keyboard.press("Enter")
        await page.getByText("Undone. Nothing changed: it's a demo.")
          .waitFor({ timeout: WAIT_MS })

        const before = await previewColours(page)
        await trigger.focus()
        await page.keyboard.press("Control+k")
        // "light" also starts Lightbox's name; the command's own word wins.
        await page.keyboard.type("light")
        await firstResult(page, "Switch the preview to Light")
        await page.keyboard.press("Enter")
        await dialog.waitFor({ state: "detached", timeout: WAIT_MS })
        assert(
          await page.locator("input[name=pc-theme][value=light]").isChecked(),
          `${width}: Light is not checked`,
        )
        await settled()
        const after = await previewColours(page)
        assert(after.frame !== before.frame, `${width}: the frame kept Dark`)
        assertEquals(after.page, before.page, `${width}: the page repainted`)
        assertEquals(await axeViolations(page), [], `${width}: light, closed`)
        await page.keyboard.press("Control+k")
        await firstResult(page, "Switch the preview to Dark")
        await settled()
        assertEquals(await axeViolations(page), [], `${width}: light, open`)
        await page.keyboard.press("Escape")
        const overflow = await page.evaluate(() =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
        )
        assertEquals(overflow, 0, `${width}: the page scrolls sideways`)

        const tried = (await trackedCalls(page))
          .filter(([name]) => name === "tool-try")
          .map(([, data]) => data?.part)
        assertEquals(tried, [
          "palette:open",
          "command:toast",
          "command:undo",
          "command:theme-light",
        ])
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a denied clipboard says so in a toast and selects the import line for copying by hand", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: () => Promise.reject(new Error("denied")) },
        })
        document.execCommand = () => false
      })
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
      await (await liveTrigger(page)).focus()
      await page.keyboard.type("toastr")
      await firstResult(page, "Toastr")
      await page.keyboard.press("Enter")
      await page.locator("[data-palette-stage=filled] button", {
        hasText: "Copy",
      }).click()
      await page.getByText(
        "Couldn't copy. Select the line and copy it yourself.",
      ).waitFor({ timeout: WAIT_MS })
      const line = page.locator("[data-palette-import]")
      assert(
        await line.evaluate((el) => el === document.activeElement),
        "the import line is not focused",
      )
      assertEquals(
        await page.evaluate(() => getSelection()?.toString()),
        `import { Toastr } from "@spy4x/preact-ui"`,
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the open palette lists a component named as typed above a command that has the word, and a command's own word above a component that only starts with it", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
      await (await liveTrigger(page)).focus()
      const cases = [
        ["toastr", "Toastr"],
        ["toast", "Toastr"],
        ["light", "Switch the preview to Light"],
        ["ligth", "Switch the preview to Light"],
      ]
      for (const [query, first] of cases) {
        if (query !== cases[0][0]) await page.keyboard.press("ControlOrMeta+a")
        await page.keyboard.type(query)
        await firstResult(page, first)
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The idle callbacks the palette demo queued, held back by the test. */
interface Idle {
  idleCallbacks: (() => void)[]
  requestIdleCallback: (cb: () => void) => number
}

Deno.test("the palette demo loads its chunk only after the page has loaded and the browser is idle, never at mount", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      // The idle callback is held back until the test runs it.
      await page.addInitScript(() => {
        const w = globalThis as unknown as Idle
        w.idleCallbacks = []
        w.requestIdleCallback = (cb: () => void) => w.idleCallbacks.push(cb)
      })
      const chunks: string[] = []
      page.on("request", (request) => {
        if (/\/PaletteDemoLive-[^/]*\.js$/.test(request.url())) {
          chunks.push(request.url())
        }
      })
      await page.goto(`${site.origin}${PATH}`, { waitUntil: "load" })
      // The server render disables the fieldset, so its trigger is disabled.
      const trigger = page.locator("[data-palette-demo] [aria-haspopup=dialog]")
      // The island has hydrated once its idle callback is waiting.
      await page.waitForFunction(
        () => (globalThis as unknown as Idle).idleCallbacks.length > 0,
        undefined,
        { timeout: WAIT_MS },
      )
      assertEquals(chunks, [], "the demo loaded before the browser was idle")
      assert(await trigger.isDisabled(), "the demo is live before idle")

      await page.evaluate(() =>
        (globalThis as unknown as Idle).idleCallbacks.forEach((cb) => cb())
      )
      await liveTrigger(page)
      assertEquals(chunks.length, 1, "the idle callback did not load the demo")
      assert(await trigger.isEnabled(), "the demo is not live after idle")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the palette lists the guide command, and drops it when the tool has no live guide link", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const guide = (page: Page) =>
      page.getByRole("option", { name: /Open the live UI guide/ })
    for (const live of [true, false]) {
      const page = await newPage(browser, {
        viewport: { width: 1440, height: 900 },
      })
      try {
        if (!live) {
          // The island's props carry the guide link as a quoted string.
          await page.route(`**${PATH}`, async (route) => {
            const response = await route.fetch()
            await route.fulfill({
              response,
              body: (await response.text()).replaceAll(
                `\\"https://spy4x.github.io/preact-components\\"`,
                `\\"\\"`,
              ),
            })
          })
        }
        await page.goto(`${site.origin}${PATH}`, { waitUntil: "networkidle" })
        await (await liveTrigger(page)).focus()
        await page.keyboard.press("ControlOrMeta+k")
        // Every command is listed for an empty query.
        await page.getByRole("option", { name: /Copy the install command/ })
          .waitFor({ timeout: WAIT_MS })
        assertEquals(await guide(page).count(), live ? 1 : 0, `live: ${live}`)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
