import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { matchOptions } from "@spy4x/preact-ui/command-palette"
import { renderToString } from "preact-render-to-string"
import { ToolDetails } from "./components/tool-frame/tool-details.tsx"
import { PALETTE_COMPONENTS } from "./components/tools/preact-components-index.ts"
import { PALETTE_SNIPPET } from "./components/tools/preact-components-middle.tsx"
import { LIBRARY_PACKAGES } from "./components/tools/preact-components-packages.ts"
import {
  commandWordFirst,
  isForgiving,
  matchReason,
  PALETTE_ALIASES,
  PALETTE_EXAMPLES,
  PALETTE_FEATURED,
} from "./components/tools/preact-components-palette.ts"
import type { MpaConfig } from "./config.ts"
import { toolEntry } from "./content/tool-page.ts"
import { createToolsLive } from "./content/tools-live.ts"
import { pageMiddleware } from "./middleware.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as toolSlug } from "./routes/tools/[slug].tsx"
import PreactComponents from "./routes/tools/preact-components.tsx"
import TsLibs from "./routes/tools/ts-libs.tsx"
import type { State } from "./utils.ts"

const SLUG = `preact-components`
const origin = `https://www.example.com`
const config: MpaConfig = {
  apiUrl: `http://api:8000`,
  webAppOrigin: origin,
  apiOrigin: `https://app.example.com`,
  scheduleUrl: `https://meet.example.com`,
}
const info = {
  remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

function site() {
  const app = new App<State>()
    .use(pageMiddleware(config, () => Promise.reject(new Error(`No API`)), () => false))
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .route(`/tools/preact-components`, { component: view(PreactComponents) })
    .route(`/tools/ts-libs`, { component: view(TsLibs) })
    .route(`/tools/:slug`, { handler: toolSlug })
    .handler()
  return (path = `/tools/${SLUG}`, method = `GET`) =>
    app(new Request(origin + path, { method }), info)
}

async function renderPage(path = `/tools/${SLUG}`) {
  const response = await site()(path)
  const html = await response.text()
  const main = html.split(`<main`)[1].split(`</main>`)[0].replaceAll(`?__v=dev`, ``)
  const graph = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .flatMap((match) => JSON.parse(match[1])[`@graph`])
  return { status: response.status, html, main, graph }
}

function part(page: string, marker: string, end: string): string {
  const from = page.indexOf(marker)
  expect(from, `no ${marker}`).toBeGreaterThanOrEqual(0)
  const to = page.indexOf(end, from)
  expect(to, `no ${end} after ${marker}`).toBeGreaterThanOrEqual(0)
  return page.slice(from, to + end.length)
}

const visibleText = (html: string) =>
  html
    .replace(/<[^>]*>/g, ` `)
    .replaceAll(`&amp;`, `&`)
    .replaceAll(`&#39;`, `'`)
    .replaceAll(`&quot;`, `"`)
    .replaceAll(`&lt;`, `<`)
    .replaceAll(`&gt;`, `>`)
    .replaceAll(`&#x27;`, `'`)
    .replaceAll(`\u00a0`, ` `)
    .replace(/\s+/g, ` `)
    .trim()

const rows = PALETTE_COMPONENTS.map((c) => ({
  label: c.name,
  aliases: PALETTE_ALIASES[c.name],
}))

describe(`/tools/preact-components`, () => {
  it(`answers GET and HEAD 200, redirects trailing slash 301 keeping query, and emits no inline <style> or <video>`, async () => {
    const serve = site()
    const head = await serve(`/tools/${SLUG}`, `HEAD`)
    await head.body?.cancel()
    expect(head.status).toBe(200)

    const slash = await serve(`/tools/${SLUG}/?a=1`)
    expect(slash.status).toBe(301)
    expect(slash.headers.get(`location`)).toBe(`/tools/${SLUG}?a=1`)

    const { status, html, main } = await renderPage()
    expect(status).toBe(200)
    expect(html).not.toContain(`<style`)
    expect(main).not.toContain(`<video`)
    const hero = part(main, `data-tool-hero`, `</header>`)
    expect(hero).toContain(`/video/tools/preact-components/poster.webp`)
    expect(hero).toContain(`loading="eager"`)
    expect(hero).toContain(`fetchpriority="high"`)
  })

  it(`renders exact H1, <title>, meta description, and SoftwareSourceCode, VideoObject and BreadcrumbList JSON-LD without SoftwareApplication`, async () => {
    const { html, main, graph } = await renderPage()
    expect(html).toContain(
      `<title>preact-components: Preact and Tailwind UI components — Anton Shubin</title>`,
    )
    expect(html.replaceAll(`&amp;`, `&`)).toContain(
      `name="description" content="Start with @spy4x/preact-ui for buttons, tables and forms. Add charts, routing or browser layout checks from separate packages."`,
    )
    const h1 = main.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1]
    expect(visibleText(h1 ?? ``)).toBe(
      `Server-rendered Preact and Tailwind components, with a live guide that runs every one.`,
    )

    const source = graph.find((node) => node[`@type`] === `SoftwareSourceCode`)
    expect(source).toMatchObject({
      "@id": `https://antonshubin.com/tools/preact-components#tool`,
      codeRepository: `https://github.com/spy4x/preact-components`,
      license: `https://spdx.org/licenses/MIT`,
      version: `19.5.0`,
      image: `${origin}/video/tools/preact-components/poster.webp`,
    })
    expect(source.programmingLanguage).toBeUndefined()
    expect(source.offers).toBeUndefined()
    expect(source.aggregateRating).toBeUndefined()
    expect(graph.find((node) => node[`@type`] === `SoftwareApplication`)).toBeUndefined()

    const video = graph.find((node) => node[`@type`] === `VideoObject`)
    expect(video).toMatchObject({
      "@id": `https://antonshubin.com/tools/preact-components#demo`,
      name: `A tour of the preact-components live guide`,
      thumbnailUrl: `${origin}/video/tools/preact-components/poster.webp`,
      contentUrl: `${origin}/video/tools/preact-components/demo.mp4`,
      uploadDate: `2026-10-22`,
      duration: `PT1M`,
      about: { "@id": `https://antonshubin.com/tools/preact-components#tool` },
    })
    expect(video.offers).toBeUndefined()
    expect(video.aggregateRating).toBeUndefined()
    expect(graph.find((node) => node[`@type`] === `BreadcrumbList`)).toBeDefined()
  })

  it(`every install command names the @spy4x/preact-ui version seed-site/deno.jsonc pins`, async () => {
    const configText = await Deno.readTextFile(new URL(`../../deno.jsonc`, import.meta.url))
    const match = configText.match(/"@spy4x\/preact-ui"\s*:\s*"jsr:(@spy4x\/preact-ui@[\w.-]+)"/)
    expect(match).not.toBeNull()
    const pin = match![1]
    const { main } = await renderPage()
    const named = [...main.matchAll(/@spy4x\/preact-ui@[\w.-]+/g)].map((m) => m[0])
    expect(named.length).toBeGreaterThanOrEqual(2)
    for (const spec of named) expect(spec).toBe(pin)
    expect(main).toContain(`deno add jsr:${pin}`)
  })

  it(`renders the palette section disabled until hydration, with four examples, empty stage, ThemePreview Dark checked, and noscript`, async () => {
    const { main } = await renderPage()
    const tool = toolEntry(SLUG)
    const slice = part(main, `data-palette-slice`, `</section>`)
    expect(visibleText(part(slice, `<h2`, `</h2>`))).toBe(`Search the library from the keyboard`)
    const fieldset = part(
      part(slice, `data-palette-demo`, `</fieldset>`),
      `<fieldset`,
      `</fieldset>`,
    )
    expect(/<fieldset[^>]*\sdisabled[\s=>]/.test(fieldset)).toBe(true)
    expect(visibleText(fieldset)).toContain(`Search ${PALETTE_COMPONENTS.length} components…`)
    for (const { query, caption } of PALETTE_EXAMPLES) {
      expect(visibleText(fieldset)).toContain(`Search for ${query} ${caption}`)
    }
    expect(visibleText(part(slice, `data-palette-stage`, `</div>`))).toContain(
      `Pick a result and it lands here.`,
    )
    const noscript = part(slice, `<noscript`, `</noscript>`)
    expect(visibleText(noscript)).toContain(
      `The search needs JavaScript. The live UI guide lists every component.`,
    )
    expect(noscript).toContain(`href="${tool.live!.href}"`)

    const radios = slice.match(/<input[^>]*name="pc-theme"[^>]*>/g) ?? []
    expect(radios).toHaveLength(2)
    const [dark = ``, light = ``] = radios
    expect(dark).toContain(`value="dark"`)
    expect(/\schecked/.test(dark)).toBe(true)
    expect(/\schecked/.test(light)).toBe(false)
    for (const [radio, theme] of [[dark, `dark`], [light, `light`]]) {
      expect(radio).toContain(`data-umami-event="tool-try"`)
      expect(radio).toContain(`data-umami-event-part="theme-${theme}"`)
      expect(radio).toContain(`data-umami-event-item="${SLUG}"`)
    }
    expect(part(slice, `<div data-preview-frame`, `</fieldset>`)).toContain(`data-palette-demo`)
  })

  it(`Show the code carries tool-try part=code and matches the island palette:start..palette:end region`, async () => {
    const { main } = await renderPage()
    const details = part(main, `data-palette-code`, `</details>`)
    const summary = part(details, `<summary`, `</summary>`)
    expect(summary).toContain(`data-umami-event="tool-try"`)
    expect(summary).toContain(`data-umami-event-part="code"`)
    expect(summary).toContain(`data-umami-event-item="${SLUG}"`)

    const source = await Deno.readTextFile(
      new URL(`./islands/palette-demo.tsx`, import.meta.url),
    )
    const lines = source.split(`\n`)
    const from = lines.findIndex((l) => l.includes(`palette:start`))
    const to = lines.findIndex((l) => l.includes(`palette:end`))
    expect(from).toBeGreaterThanOrEqual(0)
    expect(to).toBeGreaterThan(from)
    const region = lines.slice(from + 1, to)
    const indent = Math.min(
      ...region.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length),
    )
    expect(PALETTE_SNIPPET).toBe(region.map((l) => l.slice(indent)).join(`\n`))
    expect(visibleText(details)).toContain(`trigger="field"`)
  })

  it(`Twelve packages, Where it stands (#210) and Eirene's credit render beside ToolFacts`, async () => {
    const { main } = await renderPage()
    const tool = toolEntry(SLUG)
    const list = part(main, `data-library-packages`, `</section>`)
    expect(LIBRARY_PACKAGES.map((p) => p.name).sort()).toEqual([...tool.packages!].sort())
    const text = visibleText(list)
    expect(text).toContain(`Twelve packages, one version`)
    expect(tool.summary).toContain(`twelve packages`)
    expect(LIBRARY_PACKAGES.map((p) => p.name.replace(`@spy4x/preact-`, ``))).toEqual([
      `ui`,
      `theme`,
      `icons`,
      `charts`,
      `system`,
      `crud`,
      `map`,
      `signals`,
      `cn`,
      `ui-guide`,
      `server`,
      `playwright`,
    ])
    for (const p of LIBRARY_PACKAGES) {
      expect(text).toContain(`${p.name} ${p.holds}`)
    }

    const notYet = part(main, `data-not-yet`, `</p>`)
    expect(notYet).toContain(`href="https://github.com/spy4x/preact-components/issues/210"`)
    expect(notYet).toContain(`href="https://github.com/spy4x/preact-components/issues"`)
    const said = visibleText(`<x ${notYet}`).replace(/\(\s+/g, `(`).replace(/\s+([).])/g, `$1`)
    expect(said).toContain(`No screen reader has been run against the components yet (#210).`)
    const credit = visibleText(`<x ${part(main, `data-credit`, `</p>`)}`)
    expect(credit).toContain(`by Eirene.`)
    expect(credit).toContain(`Eirene on GitHub`)
  })

  it(`disables header SiteSearch hotkeys on /tools/preact-components and keeps them elsewhere`, async () => {
    const header = (html: string) => part(html, `<header`, `</header>`)
    const { html } = await renderPage(`/tools/${SLUG}`)
    expect(header(html)).not.toContain(`<kbd`)

    const other = await renderPage(`/tools/ts-libs`)
    expect(header(other.html)).toContain(`<kbd`)
  })

  it(`ToolDetails renders beside column next to ToolFacts and Use/Skip below`, () => {
    const html = renderToString(
      <ToolDetails
        slug={SLUG}
        tool={toolEntry(SLUG)}
        live={createToolsLive({ enabled: false }).get()}
        licence="MIT"
        // deno-lint-ignore ui-text/no-literal
        beside={<section data-custom-beside>Custom beside</section>}
      />,
    )
    const besideAt = html.indexOf(`data-custom-beside`)
    const factsAt = html.indexOf(`Tool facts`)
    const fitAt = html.indexOf(`id="fit"`)
    const skipAt = html.indexOf(`id="skip"`)
    expect(besideAt).toBeGreaterThanOrEqual(0)
    expect(factsAt).toBeGreaterThan(besideAt)
    expect(fitAt).toBeGreaterThan(factsAt)
    expect(skipAt).toBeGreaterThan(fitAt)
    expect(html).toContain(`class="min-w-0"><section data-custom-beside>`)
    expect(html).toContain(`class="lg:sticky lg:top-24"`)
    expect(html).not.toContain(`lg:top-8`)
  })
})

