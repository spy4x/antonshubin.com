// The browser half of the shared tool-page checks (#454); the built-HTML half
// is `test/tool-frame.ts`. Only browser tests import this file: it loads
// Playwright, which a unit test must never do (`test/process-state.test.ts`).
import axeCore from "axe-core"
import type { Page } from "playwright"
import { COPY_BUTTONS_READY, waitUntilReady, watchProblems } from "./browser.ts"

/**
 * The hero image drawn wider than the pixels the browser chose for it, as
 * "`src` natural width < drawn width" (at devicePixelRatio 1). For a `srcset`
 * image the natural width is the chosen file's width scaled by `sizes`, so a
 * `sizes` narrower than the box shows up here as a stretched picture (#676).
 */
export async function heroOverdraw(page: Page, at: string): Promise<string[]> {
  const img = page.locator("[data-tool-media] img").first()
  if (await img.count() === 0) return []
  const { natural, drawn, src } = await img.evaluate((el) => {
    const i = el as HTMLImageElement
    return {
      natural: i.naturalWidth,
      drawn: i.getBoundingClientRect().width,
      src: i.currentSrc,
    }
  })
  return natural + 1 < drawn
    ? [`${at}: the hero image ${src} is ${natural}px, drawn ${drawn}px wide`]
    : []
}

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]

/**
 * Rule ids and offending markup of every axe-core violation on `page`: of the
 * WCAG 2 A/AA rules, or only of `rules` when given (for a rule outside those
 * tags, such as `label-content-name-mismatch`).
 */
export async function axeViolations(
  page: Page,
  rules?: string[],
): Promise<string[]> {
  // Injected through page.evaluate, not a <script> tag, so the site's CSP
  // does not block it (see test/contrast.browser.test.ts).
  await page.evaluate(axeCore.source)
  const runOnly = rules
    ? { type: "rule", values: rules }
    : { type: "tag", values: ["wcag2a", "wcag2aa"] }
  const results = await page.evaluate(async (runOnly) => {
    // deno-lint-ignore no-explicit-any
    const axe = (globalThis as any).axe
    return await axe.run(document, { runOnly })
  }, runOnly) as { violations: { id: string; nodes: { html: string }[] }[] }
  return results.violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)
  )
}

/**
 * Opens `${origin}${path}` at 390 and 1440px in `page` and returns every
 * problem found: an axe-core WCAG 2 A/AA violation, a page wider than its
 * viewport, a count of `<h1>` other than one, or a stretched hero image
 * ({@link heroOverdraw}). An empty list is a pass.
 */
export async function toolPageProblems(
  page: Page,
  origin: string,
  path: string,
): Promise<string[]> {
  const problems: string[] = []
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport)
    const loadProblems = watchProblems(page, origin)
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle" })
    // axe's contrast rule skips the copy buttons while they are disabled.
    await waitUntilReady(page, COPY_BUTTONS_READY, loadProblems)
    const at = `${path} at ${viewport.width}px`
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
    )
    if (overflow > 0) problems.push(`${at}: scrolls sideways by ${overflow}px`)
    const h1 = await page.locator("h1").count()
    if (h1 !== 1) problems.push(`${at}: ${h1} <h1>`)
    problems.push(...await heroOverdraw(page, at))
    for (const v of await axeViolations(page)) problems.push(`${at}: ${v}`)
  }
  return problems
}
