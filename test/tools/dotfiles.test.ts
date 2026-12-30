import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { count, pageBody, visibleText } from "../html.ts"

const path = "/tools/dotfiles"
const summary =
  "How I check the code AI agents write and limit what they spend."

Deno.test("the workflow describes all four checks in order, the incident, budget and weekly audit", async () => {
  const site = await startSite()
  try {
    const page = pageBody(await site.html(path))
    const list = page.match(/<ol\b[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? ""
    assertEquals(
      [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) =>
        visibleText(m[1]).split(".")[0]
      ),
      [
        "Written issue",
        "Failing test",
        "Independent review",
        "Automated checks",
      ],
    )
    const text = visibleText(page)
    for (
      const phrase of [
        "two missing cases",
        "wait for my permission",
        "new runs stop",
        "Agents already working finish",
        "Every week I read the code",
      ]
    ) assert(text.includes(phrase), phrase)
  } finally {
    await site.stop()
  }
})

Deno.test("the workflow keeps its address, status and backlink and closes with one team offer", async () => {
  const site = await startSite()
  try {
    const html = await site.html(path)
    const page = pageBody(html)
    const target = "/catalog/cto-advisory-retainer#ai-development-workflow"
    assertEquals(count(page, /href="\/catalog\//g), 1)
    assert(page.includes(`href="${target}"`), "team setup link")
    assert(
      page.includes(`data-umami-event-target="${target}"`),
      "offer analytics",
    )
    assert(
      page.includes('href="/tools"') && visibleText(page).includes("In use"),
    )
    assert(
      html.includes(
        'rel="canonical" href="https://antonshubin.com/tools/dotfiles"',
      ),
    )
    assertEquals(
      visibleText(page.match(/<h1\b[^>]*>.*?<\/h1>/)?.[0] ?? ""),
      "My AI agent workflow",
    )
    assert(html.includes(`name="description" content="${summary}"`))
    assert(
      !/data-closing-band|data-tool-more|data-tool-facts|<video|\/video\/tools|git clone|download/i
        .test(page),
    )
  } finally {
    await site.stop()
  }
})

Deno.test("both crawler listings describe the workflow without a repository or install command", async () => {
  const site = await startSite()
  try {
    for (const file of ["/llms.txt", "/llms-full.txt"]) {
      const lines = (await site.html(file)).split("\n").filter((line) =>
        line.includes("](https://antonshubin.com/tools/dotfiles) — ")
      )
      assertEquals(lines, [
        `- [My AI agent workflow](https://antonshubin.com/tools/dotfiles) — ${summary} Status: In use.`,
      ], file)
    }
  } finally {
    await site.stop()
  }
})