describe(`palette search vocabulary and ordering`, () => {
  it(`each example search finds its component first and the stage says why`, () => {
    const expected: Record<string, [string, string]> = {
      combobx: [`Combobox`, `Matched “combobx” through a typo.`],
      "picker date": [`DateRangePicker`, `Matched “picker date” through words in any order.`],
      "ещфые": [`Toastr`, `Matched “ещфые” through the wrong keyboard layout.`],
      "тостр": [`Toastr`, `Matched “тостр” through Cyrillic and a typo.`],
    }
    expect(PALETTE_EXAMPLES.map((e) => e.query).sort()).toEqual(Object.keys(expected).sort())
    for (const { query } of PALETTE_EXAMPLES) {
      const [name, reason] = expected[query]
      expect(matchOptions(rows, query)[0]?.label, query).toBe(name)
      expect(matchReason(query, name)).toBe(reason)
    }
  })

  it(`a name typed as it is, or its start, gives no reason and is not forgiving`, () => {
    expect(matchReason(`Toastr`, `Toastr`)).toBe(``)
    expect(matchReason(`toa`, `Toastr`)).toBe(``)
    expect(isForgiving(`exact`)).toBe(false)
    expect(isForgiving(`prefix`)).toBe(false)
    expect(isForgiving(undefined)).toBe(false)
    expect(isForgiving(`typo`)).toBe(true)
    expect(isForgiving(`layout`)).toBe(true)
    expect(isForgiving(`alias`)).toBe(true)
  })

  it(`an alias match names the alias it went through`, () => {
    expect(matchReason(`snackbar`, `Toastr`)).toBe(
      `Matched “snackbar” through another name, “snackbar”.`,
    )
  })

  it(`every alias and featured name is in the index, and no line contains a markdown backtick`, () => {
    const names = new Set(PALETTE_COMPONENTS.map((c) => c.name))
    for (const name of [...Object.keys(PALETTE_ALIASES), ...PALETTE_FEATURED]) {
      expect(names.has(name), `${name} missing`).toBe(true)
    }
    expect(PALETTE_COMPONENTS.length).toBeGreaterThan(100)
    for (const { name, line } of PALETTE_COMPONENTS) {
      expect(line.includes("`"), `${name}: ${line}`).toBe(false)
    }
  })

  it(`commandWordFirst promotes exact/near command aliases ahead of prefixes, never ahead of exact names`, () => {
    const lightbox = { label: `Lightbox` }
    const light = {
      label: `Switch the preview to Light`,
      aliases: [`theme`, `light`],
      act: () => {},
    }
    const toastr = { label: `Toastr` }
    const toast = { label: `Show a toast`, aliases: [`toastr`], act: () => {} }
    const first = (ranked: { label: string }[], query: string) =>
      commandWordFirst(ranked, query)[0].label

    expect(first([lightbox, light], `lightbox`)).toBe(`Lightbox`)
    expect(first([lightbox, light], `light`)).toBe(light.label)
    expect(first([lightbox, light], `ligth`)).toBe(light.label)
    expect(first([lightbox, light], `lighr`)).toBe(light.label)
    expect(first([toastr, toast], `toast`)).toBe(`Toastr`)
    expect(first([toastr, toast], `toastr`)).toBe(`Toastr`)
    expect(first([lightbox, light], `lhgit`)).toBe(`Lightbox`)
    expect(first([lightbox, light], `lights`)).toBe(`Lightbox`)
    expect(first([lightbox, light], `lixxt`)).toBe(`Lightbox`)
    expect(first([lightbox, light], `  `)).toBe(`Lightbox`)
    expect(commandWordFirst([lightbox, light], ``).map((r) => r.label)).toEqual([
      `Lightbox`,
      light.label,
    ])
  })
})
