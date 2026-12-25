// /work/truth-or-dare (#523) in a browser: axe and no sideways scroll at 360,
// 390 and 1440px, and the architecture map lights exactly the boxes of the
// picked flow, from the keyboard, with JavaScript on and off. At 390×844, every
// lit box and arrow fits above the mobile tab bar and the sentence wrapper hugs
// the active sentence. Needs a built site and Chromium; see docs/testing.md
// "Browser-driven tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { AxeBuilder } from "@axe-core/playwright"
import type { Browser, Page } from "playwright"
import { startSite } from "../harness.ts"
import { launchChromium, settleTransitions } from "../browser.ts"
import { dareEdges, dareFlows, flowNodes } from "../../lib/darechat-map.ts"

// @axe-core/playwright types its page with its own playwright-core.
type AxePage = ConstructorParameters<typeof AxeBuilder>[0]["page"]

const PATH = "/work/truth-or-dare"

/** The ids of the boxes and arrows drawn lit (the Lamp fill), and the flow sentence shown. */
function litState(page: Page) {
  return page.evaluate(() => {
    const lamp = getComputedStyle(document.documentElement)
      .getPropertyValue("--color-lamp").trim()
    const probe = document.createElement("div")
    probe.style.background = lamp
    document.body.append(probe)
    const lampRgb = getComputedStyle(probe).backgroundColor
    probe.remove()
    const filled = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)]
        .filter((el) => getComputedStyle(el).backgroundColor === lampRgb)
    const lit = filled("[data-dare-node]").map((el) => el.dataset.dareNode!)
    const arrows = filled("[data-dare-edge]").map((el) => el.dataset.dareEdge!)
    const shown = [
      ...document.querySelectorAll<HTMLElement>("[data-dare-sentence]"),
    ].filter((el) => getComputedStyle(el).visibility === "visible")
      .map((el) => el.dataset.dareSentence!)
    return { lit, arrows, shown }
  })
}

