// Guard: links and inline tags in the posts' Markdown that render broken
// (#784). A `javascript:` link does nothing, a bare relative path resolves
// against the post's own URL, a `target="_blank"` anchor without
// `rel="noopener"` hands the opened page a handle on ours, and a capitalised
// tag in the middle of a line is swallowed by the browser, because
// `lib/markdown.ts` reads component tags only at the start of a line. Code
// blocks and spans are skipped except when checking for private repo URLs.
import { assertEquals } from "jsr:@std/assert@^1.0.0"

/** One problem in a post: its 1-based line and what is wrong. */
export interface UnsafeMarkup {
  line: number
  reason: string
}

const SAFE_TARGET = /^(\/|#|https?:\/\/|mailto:)/

/** Replaces every character but newlines with spaces, keeping offsets. */
function blank(text: string): string {
  return text.replace(/[^\n]/g, " ")
}

/** Blanks fenced code blocks and inline code spans. */
function stripCode(markdown: string): string {
  return markdown
    .replace(
      /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(^ {0,3}\1[^\n]*$|(?![\s\S]))/gm,
      blank,
    )
    .replace(/(`+)(?:(?!\n[ \t]*\n)[\s\S])*?\1/g, blank)
}

/** Lists each unsafe link or misplaced inline tag in a post's Markdown. */
export function findUnsafeMarkup(markdown: string): UnsafeMarkup[] {
  const text = stripCode(markdown)
  const found: { index: number; reason: string }[] = []
  // Readers copy clone commands from code samples too.
  const privateRepo = /\bgithub\.com[/:]spy4x\/dotfiles(?:\.git)?(?!\.*[\w-])/gi
  for (const match of markdown.matchAll(privateRepo)) {
    found.push({
      index: match.index,
      reason: "Private dotfiles link. Explain the rule or use /tools/dotfiles.",
    })
  }
  const targets = [
    ...text.matchAll(/\bhref=["']([^"']*)["']/gi),
    ...text.matchAll(/\]\(\s*<?([^)\s>]*)/g),
  ]
  for (const match of targets) {
    const target = match[1].trim()
    if (/^javascript:/i.test(target)) {
      found.push({ index: match.index, reason: `javascript: URL ${target}` })
    } else if (!SAFE_TARGET.test(target)) {
      found.push({ index: match.index, reason: `bare relative link ${target}` })
    }
  }
  for (const match of text.matchAll(/<a\b[^>]*>/gi)) {
    const tag = match[0]
    if (!/\btarget=["']?_blank/i.test(tag)) continue
    const rel = /\brel=["']([^"']*)["']/i.exec(tag)?.[1] ?? ""
    if (!rel.split(/\s+/).includes("noopener")) {
      found.push({
        index: match.index,
        reason: `target="_blank" without rel="noopener"`,
      })
    }
  }
  for (const match of text.matchAll(/<[A-Z]/g)) {
    const lineStart = text.lastIndexOf("\n", match.index - 1) + 1
    if (!/^ {0,3}$/.test(text.slice(lineStart, match.index))) {
      found.push({ index: match.index, reason: `inline tag not at line start` })
    }
  }
  return found
    .sort((a, b) => a.index - b.index)
    .map(({ index, reason }) => ({
      line: text.slice(0, index).split("\n").length,
      reason,
    }))
}

Deno.test("findUnsafeMarkup flags private dotfiles links and clone commands", () => {
  const md = [
    "[workflow](/tools/dotfiles)",
    "[rules](https://github.com/spy4x/dotfiles/blob/main/AGENTS.md)",
    "```sh",
    "git clone git@github.com:spy4x/dotfiles.git",
    "```",
    "[another repo](https://github.com/spy4x/dotfiles-example)",
    "[another repo](https://github.com/spy4x/dotfiles.example)",
    "See https://github.com/spy4x/dotfiles.",
  ].join("\n")
  assertEquals(findUnsafeMarkup(md).map(({ line }) => line), [2, 4, 8])
})

Deno.test("findUnsafeMarkup flags a javascript: href", () => {
  assertEquals(findUnsafeMarkup(`a\n<a href="javascript:;">x</a>`), [
    { line: 2, reason: `javascript: URL javascript:;` },
  ])
  assertEquals(findUnsafeMarkup(`[x](javascript:void(0))`).length, 1)
})

Deno.test("findUnsafeMarkup ignores javascript: in a code block or code span", () => {
  assertEquals(
    findUnsafeMarkup('```html\n<a href="javascript:;">x</a>\n```\n'),
    [],
  )
  assertEquals(findUnsafeMarkup('Use `<a href="javascript:;">`.'), [])
})

Deno.test("findUnsafeMarkup flags a bare relative href or Markdown target", () => {
  assertEquals(findUnsafeMarkup(`<a href="ship-it-today">x</a>`), [
    { line: 1, reason: `bare relative link ship-it-today` },
  ])
  assertEquals(findUnsafeMarkup(`[x](ship-it-today)`), [
    { line: 1, reason: `bare relative link ship-it-today` },
  ])
})

Deno.test("findUnsafeMarkup accepts absolute, anchor, web and mail targets", () => {
  const md = [
    `[a](/blog/ship-it-today) [b](#newsletter) [c](http://example.com)`,
    `[d](https://example.com "title") [e](mailto:a@example.com)`,
    `![img](/img/a.webp) <a href="/blog/x">f</a>`,
  ].join("\n")
  assertEquals(findUnsafeMarkup(md), [])
})

Deno.test("findUnsafeMarkup flags target=_blank without rel noopener", () => {
  assertEquals(
    findUnsafeMarkup(`<a href="https://example.com" target="_blank">x</a>`),
    [{ line: 1, reason: `target="_blank" without rel="noopener"` }],
  )
  assertEquals(
    findUnsafeMarkup(
      `<a href="https://example.com" target="_blank" rel="noreferrer">x</a>`,
    ).length,
    1,
  )
})

Deno.test("findUnsafeMarkup accepts rel with noopener in any order", () => {
  assertEquals(
    findUnsafeMarkup(
      `<a href="https://example.com"\ntarget="_blank" rel="noreferrer noopener">x</a>`,
    ),
    [],
  )
  assertEquals(findUnsafeMarkup(`<a href="https://example.com">x</a>`), [])
})

Deno.test("findUnsafeMarkup flags a capitalised tag in the middle of a line", () => {
  assertEquals(findUnsafeMarkup(`> Add/New <Entity> button`), [
    { line: 1, reason: `inline tag not at line start` },
  ])
})

Deno.test("findUnsafeMarkup accepts a component tag at line start and escaped text", () => {
  assertEquals(
    findUnsafeMarkup(
      `text\n<FrameworkChecklist />\n   <Quiz />\nAdd &lt;Entity&gt;`,
    ),
    [],
  )
})

Deno.test("every blog post is free of unsafe links and inline tags", async () => {
  const dir = new URL("../content/blog/", import.meta.url)
  const problems: string[] = []
  let posts = 0
  for await (const entry of Deno.readDir(dir)) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue
    posts++
    const markdown = await Deno.readTextFile(new URL(entry.name, dir))
    for (const { line, reason } of findUnsafeMarkup(markdown)) {
      problems.push(`content/blog/${entry.name}:${line} ${reason}`)
    }
  }
  // A moved folder would leave nothing to scan and pass silently.
  assertEquals(posts > 10, true, `found only ${posts} posts`)
  assertEquals(problems.sort(), [])
})
