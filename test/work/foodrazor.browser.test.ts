// /work/foodrazor (#523) in a browser: axe and no sideways scroll at 390 and
// 1440px; the video asks YouTube for nothing until it is pressed, then plays
// in the nocookie player the CSP allows; the device switch swaps the
// walkthrough and sends case-try; a 390px phone loads the 640px poster
// (#862). Needs a built site and Chromium; see
// docs/testing.md "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "../harness.ts"
import {
  launchChromium,
  recordUmami,
  trackedCalls,
  waitUntilReady,
  watchProblems,
} from "../browser.ts"
import { casePageProblems } from "./browser.ts"

const PATH = "/work/foodrazor"
const YOUTUBE =
  /^https:\/\/([a-z0-9-]+\.)*(youtube|youtube-nocookie|ytimg|googlevideo)\.com\//

/**
 * Answers every request to a YouTube host with a blank page and returns the
 * list of what was asked, so the test needs no network and can tell whether
 * YouTube was contacted.
 */
async function stubYouTube(page: Page): Promise<string[]> {
  const asked: string[] = []
  await page.route(YOUTUBE, (route) => {
    asked.push(route.request().url())
    return route.fulfill({
      contentType: "text/html",
      body:
        "<!doctype html><html lang='en'><title>Player</title><main><h1>Player</h1></main>",
    })
  })
  return asked
}

/**
 * Matches once every island on the page has hydrated (#652). Fresh queues one
 * hydration task per island, in page order, and the device switch enables its
 * chips in an effect after its own render. The video island comes before the
 * switch on this page, so an enabled chip means both islands' handlers are
 * attached; moving the walkthrough above the video breaks that. A press before
 * that does nothing on the switch and follows the video link to youtube.com.
 * The radio is visually hidden, so wait for it with `state: "attached"`.
 */
const HYDRATED = "#foodrazor-device-desktop:enabled"

Deno.test("/work/foodrazor has no axe violations and no sideways scroll at 390 and 1440px", async () => {
  assertEquals(await casePageProblems(PATH), [])
})

Deno.test("the FoodRazor video asks YouTube for nothing until pressed, then plays in the nocookie player with focus inside it", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    })
    try {
      const page = await context.newPage()
      await recordUmami(page)
      const asked = await stubYouTube(page)
      const blocked: string[] = []
      page.on("console", (m) => {
        if (/Content Security Policy/i.test(m.text())) blocked.push(m.text())
      })
      const problems = watchProblems(page, site.origin)
      await page.goto(site.origin + PATH, { waitUntil: "networkidle" })
      await waitUntilReady(page, HYDRATED, problems, "attached")
      assertEquals(asked, [], "asked YouTube before the press")
      const play = page.getByRole("link", {
        name: "Play video: FoodRazor video overview",
      })
      await play.focus()
      await page.keyboard.press("Enter")
      const player = page.locator(
        'iframe[src="https://www.youtube-nocookie.com/embed/IL3M0A7g0SE?autoplay=1"]',
      )
      await player.waitFor()
      await page.waitForFunction(() =>
        document.activeElement?.tagName === "IFRAME"
      )
      assertEquals(
        await player.getAttribute("title"),
        "FoodRazor video overview",
      )
      assert(
        asked.some((u) => u.startsWith("https://www.youtube-nocookie.com/")),
        `the player was not loaded: ${asked.join(", ")}`,
      )
      assertEquals(blocked, [])
      assertEquals(
        (await trackedCalls(page)).filter(([name]) => name === "demo-play"),
        [["demo-play", { item: "foodrazor", place: "hero" }]],
      )
    } finally {
      await context.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// #862: the poster's `sizes` must match its box, so a phone picks the 640w
// file. 1.75 is Lighthouse's mobile density (lib/blog-posts.ts:128); phones at
// 2x or 3x correctly take the 1280w file, as 358 x 2 is over 640.
Deno.test("a 390px phone at 1.75x loads the 640px FoodRazor poster, and the poster's sizes match its width", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1.75,
    })
    try {
      const page = await context.newPage()
      await page.goto(site.origin + PATH, { waitUntil: "networkidle" })
      const poster = await page.locator('img[srcset*="video-poster"]').evaluate(
        (img: HTMLImageElement) => ({
          src: img.currentSrc,
          width: img.getBoundingClientRect().width,
          viewport: innerWidth,
        }),
      )
      assertEquals(
        new URL(poster.src).pathname,
        "/img/projects/foodrazor/video-poster-640.webp",
      )
      assert(
        Math.abs(poster.width - (poster.viewport - 32)) <= 1,
        `poster is ${poster.width}px wide, sizes says ${
          poster.viewport - 32
        }px`,
      )
    } finally {
      await context.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a mouse press on the FoodRazor video sends demo-play once, and pressing the player sends no more", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    })
    try {
      const page = await context.newPage()
      await recordUmami(page)
      await stubYouTube(page)
      const problems = watchProblems(page, site.origin)
      await page.goto(site.origin + PATH, { waitUntil: "networkidle" })
      await waitUntilReady(page, HYDRATED, problems, "attached")
      await page.getByRole("link", {
        name: "Play video: FoodRazor video overview",
      }).click()
      const player = page.locator("iframe[src*='youtube-nocookie.com/embed/']")
      await player.waitFor()
      // A press on the player, and Enter and Space inside it, send nothing more.
      await player.click()
      await page.keyboard.press("Enter")
      await page.keyboard.press(" ")
      assertEquals(
        (await trackedCalls(page)).filter(([name]) => name === "demo-play"),
        [["demo-play", { item: "foodrazor", place: "hero" }]],
      )
    } finally {
      await context.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the device switch shows the desktop walkthrough, loads its screens only then, and sends case-try once per device", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    try {
      const page = await context.newPage()
      await recordUmami(page)
      await stubYouTube(page)
      const desktopShots: string[] = []
      page.on("request", (r) => {
        if (/\/img\/projects\/foodrazor\/(1|3)\.webp/.test(r.url())) {
          desktopShots.push(r.url())
        }
      })
      const problems = watchProblems(page, site.origin)
      await page.goto(site.origin + PATH, { waitUntil: "networkidle" })
      await waitUntilReady(page, HYDRATED, problems, "attached")
      assertEquals(desktopShots, [], "desktop screens loaded before the pick")
      // The radios are visually hidden inside their chips: press the chip.
      const desktop = page.locator("label:has(#foodrazor-device-desktop)")
      const phone = page.locator("label:has(#foodrazor-device-phone)")
      await desktop.click()
      const tabs = page.getByRole("tablist", {
        name: "From a paper invoice to a price change, desktop",
      }).getByRole("tab")
      const names = (await tabs.allInnerTexts()).map((t) =>
        t.replace(/\s+/g, " ").trim()
      )
      assertEquals(names, [
        "1 Digitize paper invoices",
        "2 Tracking price fluctuations",
      ])
      await page.locator('img[src*="/img/projects/foodrazor/3.webp"]').waitFor()
      assert(
        (await page.locator("main").innerText()).includes(
          "Automating orders to suppliers: no desktop screenshot.",
        ),
      )
      await phone.click()
      await desktop.click()
      assertEquals(
        (await trackedCalls(page)).filter(([name]) => name === "case-try"),
        [
          ["case-try", { item: "foodrazor", part: "device", step: "desktop" }],
          ["case-try", { item: "foodrazor", part: "device", step: "phone" }],
        ],
      )
    } finally {
      await context.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
