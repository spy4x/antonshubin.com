/// <reference lib="deno.ns" />
import { expect, type Page, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { watchCspViolations } from "../fixtures/csp.ts"

/** `/tools/zond` in a browser: axe, overflow, CSP, demo clip, Ask zond contract, diagram and code boxes. */

const SERVICES = ["metube", "ollama", "grafana"]
const ANSWERS = ["ok", "redirect", "notfound", "error", "timeout", "refused"]
const REQUESTS = ["metube", "ollama", "grafana", "all", "jellyfin"]
const STATUS = {
  200: "HTTP/1.1 200 OK",
  404: "HTTP/1.1 404 Not Found",
  503: "HTTP/1.1 503 Service Unavailable",
}

const isUp = (answer: string) => answer === "ok" || answer === "redirect"

function expected(answers: string[], request: string): string[] {
  const path = request === "all" ? "/health" : `/health/${request}`
  const head = [`$ curl -i https://zond.example.com${path}`]
  const type = "Content-Type: text/plain; charset=utf-8"
  if (request === "jellyfin") {
    return [...head, STATUS[404], type, "", "unknown target: jellyfin"]
  }
  if (request === "all") {
    const status = answers.every(isUp) ? STATUS[200] : STATUS[503]
    const lines = SERVICES.map((s, i) => `${isUp(answers[i]) ? "OK" : "KO"} ${s}`)
    return [...head, status, type, "", ...lines]
  }
  const up = isUp(answers[SERVICES.indexOf(request)])
  return [...head, up ? STATUS[200] : STATUS[503], type, "", up ? "ok" : "unreachable"]
}

function readAll(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(
    ({ services, answers, requests }) => {
      const out: Record<string, string[]> = {}
      const combos: string[][] = [[]]
      for (const _ of services) {
        combos.splice(
          0,
          combos.length,
          ...combos.flatMap((c) => answers.map((a) => [...c, a])),
        )
      }
      for (const combo of combos) {
        services.forEach((s, i) => {
          ;(document.getElementById(`zond-a-${s}`) as HTMLSelectElement).value = combo[i]
        })
        for (const q of requests) {
          ;(document.getElementById(`zond-q-${q}`) as HTMLInputElement).checked = true
          const shown = [...document.querySelectorAll<HTMLElement>("[data-resp]")]
            .filter((el) => el.offsetParent !== null)
          const code = shown.map((el) => el.querySelector("code")!.innerText).join("|")
          out[`${combo.join(",")}|${q}`] = code.replace(/\n$/, "").split("\n")
        }
      }
      return out
    },
    { services: SERVICES, answers: ANSWERS, requests: REQUESTS },
  )
}

async function wrongAnswers(page: Page): Promise<string[]> {
  const seen = await readAll(page)
  const wrong: string[] = []
  for (const [key, lines] of Object.entries(seen)) {
    const [combo, request] = key.split("|")
    const want = expected(combo.split(","), request)
    if (JSON.stringify(lines) !== JSON.stringify(want)) {
      wrong.push(`${key}: ${JSON.stringify(lines)} != ${JSON.stringify(want)}`)
    }
  }
  expect(Object.keys(seen)).toHaveLength(6 ** 3 * 5)
  return wrong
}

for (const width of [390, 1440]) {
  test(`/tools/zond at ${width} px has no sideways scroll, no CSP violations and no axe violations`, async ({ context, page }) => {
    const violations = await watchCspViolations(context)
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/zond", { waitUntil: "networkidle" })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
    expect(violations).toEqual([])
  })
}

test("hero demo clip requests no video before press, plays on Enter with captions and seeks", async ({ context, page }) => {
  const violations = await watchCspViolations(context)
  const videoRequests: string[] = []
  page.on("request", (request) => {
    if (/demo\.(webm|mp4)/.test(request.url())) videoRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/zond", { waitUntil: "networkidle" })
  await expect(page.locator(`[data-tool-hero] [data-hydrated="true"]`)).toHaveCount(1)
  expect(videoRequests).toEqual([])

  const play = page.locator(`[data-tool-hero] [data-analytics-press="demo-play"]`)
  await play.focus()
  await page.keyboard.press("Enter")
  const clip = page.locator(`[data-tool-hero] video`)
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0))
    .toBe(true)
  await clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode = "showing")
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0))
    .toBeGreaterThan(0)
  const sought = await clip.evaluate(async (v: HTMLVideoElement) => {
    v.pause()
    const target = v.duration / 2
    const done = new Promise((resolve) => v.addEventListener("seeked", resolve, { once: true }))
    v.currentTime = target
    await done
    return Math.abs(v.currentTime - target)
  })
  expect(sought).toBeLessThan(0.5)
  expect(violations).toEqual([])
})

test("Ask zond prints the contract's answer for all 1,080 combinations with JS on and off", async ({ browser }) => {
  for (const javaScriptEnabled of [true, false]) {
    const context = await browser.newContext({ javaScriptEnabled })
    const violations = await watchCspViolations(context)
    const page = await context.newPage()
    await page.goto("/tools/zond")
    expect(await wrongAnswers(page)).toEqual([])
    expect(violations).toEqual([])
    await context.close()
  }
})

