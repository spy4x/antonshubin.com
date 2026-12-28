// #636: /tools/issuemill (called Ringmaster until December 2026) is a custom
// page on the shared tool frame with no public repository. Its hero line says
// how a team gets it, the facts card says it is built on Seed, the band says
// when you can run it yourself and links the Fractional CTO offer and
// issuemill.com, and it promises no hosted cloud. Needs a built site; see
// docs/testing.md.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { jsonLd, pageBody, visibleText } from "../html.ts"
import { findTool } from "../../lib/tools.ts"

const tool = findTool("issuemill")!

/** The markup from the first `start` to the first `end` after it. */
function slice(page: string, start: string, end: string): string {
  const from = page.indexOf(start)
  assert(from !== -1, `no ${start}`)
  return page.slice(from, page.indexOf(end, from))
}

Deno.test("the Issuemill page wears the tool frame with its clip, no GitHub link and three hand-picked More tools", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    const html = await site.html("/tools/issuemill")
    assertToolFrame(tool, html)
    assert(
      html.includes(
        "<title>Issuemill: AI coding agents on GitHub issues — Anton Shubin</title>",
      ),
      "title",
    )
    const page = pageBody(html)
    assert(page.includes('src="/video/tools/issuemill/poster.webp'), "poster")
    assert(!page.includes("github.com/spy4x/issuemill"), "repo link")
    assert(!visibleText(page).includes("View on GitHub"), "View on GitHub")
    const hero = slice(page, "data-tool-hero", "</header>")
    assert(
      visibleText(hero).includes(
        "I run it every day on my own projects. For a team, I set it up on your machine and your subscription.",
      ),
      "hero line",
    )
    assert(hero.includes('href="https://issuemill.com"'), "issuemill.com")
    const more = slice(page, "data-tool-more", "All tools")
    const picks = [...more.matchAll(/href="\/tools\/([^"]+)"/g)].map((m) =>
      m[1]
    )
    assertEquals(picks, ["dotfiles", "seed", "pursekin"])
  } finally {
    await site.stop()
  }
})

Deno.test("the Issuemill page and its llms.txt line never say Ringmaster, promise a cloud or name a price", async () => {
  const site = await startSite()
  try {
    const html = await site.html("/tools/issuemill")
    const llms = await site.html("/llms.txt")
    assert(!/ringmaster/i.test(html), "the page says Ringmaster")
    assert(!/ringmaster/i.test(llms), "llms.txt says Ringmaster")
    const line = llms.split("\n").find((l) => l.includes("/tools/issuemill"))
    assert(line, "llms.txt has no Issuemill line")
    for (const text of [visibleText(pageBody(html)), line]) {
      assert(!/cloud|hosted/i.test(text), `a cloud: ${text}`)
      assert(!/[€$£]\s?\d/.test(text), `a price: ${text}`)
    }
    assert(!JSON.stringify(jsonLd(html)).includes('"offers"'), "an offer")
  } finally {
    await site.stop()
  }
})

Deno.test("the Issuemill band says it cannot be installed yet and links the Fractional CTO offer and issuemill.com", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    const page = pageBody(await site.html("/tools/issuemill"))
    const band = slice(page, "data-closing-band", "data-tool-more")
    const text = visibleText(band)
    assert(text.includes("Not yet. The source will open under AGPL-3.0"), text)
    assert(!text.includes("The code is on GitHub"), "default yourself line")
    assert(
      text.includes(
        "I set up the same workflow on your team's repositories, with your rules and your budget.",
      ),
      "build line",
    )
    assert(
      /href="\/catalog\/cto-advisory-retainer"[^>]*>See the Fractional CTO offer</
        .test(band),
      "Fractional CTO offer link",
    )
    assert(band.includes('href="https://issuemill.com"'), "issuemill.com link")
  } finally {
    await site.stop()
  }
})

Deno.test("the Issuemill page says it is built on Seed today, not that it is planned", async () => {
  const site = await startSite()
  try {
    const page = pageBody(await site.html("/tools/issuemill"))
    assert(!page.includes('data-relation="planned"'), "a planned relation")
    assert(
      /<a href="\/tools\/seed"[^>]*>Built on Seed, my SaaS starter\.<\/a>/
        .test(page),
      "no relation to Seed",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("the Issuemill and Pursekin facts cards say each is built on Seed, linked to its page", async () => {
  const site = await startSite()
  try {
    for (const slug of ["issuemill", "pursekin"]) {
      const page = pageBody(await site.html(`/tools/${slug}`))
      const facts = slice(page, "data-fact-card", "data-tool-fit-row")
      assert(
        /Built on[\s\S]*?<a href="\/tools\/seed"[^>]*>Seed<\/a>, the SaaS starter/
          .test(facts),
        `${slug}: Built on row`,
      )
    }
  } finally {
    await site.stop()
  }
})
