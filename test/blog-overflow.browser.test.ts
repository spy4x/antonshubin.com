// Browser-driven guards for the Writing pages. #222: at 390px no blog post
// is wider than the screen, and no "Read next" row ends past its right edge
// (the old Previous/Next cards once ran 335px past it while an ancestor
// clipped them, so only each row's own box shows such an overflow). #274:
// /blog and six sample posts have no horizontal scroll and no axe
// violations at 390 and 1440px, and the image lightbox closes on a tap
// beside the image. #609: the tables of two posts with long prose cells
// wrap to fit the column at both widths, and a short value stays on one
// line. #890: the post column keeps its 40.8em line length at 1440px. Runs
// under `deno task test:browser`, sharing test/browser.ts's Chromium launch.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page, Route } from "playwright"
import axeCore from "axe-core"
import { startSite } from "./harness.ts"
import {
  colourShare,
  INK,
  launchChromium,
  newPage,
  PARCHMENT,
  rendered,
  settleTransitions,
} from "./browser.ts"

/**
 * Watches the lightbox picture now on screen. The returned call resolves once
 * that element has loaded or failed and the page has drawn what follows.
 */
async function watchPicture(page: Page): Promise<() => Promise<void>> {
  const picture = (await page.$(".lightbox-image"))!
  await picture.evaluate((el) => {
    const end = () => el.setAttribute("data-ended", "")
    el.addEventListener("load", end)
    el.addEventListener("error", end)
  })
  return async () => {
    await page.waitForFunction((el) => el.hasAttribute("data-ended"), picture)
    await rendered(page)
  }
}

/** Rule ids and offending markup of every axe-core WCAG 2 A/AA violation on the loaded page. */
async function axeViolations(
  page: Page,
  tags = ["wcag2a", "wcag2aa"],
): Promise<string[]> {
  // Injected through page.evaluate, not a <script> tag, so the site's CSP
  // does not block it (see test/contrast.browser.test.ts).
  await page.evaluate(axeCore.source)
  await settleTransitions(page)
  const results = await page.evaluate(async (values) => {
    // deno-lint-ignore no-explicit-any
    const axe = (globalThis as any).axe
    return await axe.run(document, { runOnly: { type: "tag", values } })
  }, tags) as { violations: { id: string; nodes: { html: string }[] }[] }
  return results.violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)
  )
}

