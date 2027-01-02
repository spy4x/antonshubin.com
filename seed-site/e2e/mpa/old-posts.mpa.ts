/// <reference lib="deno.ns" />
import { expect, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { watchCspViolations } from "../fixtures/csp.ts"

/**
 * The old website's posts on the built website: imported by `deno task blog:import`, each answers
 * at its old address with its title, date and cover, its figures work and it holds at a phone's
 * width.
 */

const ROOT = fileURLToPath(new URL("../../", import.meta.url))
const DIR = `${ROOT}libs/server/blog/old-posts/`

/** A front matter string, as the file writes it. */
function value(front: string, key: string): string {
  const raw = new RegExp(`^${key}: (.*)$`, "m").exec(front)![1]!.trim()
  if (raw.startsWith(`"`)) return JSON.parse(raw)
  return raw.startsWith("'") ? raw.slice(1, -1).replaceAll("''", "'") : raw
}

const POSTS = readdirSync(DIR).filter((name) => name.endsWith(".md")).map((name) => {
  const text = readFileSync(`${DIR}${name}`, "utf8")
  const front = text.slice(0, text.indexOf("\n---", 4))
  return {
    slug: name.replace(/\.md$/, ""),
    title: value(front, "title").replace("{proof:projects}", "80+"),
    date: value(front, "publishedAt"),
    figures: /^<[A-Z][A-Za-z]* ?.*\/>$/m.test(text.replace(/^```[\s\S]*?^```/gm, "")),
    text,
  }
})

const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

test.beforeAll(() => {
  execFileSync("deno", ["task", "--config", `${ROOT}deno.jsonc`, "blog:import"], { cwd: ROOT })
})

test("every old address answers with its title, date, cover and pictures", async ({ request }) => {
  test.setTimeout(240_000)
  expect(POSTS.length).toBe(51)
  for (const { slug, title, date } of POSTS) {
    const response = await request.get(`/blog/${slug}`)
    expect(response.status(), slug).toBe(200)
    const html = await response.text()
    const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)![1]!
    expect(heading.replaceAll("&quot;", `"`).replaceAll("&#39;", "'"), slug).toBe(escaped(title))
    expect(html, slug).toContain(`datetime="${date}T12:00:00.000Z"`)
    expect(html, slug).toContain(`src="/img/blog/${slug}/cover-full.webp?`)
    expect(html, slug).toContain(`/img/og/blog/${slug}.png`)
    const files = new Set(
      [...html.matchAll(/(?:src|content)="(?:https?:\/\/[^/"]+)?(\/(?:img|video|data)\/[^"]+)"/g)]
        .map((match) => match[1]!),
    )
    for (const file of files) {
      expect((await request.head(file)).status(), `${slug} ${file}`).toBe(200)
    }
  }
})

