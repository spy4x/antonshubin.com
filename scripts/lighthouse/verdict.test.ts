import { assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  doubtfulPages,
  failedPages,
  keepsUpWithBase,
  median,
  needsAnotherRun,
  pagesToRetry,
  readPlan,
  readProfile,
  selectUrls,
  verdict,
} from "./verdict.ts"
import config from "./lighthouserc.json" with { type: "json" }

const budgets = [
  { category: `performance`, minScore: 0.95 },
  { category: `seo`, minScore: 1 },
]
const run = (performance: number | null, seo = 1) => ({ performance, seo })

Deno.test("two passing runs settle a pass, so the third run is skipped", () => {
  assertEquals(verdict([0.96, 0.99], 0.95, 3), `pass`)
  assertEquals(needsAnotherRun([run(0.96), run(0.99)], budgets, 3), false)
})

Deno.test("two failing runs settle a fail, so the third run is skipped", () => {
  assertEquals(verdict([0.9, null], 0.95, 3), `fail`)
  assertEquals(needsAnotherRun([run(0.9), run(0.94)], budgets, 3), false)
})

Deno.test("one run cannot settle the median of three", () => {
  assertEquals(needsAnotherRun([run(1)], budgets, 3), true)
})

Deno.test("a pass and a fail after two runs leave the page open for a third", () => {
  assertEquals(verdict([0.97, 0.93], 0.95, 3), `open`)
  assertEquals(needsAnotherRun([run(0.97), run(0.93)], budgets, 3), true)
  // Performance settled, SEO still open: one open category is enough.
  assertEquals(
    needsAnotherRun([run(0.97, 1), run(0.98, 0.9)], budgets, 3),
    true,
  )
})

Deno.test("after all runs every verdict is settled and no run follows", () => {
  const done = [run(0.97, 0.9), run(0.93, 1), run(0.94, 1)]
  assertEquals(verdict([0.97, 0.93, 0.94], 0.95, 3), `fail`)
  assertEquals(needsAnotherRun(done, budgets, 3), false)
})

Deno.test("a score exactly at the budget passes", () => {
  assertEquals(verdict([0.95, 0.95], 0.95, 3), `pass`)
})

Deno.test("median takes the middle run, or the mean of two", () => {
  assertEquals(median([0.99, 0.9, 0.95]), 0.95)
  assertEquals(median([0.96, 0.98]), 0.97)
  assertEquals(median([null]), 0)
})

Deno.test("the plan refuses an even number of runs", () => {
  const even = structuredClone(config)
  even.ci.collect.numberOfRuns = 2
  assertThrows(() => readPlan(even), Error, `numberOfRuns is 2; it must be odd`)
})

Deno.test("the plan refuses an assertion it would not check", () => {
  const other = structuredClone(config) as {
    ci: { assert: { assertions: object } }
  }
  other.ci.assert.assertions = {
    "first-contentful-paint": [`error`, { maxNumericValue: 2000 }],
  }
  assertThrows(
    () => readPlan(other),
    Error,
    `first-contentful-paint is not a median`,
  )
})

Deno.test("the plan reads the repository's lighthouserc.json", () => {
  const plan = readPlan(config)
  assertEquals(plan.runs, 3)
  assertEquals(plan.urls, config.ci.collect.url)
  assertEquals(plan.chromeFlags, [
    `--headless=new`,
    `--no-sandbox`,
    `--disable-dev-shm-usage`,
  ])
  assertEquals(plan.blockedUrlPatterns, [`*/umami/*`])
  assertEquals(plan.disableFullPageScreenshot, true)
  assertEquals(plan.budgets, [
    { category: `performance`, minScore: 0.95 },
    { category: `accessibility`, minScore: 1 },
    { category: `best-practices`, minScore: 1 },
    { category: `seo`, minScore: 1 },
  ])
})

const BASE = `http://127.0.0.1:40001`
const page = (path: string, ...runs: ReturnType<typeof run>[]) => ({
  url: `${BASE}${path}`,
  runs,
})

Deno.test("with no paths every page of the config is measured on the run's port", () => {
  const urls = selectUrls(config.ci.collect.url, BASE, [])
  assertEquals(urls.length, config.ci.collect.url.length)
  assertEquals(urls[0], `${BASE}/`)
  assertEquals(urls.every((u) => u.startsWith(`${BASE}/`)), true)
})

Deno.test("paths given measure only those pages, in the order given", () => {
  assertEquals(
    selectUrls(config.ci.collect.url, BASE, [`/tools/mig`, `/about`]),
    [
      `${BASE}/tools/mig`,
      `${BASE}/about`,
    ],
  )
})

Deno.test("a path the config does not list is refused with the known paths", () => {
  assertThrows(
    () => selectUrls(config.ci.collect.url, BASE, [`/about`, `/nope`]),
    Error,
    `/nope is not a page of lighthouserc.json; its pages: / /about`,
  )
})

