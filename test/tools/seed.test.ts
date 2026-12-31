// Seed's own page (#455, routes/tools/seed.tsx): the shared frame through
// `assertToolFrame`, then the page's middle in the built HTML. Reads the
// built site through test/harness.ts; see docs/testing.md "Rendered-page tests".
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { type Site, startSite } from "../harness.ts"
import { count, pageBody, visibleText } from "../html.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { tool } from "../../lib/tools.ts"
import { readFixture } from "../tool-fixtures.ts"
import {
  DEV_COMMANDS,
  SETUP_COMMANDS,
} from "../../components/tools/seed/SeedStart.tsx"
import {
  ADMIN_VIDEO,
  DEMO_APP,
  DEMO_NOTE,
  TRY_LINKS,
} from "../../components/tools/seed/demo.ts"

const seed = tool("seed")

/** The lines of the `sh` block under `### Deno` in the README's quick start. */
const readmeCommands = (
  /^## Quick start\b[\s\S]*?^### Deno\s*```sh\n([\s\S]*?)```/m.exec(
    await readFixture(`seed`, `README.md`),
  )?.[1] ?? ``
).split(`\n`).filter(Boolean)

/** Registers a test that gets the built Seed page's body and always stops the site. */
function seedTest(name: string, fn: (page: string, html: string) => void) {
  Deno.test(name, async () => {
    const site: Site = await startSite({
      // Book renders only with a booking URL; RFC 2606 host.
      env: { SCHEDULE_URL: "https://meet.example.com/book" },
    })
    try {
      const html = await site.html("/tools/seed")
      fn(pageBody(html), html)
    } finally {
      await site.stop()
    }
  })
}

/** Every `<a ...>` opening tag in `html` that carries `marker`. */
function linksWith(html: string, marker: string): string[] {
  return [...html.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag).filter((tag) =>
    tag.includes(marker)
  )
}

seedTest("the Seed page wears the shared tool frame", (_page, html) => {
  assertToolFrame(seed, html)
})

seedTest(
  "the Seed hero shows the clip's poster with a play link, not a still",
  (page) => {
    const media = page.slice(page.indexOf("data-tool-media"))
    const eager = media.match(/<img[^>]*fetchpriority="high"[^>]*>/)?.[0]
    assert(eager, "no eager image in the hero media")
    assert(eager.includes('src="/video/tools/seed/poster.webp'), eager)
    assert(
      media.includes(`Play video: ${seed.clip!.title}`),
      "no play link named after the clip",
    )
    assert(
      visibleText(page).includes(
        "57 s, with captions and music: clone Seed, write the env file",
      ),
      "no clip caption",
    )
  },
)

seedTest(
  "the Seed demo opens the app and the website stays separate",
  (page) => {
    const live = linksWith(page, 'data-umami-event-to="live"')
    assert(live.length > 0, "no live demo link")
    for (const tag of live) {
      assert(tag.includes('href="https://app.seedsaas.com"'), tag)
    }
    const websites = linksWith(page, 'data-umami-event-to="website"')
    assert(websites.length > 0, "no website link")
    for (const tag of websites) {
      assert(tag.includes('href="https://seedsaas.com"'), tag)
    }
  },
)

seedTest("Seed links seven posts by title alone", (page) => {
  const stories = page.split("data-story").slice(1)
  assertEquals(stories.length, 7)
  for (const [i, story] of stories.entries()) {
    const card = story.slice(0, story.indexOf("</li>"))
    assert(card.includes(`href="/blog/${seed.posts![i]}"`), seed.posts![i])
    assert(!card.includes("<p"), "unexpected post description")
  }
})

