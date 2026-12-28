// #454: every tool page, custom or not, wears the shared tool frame, and a
// clip's files exist once its entry says they do.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "./harness.ts"
import { assertToolFrame } from "./tool-frame.ts"
import { clipSources, tools } from "../lib/tools.ts"
import { MORE_TOOLS } from "../components/tool-frame/ToolMore.tsx"
import { pageBody, visibleText } from "./html.ts"

/** The visible text from the tag holding `start` to the first `end` after it. */
function textFrom(page: string, start: string, end: string): string {
  const from = page.indexOf(start)
  return visibleText(`<x ${page.slice(from, page.indexOf(end, from))}`)
}

Deno.test("every product page renders the frame's top line, hero, facts card, band with its one Book and More tools", async () => {
  const site = await startSite({
    // Book renders only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    for (const t of tools) {
      if (t.kind === "workflow") continue
      const html = await site.html(`/tools/${t.slug}`)
      assertToolFrame(t, html)
      assert(html.includes("data-primary-book"), `${t.slug}: no Book`)
    }
  } finally {
    await site.stop()
  }
})

Deno.test("a clip marked as committed has its WebM, MP4 and poster under static/", async () => {
  for (const t of tools.filter((t) => t.clip?.video)) {
    for (
      const src of [
        ...clipSources(t.slug).map((s) => s.src),
        t.clip!.poster.src,
      ]
    ) {
      const info = await Deno.stat(`static${src}`).catch(() => null)
      assert(info?.isFile, `${t.slug}: static${src} is missing`)
    }
  }
})

Deno.test("every product has three hand-picked More tools: registered, distinct and not itself", () => {
  const slugs = new Set(tools.map((t) => t.slug))
  assertEquals(
    Object.keys(MORE_TOOLS).sort(),
    tools.filter((t) => t.kind !== "workflow").map((t) => t.slug).sort(),
  )
  for (const [slug, picks] of Object.entries(MORE_TOOLS)) {
    assertEquals(new Set(picks).size, 3, `${slug}: repeats a pick`)
    for (const pick of picks) {
      assert(slugs.has(pick) && pick !== slug, `${slug}: picks ${pick}`)
    }
  }
})

Deno.test("no tool page repeats its lede under What it is", async () => {
  const site = await startSite()
  try {
    for (const t of tools) {
      const page = pageBody(await site.html(`/tools/${t.slug}`))
      if (!page.includes('id="what"')) continue
      const lede = textFrom(page, "data-tool-lede", "</p>")
      const what = textFrom(page, 'id="what"', "</section>")
      for (const sentence of lede.split(/(?<=[.!?])\s+/)) {
        assert(!what.includes(sentence), `${t.slug}: "${sentence}" twice`)
      }
    }
  } finally {
    await site.stop()
  }
})

// #539: the owner does not want media in a drawn browser window with a fake
// address bar. The library's `WindowFrame variant="browser"` draws that bar as
// a `bg-surface` pill, so any page carrying it draws one.
const ADDRESS_BAR_TOKENS = [
  "rounded-md",
  "bg-surface",
  "px-3",
  "py-1",
  "text-center",
]

/** Whether one `class` attribute carries every address-bar token, in any order. */
function drawsAddressBar(html: string): boolean {
  return [...html.matchAll(/\sclass="([^"]*)"/g)].some(([, value]) => {
    const classes = value.split(/\s+/)
    return ADDRESS_BAR_TOKENS.every((token) => classes.includes(token))
  })
}

Deno.test("the address-bar detector matches the library's class string in any order and misses one with a token gone", () => {
  // `frame-chrome.tsx` in @spy4x/preact-ui 14.7.0.
  const library =
    "min-w-0 flex-1 truncate rounded-md bg-surface px-3 py-1 text-center text-xs text-muted"
  const reordered =
    "text-center py-1 px-3 text-xs bg-surface min-w-0 rounded-md flex-1"
  assert(drawsAddressBar(`<div class="${library}">x</div>`))
  assert(drawsAddressBar(`<div class="${reordered}">x</div>`))
  for (const token of ADDRESS_BAR_TOKENS) {
    const without = library.split(" ").filter((c) => c !== token).join(" ")
    assert(!drawsAddressBar(`<div class="${without}">x</div>`), token)
  }
  // The tokens split over two elements are no address bar.
  assert(
    !drawsAddressBar(
      `<i class="rounded-md bg-surface px-3"></i><b class="py-1 text-center"></b>`,
    ),
  )
})

Deno.test("no page draws a browser window's address bar around media", async () => {
  const site = await startSite()
  try {
    const sitemap = await site.html("/sitemap.xml")
    const paths = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)]
      .map((m) => new URL(m[1]).pathname)
    assert(paths.includes("/tools"), "the sitemap lost /tools")
    const framed = []
    for (const path of paths) {
      const html = await site.html(path)
      if (drawsAddressBar(html)) framed.push(path)
    }
    assertEquals(framed, [])
  } finally {
    await site.stop()
  }
})
