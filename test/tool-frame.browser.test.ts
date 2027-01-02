// #454: the shared browser check a custom tool page's own test calls
// (`toolPageProblems()` in test/tool-frame-browser.ts), run here on a frame page with
// no hero media (air-quality-sensor) and on one with a hero still
// (toread-today).
// test/a11y.browser.test.ts runs axe and the sideways-scroll check over every
// tool page. Needs a built site and Chromium; see docs/testing.md
// "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "./harness.ts"
import {
  colourShare,
  INK,
  launchChromium,
  newPage,
  PARCHMENT,
  recordUmami,
  trackedCalls,
  WAIT_MS,
  waitUntilReady,
  watchProblems,
} from "./browser.ts"
import { heroOverdraw, toolPageProblems } from "./tool-frame-browser.ts"
import { tool, tools } from "../lib/tools.ts"

/**
 * An image ToolZoom has made zoomable. The library marks it in the same
 * effect that attaches the click and Enter listeners, so before hydration a
 * press does nothing.
 */
const ZOOM_READY = "img[data-lightbox-zoom]"

Deno.test("Pursekin keeps the demo beside Open and before GitHub on the first phone screen", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    await page.goto(`${site.origin}/tools/pursekin`)
    await page.evaluate(() => document.fonts.ready)
    const links = page.locator("[data-tool-hero] a")
    assertEquals(
      await links.evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute("href"))
      ),
      [
        "https://pursekin.com",
        "https://demo.pursekin.com",
        "https://github.com/spy4x/pursekin",
      ],
    )
    const [open, demo, repo] = await links.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().toJSON())
    )
    assert(
      open.right <= demo.left && open.top < demo.bottom &&
        demo.top < open.bottom,
      "demo beside Open",
    )
    for (const box of [open, demo, repo]) {
      assert(box.height >= 44 && box.bottom <= 844, "first-screen tap target")
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the shared tool page check finds no axe violation, sideways scroll or extra h1 on a page without and with hero media", async () => {
  const site = await startSite({
    // Book renders only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const problems: string[] = []
      const media: Record<string, number> = {}
      for (const slug of ["air-quality-sensor", "toread-today"]) {
        problems.push(
          ...await toolPageProblems(page, site.origin, `/tools/${slug}`),
        )
        media[slug] = await page.locator(`[data-tool-media]`).count()
      }
      assertEquals(problems, [])
      // The two pages stay one without and one with hero media.
      assertEquals(media, { "air-quality-sensor": 0, "toread-today": 1 })
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("no tool page draws its hero image wider than the file the browser picked, at 1024 and 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const problems: string[] = []
      for (const width of [1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        for (const t of tools) {
          const path = `/tools/${t.slug}`
          await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
          problems.push(...await heroOverdraw(page, `${path} at ${width}px`))
        }
      }
      assertEquals(problems, [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("pressing a tool page's hero screenshot opens it full size and sends zoom with the tool's slug", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await recordUmami(page)
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/tools/toread-today`, {
        waitUntil: "networkidle",
      })
      await waitUntilReady(page, `[data-tool-media] ${ZOOM_READY}`, problems)
      const still = page.locator("[data-tool-media] img")
      await still.click({ timeout: WAIT_MS })
      const dialog = page.locator("dialog[open]")
      await dialog.waitFor({ timeout: WAIT_MS })
      assert(
        await dialog.locator("img").count() > 0,
        "the lightbox shows no image",
      )
      assertEquals(
        (await trackedCalls(page)).filter(([name]) => name === "zoom"),
        [["zoom", { item: "toread-today" }]],
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a screenshot below the hero opens full size from the keyboard", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      // toread-today's screenshot grid and Seed's "What you get" cards.
      // An image inside a link (Seed's "See it running" cards) keeps its
      // link, so the first zoomable image is the first one outside a link.
      for (const slug of ["toread-today", "seed"]) {
        const problems = watchProblems(page, site.origin)
        await page.goto(`${site.origin}/tools/${slug}`, {
          waitUntil: "networkidle",
        })
        await waitUntilReady(page, `[data-tool-middle] ${ZOOM_READY}`, problems)
        const shot = page.locator("[data-tool-middle] img:not(a img)").first()
        const alt = await shot.getAttribute("alt")
        await shot.waitFor({ timeout: WAIT_MS })
        assertEquals(await shot.getAttribute("role"), "button", slug)
        await shot.focus()
        await page.keyboard.press("Enter")
        const dialog = page.locator("dialog[open]")
        await dialog.waitFor({ timeout: WAIT_MS })
        assertEquals(
          await dialog.locator("img").first().getAttribute("alt"),
          alt,
          `${slug}: the lightbox shows another image`,
        )
        await page.keyboard.press("Escape")
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a focused screenshot, dark or white, draws a Parchment and Ink ring inside its own edge, which its frame does not clip", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    // oko's status cards below the hero are dark screenshots; toread-today's
    // are white. Every other hero is a clip poster now, which is a link.
    const cases = [
      { slug: "oko", shot: "[data-tool-middle] img", width: 1440 },
      { slug: "toread-today", shot: "[data-tool-media] img", width: 1440 },
      { slug: "toread-today", shot: "[data-tool-middle] img", width: 390 },
    ]
    for (const { slug, shot, width } of cases) {
      const page = await newPage(browser, { viewport: { width, height: 900 } })
      try {
        const where = `${slug} ${shot} at ${width}px`
        await page.goto(`${site.origin}/tools/${slug}`, {
          waitUntil: "networkidle",
        })
        const image = page.locator(shot).first()
        await image.scrollIntoViewIfNeeded()
        const box = (await image.boundingBox())!
        // Two one-pixel columns on the image's left edge, away from the
        // rounded corners: the ring's outer (Parchment) and inner (Ink) tone.
        const column = (x: number) => ({
          x,
          y: Math.ceil(box.y + box.height / 4),
          width: 1,
          height: Math.floor(box.height / 2),
        })
        const outer = column(Math.ceil(box.x))
        const inner = column(Math.ceil(box.x) + 2)
        const shares = async () => [
          await colourShare(
            page,
            await page.screenshot({ clip: outer }),
            PARCHMENT,
          ),
          await colourShare(page, await page.screenshot({ clip: inner }), INK),
        ]
        const before = await shares()
        // A Tab first, so the focus that follows counts as keyboard focus.
        await page.keyboard.press("Tab")
        await image.focus()
        const after = await shares()
        assert(
          !(before[0] > 0.9 && before[1] > 0.9),
          `${where}: the edge looks focused before focus (${before})`,
        )
        assert(after[0] > 0.9, `${where}: no Parchment outer ring (${after})`)
        assert(after[1] > 0.9, `${where}: no Ink inner ring (${after})`)
        // A rounded image's ring follows its corners (#768); a square one
        // sits in a rounded frame that clips it, so the ring keeps the frame's.
        const radii = await image.evaluate((el) => [
          getComputedStyle(el).borderRadius,
          getComputedStyle(el.parentElement!, "::after").borderRadius,
        ])
        if (radii[0] !== "0px") {
          assertEquals(radii[1], radii[0], `${where}: ring and image corners`)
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

Deno.test("the sticky facts card never covers the fit lists and the story while scrolling", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/tools/seed`, {
        waitUntil: "networkidle",
      })
      const fit = page.locator("[data-tool-fit-row]")
      const card = page.locator("[data-fact-card]")
      for (const block of ["start", "center", "end"] as const) {
        await fit.evaluate(
          (el, block) => el.scrollIntoView({ block }),
          block,
        )
        const c = await card.boundingBox()
        const f = await fit.boundingBox()
        assert(c && f, "the card or the fit row is missing")
        assert(
          c.y + c.height <= f.y,
          `the card ends at ${
            c.y + c.height
          }px, below the fit row's top at ${f.y}px (scrolled to ${block})`,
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

// #452: one placement for every copy button: inside the bordered box that
// holds the code it copies, as on Seed's quick start, never above the box.
Deno.test("every boxed block of copyable code on the hub and every tool page holds its own copy button inside the box", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const problems: string[] = []
      let boxes = 0
      for (const path of ["/tools", ...tools.map((t) => `/tools/${t.slug}`)]) {
        await page.goto(`${site.origin}${path}`, {
          waitUntil: "networkidle",
        })
        const found = await page.evaluate(() => {
          for (const d of document.querySelectorAll("details")) d.open = true
          const bordered = (el: Element) =>
            parseFloat(getComputedStyle(el).borderTopWidth) > 0
          return [...document.querySelectorAll("main code[id]")].map((code) => {
            let box: Element | null = code
            while (box && !bordered(box)) box = box.parentElement
            if (!box) return { id: code.id, boxed: false, holds: false }
            return {
              id: code.id,
              boxed: true,
              holds: !!box.querySelector(
                'button[data-umami-event="tool-install-copy"]',
              ),
            }
          })
        })
        for (const f of found.filter((f) => f.boxed)) {
          boxes++
          if (!f.holds) problems.push(`${path}: #${f.id}`)
        }
      }
      assert(boxes >= 15, `only ${boxes} boxed code blocks found`)
      assertEquals(problems, [], "copy buttons outside their code box")
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("on every product page the top line is one line at 1440px, sits 12px above the h1 at 390 and 1440px, and never overlaps the hero media", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const problems: string[] = []
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        for (const { slug, kind } of tools) {
          if (kind === "workflow") continue
          await page.goto(`${site.origin}/tools/${slug}`)
          const r = await page.evaluate(() => {
            const box = (s: string) =>
              document.querySelector(s)?.getBoundingClientRect()
            const top = box("[data-tool-eyebrow]")!
            const line = parseFloat(
              getComputedStyle(document.querySelector("[data-tool-eyebrow]")!)
                .lineHeight,
            )
            const media = box("[data-tool-media]")
            return {
              lines: top.height / line,
              gap: box("[data-tool-hero] h1")!.top - top.bottom,
              mediaGap: media ? media.top - top.bottom : null,
            }
          })
          const at = `${width} ${slug}`
          if (width === 1440 && r.lines > 1.5) {
            problems.push(`${at}: top line is ${r.lines.toFixed(1)} lines`)
          }
          if (Math.abs(r.gap - 12) > 1) {
            problems.push(`${at}: ${r.gap}px from the top line to the h1`)
          }
          if (r.mediaGap !== null && r.mediaGap < 0) {
            problems.push(`${at}: media overlaps the top line`)
          }
        }
      }
      assertEquals(problems, [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// #757: a job line that wraps pushed its card's status mark below the other
// two, and an archived tool's lone facts card stretched two short rows across
// the reading measure.
Deno.test("at 1440px the three More tools status marks share one top, and a lone facts card is narrower than its column", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      const problems: string[] = []
      for (const { slug, kind } of tools) {
        if (kind === "workflow") continue
        await page.goto(`${site.origin}/tools/${slug}`)
        const tops = await page.$$eval(
          "[data-tool-more] [data-tool-status]",
          (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)),
        )
        if (tops.length !== 3 || new Set(tops).size !== 1) {
          problems.push(`${slug}: More tools marks at ${tops.join(", ")}`)
        }
      }
      await page.goto(`${site.origin}/tools/toread-today`)
      const lone = await page.$eval("[data-fact-card-alone]", (e) => ({
        card: e.getBoundingClientRect().width,
        column: e.parentElement!.getBoundingClientRect().width,
      }))
      assert(
        lone.card < lone.column / 2,
        `lone facts card ${lone.card}px in a ${lone.column}px column`,
      )
      assertEquals(problems, [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("at 390px install lines wrap cleanly at segment boundaries and preserve exact command text", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      const slugs = [
        "caldav-tasks-web",
        "rostok",
        "preact-components",
        "mig",
      ]
      const problems: string[] = []
      let checked = 0
      for (const slug of slugs) {
        const registry = tool(slug).registry
        await page.goto(`${site.origin}/tools/${slug}`)
        const found = await page.evaluate(() => {
          return [...document.querySelectorAll<HTMLElement>(
            "[data-install] code",
          )].map((code) => {
            const broken: string[] = []
            const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
            const range = document.createRange()
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
              const text = n.textContent ?? ""
              for (const m of text.matchAll(/[^\s/:]+/g)) {
                const tops = new Set<number>()
                for (let i = m.index; i < m.index + m[0].length; i++) {
                  range.setStart(n, i)
                  range.setEnd(n, i + 1)
                  tops.add(Math.round(range.getBoundingClientRect().top))
                }
                if (tops.size > 1) broken.push(m[0])
              }
            }
            return {
              id: code.id,
              text: code.textContent ?? "",
              overflow: code.scrollWidth > code.clientWidth + 1,
              broken,
            }
          })
        })
        for (const item of found) {
          checked++
          if (item.overflow) {
            problems.push(`${slug} #${item.id}: overflows horizontally`)
          }
          if (item.broken.length > 0) {
            problems.push(
              `${slug} #${item.id}: broke inside ${item.broken.join(", ")}`,
            )
          }
          const expectedInstall =
            slug === "rostok" && item.id === "install-rostok"
              ? `curl -fsSL https://raw.githubusercontent.com/spy4x/rostok/main/install.sh | sh -s -- ${registry?.version}`
              : registry?.install
          if (expectedInstall && item.text !== expectedInstall) {
            problems.push(
              `${slug} #${item.id}: textContent ${
                JSON.stringify(item.text)
              } != ${JSON.stringify(expectedInstall)}`,
            )
          }
        }
      }
      assert(
        checked >= 3,
        `expected at least 3 install lines, checked ${checked}`,
      )
      assertEquals(problems, [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("ToolHero tab order follows visual reading order at 390px and 1440px and puts caldav-tasks-web install above media on phones", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const slugs = [
        "caldav-tasks-web",
        "preact-components",
        "rostok",
        "mig",
        "seed",
        "ts-libs",
      ]
      const problems: string[] = []
      for (
        const viewport of [
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ]
      ) {
        await page.setViewportSize(viewport)
        for (const slug of slugs) {
          await page.goto(`${site.origin}/tools/${slug}`)
          const result = await page.evaluate((isDesktop) => {
            const hero = document.querySelector("[data-tool-hero]")
            if (!hero) return { ok: false, reason: "no hero" }
            const focusable = [
              ...hero.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
              ),
            ].filter((el) => el.getClientRects().length > 0)
            const rects = focusable.map((el) => ({
              label: el.textContent?.trim().slice(0, 30) || el.tagName,
              r: el.getBoundingClientRect(),
              inMedia: Boolean(el.closest("[data-tool-media]")),
            }))
            for (let i = 1; i < rects.length; i++) {
              const prev = rects[i - 1]
              const curr = rects[i]
              if (isDesktop && curr.r.left > prev.r.right + 8) {
                // Moving from left column to right column (media).
                continue
              }
              if (isDesktop && prev.inMedia && !curr.inMedia) {
                // Moving from media back to a full-width row 3 below both.
                if (curr.r.top < prev.r.bottom - 2) {
                  return {
                    ok: false,
                    reason: `jumped from media "${prev.label}" (bottom ${
                      Math.round(prev.r.bottom)
                    }) up to "${curr.label}" (top ${Math.round(curr.r.top)})`,
                  }
                }
                continue
              }
              if (curr.r.top < prev.r.top - 4) {
                return {
                  ok: false,
                  reason: `jumped backwards from "${prev.label}" (top ${
                    Math.round(prev.r.top)
                  }) to "${curr.label}" (top ${Math.round(curr.r.top)})`,
                }
              }
            }
            const install = hero.querySelector("[data-install]")
            const media = hero.querySelector("[data-tool-media]")
            return {
              ok: true,
              installBottom: install?.getBoundingClientRect().bottom ?? null,
              mediaTop: media?.getBoundingClientRect().top ?? null,
            }
          }, viewport.width >= 1024)
          if (!result.ok) {
            problems.push(`${slug} at ${viewport.width}px: ${result.reason}`)
          } else if (slug === "caldav-tasks-web" && viewport.width === 390) {
            if (
              result.installBottom == null ||
              result.mediaTop == null ||
              result.installBottom > result.mediaTop ||
              result.installBottom > 844
            ) {
              problems.push(
                `caldav-tasks-web at 390px: install bottom ${result.installBottom}, media top ${result.mediaTop}`,
              )
            }
          }
        }
      }
      assertEquals(problems, [])
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
