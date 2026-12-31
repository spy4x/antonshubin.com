// The curated /tools hub (#456) in a browser: axe, no sideways scroll and one
// <h1> at 390 and 1440px with the archive closed and open; Seed's play button
// on the first screen at both widths; the spotlight's See button above the
// phone tab bar at 412 and 390px, and its lede under
// the actions on a phone but above them, centred beside the clip, at 1440px
// (#643); a card's clip and the spotlight's play from the keyboard, loop and
// send demo-play without fetching any video before the press; starting a
// second clip pauses the first where it was. Needs a built site and Chromium;
// see docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser } from "playwright"
import { startSite } from "../harness.ts"
import {
  COPY_BUTTONS_READY,
  launchChromium,
  newPage,
  recordUmami,
  trackedCalls,
  WAIT_MS,
  waitUntilHydrated,
  waitUntilReady,
  watchProblems,
} from "../browser.ts"
import { axeViolations, toolPageProblems } from "../tool-frame-browser.ts"

/** The mig card's play link and the spotlight's, which their islands take over. */
const MIG_PLAY = 'li[data-tool="mig"] a[aria-label^="Play video"]'
const SPOTLIGHT_PLAY = '[data-hub-spotlight] a[aria-label^="Play video"]'

/** Lighthouse's mobile viewport (a Moto G Power). */
const PHONE_LIGHTHOUSE = { width: 412, height: 823 }