Deno.test("/work/truth-or-dare has no axe violations and no sideways scroll at 360, 390 and 1440px", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const found: string[] = []
    for (const width of [360, 390, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        serviceWorkers: "block",
      })
      try {
        const page = await context.newPage()
        await page.goto(site.origin + PATH, { waitUntil: "load" })
        const wide = await page.evaluate(() =>
          document.documentElement.scrollWidth - innerWidth
        )
        if (wide > 0) found.push(`${width}px: ${wide}px of sideways scroll`)
        await settleTransitions(page)
        const { violations } = await new AxeBuilder({
          page: page as unknown as AxePage,
        }).withTags(["wcag2a", "wcag2aa"]).analyze()
        for (const v of violations) {
          found.push(`${width}px: ${v.id} ${v.nodes[0]?.html.slice(0, 120)}`)
        }
      } finally {
        await context.close()
      }
    }
    assertEquals(found, [])
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("picking a flow from the keyboard lights exactly its boxes and arrows and shows its sentence, with JavaScript on and off", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({
        javaScriptEnabled,
        viewport: { width: 390, height: 844 },
      })
      try {
        const page = await context.newPage()
        await page.goto(site.origin + PATH, { waitUntil: "load" })
        const ids = (flow: Parameters<typeof flowNodes>[0]) =>
          flowNodes(flow).map((n) => n.id)
        const arrows = (flow: Parameters<typeof flowNodes>[0]) =>
          dareEdges.filter((e) => e.flow === flow).map((e) => e.id)
        const at = `JavaScript ${javaScriptEnabled ? "on" : "off"}`
        assertEquals(
          await litState(page),
          {
            lit: ids("requests"),
            arrows: arrows("requests"),
            shown: ["requests"],
          },
          at,
        )
        await page.locator("#dare-flow-requests").focus()
        for (const { id: flow } of dareFlows.slice(1)) {
          await page.keyboard.press("ArrowRight")
          assertEquals(
            await litState(page),
            { lit: ids(flow), arrows: arrows(flow), shown: [flow] },
            `${at}, ${flow}`,
          )
        }
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** Measures lit map boxes, arrows, tab bar top and sentence heights. */
function mapGeometry(page: Page, flow: string) {
  return page.evaluate((f) => {
    const mapEl = document.querySelector<HTMLElement>("[data-dare-map]")!
    const tabBar = document.querySelector<HTMLElement>(
      `[data-e2e="rail-shell-tabbar"]`,
    )
    const tabBarTop = tabBar ? tabBar.getBoundingClientRect().top : innerHeight
    const box = (el: HTMLElement, id: string) => {
      const r = el.getBoundingClientRect()
      return { id, top: Math.round(r.top), bottom: Math.round(r.bottom) }
    }
    const litNodes = [
      ...mapEl.querySelectorAll<HTMLElement>(
        `[data-dare-node][data-flows~="${f}"]`,
      ),
    ].map((el) => box(el, el.dataset.dareNode!))
    const litEdges = [
      ...mapEl.querySelectorAll<HTMLElement>(
        `[data-dare-edge][data-flows~="${f}"]`,
      ),
    ].map((el) => box(el, el.dataset.dareEdge!))
    const wrapper = mapEl.querySelector<HTMLElement>(`[aria-live="polite"]`)!
    const visible = [
      ...mapEl.querySelectorAll<HTMLElement>("[data-dare-sentence]"),
    ].filter((el) => getComputedStyle(el).visibility === "visible")
    return {
      tabBarTop: Math.round(tabBarTop),
      litNodes,
      litEdges,
      sentenceWrapperHeight: Math.round(wrapper.getBoundingClientRect().height),
      visibleSentenceHeights: visible.map((el) =>
        Math.round(el.getBoundingClientRect().height)
      ),
    }
  }, flow)
}

Deno.test("at 390×844 every lit box and arrow fits above the tab bar and the sentence wrapper hugs the active sentence, with JavaScript on and off", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({
        javaScriptEnabled,
        viewport: { width: 390, height: 844 },
        serviceWorkers: "block",
      })
      try {
        const page = await context.newPage()
        await page.goto(site.origin + PATH, { waitUntil: "load" })
        await page.locator("[data-dare-map]").evaluate((el) =>
          el.scrollIntoView({ block: "start" })
        )
        const at = `JavaScript ${javaScriptEnabled ? "on" : "off"}`
        const problems: string[] = []
        const heights: Record<string, number> = {}
        for (let i = 0; i < dareFlows.length; i++) {
          const flow = dareFlows[i].id
          if (i > 0) {
            await page.locator(`#dare-flow-${dareFlows[0].id}`).focus()
            for (let k = 0; k < i; k++) {
              await page.keyboard.press("ArrowRight")
            }
          }
          const g = await mapGeometry(page, flow)
          heights[flow] = g.sentenceWrapperHeight
          if (
            g.visibleSentenceHeights.length !== 1 ||
            g.sentenceWrapperHeight !== g.visibleSentenceHeights[0]
          ) {
            problems.push(
              `${at} ${flow}: sentence wrapper ${g.sentenceWrapperHeight}px != visible ${
                JSON.stringify(g.visibleSentenceHeights)
              }`,
            )
          }
          for (const n of g.litNodes) {
            if (n.top < 0 || n.bottom > g.tabBarTop) {
              problems.push(
                `${at} ${flow}: node ${n.id} (${n.top}..${n.bottom}) outside 0..${g.tabBarTop}`,
              )
            }
          }
          for (const e of g.litEdges) {
            if (e.top < 0 || e.bottom > g.tabBarTop) {
              problems.push(
                `${at} ${flow}: edge ${e.id} (${e.top}..${e.bottom}) outside 0..${g.tabBarTop}`,
              )
            }
          }
        }
        if (!(heights.chat < heights.requests)) {
          problems.push(
            `${at}: chat sentence wrapper (${heights.chat}px) should be shorter than requests (${heights.requests}px)`,
          )
        }
        assert(problems.length === 0, problems.join("\n"))
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})