for (
  const [name, claims] of [
    ["production use and prerelease", [
      "Pursekin",
      "in production",
      "release candidate",
    ]],
    ["server runtimes and tooling", [
      "Deno, Node.js or Bun",
      "Deno 2 for tasks and tests",
    ]],
    ["sign-in options", [
      "passkeys",
      "email codes",
      "Google",
      "GitHub",
      "guest account",
      "authenticator app",
    ]],
    ["MCP access", ["MCP", "OAuth", "personal API token"]],
    ["languages and notifications", [
      "nine languages",
      "in-app",
      "web push",
      "Telegram",
    ]],
    ["one-time purchases", ["credits", "configure a lifetime plan"]],
    ["demo access", ["as a guest", "public admin", "midnight Pacific time"]],
  ] as const
) {
  seedTest(`Seed explains ${name}`, (page) => {
    const text = visibleText(page).toLowerCase()
    for (const claim of claims) {
      assert(text.includes(claim.toLowerCase()), `missing ${claim}`)
    }
  })
}

seedTest(
  "See it running links the app and the website, each in a new tab with its outbound event, shows the admin panel as a video, then the demo note",
  (page) => {
    const cards = linksWith(page, "data-seed-surface=")
    assertEquals(
      cards.map((tag) => tag.match(/href="([^"]*)"/)?.[1]),
      [DEMO_APP, "https://seedsaas.com"],
    )
    for (const [i, to] of ["demo-app", "website"].entries()) {
      assert(cards[i].includes('target="_blank"'), cards[i])
      assert(cards[i].includes('data-umami-event="outbound"'), cards[i])
      assert(cards[i].includes(`data-umami-event-to="${to}"`), cards[i])
      assert(cards[i].includes('data-umami-event-place="body"'), cards[i])
    }
    const section = page.slice(
      page.indexOf("data-seed-running"),
      page.indexOf('id="features"'),
    )
    // Each card is one link and the video one play link: nothing else takes focus.
    assertEquals(count(section, /<(a|button)\b/g), 3, "focus stops")
    assert(visibleText(section).includes(DEMO_NOTE), "no demo note")
    const video = section.slice(section.indexOf("data-seed-admin-video"))
    assert(
      video.includes(`Play video: ${ADMIN_VIDEO.title}`),
      "no play link for the admin panel video",
    )
    assert(
      video.includes('href="/video/tools/seed/admin-panel.webm"'),
      "the play link does not open the admin panel video",
    )
    assert(
      visibleText(video).includes(
        ADMIN_VIDEO.caption.replaceAll("\u00a0", " "),
      ),
      "no caption under the admin panel video",
    )
  },
)

seedTest(
  "the admin panel video's poster is one picture at every size, Seed's Dashboard",
  (page) => {
    const video = page.slice(page.indexOf("data-seed-admin-video"))
    const poster = video.slice(0, video.indexOf("</figure>"))
    assert(
      poster.includes("/video/tools/seed/admin-panel-poster-1920.webp"),
      "the admin panel video does not show Seed's Dashboard poster",
    )
    // The 1280w file is Seed's Users still, not a smaller Dashboard.
    assert(
      !poster.includes("admin-panel-poster-1280.webp"),
      "the poster offers the Users still as one of its sizes",
    )
  },
)

