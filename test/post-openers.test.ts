import { assertEquals } from "jsr:@std/assert@^1.0.0"

const OPENER =
  /^(#+\s*)?(\*\*)?(this post is|in this post|what is it about\?|who is it for\?)/i
const BANNED_HEADING = /^#+\s*(\*\*)?(what is it about\?|who is it for\?)/i
const SKIPPED = /^(!\[|>|_.*_$)/

/**
 * Why a post body (front matter already stripped) opens by describing the
 * post, or `undefined`. The first prose block skips blank lines, images,
 * blockquotes and wholly italic lines.
 */
function openerProblem(body: string): string | undefined {
  const lines = body.split("\n").map((line) => line.trim())
  const first = lines.find((line) => line !== "" && !SKIPPED.test(line))
  if (first && OPENER.test(first)) {
    return `first prose block starts with "${first}"`
  }
  const heading = lines.find((line) => BANNED_HEADING.test(line))
  if (heading) return `has the heading "${heading}"`
}

const CASES: { name: string; body: string; fails: boolean }[] = [
  ...[
    "This post is about X.",
    "In this post I show X.",
    "What is it about?",
    "Who is it for?",
  ].flatMap((text) => [
    { name: `"${text}" as text`, body: text, fails: true },
    {
      name: `"${text}" as a heading`,
      body: `## ${text}\n\nText.`,
      fails: true,
    },
    { name: `"${text}" in bold`, body: `**${text}**`, fails: true },
    { name: `"${text}" in lower case`, body: text.toLowerCase(), fails: true },
  ]),
  {
    name: "an image, then a banned paragraph",
    body: "![cover](/a.webp)\n\nThis post is about X.",
    fails: true,
  },
  {
    name: "an italic note, then a banned paragraph",
    body: "_Who I am: [About me](/about)._\n\nThis post is about X.",
    fails: true,
  },
  {
    name: "a blockquote, then a banned paragraph",
    body: "> Update: the tool changed.\n\nIn this post I show X.",
    fails: true,
  },
  {
    name: "an italic note, then a banned heading",
    body: "_Who I am: [About me](/about)._\n\n## What is it about?\n\nText.",
    fails: true,
  },
  {
    name: "a banned heading after a good first paragraph",
    body: "I cut the bill by half.\n\n## Who is it for?\n\nText.",
    fails: true,
  },
  {
    name: "a blockquote, then a good paragraph",
    body: "> Update: the tool changed.\n\nI cut the bill by half.",
    fails: false,
  },
  {
    name: "a finding paragraph",
    body: "I cut the bill by half.\n\nMore.",
    fails: false,
  },
  {
    name: `"This post is" in the middle of a paragraph`,
    body: "I cut the bill by half. This post is the proof.",
    fails: false,
  },
  { name: "an empty body", body: "", fails: false },
]

for (const { name, body, fails } of CASES) {
  Deno.test(`openerProblem ${fails ? "flags" : "accepts"} ${name}`, () => {
    assertEquals(openerProblem(body) !== undefined, fails, openerProblem(body))
  })
}

Deno.test("no blog post opens by describing the post", async () => {
  const problems: string[] = []
  let count = 0
  for await (const entry of Deno.readDir("content/blog")) {
    if (!entry.name.endsWith(".md")) continue
    count++
    const text = await Deno.readTextFile(`content/blog/${entry.name}`)
    const problem = openerProblem(text.replace(/^---\n[\s\S]*?\n---\n/, ""))
    if (problem) problems.push(`${entry.name}: ${problem}`)
  }
  assertEquals(count > 0, true, "no posts found in content/blog")
  assertEquals(problems, [])
})