Deno.test("no blog post or its Read next rows run past the screen at 390px, and no short hyphenated inline code breaks at its hyphen", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    const xml = await site.html("/sitemap.xml")
    const posts = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => new URL(m[1]).pathname)
      .filter((p) => p.startsWith("/blog/") && !p.startsWith("/blog/topic/"))
    assert(posts.length > 1, "sitemap.xml lists no blog posts")
    let rowsSeen = 0

    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    const wide: string[] = []
    const broken: string[] = []
    let hyphenatedSeen = 0
    for (const path of posts) {
      await page.goto(`${site.origin}${path}`, { waitUntil: "load" })
      const { scrollWidth, clientWidth, rows, hyphenated, split } = await page
        .evaluate(() => {
          // #765: a code name under 30 characters fits a 390px column, so
          // more than one line means it broke at its hyphen. Lines are the
          // text's own boxes: an inline-block chip has one box however it wraps.
          // A table's code is left out: its column may be narrower than the
          // name, and the #609 test below guards how it wraps there.
          const short = [
            ...document.querySelectorAll(".blog-content :not(pre) > code"),
          ].filter((el) => {
            const text = el.textContent ?? ""
            return text.includes("-") && text.length < 30 &&
              !el.closest("table")
          })
          const lines = (el: Element) => {
            const range = document.createRange()
            range.selectNodeContents(el)
            return new Set(
              [...range.getClientRects()].map((r) => Math.round(r.top)),
            ).size
          }
          return {
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            rows: [...document.querySelectorAll("[data-read-next] li")].map((
              li,
            ) => li.getBoundingClientRect().right),
            hyphenated: short.length,
            split: short.filter((el) => lines(el) > 1).map((el) =>
              el.textContent
            ),
          }
        })
      if (scrollWidth > clientWidth) {
        wide.push(`${path} (page ${scrollWidth}px)`)
      }
      hyphenatedSeen += hyphenated
      for (const code of split) broken.push(`${path}: ${code}`)
      rowsSeen += rows.length
      for (const right of rows) {
        if (right > clientWidth) {
          wide.push(`${path} (row ends at ${Math.round(right)}px)`)
        }
      }
    }
    assert(
      rowsSeen > 0,
      "no [data-read-next] row found; the selector is stale",
    )
    assert(
      wide.length === 0,
      `these posts run past a 390px screen: ${wide.join(", ")}`,
    )
    assert(hyphenatedSeen > 0, "no hyphenated inline code found in any post")
    assertEquals(broken, [], "inline code broken across lines")
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("/blog and six sample posts have no horizontal scroll and no axe violations at 390 and 1440px", async () => {
  // A long post with code and a contents list, a short one, one with images.
  const paths = [
    "/blog",
    "/blog/topic/founders",
    "/blog/building-mcp-servers-with-deno",
    "/blog/zond-sso-probe-bridge",
    "/blog/ship-it-today",
    // The two posts with wide tables (#334).
    "/blog/opus-5-5-vs-sonnet-5-agent-costs",
    "/blog/preact-component-library-without-shadcn",
    // The step-vs-rate explorer's table.
    "/blog/neon-hydrogen-carbon-fable-agent-costs",
    // Cards in place of a wide table, and a calculator (#820).
    "/blog/claude-code-vs-antigravity-vs-codex",
    // A calculator with text fields (#780).
    "/blog/claude-codex-antigravity-200-plans",
  ]
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      const page = await newPage(browser, {
        viewport: { width, height: 900 },
      })
      try {
        for (const path of paths) {
          await page.goto(`${site.origin}${path}`, {
            waitUntil: "networkidle",
          })
          const where = `${path} at ${width}px`
          const { scrollWidth, clientWidth } = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }))
          assert(scrollWidth <= clientWidth, `${where}: ${scrollWidth}px`)
          assertEquals(await axeViolations(page), [], where)
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("prose tables wrap to fit the column at 390 and 1440px, without splitting a code name or a short value", async () => {
  // #609: with nowrap cells these ran 1602px and 931px wide in a 748px column.
  // A code name with no space or hyphen (`Deno.errors.NotFound`) stays on one
  // line: split mid-word, it read as two names.
  const paths = [
    `/blog/migrate-from-deno-to-node-and-bun`,
    `/blog/seed-saas-starter`,
  ]
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      const page = await newPage(browser, {
        viewport: { width, height: 900 },
      })
      try {
        for (const path of paths) {
          await page.goto(`${site.origin}${path}`, { waitUntil: `load` })
          const { boxes, split } = await page.evaluate(() => ({
            boxes: [
              ...document.querySelectorAll(`.blog-content > .table-scroll`),
            ].map((el) => [el.scrollWidth, el.clientWidth]),
            split: [...document.querySelectorAll(`.table-scroll td code`)]
              .filter((el) => {
                if (/[\s-]/.test(el.textContent ?? ``)) return false
                // The text's own line boxes: an inline-block chip (#765)
                // has one box however many lines it wraps to.
                const range = document.createRange()
                range.selectNodeContents(el)
                const tops = [...range.getClientRects()].map((r) =>
                  Math.round(r.top)
                )
                return new Set(tops).size > 1
              })
              .map((el) => el.textContent),
          }))
          const where = `${path} at ${width}px`
          assertEquals(split, [], `${where}: code split across lines`)
          assert(boxes.length > 0, `${where}: no table found`)
          for (const [scroll, client] of boxes) {
            assert(
              scroll <= client,
              `${where}: table ${scroll}px > ${client}px`,
            )
          }
        }
        // A short value keeps its line: with every cell free to wrap, the
        // column shrank and "Sep 20–21" printed as "Sep" / "20–" / "21".
        await page.goto(
          `${site.origin}/blog/opus-5-5-vs-sonnet-5-agent-costs`,
          {
            waitUntil: `load`,
          },
        )
        const lines = await page.evaluate(() => {
          const cell = [...document.querySelectorAll(`.table-scroll td`)]
            .find((el) => el.textContent === `Sep 20–21`)
          if (!cell?.firstChild) return -1
          const range = document.createRange()
          range.selectNodeContents(cell.firstChild)
          return range.getClientRects().length
        })
        assertEquals(lines, 1, `"Sep 20–21" lines at ${width}px`)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the post lightbox closes on a tap beside the image, clear of the notch", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    // A phone turned sideways: the case the close button used to sit under
    // the notch in (UX 8).
    const page = await newPage(browser, {
      viewport: { width: 844, height: 390 },
    })
    await page.goto(`${site.origin}/blog/ship-it-today`, {
      waitUntil: "networkidle",
    })
    const trigger = page.locator("[data-lightbox]").first()
    const name = await trigger.getAttribute("aria-label")
    assert(name?.startsWith("View larger image: "), `trigger named ${name}`)
    await trigger.click()
    const dialog = page.getByRole("dialog")
    await dialog.waitFor({ state: "visible" })

    // The close button keeps its safe-area inset from the right edge.
    const cdp = await page.context().newCDPSession(page)
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { right: 47, top: 0, bottom: 21, left: 47 },
    })
    const close = dialog.getByRole("button", { name: "Close" })
    const box = await close.boundingBox()
    assert(box, "the close button has no box")
    assert(
      box.x + box.width <= 844 - 47,
      `the close button ends at ${box.x + box.width}px, under a 47px inset`,
    )

    // A tap on the frame beside the image closes it.
    await page.mouse.click(20, 195)
    await dialog.waitFor({ state: "hidden" })
    assertEquals(
      await page.evaluate(() =>
        document.activeElement?.hasAttribute("data-lightbox") ?? false
      ),
      true,
      "focus must return to the image button",
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the post lightbox zooms a picture to its natural size by button, tap and keyboard, and only a picture larger than its fitted box offers it (#867)", async (t) => {
  const post = "/blog/mig-tiny-self-hosted-scheduler"
  const slots = `[data-lightbox]:has(img[src*="slots-new-york"])`
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const open = async (page: Page, trigger = slots) => {
      await page.goto(`${site.origin}${post}`, { waitUntil: "networkidle" })
      await page.locator(trigger).click()
      const dialog = page.getByRole("dialog")
      await dialog.waitFor({ state: "visible" })
      return dialog
    }
    // The picture's box and its scroller, as the page draws them.
    const metrics = (page: Page) =>
      page.evaluate(() => {
        const img = document.querySelector<HTMLImageElement>(".lightbox-image")!
        const frame = document.querySelector(".lightbox-scroll")!
        return {
          width: img.getBoundingClientRect().width,
          natural: img.naturalWidth,
          scrollWidth: frame.scrollWidth,
          clientWidth: frame.clientWidth,
          scrollHeight: frame.scrollHeight,
          clientHeight: frame.clientHeight,
          scrollLeft: frame.scrollLeft,
          scrollTop: frame.scrollTop,
        }
      })

    await t.step(
      "a 1360px picture opens fitted, with Actual size offered, and the button zooms it to 1360px with Fit to screen",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        const zoom = dialog.getByRole("button", { name: "Actual size" })
        await zoom.waitFor({ state: "visible" })
        const fitted = await metrics(page)
        assertEquals(fitted.natural, 1360)
        assert(fitted.width <= 390, `fitted width ${fitted.width}px`)
        await zoom.click()
        await dialog.getByRole("button", { name: "Fit to screen" }).waitFor()
        const zoomed = await metrics(page)
        assertEquals(zoomed.width, 1360)
        assert(zoomed.scrollWidth > zoomed.clientWidth, "no sideways scroll")
        assert(zoomed.scrollHeight > zoomed.clientHeight, "no downward scroll")
        assertEquals(zoomed.scrollLeft, 0)
        assertEquals(zoomed.scrollTop, 0)
        await page.close()
      },
    )

    await t.step(
      "zoomed by Enter on the toggle, ArrowRight and ArrowDown scroll the named picture",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).press("Enter")
        const zoom = dialog.getByRole("button", { name: "Fit to screen" })
        await dialog.getByRole("region", {
          name: "Zoomed image, scroll to pan",
        })
          .waitFor()
        // Focus moves to the scroller in an effect after the render.
        await page.waitForFunction(() =>
          document.activeElement?.classList.contains("lightbox-scroll")
        )
        await page.keyboard.press("ArrowRight")
        await page.keyboard.press("ArrowDown")
        await page.waitForFunction(() => {
          const f = document.querySelector(".lightbox-scroll")!
          return f.scrollLeft > 0 && f.scrollTop > 0
        })
        // Space toggles back too.
        await zoom.focus()
        await zoom.press("Space")
        await dialog.getByRole("button", { name: "Actual size" }).waitFor()
        await page.close()
      },
    )

    await t.step(
      "scrolled to the far corner, Close and the toggle stay inside the screen",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).click()
        await page.evaluate(() => {
          const f = document.querySelector(".lightbox-scroll")!
          f.scrollTo(f.scrollWidth, f.scrollHeight)
        })
        for (const name of ["Close", "Fit to screen"]) {
          const box = await dialog.getByRole("button", { name }).boundingBox()
          assert(box, `${name} has no box`)
          assert(
            box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 &&
              box.y + box.height <= 844,
            `${name} is at ${JSON.stringify(box)}, outside the screen`,
          )
        }
        await page.close()
      },
    )

    await t.step(
      "a tap on the picture zooms it, a second tap fits it again, and a tap beside it still closes",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
          hasTouch: true,
        })
        const dialog = await open(page)
        const img = page.locator(".lightbox-image")
        await img.tap()
        await dialog.getByRole("button", { name: "Fit to screen" }).waitFor()
        assertEquals((await metrics(page)).width, 1360)
        await img.tap({ position: { x: 100, y: 100 } })
        await dialog.getByRole("button", { name: "Actual size" }).waitFor()
        assert(
          (await metrics(page)).width <= 390,
          "a second tap did not fit it",
        )
        await page.touchscreen.tap(195, 20)
        await dialog.waitFor({ state: "hidden" })
        await page.close()
      },
    )

    await t.step(
      "Escape closes a zoomed picture and returns focus to its button, and the next opening is fitted",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).click()
        await page.keyboard.press("Escape")
        await dialog.waitFor({ state: "hidden" })
        assertEquals(
          await page.evaluate(() =>
            document.activeElement?.hasAttribute("data-lightbox") ?? false
          ),
          true,
          "focus must return to the image button",
        )
        await page.locator(slots).click()
        await dialog.getByRole("button", { name: "Actual size" }).waitFor()
        assert((await metrics(page)).width <= 390, "reopened zoomed")
        await page.close()
      },
    )

    await t.step(
      "a zoomed lightbox has no axe violation, best-practice rules included",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).click()
        await dialog.getByRole("button", { name: "Fit to screen" }).waitFor()
        assertEquals(
          await axeViolations(page, ["wcag2a", "wcag2aa", "best-practice"]),
          [],
        )
        await page.close()
      },
    )

    await t.step(
      "zoomed at scroll 0, the picture starts below both buttons and inside the screen",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).click()
        await dialog.getByRole("button", { name: "Fit to screen" }).waitFor()
        const toggle = await dialog.getByRole("button", {
          name: "Fit to screen",
        }).boundingBox()
        const close = await dialog.getByRole("button", { name: "Close" })
          .boundingBox()
        const img = await page.locator(".lightbox-image").boundingBox()
        assert(toggle && close && img, "a box is missing")
        assertEquals(
          toggle.height,
          close.height,
          "the buttons differ in height",
        )
        assertEquals(toggle.y, close.y, "the buttons' tops differ")
        assert(
          img.x >= 0 && img.y >= 0,
          `the picture starts at ${img.x},${img.y}`,
        )
        assert(
          img.y >= toggle.y + toggle.height && img.y >= close.y + close.height,
          `the picture's top ${img.y} is under a button`,
        )
        const caption = await page.locator(".lightbox-scroll figcaption")
          .isVisible()
        assertEquals(caption, false, "the caption shows while zoomed")
        await page.close()
      },
    )

    await t.step(
      "after keyboard zoom and panning the scroller's focus ring still shows on all four edges, and Shift+Tab reaches Close then the toggle",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).press("Enter")
        await dialog.getByRole("region", {
          name: "Zoomed image, scroll to pan",
        })
          .waitFor()
        await page.waitForFunction(() =>
          document.activeElement?.classList.contains("lightbox-scroll")
        )
        // Pan into the middle of the picture, so it covers every edge, then
        // read the drawn pixels: the ring must still show on all four.
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press("ArrowRight")
          await page.keyboard.press("ArrowDown")
        }
        // Arrow keys scroll smoothly: wait until the scroller has panned and
        // held still for one poll, still holding focus.
        await page.waitForFunction(() => {
          const el = document.activeElement
          if (!el?.classList.contains("lightbox-scroll")) return false
          const at = `${el.scrollLeft},${el.scrollTop}`
          const w = globalThis as unknown as { lastPan?: string }
          const still = w.lastPan === at
          w.lastPan = at
          return still && el.scrollLeft > 0 && el.scrollTop > 0
        })
        // Each edge: the outer 2px band is Parchment and the next 2px Ink, so
        // the ring shows over a light picture as well as a dark one.
        const edges = {
          left: [{ x: 0, y: 400, width: 2, height: 40 }, {
            x: 2,
            y: 400,
            width: 2,
            height: 40,
          }],
          right: [{ x: 388, y: 400, width: 2, height: 40 }, {
            x: 386,
            y: 400,
            width: 2,
            height: 40,
          }],
          top: [{ x: 175, y: 0, width: 40, height: 2 }, {
            x: 175,
            y: 2,
            width: 40,
            height: 2,
          }],
          bottom: [{ x: 175, y: 842, width: 40, height: 2 }, {
            x: 175,
            y: 840,
            width: 40,
            height: 2,
          }],
        }
        for (const [edge, [outer, inner]] of Object.entries(edges)) {
          for (
            const [clip, rgb, colour] of [
              [outer, PARCHMENT, "Parchment"],
              [inner, INK, "Ink"],
            ] as const
          ) {
            const share = await colourShare(
              page,
              await page.screenshot({ clip }),
              [...rgb],
            )
            assert(
              share > 0.9,
              `the ring's ${colour} line shows on ${share} of the ${edge} edge after panning`,
            )
          }
        }
        const name = () =>
          page.evaluate(() =>
            document.activeElement?.getAttribute("aria-label") ??
              document.activeElement?.textContent
          )
        await page.keyboard.press("Shift+Tab")
        assertEquals(await name(), "Close")
        await page.keyboard.press("Shift+Tab")
        assertEquals(await name(), "Fit to screen")
        await page.keyboard.press("Tab")
        assertEquals(await name(), "Close")
        await page.keyboard.press("Tab")
        assertEquals(
          await page.evaluate(() =>
            document.activeElement?.classList.contains("lightbox-scroll")
          ),
          true,
          "Tab from Close does not reach the scroller",
        )
        await page.close()
      },
    )

    await t.step(
      "a tap on the picture while the scroller has focus un-zooms and moves focus to the toggle, not <body>",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 390, height: 844 },
        })
        const dialog = await open(page)
        await dialog.getByRole("button", { name: "Actual size" }).press("Enter")
        await dialog.getByRole("region", {
          name: "Zoomed image, scroll to pan",
        })
          .waitFor()
        await page.waitForFunction(() =>
          document.activeElement?.classList.contains("lightbox-scroll")
        )
        await page.locator(".lightbox-image").click()
        await dialog.getByRole("button", { name: "Actual size" }).waitFor()
        assertEquals(
          await page.evaluate(() => document.activeElement?.textContent),
          "Actual size",
        )
        await page.close()
      },
    )

    await t.step(
      "a picture that fits does not zoom on a click, and shows no zoom cursor",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 1440, height: 900 },
        })
        const dialog = await open(
          page,
          `[data-lightbox]:has(img[src*="no-admin-ui"])`,
        )
        await page.waitForFunction(() =>
          document.querySelector<HTMLImageElement>(".lightbox-image")?.complete
        )
        assertEquals(
          await page.locator(".lightbox-image").evaluate((el) =>
            getComputedStyle(el).cursor
          ),
          "auto",
        )
        await page.locator(".lightbox-image").click()
        await rendered(page)
        assertEquals(await dialog.isVisible(), true, "the click closed it")
        assertEquals(await dialog.getByRole("region").count(), 0)
        assertEquals(
          await page.locator(".lightbox-scroll[data-zoomed]").count(),
          0,
        )
        await page.close()
      },
    )

    await t.step(
      "a 702px picture that fits a 1440px screen offers no zoom",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 1440, height: 900 },
        })
        // Set in the capture phase, so the picture's own load handler has run
        // by the next frame.
        await page.addInitScript(() => {
          document.addEventListener("load", (event) => {
            if ((event.target as Element).matches?.(".lightbox-image")) {
              Object.assign(globalThis, { __pictureLoaded: true })
            }
          }, true)
        })
        const dialog = await open(
          page,
          `[data-lightbox]:has(img[src*="no-admin-ui"])`,
        )
        await page.waitForFunction(() => "__pictureLoaded" in globalThis)
        assertEquals((await metrics(page)).width, 702)
        await rendered(page)
        assertEquals(await dialog.getByRole("button").count(), 1)
        await page.close()
      },
    )

    await t.step(
      "no toggle shows while the picture is still loading, nor if it fails, and it shows once it loads",
      async () => {
        for (const outcome of ["fail", "load"] as const) {
          const page = await newPage(browser!, {
            viewport: { width: 390, height: 844 },
          })
          // Held, never answered, so the lightbox opens on a picture in flight.
          const held: Route[] = []
          await page.route(/slots-new-york/, (route) => {
            held.push(route)
          })
          await page.goto(`${site.origin}${post}`, { waitUntil: "load" })
          await page.locator(slots).click()
          const dialog = page.getByRole("dialog")
          await dialog.waitFor({ state: "visible" })
          await page.waitForFunction(() =>
            document.querySelector(".lightbox-image")
          )
          const zoom = dialog.getByRole("button", { name: "Actual size" })
          await rendered(page)
          assertEquals(await zoom.count(), 0, "a toggle before the load")
          assert(held.length, "the lightbox did not request the picture")
          const ended = await watchPicture(page)
          for (const route of held) {
            await (outcome === "load" ? route.continue() : route.abort())
          }
          if (outcome === "load") await zoom.waitFor({ state: "visible" })
          else {
            await ended()
            assertEquals(await zoom.count(), 0, "a toggle after a failed load")
          }
          await page.close()
        }
      },
    )

    await t.step(
      "a picture closed before it loaded does not switch the toggle on for the next one",
      async () => {
        const page = await newPage(browser!, {
          viewport: { width: 1440, height: 900 },
        })
        const held: Route[] = []
        await page.route(/slots-new-york/, (route) => {
          held.push(route)
        })
        await page.goto(`${site.origin}${post}`, { waitUntil: "load" })
        await page.locator(slots).click()
        const dialog = page.getByRole("dialog")
        await dialog.waitFor({ state: "visible" })
        await page.waitForFunction(() =>
          document.querySelector(".lightbox-image")
        )
        assert(held.length, "the lightbox did not request the picture")
        const closedLoaded = await watchPicture(page)
        await page.keyboard.press("Escape")
        await dialog.waitFor({ state: "hidden" })
        await page.locator(`[data-lightbox]:has(img[src*="no-admin-ui"])`)
          .click()
        await page.waitForFunction(() =>
          document.querySelector<HTMLImageElement>(".lightbox-image")?.complete
        )
        for (const route of held) await route.continue()
        await closedLoaded()
        assertEquals(
          await dialog.getByRole("button").evaluateAll((bs) =>
            bs.map((b) => b.textContent || b.getAttribute("aria-label"))
          ),
          ["Close"],
        )
        await page.close()
      },
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a post's cover fills the phone's column and opens its zoom copy, loaded only then, in the lightbox", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    // A phone at 3x: a srcset that called a 580px file "1000w" drew this
    // cover 228px wide in a 358px column.
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
    })
    // Hold the picture back: its box must already have its final size, or
    // the article jumps down when it arrives.
    let release = () => {}
    const held = new Promise<void>((r) => release = r)
    await page.route(/\/cover-full[^/]*\.webp/, async (route) => {
      await held
      await route.continue()
    })
    const zoomRequests: string[] = []
    page.on("request", (req) => {
      if (/\/cover-zoom\.webp/.test(req.url())) zoomRequests.push(req.url())
    })
    // A 580x282 meme: at 390px its width, not the 28rem cap, limits it.
    await page.goto(`${site.origin}/blog/zond-sso-probe-bridge`, {
      waitUntil: "domcontentloaded",
    })
    const trigger = page.locator("[data-post-cover] [data-lightbox]")
    const before = await trigger.locator("img").boundingBox()
    release()
    await page.waitForLoadState("networkidle")
    await trigger.locator("img").evaluate((img: HTMLImageElement) =>
      img.decode()
    )
    const after = await trigger.locator("img").boundingBox()
    assert(
      before && after && Math.abs(before.height - after.height) < 1,
      `the cover's box was ${before?.height}px tall before it loaded, ${after?.height}px after`,
    )
    const [cover, column] = await Promise.all([
      trigger.locator("img").boundingBox(),
      page.locator("[data-post-cover]").boundingBox(),
    ])
    assert(cover && column, "the cover has no box")
    assert(
      cover.width >= column.width - 1,
      `the cover is ${cover.width}px wide in a ${column.width}px column`,
    )
    assertEquals(zoomRequests, [], "the page loaded the zoom copy early")
    await trigger.click()
    const dialog = page.getByRole("dialog")
    await dialog.waitFor({ state: "visible" })
    const src = await dialog.locator("img").getAttribute("src")
    assert(src?.includes("/cover-zoom.webp"), `the lightbox shows ${src}`)
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 1440px the cover's lightbox shows a sharper, wider image than the cover on the page", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    await page.goto(`${site.origin}/blog/claude-code-vs-minimax-m3-30-days`, {
      waitUntil: "networkidle",
    })
    const trigger = page.locator("[data-post-cover] [data-lightbox]")
    const cover = trigger.locator("img")
    await cover.evaluate((img: HTMLImageElement) => img.decode())
    const [pageBox, pageNatural] = await Promise.all([
      cover.boundingBox(),
      cover.evaluate((img: HTMLImageElement) => img.naturalWidth),
    ])
    await trigger.click()
    const dialog = page.getByRole("dialog")
    await dialog.waitFor({ state: "visible" })
    const zoom = dialog.locator("img")
    await zoom.evaluate((img: HTMLImageElement) => img.decode())
    const [zoomBox, zoomNatural] = await Promise.all([
      zoom.boundingBox(),
      zoom.evaluate((img: HTMLImageElement) => img.naturalWidth),
    ])
    assert(pageBox && zoomBox, "the cover or the lightbox image has no box")
    assert(
      zoomBox.width >= pageBox.width,
      `the lightbox image is ${zoomBox.width}px wide, the page cover ${pageBox.width}px`,
    )
    assert(
      zoomNatural > pageNatural,
      `the lightbox file is ${zoomNatural}px wide, the page cover's ${pageNatural}px`,
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the first /blog cover loads the 480px copy on a 1x phone and a 2x 1440px screen, the 720px one on a 412px phone at 1.75x, and the 1000px one at 3x", async () => {
  // #599: with sizes="100vw" Lighthouse's phone (412px at 1.75x) wanted
  // 721px and fetched the 1000px copy, though the cover is drawn 380px wide.
  const cases: [number, number, string][] = [
    [412, 1, "cover-480.webp"],
    [412, 1.75, "cover-720.webp"],
    [390, 3, "cover.webp"],
    [1440, 2, "cover-480.webp"],
  ]
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const [width, dpr, file] of cases) {
      // A fresh page per case: Chrome reuses a larger copy it already holds.
      const page = await newPage(browser, {
        viewport: { width, height: 900 },
        deviceScaleFactor: dpr,
      })
      await page.goto(`${site.origin}/blog`, { waitUntil: "load" })
      const src = await page.locator('[data-e2e="post-list"] img').first()
        .evaluate(
          (img: HTMLImageElement) => new URL(img.currentSrc).pathname,
        )
      assert(
        src.endsWith(`/${file}`),
        `at ${width}px and ${dpr}x the first cover loaded ${src}, not ${file}`,
      )
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a post's cover is drawn as wide as the column, its file or the 28rem height cap allows, whichever is least", async () => {
  // #604: zond's 580px cover was drawn 775px wide at 1440px, and the
  // mental-health post's 300px cover 358px at 390px, so both looked soft.
  const covers = [
    // A wide 580x282 meme: the column binds at 390px, the file at 1440px.
    { slug: "zond-sso-probe-bridge", width: 580, height: 282 },
    // A narrow 300x300 picture: its file binds at both widths.
    {
      slug: "how-to-keep-sane-while-developing-saas-alone-part-1-mental-health",
      width: 300,
      height: 300,
    },
  ]
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      const page = await newPage(browser, { viewport: { width, height: 900 } })
      for (const cover of covers) {
        await page.goto(`${site.origin}/blog/${cover.slug}`, {
          waitUntil: "domcontentloaded",
        })
        const figure = page.locator("[data-post-cover]")
        const [drawn, column] = await Promise.all([
          figure.locator("img").boundingBox(),
          figure.boundingBox(),
        ])
        assert(drawn && column, `${cover.slug}: the cover has no box`)
        const capped = 28 * 16 * cover.width / cover.height
        const expected = Math.min(column.width, cover.width, capped)
        assert(
          Math.abs(drawn.width - expected) < 1,
          `${cover.slug} at ${width}px: the cover is ${drawn.width}px wide, ` +
            `expected ${expected}px (column ${column.width}px, file ` +
            `${cover.width}px)`,
        )
      }
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a post's pictures keep their own shape at 390 and 1440px, and hold their space before they load", async () => {
  // #585: the claude-code post holds a 1792x426 wide picture and a 298x403
  // tall one. A `height` attribute with no `height: auto` stretched the wide
  // one once `max-width` narrowed it.
  const path = "/blog/claude-code-vs-minimax-m3-30-days"
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      for (const blocked of [false, true]) {
        const page = await newPage(browser, {
          viewport: { width, height: 900 },
        })
        // Held, never answered: an aborted request turns the picture into
        // its alt text, a box sized by that text, not one still loading.
        if (blocked) await page.route(/\/img\/blog\//, () => {})
        await page.goto(`${site.origin}${path}`, {
          waitUntil: blocked ? "domcontentloaded" : "load",
        })
        const shapes = await page.locator(".blog-content img[width]")
          .evaluateAll(
            async (imgs: HTMLImageElement[], blocked: boolean) => {
              const out = []
              for (const img of imgs) {
                if (!blocked) {
                  img.loading = "eager"
                  await img.decode()
                }
                const box = img.getBoundingClientRect()
                out.push({
                  src: img.getAttribute("src"),
                  drawn: box.width / box.height,
                  height: box.height,
                  file: img.naturalWidth / img.naturalHeight,
                  attr: Number(img.getAttribute("width")) /
                    Number(img.getAttribute("height")),
                })
              }
              return out
            },
            blocked,
          )
        assert(
          shapes.some((s) => s.attr > 4) && shapes.some((s) => s.attr < 1),
          `${path} no longer holds both a wide and a tall picture`,
        )
        for (const s of shapes) {
          const where = `${s.src} at ${width}px${
            blocked ? " before it loads" : ""
          }`
          assert(s.height > 0, `${where}: its box has no height`)
          const want = blocked ? s.attr : s.file
          assert(
            Math.abs(s.drawn / want - 1) < 0.01,
            `${where}: drawn at ${s.drawn.toFixed(3)}:1, its file is ${
              want.toFixed(3)
            }:1`,
          )
        }
        await page.unrouteAll({ behavior: "ignoreErrors" })
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 1440px Tab reaches On this page before the post's links, and the side column stays on the right", async () => {
  // #584: the side column sits beside the post's top, so the keyboard
  // reaches it before the article's own links, not after "Read next".
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    await page.goto(`${site.origin}/blog/building-mcp-servers-with-deno`, {
      waitUntil: "load",
    })
    const [aside, article] = await Promise.all([
      page.locator(".post-aside").boundingBox(),
      page.locator("article.post-column").boundingBox(),
    ])
    assert(aside && article, "the post has no side column")
    assert(
      aside.x >= article.x + article.width,
      `the side column starts at ${aside.x}px, left of the post's end at ${
        article.x + article.width
      }px`,
    )
    let reached = ""
    for (let i = 0; i < 80 && !reached; i++) {
      await page.keyboard.press("Tab")
      reached = await page.evaluate(() => {
        const el = document.activeElement
        if (el?.closest('nav[aria-label="On this page"]')) return "toc"
        if (el?.closest("article")) return "article"
        return ""
      })
    }
    assertEquals(reached, "toc", "Tab reached the post before On this page")
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("no line of a post's code block hides behind a sideways scroll at 390 and 1440px", async () => {
  // #596: article code wraps rather than scrolls. The passkey post's first
  // block scrolled even at 1440px.
  const site = await startSite()
  let browser: Browser | undefined
  try {
    const xml = await site.html("/sitemap.xml")
    const posts = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => new URL(m[1]).pathname)
      .filter((p) => p.startsWith("/blog/") && !p.startsWith("/blog/topic/"))
    const known = "/blog/passkey-autofill-bitwarden-tab-focus"
    assert(posts.includes(known), `sitemap.xml no longer lists ${known}`)
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      const page = await newPage(browser, {
        viewport: { width, height: 900 },
      })
      try {
        const hidden: string[] = []
        let measured = 0
        for (const path of posts) {
          await page.goto(`${site.origin}${path}`, { waitUntil: "load" })
          const widths = await page.$$eval(
            ".blog-content pre",
            (pres) => pres.map((p) => [p.scrollWidth, p.clientWidth]),
          )
          if (path === known) {
            assert(
              widths.length > 0,
              `${known} has no code block at ${width}px`,
            )
          }
          measured += widths.length
          widths.forEach(([scroll, client], i) => {
            if (scroll > client + 1) {
              hidden.push(`${path} block ${i + 1} (${scroll}px in ${client}px)`)
            }
          })
        }
        assert(
          measured > 0,
          "no .blog-content pre found; the selector is stale",
        )
        assertEquals(hidden, [], `code scrolls sideways at ${width}px`)
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a code line holding one long unbroken token, such as a URL, breaks inside the box at 390px", async () => {
  // Some posts hold such tokens (the oko post's sha256 image digest), but the
  // test writes its own into a block so the case stays covered if they change.
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    await page.goto(
      `${site.origin}/blog/passkey-autofill-bitwarden-tab-focus`,
      { waitUntil: "load" },
    )
    const [scroll, client] = await page.locator(".blog-content pre").first()
      .evaluate((pre) => {
        pre.querySelector("code")?.append(
          `\nhttps://example.com/${"a".repeat(200)}`,
        )
        return [pre.scrollWidth, pre.clientWidth]
      })
    assert(scroll <= client + 1, `the token runs ${scroll}px in ${client}px`)
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a wrapped code line continues 2ch past its drawn indent at 390px, and lines never double up", async () => {
  // #596 design gate: wrapped YAML that restarts at column 0 reads as a new
  // key at the wrong level. The Woodpecker post's YAML is indented with
  // spaces, the oko post's Go with tabs; both have lines that wrap at 390px.
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    for (
      const slug of ["self-hosted-ci-with-woodpecker", "oko-homelab-dashboard"]
    ) {
      await page.goto(`${site.origin}/blog/${slug}`, { waitUntil: "load" })
      const bad = await page.$$eval(".blog-content pre code", (codes) => {
        const out: string[] = []
        let wrapped = 0
        for (const code of codes) {
          // The newline between two line spans draws nothing.
          const lines = [...code.querySelectorAll(".code-line")]
          const sum = lines.reduce(
            (n, l) => n + l.getBoundingClientRect().height,
            0,
          )
          const height = code.getBoundingClientRect().height
          if (Math.abs(height - sum) > 1) {
            out.push(`a block is ${height}px tall for ${sum}px of lines`)
          }
          const probe = document.createElement("span")
          probe.textContent = "0"
          code.parentElement!.append(probe)
          const ch = probe.getBoundingClientRect().width
          probe.remove()
          for (const line of lines) {
            const source = line.textContent!
            const lead = /^[ \t]*/.exec(source)![0]
            if (lead.length === source.length) continue
            // Text rects only: an element's own box sits a few px above the
            // text it holds and would read as a second row.
            const rects: DOMRect[] = []
            const texts = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
            for (let n = texts.nextNode(); n; n = texts.nextNode()) {
              const range = document.createRange()
              range.selectNodeContents(n)
              rects.push(
                ...[...range.getClientRects()].filter((r) => r.width > 0),
              )
            }
            const first = Math.min(...rects.map((r) => r.top))
            const rest = rects.filter((r) => r.top > first + 1)
            if (rest.length === 0) continue
            wrapped++
            // The first character after the leading tabs and spaces: it must
            // sit at the indent's column (a tab runs to the next multiple of
            // the site's tab-size, 4), and wrapped text 2ch past it.
            const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
            let at = lead.length
            let node = walker.nextNode() as Text
            while (at >= node.length) {
              at -= node.length
              node = walker.nextNode() as Text
            }
            const start = document.createRange()
            start.setStart(node, at)
            start.setEnd(node, at + 1)
            const indent = start.getClientRects()[0].left
            let columns = 0
            for (const c of lead) {
              columns = c === "\t" ? columns + 4 - columns % 4 : columns + 1
            }
            const col = code.getBoundingClientRect().left + columns * ch
            if (Math.abs(indent - col) > 1) {
              out.push(
                `${source.trim().slice(0, 40)}: text at ${indent} != ${col}`,
              )
            }
            const want = indent + 2 * ch
            const left = Math.min(...rest.map((r) => r.left))
            if (Math.abs(left - want) > 1) {
              out.push(
                `${line.textContent!.trim().slice(0, 40)}: ${left} != ${want}`,
              )
            }
          }
        }
        return wrapped ? out : [`no code line wraps; the test checks nothing`]
      })
      assertEquals(bad, [], slug)
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 1440px the post column is 40.8em wide", async () => {
  // #890: 68 of Plex Sans's zeros, the line length of the post text. The em
  // ratio fails on a changed width whatever the font size is.
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    await page.goto(`${site.origin}/blog/building-mcp-servers-with-deno`, {
      waitUntil: "load",
    })
    const column = page.locator("article.post-column")
    const { maxWidth, fontSize } = await column.evaluate((el) => {
      const { maxWidth, fontSize } = getComputedStyle(el)
      return { maxWidth, fontSize }
    })
    const box = await column.boundingBox()
    assert(box, "the post has no column")
    assertEquals(
      (parseFloat(maxWidth) / parseFloat(fontSize)).toFixed(2),
      "40.80",
      `the column's max-width is ${maxWidth} at a font size of ${fontSize}`,
    )
    // Layout rounds a width to 1/64px.
    assert(
      Math.abs(box.width - parseFloat(maxWidth)) < 0.1,
      `the column is ${box.width}px wide, short of its max-width ${maxWidth}`,
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Subscribe reaches the email field from the first screen without JavaScript (#1214)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const width of [390, 1440]) {
      const height = width === 390 ? 844 : 900
      const page = await newPage(browser, {
        viewport: { width, height },
        javaScriptEnabled: false,
      })
      try {
        for (
          const path of [
            "/blog",
            "/blog/topic/developers",
            "/blog/preserve-unsaved-edits",
            "/blog/building-mcp-servers-with-deno",
          ]
        ) {
          const where = `${path} at ${width}px`
          await page.goto(site.origin + path)
          const main = page.getByRole("main")
          const link = main.getByRole("link", {
            name: "Subscribe",
            exact: true,
          })
          assert(await link.isVisible(), where)
          const box = await link.boundingBox()
          assert(box && box.y >= 0 && box.y + box.height <= height, where)
          await link.press("Enter")
          await page.keyboard.press("Tab")
          const ask = main.locator("[data-newsletter-ask]")
          assertEquals(await ask.locator("form").count(), 1, where)
          const email = ask.getByLabel("Email address")
          assert(
            await email.evaluate((el) => el === document.activeElement),
            where,
          )
          for (
            const [name, href] of [
              ["RSS feed", "/rss.xml"],
              ["Follow on Dev.to", "https://dev.to/anton_shubin_f26b3cb5a572"],
              ["Videos on YouTube", "https://www.youtube.com/@anton-shubin"],
            ]
          ) {
            const follow = ask.getByRole("link", { name, exact: true })
            assert(await follow.isVisible(), `${where}: ${name}`)
            assertEquals(await follow.getAttribute("href"), href, where)
          }
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("/blog keeps chips on one line at 390px, sticks newsletter at 1440px, and post aside links #newsletter (#728)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()

    // 390px phone: single-line chip row + full-width uncropped newest cover.
    const phone = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    await phone.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
    const chipsBox = await phone.locator("ul[data-link-chips]").boundingBox()
    assert(chipsBox, "no chip row on /blog")
    assert(
      chipsBox.height <= 60,
      `chip row wrapped on 390px: height ${chipsBox.height}px`,
    )
    const firstCover = phone.locator('[data-e2e="post-list"] img').first()
    const coverBox = await firstCover.boundingBox()
    assert(coverBox, "no cover image in first PostList row")
    const ratio = coverBox.width / coverBox.height
    assert(
      Math.abs(ratio - 1000 / 420) < 0.08,
      `first cover ratio ${ratio.toFixed(2)} cropped from 1000/420`,
    )
    assert(coverBox.width >= 340, `first cover narrow: ${coverBox.width}px`)
    await phone.close()

    // The cover's `sizes` matches the width it is drawn at, so no cover is an
    // upscaled small file: a `w` srcset's naturalWidth is the `sizes` width.
    for (const width of [390, 620, 1024, 1100, 1280]) {
      const page = await newPage(browser, { viewport: { width, height: 900 } })
      await page.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
      const cover = await page.locator('[data-e2e="post-list"] img').first()
        .evaluate((el) => {
          const img = el as HTMLImageElement
          return { drawn: img.clientWidth, declared: img.naturalWidth }
        })
      assert(
        Math.abs(cover.drawn - cover.declared) <= 8,
        `at ${width}px sizes says ${cover.declared}px, drawn ${cover.drawn}px`,
      )
      await page.close()
    }

    // 1440px desktop: sticky newsletter column stays in view while scrolling.
    const desktop = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    await desktop.goto(`${site.origin}/blog`, { waitUntil: "networkidle" })
    await desktop.evaluate(() =>
      globalThis.scrollTo({ top: 1200, behavior: "instant" })
    )
    await rendered(desktop)
    const newsletterBox = await desktop.locator(
      'section[aria-labelledby="newsletter-heading"]',
    ).boundingBox()
    assert(newsletterBox, "no newsletter section on /blog")
    assert(
      newsletterBox.y >= 0 && newsletterBox.y < 200,
      `newsletter did not stick on scroll: y=${newsletterBox.y}`,
    )

    // Long post aside links #newsletter and contains no form.
    await desktop.goto(`${site.origin}/blog/building-mcp-servers-with-deno`, {
      waitUntil: "networkidle",
    })
    const asideLink = desktop.locator('aside.post-aside a[href="#newsletter"]')
    assertEquals(
      await asideLink.count(),
      1,
      "post aside lacks #newsletter link",
    )
    assertEquals(
      await desktop.locator("aside.post-aside form").count(),
      0,
      "post aside must not contain a form",
    )
    await desktop.close()
  } finally {
    await browser?.close()
    await site.stop()
  }
})
