/// <reference lib="deno.ns" />
import { expect, type Page, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** The `/tools` hub in a browser: layout, keyboard, and its demo clips. */

/** Every tool the hub shows a clip of, in page order. */
const CLIPS = [
  `seed`,
  `issuemill`,
  `caldav-mcp`,
  `mig`,
  `rostok`,
  `oko`,
  `caldav-tasks-web`,
  `zond`,
  `ts-libs`,
  `preact-components`,
]

interface Tracked {
  name: string
  data?: Record<string, unknown>
}

function events(page: Page): Promise<Tracked[]> {
  return page.evaluate(() =>
    (globalThis as unknown as { __umamiEvents?: Tracked[] }).__umamiEvents ?? []
  )
}

/** Opens `/tools` and waits until every clip has hydrated, so a press plays in place. */
async function open(page: Page): Promise<void> {
  await page.goto("/tools")
  await expect(page.locator(`[data-hydrated="true"]`)).toHaveCount(CLIPS.length)
}

const playLink = (page: Page, slug: string) =>
  page.locator(`[data-tool="${slug}"] [data-analytics-press="demo-play"]`)

const video = (page: Page, slug: string) => page.locator(`[data-tool="${slug}"] video`)

for (const width of [390, 1440]) {
  test(`/tools at ${width} px has no sideways scroll and no accessibility violations, archive closed and open`, async ({ page }) => {
    // Two full axe passes over a long page.
    test.setTimeout(120_000)
    await page.setViewportSize({ width, height: 900 })
    await open(page)

    const check = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const result = await new AxeBuilder({ page }).analyze()
      expect(result.violations.map((v) => v.id)).toEqual([])
    }
    await check()
    await page.locator("[data-hub-archive] summary").click()
    await expect(page.locator("[data-hub-archive] li").first()).toBeVisible()
    await check()
  })
}

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`Seed's play mark is on the first screen at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)

    const mark = playLink(page, `seed`).locator(`span[aria-hidden="true"] > span`)
    await expect(mark).toBeInViewport({ ratio: 1 })
  })
}

for (const [width, order] of [[390, "under"], [1440, "above"]] as const) {
  test(`the spotlight's lede sits ${order} its buttons at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools")

    const lede = (await page.locator("[data-hub-spotlight] > p").boundingBox())!
    const button = (await page.locator(`[data-hub-spotlight] a[href="/tools/seed"]`).boundingBox())!
    expect(lede.y > button.y ? "under" : "above").toBe(order)
  })
}

test("Tab goes from the clis link to dotfiles, and Enter opens the archive", async ({ page }) => {
  await open(page)
  await page.locator(`[data-tool="clis"] a`).focus()
  await page.keyboard.press("Tab")
  await expect(page.locator(`[data-tool="dotfiles"] a:focus`)).toHaveCount(1)

  const archived = page.locator("[data-hub-archive] li").first()
  await expect(archived).toBeHidden()
  await page.locator("[data-hub-archive] summary").focus()
  await page.keyboard.press("Enter")
  await expect(archived).toBeVisible()
  await page.keyboard.press("Tab")
  await expect(page.locator("[data-hub-archive] li a:focus")).toHaveCount(1)
})

test("no video is requested before a press, and Pursekin has none to press", async ({ page }) => {
  const requested: string[] = []
  page.on("request", (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) requested.push(request.url())
  })
  await open(page)
  // The cards' posters are lazy, so walk the whole page before judging.
  for (const card of await page.locator("[data-tool]:visible").all()) {
    await card.scrollIntoViewIfNeeded()
  }
  await page.waitForLoadState("networkidle")

  expect(requested).toEqual([])
  const pursekin = page.locator(`[data-tool="pursekin"]`)
  await expect(pursekin.locator("img")).toBeVisible()
  await expect(pursekin.locator(`[data-analytics-press], video, [href*="/video/"]`)).toHaveCount(0)
})

test("each clip plays under the page's policy, loads its captions and seeks", async ({ context, page }) => {
  test.setTimeout(120_000)
  const violations = await watchCspViolations(context)
  await open(page)

  for (const slug of CLIPS) {
    await playLink(page, slug).click()
    const clip = video(page, slug)
    await expect.poll(
      () => clip.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0),
      { message: `${slug} plays` },
    ).toBe(true)
    expect(await clip.evaluate((v: HTMLVideoElement) => v.loop), `${slug} loops`).toBe(true)
    // The track is offered but off, and a disabled track loads no cue.
    await clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode = "showing")
    await expect.poll(
      () => clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0),
      { message: `${slug} captions` },
    ).toBeGreaterThan(0)
    const sought = await clip.evaluate(async (v: HTMLVideoElement) => {
      v.pause()
      const target = v.duration / 2
      const done = new Promise((resolve) => v.addEventListener("seeked", resolve, { once: true }))
      v.currentTime = target
      await done
      return Math.abs(v.currentTime - target)
    })
    expect(sought, `${slug} seeks`).toBeLessThan(0.5)
  }
  expect(violations).toEqual([])
})

test("a key press plays a clip, a second clip pauses the first, and each press is one demo-play", async ({ page }) => {
  await open(page)
  await expect.poll(() =>
    page.evaluate(() => typeof (globalThis as unknown as { umami?: unknown }).umami)
  ).toBe("object")

  await playLink(page, `seed`).focus()
  await page.keyboard.press("Space")
  await expect.poll(() => video(page, `seed`).evaluate((v: HTMLVideoElement) => v.paused)).toBe(
    false,
  )
  await playLink(page, `mig`).focus()
  await page.keyboard.press("Enter")
  await expect.poll(() => video(page, `mig`).evaluate((v: HTMLVideoElement) => v.paused)).toBe(
    false,
  )

  expect(await video(page, `seed`).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true)
  // Exactly these: a press counted twice, or also as `internal-link`, fails here.
  expect(await events(page)).toMatchObject([
    { name: "demo-play", data: { item: "seed", place: "hero" } },
    { name: "demo-play", data: { item: "mig", place: "card" } },
  ])
  expect(await events(page)).toHaveLength(2)
})