Deno.test("only pages below a budget in the first pass are retried", () => {
  const first = [
    page(`/`, run(0.99), run(0.98)),
    page(`/about`, run(0.94), run(0.93)),
    page(`/blog`, run(0.99, 0.9), run(0.99, 0.9)),
  ]
  assertEquals(pagesToRetry(first, budgets, 3), [
    `${BASE}/about`,
    `${BASE}/blog`,
  ])
})

Deno.test("a page that passes its retry does not fail the step", () => {
  const first = [page(`/about`, run(0.94), run(0.93))]
  const retried = [page(`/about`, run(0.96), run(0.97))]
  assertEquals(failedPages(first, retried, budgets, 3), [])
})

Deno.test("a page that fails its retry too fails the step", () => {
  const first = [
    page(`/`, run(0.99), run(0.99)),
    page(`/about`, run(0.94), run(0.93)),
  ]
  const retried = [page(`/about`, run(0.96), run(0.92), run(0.94))]
  assertEquals(failedPages(first, retried, budgets, 3), [`${BASE}/about`])
})

Deno.test("a failing page with no retry fails the step", () => {
  const first = [page(`/about`, run(0.94), run(0.93))]
  assertEquals(failedPages(first, [], budgets, 3), [`${BASE}/about`])
})

Deno.test(`readProfile defaults to mobile and accepts mobile and desktop`, () => {
  assertEquals(readProfile(undefined), `mobile`)
  assertEquals(readProfile(`mobile`), `mobile`)
  assertEquals(readProfile(`desktop`), `desktop`)
})

Deno.test(`readProfile refuses any other profile`, () => {
  assertThrows(() => readProfile(`tablet`), Error, `must be mobile or desktop`)
})

// Which pages that failed both passes may have failed from host load alone.

/** One failed pass: every run's performance score, and the CPU index it was taken on. */
const pass = (...runs: [number | null, number?][]) => ({
  url: `${BASE}/about`,
  runs: runs.map(([performance]) => run(performance)),
  benchmarks: runs.map(([, index]) => index),
})
const doubtful = (
  first: ReturnType<typeof pass>,
  retried: ReturnType<typeof pass>,
) => doubtfulPages([first], [retried], budgets, 3)

Deno.test("performance missed only on a busy CPU is doubtful", () => {
  const busy = pass([0.7, 800], [0.6, 130])
  assertEquals(doubtful(busy, busy), [`${BASE}/about`])
})

Deno.test("a page that also misses another budget, in either pass, is not doubtful", () => {
  const busy = pass([0.7, 800], [0.6, 130])
  const seo = { ...busy, runs: [run(0.7, 0.9), run(0.6, 0.9)] }
  assertEquals(doubtful(seo, busy), [])
  assertEquals(doubtful(busy, seo), [])
})

Deno.test("a run with no performance score is not doubtful", () => {
  const busy = pass([0.7, 800], [0.6, 130])
  const broken = pass([null, 800], [0.6, 130])
  assertEquals(doubtful(broken, busy), [])
  assertEquals(doubtful(busy, broken), [])
})

Deno.test("two failing runs on a quiet CPU, across both passes, are a real miss", () => {
  const one = pass([0.7, 2000], [0.6, 130])
  const busy = pass([0.7, 800], [0.6, 130])
  assertEquals(doubtful(one, busy), [`${BASE}/about`])
  assertEquals(doubtful(one, one), [])
})

Deno.test("a benchmark index just under the quiet line counts as busy", () => {
  const under = pass([0.7, 1999], [0.6, 1999])
  assertEquals(doubtful(under, under), [`${BASE}/about`])
})

Deno.test("a passing run on a quiet CPU does not count against the page", () => {
  const mixed = pass([0.99, 2900], [0.6, 130], [0.6, 130])
  assertEquals(doubtful(mixed, mixed), [`${BASE}/about`])
})

Deno.test("a missing or NaN benchmark index counts as quiet", () => {
  for (const index of [undefined, NaN]) {
    const unknown = pass([0.7, index], [0.6, 130])
    assertEquals(doubtful(unknown, unknown), [])
  }
})

Deno.test("a failing page with no retry is not doubtful", () => {
  const busy = pass([0.7, 800], [0.6, 130])
  assertEquals(doubtfulPages([busy], [], budgets, 3), [])
})

const five = (score: number | null) => Array<number | null>(5).fill(score)

Deno.test("in turn, a median 3 points under the base's passes and 4 points under does not", () => {
  assertEquals(keepsUpWithBase(five(0.92), five(0.95)), true)
  assertEquals(keepsUpWithBase(five(0.91), five(0.95)), false)
  assertEquals(keepsUpWithBase(five(0.99), five(0.95)), true)
})

Deno.test("in turn, two low runs of five do not decide the median", () => {
  const here = [0.5, 0.95, 0.5, 0.95, 0.95]
  assertEquals(keepsUpWithBase(here, five(0.95)), true)
})

Deno.test("in turn, one run without a score on either side fails", () => {
  const holed = [0.99, 0.99, null, 0.99, 0.99]
  assertEquals(keepsUpWithBase(holed, five(0.5)), false)
  assertEquals(keepsUpWithBase(five(0.99), holed), false)
})