for (const { slug } of POSTS.filter((post) => post.figures)) {
  test(`${slug}: its figures answer the reader and the page holds at 390px`, async ({ page }) => {
    // The suite asks YouTube for nothing: the player's frame is made and its load refused.
    await page.route(/youtube(-nocookie)?\.com/, (route) => route.abort())
    const violations = await watchCspViolations(page.context())
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/blog/${slug}`)
    await page.waitForLoadState("networkidle")

    const figures = page.locator("[data-e2e=blog-post-body] figure[data-live]")
    expect(await figures.count()).toBeGreaterThan(0)
    for (const figure of await figures.all()) {
      const id = (await figure.getAttribute("id"))!
      await figure.scrollIntoViewIfNeeded()
      // The two cost charts are drawn on the server and have no control.
      if (id === "cost-pull" || id === "cost-push") {
        await expect(figure.locator("[data-cost-summary]")).toBeVisible()
        continue
      }
      if (id === "recording") {
        const seconds = await figure.locator("video").evaluate((video: HTMLVideoElement) =>
          new Promise<number>((done) => {
            video.onloadedmetadata = () => done(video.duration)
            video.load()
            video.preload = "metadata"
          })
        )
        expect(seconds).toBeGreaterThan(10)
        continue
      }
      if (id === "video") {
        await figure.getByRole("link").or(figure.getByRole("button")).first().click()
        await expect(figure.locator("iframe")).toHaveAttribute("src", /youtube-nocookie/)
        continue
      }
      const state = () =>
        figure.evaluate((el) =>
          el.innerHTML +
          [...el.querySelectorAll("input")].map((i) => `${i.checked}${i.value}`).join()
        )
      const before = await state()
      const range = figure.locator("input[type=range]").first()
      const unchecked = figure.locator("input:is([type=checkbox], [type=radio]):not(:checked)")
      const select = figure.locator("select").first()
      if (await range.count()) {
        await range.focus()
        await range.press("ArrowRight")
        await range.press("ArrowRight")
      } else if (await unchecked.count()) {
        await unchecked.first().check({ force: true })
      } else if (await select.count()) {
        await select.selectOption({ index: 1 })
      } else {
        await figure.getByRole("button").first().click()
      }
      await expect.poll(state, `${slug} #${id}`).not.toBe(before)
    }

    expect(errors).toEqual([])
    expect(violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.unrouteAll()
    const { violations: found } = await new AxeBuilder({ page }).analyze()
    expect(found.map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([])
  })
}

test("no old post is wider than a phone", async ({ page }) => {
  test.setTimeout(240_000)
  await page.setViewportSize({ width: 390, height: 844 })
  const wide: string[] = []
  for (const { slug } of POSTS) {
    await page.goto(`/blog/${slug}`)
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    if (width > 390) wide.push(`${slug} ${width}`)
  }
  expect(wide).toEqual([])
})

/** A utility that paints something, with its variants, as a figure's source writes it. */
const PAINT =
  /^(?:[a-z0-9-]+:)*(?:bg|text|border|ring|accent|divide|fill|stroke|outline|caret|decoration)-(?:[a-z0-9-]+|\(--[a-z0-9-]+\))(?:\/\d+)?$/

test("every colour class a figure writes has a rule in the built stylesheet", async ({ request }) => {
  const islands = `${ROOT}apps/mpa/islands/post/`
  const written = new Set(
    readdirSync(islands).filter((name) => name.endsWith(".tsx")).flatMap((name) =>
      readFileSync(`${islands}${name}`, "utf8").split(/[\s"'`]+/).filter((word) => PAINT.test(word))
    ),
  )
  expect(written.size).toBeGreaterThan(10)
  const html = await (await request.get("/blog/how-much-does-a-saas-mvp-cost")).text()
  let css = ""
  for (const [, href] of html.matchAll(/<link[^>]*href="([^"]+\.css[^"]*)"/g)) {
    css += await (await request.get(href!)).text()
  }
  const missing = [...written].filter((name) => {
    const selector = `.${name.replace(/[^\w-]/g, "\\$&")}`
    const literal = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    return !new RegExp(`${literal}(?![\\w\\\\-])`).test(css)
  })
  expect(missing).toEqual([])
})

for (const theme of ["light", "dark"] as const) {
  test(`the figures' fields, boxes and buttons are quiet in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    /** What `var(token)` paints on this page. */
    const paint = (token: string) =>
      page.evaluate((name) => {
        const probe = document.body.appendChild(document.createElement("i"))
        probe.style.backgroundColor = `var(${name})`
        const colour = getComputedStyle(probe).backgroundColor
        probe.remove()
        return colour
      }, token)

    await page.goto("/blog/claude-codex-antigravity-200-plans")
    const field = page.locator("#price-your-week input[inputmode=decimal]").first()
    await expect(field).toHaveCSS("background-color", await paint("--color-surface"))

    await page.goto("/blog/migrate-from-deno-to-node-and-bun")
    const box = page.locator("[data-e2e=blog-post-body] input[type=checkbox]").first()
    // A native box draws itself in its colour scheme: a dark one on a light page looks filled.
    expect(
      await box.evaluate((el) => getComputedStyle(el).colorScheme.includes("dark")),
    ).toBe(theme === "dark")
    const figure = page.locator("[data-e2e=blog-post-body] figure[data-live]").first()
    const quiet = await paint("--color-surface")
    for (const name of ["Clear answers", "Show Seed's ticks"]) {
      await expect(figure.getByRole("button", { name })).toHaveCSS("background-color", quiet)
    }
    await expect(figure.locator("figcaption")).toHaveCSS("text-align", "start")
  })
}

test("the pinned price sits on the screen's edge and covers no focused option", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/blog/how-much-does-a-saas-mvp-cost")
  await page.waitForLoadState("networkidle")
  const figure = page.locator("#mvp-cost")
  const price = figure.locator("[data-result]")
  await figure.locator("input[type=radio]").first().focus()
  await expect.poll(async () => {
    const box = (await price.boundingBox())!
    return Math.round(box.y + box.height)
  }).toBe(844)

  const covered: string[] = []
  const options = await figure.locator("input").count()
  for (let step = 0; step < options; step++) {
    await page.keyboard.press("Tab")
    const focused = await page.evaluate(() => {
      const el = document.activeElement!
      if (!el.matches("#mvp-cost input")) return null
      return { name: el.getAttribute("name")!, bottom: el.getBoundingClientRect().bottom }
    })
    if (!focused) break
    if (focused.bottom > (await price.boundingBox())!.y) covered.push(focused.name)
  }
  expect(covered).toEqual([])
})