test("Ask zond keyboard controls, single status live region, 390 px gap and curl word wrap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tools/zond", { waitUntil: "networkidle" })

  // Gap between #zond-a-grafana and #zond-answer-label at 390 px.
  const select = await page.locator("#zond-a-grafana").boundingBox()
  const answerLabel = await page.locator("#zond-answer-label").boundingBox()
  const gap = answerLabel!.y - (select!.y + select!.height)
  expect(gap).toBeGreaterThanOrEqual(0)
  expect(gap).toBeLessThanOrEqual(80)

  // Single <output> status live region updated in place.
  const regions = page.locator("[data-zond-sim] output")
  await expect(regions).toHaveCount(1)
  const region = await regions.elementHandle()
  await expect(page.getByRole("status", { name: "zond answers" })).toHaveCount(1)
  const before = await regions.ariaSnapshot()
  expect(before).toContain("503 Service Unavailable")

  // Keyboard changes select and radios.
  const answer = () =>
    page.locator("[data-resp]").filter({ visible: true }).locator(":scope > code")
      .innerText().then((t) => t.trim().split("\n"))
  expect(await answer()).toEqual(expected(["ok", "redirect", "error"], "all"))
  expect(
    await page.locator("[data-resp]").filter({ visible: true }).locator("[data-if]")
      .filter({ visible: true }).last().innerText(),
  ).toBe("One service down makes /health answer 503.")

  await page.focus("#zond-a-grafana")
  await page.keyboard.press("ArrowDown")
  expect(await page.inputValue("#zond-a-grafana")).toBe("timeout")

  await page.focus("#zond-q-all")
  await page.keyboard.press("ArrowRight")
  expect(await region!.isVisible()).toBe(true)
  expect(
    await page.evaluate((el) => el === document.querySelector("[data-zond-sim] output"), region),
  ).toBe(true)
  const after = await regions.ariaSnapshot()
  expect(after).toContain("unknown target: jellyfin")
  expect(after).not.toContain("503 Service Unavailable")
  expect(await answer()).toEqual(expected(["ok", "redirect", "timeout"], "jellyfin"))

  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("ArrowLeft")
  expect(await answer()).toEqual(expected(["ok", "redirect", "timeout"], "grafana"))
  expect(
    await page.locator("[data-resp]").filter({ visible: true }).locator("[data-if]")
      .filter({ visible: true }).last().innerText(),
  ).toBe("Any error, a timeout or a refused connection, counts as down.")

  // At 390 px each request's curl line wraps between words, never inside one.
  const broken: string[] = []
  let lines = 0
  for (const q of REQUESTS) {
    await page.locator(`#zond-q-${q}`).check({ force: true })
    const words = await page.locator(`[data-resp=${q}] code > span`).first().evaluate((span) => {
      const out: { word: string; tops: number[] }[] = []
      const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? ""
        for (const m of text.matchAll(/\S+/g)) {
          const tops = new Set<number>()
          for (let i = m.index; i < m.index + m[0].length; i++) {
            range.setStart(n, i)
            range.setEnd(n, i + 1)
            tops.add(Math.round(range.getBoundingClientRect().top))
          }
          out.push({ word: m[0], tops: [...tops] })
        }
      }
      return out
    })
    for (const w of words) {
      if (w.tops.length > 1) broken.push(`${q}: ${w.word}`)
    }
    lines = Math.max(lines, new Set(words.flatMap((w) => w.tops)).size)
  }
  expect(broken).toEqual([])
  expect(lines).toBe(2)
})

test("problem diagram swaps narrow/wide sources with >=12 px labels, and quick start has 4 copy buttons and 3 focusable code regions", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/tools/zond", { waitUntil: "networkidle" })
    const img = page.locator("section[aria-labelledby=problem] img")
    await img.scrollIntoViewIfNeeded()
    await img.evaluate((el: HTMLImageElement) =>
      el.complete ? null : new Promise((ok) => (el.onload = ok))
    )
    const { src, shown, bg } = await img.evaluate((el: HTMLImageElement) => {
      let cur: HTMLElement | null = el.parentElement
      let bg = ""
      while (cur) {
        const c = getComputedStyle(cur).backgroundColor
        if (c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent") {
          bg = c
          break
        }
        cur = cur.parentElement
      }
      return {
        src: new URL(el.currentSrc).pathname,
        shown: el.getBoundingClientRect().width,
        bg,
      }
    })
    // The dark-mode SVGs must sit on a dark surface even in light mode.
    const oklch = bg.match(/^oklch\(([\d.]+)/)
    const rgb = bg.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/)
    if (oklch) {
      expect(Number(oklch[1]), `diagram bg ${bg}`).toBeLessThan(0.25)
    } else if (rgb) {
      expect((Number(rgb[1]) + Number(rgb[2]) + Number(rgb[3])) / 3, `diagram bg ${bg}`)
        .toBeLessThan(50)
    } else {
      throw new Error(`unexpected diagram backgroundColor: ${bg}`)
    }
    if (width === 1440) {
      expect(src).toBe("/img/tools/zond/diagram.svg")
      continue
    }
    expect(src).toBe("/img/tools/zond/diagram-narrow.svg")
    const svg = await (await fetch(new URL(src, page.url()).href)).text()
    const drawn = Number(svg.match(/viewBox="0 0 (\d+) /)![1])
    const smallest = Math.min(
      ...[...svg.matchAll(/font-size="(\d+)"/g)].map((m) => Number(m[1])),
    )
    expect(smallest * shown / drawn).toBeGreaterThanOrEqual(12)
  }

  const regions = page.locator(`section[aria-labelledby="quick-start"] pre[role="region"]`)
  await expect(regions).toHaveCount(3)
  for (let i = 0; i < 3; i++) {
    await expect(regions.nth(i)).toHaveAttribute("tabindex", "0")
  }
  await expect(
    page.locator(
      `section[aria-labelledby="quick-start"] button[data-umami-event="tool-install-copy"]`,
    ),
  ).toHaveCount(4)
})
