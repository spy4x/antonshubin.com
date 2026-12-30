import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { render } from "npm:preact-render-to-string@^6.6.3"
import { TaskCostChart } from "./TaskCostChart.tsx"

Deno.test("the pull chart shows the excluded task as a muted row with its reason", () => {
  const html = render(<TaskCostChart round="pull" />)
  const rows = html.match(/data-dot-row="row"/g) ?? []
  assertEquals(rows.length, 10)
  assertEquals(html.match(/ data-muted(?=[\s=>])/g)?.length, 1)
  assertStringIncludes(
    html,
    "Not compared: different judgment; the run without the map stopped",
  )
  assertStringIncludes(html, "A dot beyond ±30% sits at the edge of the scale.")
})

Deno.test("each chart prints its summary sentence, its total row and the ±13% noise band", () => {
  const pull = render(<TaskCostChart round="pull" />)
  assertStringIncludes(
    pull,
    "3.9% cheaper in total on 9 comparable tasks, inside the −13% to +13% noise, so it proves nothing. 7 map calls in 10 tasks.",
  )
  assertStringIncludes(pull, "All 9 comparable tasks")
  assertStringIncludes(pull, "$22.29 → $21.42")
  assertStringIncludes(pull, "Run-to-run noise, ±13%")
  const push = render(<TaskCostChart round="push" />)
  assertStringIncludes(push, "10.5% cheaper in total on 10 comparable tasks")
  assertEquals(push.match(/ data-muted(?=[\s=>])/g), null)
  assert(!push.includes("sits at the edge"), "no push task is off the scale")
})

// Percentages on the −30% to +30% scale, including the total in the last row.
Deno.test("each static chart positions every dot and noise band in SVG", () => {
  const centers = {
    pull: [
      100,
      47.67,
      40.17,
      34.17,
      27.83,
      47.83,
      93.33,
      19.67,
      31.67,
      64.67,
      43.5,
    ],
    push: [37.33, 58.17, 4.5, 38.33, 67.83, 7, 60.5, 42, 19.33, 24.33, 32.5],
  }
  for (const round of ["pull", "push"] as const) {
    const html = render(<TaskCostChart round={round} />)
    const rows = html.split("data-dot-row=").slice(1)
    assertEquals(rows.length, centers[round].length)
    for (const [i, row] of rows.entries()) {
      const dot = row.match(/<circle\b[^>]*\bdata-dot(?=[\s=])[^>]*>/)?.[0] ??
        ""
      const band = row.match(/<rect\b[^>]*\bdata-band(?=[\s=])[^>]*>/)?.[0] ??
        ""
      assertStringIncludes(dot, `cx="${centers[round][i]}%"`)
      assertStringIncludes(band, 'x="28.33%"')
      assertStringIncludes(band, 'width="43.34%"')
    }
  }
})

Deno.test("the chart renders as a static figure with its Interactive line hidden", () => {
  const html = render(<TaskCostChart round="push" />)
  assertStringIncludes(html, 'id="cost-push-figure"')
  assertStringIncludes(html, 'data-live="false"')
  // Since 19.0.0 the line keeps its space (`invisible`) so the island's
  // hydration shifts nothing, and `noscript:hidden` drops it without script.
  assert(
    /<p class="[^"]*\binvisible\b[^"]*"[^>]*data-explorable-badge/.test(html),
    "the Interactive line is not hidden",
  )
})