Deno.test("the hub has no axe violation, sideways scroll or extra h1, with the archive closed or open", async () => {
  const site = await startSite({
    // Book renders only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    try {
      const problems = await toolPageProblems(page, site.origin, "/tools")
      const loadProblems = watchProblems(page, site.origin)
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${site.origin}/tools`, { waitUntil: "networkidle" })
        await waitUntilReady(page, COPY_BUTTONS_READY, loadProblems)
        const sections = page.locator("[data-hub-section]")
        assertEquals(
          await sections.evaluateAll((groups) =>
            groups.map((group) =>
              Array.from(
                group.querySelectorAll("[data-tool]"),
                (item) => item.getAttribute("data-tool"),
              )
            )
          ),
          [
            ["pursekin", "issuemill"],
            ["caldav-mcp", "mig", "rostok", "oko", "caldav-tasks-web", "zond"],
            ["ts-libs", "preact-components"],
            ["clis"],
            ["dotfiles"],
          ],
        )
        const cli = page.locator('[data-tool="clis"] a')
        assert(await cli.isVisible())
        assertEquals(
          await cli.getAttribute("href"),
          "https://github.com/spy4x/clis",
        )
        await cli.focus()
        await page.keyboard.press("Tab")
        assert(await page.locator('[data-tool="dotfiles"] a:focus').count())
        const archive = page.getByText("Archived (2)", { exact: true })
        const archived = page.locator("[data-hub-archive] li").first()
        assert(!await archived.isVisible())
        await archive.focus()
        await page.keyboard.press("Enter")
        assert(await archived.isVisible())
        const at = `/tools at ${width}px, archive open`
        const overflow = await page.evaluate(() =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
        )
        if (overflow > 0) {
          problems.push(`${at}: scrolls sideways by ${overflow}px`)
        }
        for (const v of await axeViolations(page)) problems.push(`${at}: ${v}`)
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

Deno.test("Seed's play button is on the hub's first screen at 390 and 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (
      const viewport of [{ width: 390, height: 844 }, {
        width: 1440,
        height: 900,
      }]
    ) {
      const page = await newPage(browser, { viewport })
      try {
        await page.goto(`${site.origin}/tools`, { waitUntil: "networkidle" })
        const play = page.locator(
          '[data-hub-spotlight] a[aria-label^="Play video"]',
        )
        const box = await play.boundingBox()
        assert(box, `${viewport.width}px: no play link in the spotlight`)
        // The play mark sits at the poster's centre, so the centre must show.
        assert(
          box.y + box.height / 2 < viewport.height,
          `${viewport.width}px: Seed's play button is below the first screen`,
        )
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// #643: on a phone the spotlight's "See Seed" sat under the docked tab bar on
// the first screen, which Lighthouse's target-size audit (at its 412x823
// phone) reported as an obscured target. axe 4.13's own target-size rule
// skips this button, so the check is its box against the bar's; the audit
// itself runs in `deno task lighthouse`, which lists /tools.
Deno.test("the spotlight's See button clears the phone tab bar at 412 and 390px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [PHONE_LIGHTHOUSE, { width: 390, height: 844 }]) {
      const page = await newPage(browser, { viewport })
      try {
        await page.goto(`${site.origin}/tools`, { waitUntil: "networkidle" })
        const see = await page.locator(
          '[data-hub-spotlight] a[href^="/tools/"]',
        )
          .boundingBox()
        const bar = await page.locator('[data-e2e="rail-shell-tabbar"]')
          .boundingBox()
        assert(see && bar, `${viewport.width}px: no See button or tab bar`)
        assert(
          see.y + see.height <= bar.y,
          `${viewport.width}px: See ends at ${
            see.y + see.height
          }, the tab bar starts at ${bar.y}`,
        )
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the spotlight's lede sits under its actions on a phone and above them, beside the clip, at 1440px", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const viewport of [PHONE_LIGHTHOUSE, { width: 1440, height: 900 }]) {
      const page = await newPage(browser, { viewport })
      try {
        await page.goto(`${site.origin}/tools`, { waitUntil: "networkidle" })
        const box = (selector: string) =>
          page.locator(`[data-hub-spotlight] ${selector}`).first().boundingBox()
        const see = await box('a[href^="/tools/"]')
        const lede = await box("> p")
        const clip = await box("> div:nth-child(2)")
        assert(see && lede && clip, `${viewport.width}px: a part is missing`)
        if (viewport.width < 1024) {
          assert(see.y + see.height <= lede.y, "phone: lede above See")
        } else {
          assert(lede.y + lede.height <= see.y, "1440px: lede under See")
          assert(lede.x + lede.width <= clip.x, "1440px: lede not beside clip")
          // The text column stays centred on the clip, as before #643.
          const text = await box("> div:first-child")
          assert(text, "1440px: no top line")
          const gapAbove = text.y - clip.y
          const gapBelow = clip.y + clip.height - (see.y + see.height)
          assert(
            Math.abs(gapAbove - gapBelow) <= 2,
            `1440px: text ${gapAbove}px from the clip's top, ${gapBelow}px from its bottom`,
          )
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

Deno.test("a hub card's clip and the spotlight's play from the keyboard in a loop, send demo-play, and no video loads before", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
      reducedMotion: "no-preference",
    })
    try {
      const videos: string[] = []
      page.on("request", (r) => {
        if (r.url().includes("/demo.")) videos.push(r.url())
      })
      await recordUmami(page)
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/tools`, { waitUntil: "networkidle" })
      await waitUntilHydrated(page, MIG_PLAY, problems)
      await waitUntilHydrated(page, SPOTLIGHT_PLAY, problems)
      await page.evaluate(() =>
        globalThis.scrollTo(0, document.body.scrollHeight)
      )
      await page.waitForLoadState("networkidle")
      assertEquals(videos, [], "a clip loaded before any press")
      const play = page.locator(
        'li[data-tool="mig"] a[aria-label^="Play video"]',
      )
      await play.focus()
      await page.keyboard.press("Enter")
      const video = page.locator('li[data-tool="mig"] video')
      await video.waitFor({ timeout: WAIT_MS })
      assert(
        await video.evaluate((v) => (v as HTMLVideoElement).loop),
        "not looping",
      )
      assertEquals(
        (await trackedCalls(page)).filter(([name]) => name === "demo-play"),
        [["demo-play", { item: "mig", place: "card" }]],
      )
      assertEquals(
        await page.locator("[data-hub-spotlight] video").count(),
        0,
        "pressing one clip played another",
      )
      const spotlight = page.locator(
        '[data-hub-spotlight] a[aria-label^="Play video"]',
      )
      await spotlight.focus()
      await page.keyboard.press("Enter")
      const seed = page.locator("[data-hub-spotlight] video")
      await seed.waitFor({ timeout: WAIT_MS })
      assert(
        await seed.evaluate((v) => (v as HTMLVideoElement).loop),
        "the spotlight clip does not loop",
      )
      assertEquals(
        (await trackedCalls(page)).filter(([name]) => name === "demo-play")
          .at(-1),
        ["demo-play", { item: "seed", place: "hero" }],
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("starting a second clip on the hub pauses the first where it was", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      const problems = watchProblems(page, site.origin)
      await page.goto(`${site.origin}/tools`, { waitUntil: "networkidle" })
      await waitUntilHydrated(page, MIG_PLAY, problems)
      await waitUntilHydrated(page, SPOTLIGHT_PLAY, problems)
      await page.locator(MIG_PLAY).click()
      const mig = page.locator('li[data-tool="mig"] video')
      await mig.waitFor({ timeout: WAIT_MS })
      await page.waitForFunction(
        () => {
          const v = document.querySelector<HTMLVideoElement>(
            'li[data-tool="mig"] video',
          )
          return v !== null && !v.paused && v.currentTime > 1
        },
        null,
        { timeout: WAIT_MS },
      )
      await page.locator('[data-hub-spotlight] a[aria-label^="Play video"]')
        .click()
      await page.waitForFunction(
        () => {
          const v = document.querySelector<HTMLVideoElement>(
            "[data-hub-spotlight] video",
          )
          return v !== null && !v.paused && v.currentTime > 0.5
        },
        null,
        { timeout: WAIT_MS },
      )
      const first = await mig.evaluate((v) => {
        const video = v as HTMLVideoElement
        return { paused: video.paused, at: video.currentTime }
      })
      assert(first.paused, "the first clip still plays beside the second")
      assert(first.at > 1, `the first clip went back to ${first.at}s`)
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
