// #459: the custom /tools/ts-libs page. Its words and examples are copied from
// the ts-libs docs at `TS_LIBS_TAG`; the first test reads those docs
// from their copies in `test/fixtures/ts-libs/` (no network) and fails when a
// quote no longer matches, or when the copies were taken at another tag.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { count, pageBody, visibleText } from "../html.ts"
import { findTool } from "../../lib/tools.ts"
import { readFixture } from "../tool-fixtures.ts"
import {
  TS_LIBS_QUICK_START,
  TS_LIBS_TAG,
  tsLibsPackages,
  tsLibsReasons,
} from "../../lib/ts-libs.ts"

const tool = findTool("ts-libs")!

/** A file of spy4x/ts-libs, copied by `deno task pull:ts-libs-readmes`; throws when missing, never skips. */
const readme = (path: string) =>
  Deno.readTextFile(new URL(`../fixtures/ts-libs/${path}.txt`, import.meta.url))

/** The lines of every fenced `ts` block in `markdown`. */
function tsBlocks(markdown: string): string[][] {
  return [...markdown.matchAll(/^```ts(?: ignore)?\n([\s\S]*?)^```$/gm)].map((
    [, b],
  ) => b.replace(/\n$/, "").split("\n"))
}

/** True when `lines` appear in `block` in the same order, each whole. */
function isTrimOf(lines: string[], block: string[]): boolean {
  let at = 0
  for (const line of lines) {
    while (at < block.length && block[at] !== line) at++
    if (at === block.length) return false
    at++
  }
  return true
}

/** `text` with every run of whitespace as one space. */
const flat = (text: string) => text.replace(/\s+/g, " ").trim()

Deno.test("every package line, example, reason and quick-start command is still in ts-libs' docs at the pinned tag", async () => {
  assertEquals(
    (await readme("TAG")).trim(),
    TS_LIBS_TAG,
    "the README copies were taken at another tag: run `deno task pull:ts-libs-readmes`",
  )
  const root = await readme("README.md")
  assert(
    root.includes(`**${tool.headline}**`),
    `the headline is not the README's tagline at ${TS_LIBS_TAG}`,
  )
  const rows = root.split("\n").filter((l) => l.startsWith("| [`@spy4x/"))
  assertEquals(
    rows.map((r) => r.match(/@spy4x\/([a-z-]+)/)![1]),
    tsLibsPackages.map((p) => p.name),
    "the packages and their order differ from the README table",
  )
  for (const [i, pkg] of tsLibsPackages.entries()) {
    const cells = rows[i].split("|").map((c) => c.trim())
    assertEquals([cells[2], cells[3]], [pkg.holds, pkg.runsOn], pkg.name)
    const lines = pkg.example.split("\n")
    assert(pkg.example.trim(), pkg.name)
    assert(lines.length <= 15, `${pkg.name}: ${lines.length} lines`)
    const blocks = tsBlocks(await readme(`${pkg.name}/example`))
    assert(
      blocks.some((b) => isTrimOf(lines, b)),
      `${pkg.name}: the example is not a trim of one ts block in ${pkg.name} docs`,
    )
  }
  const why = flat(root.slice(root.indexOf("## Why ts-libs")))
  for (const r of tsLibsReasons) {
    assert(why.includes(`**${r.title}.** ${r.text}`), r.title)
  }
  // The two deliberate changes, undone, give the README's own lines back.
  const quick = root.slice(root.indexOf("## Quick start"))
  for (const line of TS_LIBS_QUICK_START.split("\n")) {
    const original = line
      .replace(" --allow-sys", "")
      .replace("the README's example", "the example above")
    assert(quick.includes(`${original}\n`), `quick start: ${line}`)
  }
})

Deno.test("the entry names the same packages the page lists, and its summary says how many", () => {
  assertEquals(
    tool.packages,
    tsLibsPackages.map((p) => `@spy4x/${p.name}`),
  )
  assertEquals(tool.registry?.version, TS_LIBS_TAG.slice(1))
  assertEquals(tsLibsPackages.length, 13)
  assert(tool.summary.startsWith("Thirteen "), tool.summary)
})

Deno.test("the ts-libs page wears the frame and lets the visitor open each package's example, install line and JSR link, validation first", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    const html = await site.html("/tools/ts-libs")
    assertToolFrame(tool, html)
    const page = pageBody(html)
    const items = [...page.matchAll(/<details\b[^>]*>[\s\S]*?<\/details>/g)]
      .map(([d]) => d)
    assertEquals(items.length, tsLibsPackages.length, "one item per package")
    for (const [i, pkg] of tsLibsPackages.entries()) {
      const item = items[i]
      assert(item.includes('name="ts-libs-package"'), `${pkg.name}: group`)
      assertEquals(/<details\b[^>]*\bopen\b/.test(item), i === 0, pkg.name)
      const text = visibleText(item)
      assert(text.includes(`@spy4x/${pkg.name}`), pkg.name)
      assert(text.includes(`deno add jsr:@spy4x/${pkg.name}`), pkg.name)
      assert(
        text.includes(flat(visibleText(pkg.example.replaceAll("<", "&lt;")))),
        `${pkg.name}: example`,
      )
      assert(
        item.includes(`href="https://jsr.io/@spy4x/${pkg.name}"`),
        `${pkg.name}: JSR link`,
      )
      assert(
        item.includes(
          `data-umami-event="tool-try" data-umami-event-item="ts-libs" data-umami-event-part="${pkg.name}"`,
        ),
        `${pkg.name}: tool-try on the summary`,
      )
    }
    // The quick start shows once under the hero and once in the band.
    assertEquals(count(page, /data-run-example/g), 2)
    assert(
      visibleText(page).includes("13 packages on JSR"),
      "a stale package count",
    )
  } finally {
    await site.stop()
  }
})

// Index 0 is "one": a file with no ts-libs import has no word and throws.
const NUMBER_WORDS = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
]

/** How many ts-libs packages (not `preact-*`) the import map of `deno.json` text names, as a word. */
function importedWord(json: string): string {
  const names = new Set(
    [...json.matchAll(/jsr:@spy4x\/([a-z-]+)@\d/g)].map((m) => m[1])
      .filter((n) => !n.startsWith("preact-")),
  )
  const word = NUMBER_WORDS[names.size - 1]
  if (!word) throw new Error(`no word for ${names.size} imports`)
  return word
}

Deno.test("the ts-libs page and its entry say how many packages Seed, mig and this site import, as their deno.json files count them", async () => {
  const seed = importedWord(await readFixture(`seed`, `deno.jsonc`))
  const mig = importedWord(await readFixture(`mig`, `deno.json`))
  const site = importedWord(
    await Deno.readTextFile(new URL(`../../deno.json`, import.meta.url)),
  )
  assert(
    tool.usedFor!.includes(
      `imports ${seed} of these packages; mig, my meeting scheduler, ${mig}; and this site ${site}.`,
    ),
    tool.usedFor,
  )
  const server = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    const text = visibleText(pageBody(await server.html("/tools/ts-libs")))
    for (
      const sentence of [
        `Seed, my SaaS starter, imports ${seed} of the packages.`,
        `My meeting scheduler mig imports ${mig} of them.`,
        `This site imports ${site} of them.`,
      ]
    ) assert(text.includes(sentence), sentence)
  } finally {
    await server.stop()
  }
})