seedTest("no image on the Seed page has sizes without srcset", (page) => {
  // Browsers ignore `sizes` on an image with no `srcset` to pick from (#856).
  const orphans = [...page.matchAll(/<img\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => /\ssizes=/.test(tag) && !/\ssrcset=/.test(tag))
  assertEquals(orphans, [])
})

seedTest(
  "the Seed page sends no visitor to the admin panel",
  (page) => {
    assert(!page.includes("admin.seedsaas.com"), "a link to the admin panel")
    assert(!page.includes("demo-admin"), "a demo-admin event")
  },
)

seedTest(
  "each What you get card but billing and the admin area has a try link into the demo",
  (page) => {
    const cards = page.split('data-e2e="feature-card"').slice(1)
    assertEquals(cards.length, seed.features!.length)
    assertEquals(
      seed.features!.filter((f) => !TRY_LINKS[f.title]).map((f) => f.title),
      ["Billing per member", "An admin area"],
      "cards without a try link",
    )
    for (const [i, card] of cards.entries()) {
      const f = seed.features![i]
      const link = TRY_LINKS[f.title]
      const tries = linksWith(card, "data-seed-try=")
      if (!link) {
        assertEquals(tries, [], `${f.title}: a try link`)
        continue
      }
      assertEquals(tries.length, 1, `${f.title}: try links`)
      assert(tries[0].includes(`href="${link.href}"`), tries[0])
      assert(tries[0].includes('href="https://app.seedsaas.com"'), tries[0])
      assert(tries[0].includes('target="_blank"'), tries[0])
      assert(tries[0].includes('rel="noopener"'), tries[0])
      assert(tries[0].includes(`data-umami-event-to="${link.to}"`), tries[0])
      assert(tries[0].includes('data-umami-event-place="card"'), tries[0])
      assert(visibleText(card).includes(link.label), `${f.title}: label`)
    }
    assertEquals(
      Object.keys(TRY_LINKS).filter((t) =>
        !seed.features!.some((f) => f.title === t)
      ),
      [],
      "a try link for a card that does not exist",
    )
  },
)

seedTest(
  "the next commands sit in a closed disclosure, split after init into two blocks with a copy button each, the README's commands in order",
  (page) => {
    const at = page.indexOf("data-seed-next")
    assert(at !== -1, "no next-commands disclosure")
    const details = page.slice(
      page.lastIndexOf("<details", at),
      page.indexOf("</details>", at),
    )
    assert(!/<details[^>]*\sopen/.test(details), "open by default")
    assert(visibleText(details).startsWith("The next commands"), "summary")
    const blocks = [...details.matchAll(/<code id="([^"]+)">([^<]*)<\/code>/g)]
      .map((m) => [m[1], m[2]])
    assertEquals(blocks, [
      ["seed-setup-commands", SETUP_COMMANDS.join("\n")],
      ["seed-dev-command", DEV_COMMANDS.join("\n")],
    ])
    assert(readmeCommands.length, `no sh block under "### Deno" in the README`)
    assertEquals(
      [seed.quickStart!.command, ...SETUP_COMMANDS, ...DEV_COMMANDS],
      readmeCommands,
      "the README's commands",
    )
    // init asks for the project name, so a pasted dev behind it would answer it.
    assertEquals(SETUP_COMMANDS.at(-1), "deno task init")
    assertEquals(DEV_COMMANDS, ["deno task dev"])
    assertEquals(
      count(details, /data-umami-event="tool-install-copy"/g),
      2,
      "copy buttons",
    )
    const text = visibleText(details)
    assert(
      text.indexOf("asks for the project name") <
          text.indexOf("deno task dev") &&
        text.indexOf("deno task dev") < text.indexOf("http://app.localhost"),
      `the lines between the blocks are out of order: ${text}`,
    )
    assert(
      details.includes('href="https://github.com/spy4x/seed#quick-start"'),
      "no link to the full quick start",
    )
  },
)

seedTest(
  "the Seed page never calls Seed a template outside its commands",
  (page) => {
    const prose = visibleText(
      page.replace(/<(code|pre)\b[\s\S]*?<\/\1>/g, " "),
    )
    assert(!/template/i.test(prose), "the page says template")
  },
)

seedTest(
  "the Website link opens a new tab and says so, like the page's other outbound Seed links",
  (page) => {
    const [website] = linksWith(page, "data-seed-website")
    assert(website, "no Website link")
    const others = linksWith(page, "data-seed-try=").concat(
      linksWith(page, "data-seed-surface="),
    )
    assert(others.length > 0, "no other outbound Seed link")
    const attrs = (tag: string) => [
      tag.match(/target="[^"]*"/)?.[0],
      tag.match(/rel="[^"]*"/)?.[0],
    ]
    assertEquals(attrs(website), ['target="_blank"', 'rel="noopener"'])
    for (const tag of others) assertEquals(attrs(tag), attrs(website), tag)
    const body = page.slice(page.indexOf(website))
    assert(
      visibleText(body.slice(0, body.indexOf("</a>"))).endsWith(
        "(opens in a new tab)",
      ),
      "the Website link does not say it opens a new tab",
    )
  },
)
