// #457: /tools/mig, the shared frame around mig's own middle, checked in the
// built HTML. test/tools/mig.browser.test.ts checks the press-to-load calendar.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { count, pageBody, visibleText } from "../html.ts"
import { findTool } from "../../lib/tools.ts"
import {
  composeFile,
  EMBED_SNIPPET,
} from "../../components/tools/mig/MigMiddle.tsx"
import { readFixture } from "../tool-fixtures.ts"

const mig = findTool("mig")!
// RFC 2606 host, so no test can reach the real calendar.
const SCHEDULE = "https://meet.example.com"

Deno.test("/tools/mig wears the frame with the README's claim as its h1 and the booking clip as its hero", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const html = await site.html("/tools/mig")
    assertToolFrame(mig, html)
    const page = pageBody(html)
    assertEquals(mig.headline, "One owner, one link, no database.")
    assert(page.includes('src="/video/tools/mig/poster.webp'), "poster")
    assert(page.includes("/video/tools/mig/demo.webm"), "clip sources")
    assert(
      page.includes('href="https://github.com/spy4x/mig/issues"'),
      "the open issues link does not go to mig's issues",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("/tools/mig shows the compose file pinned to the version its facts card names", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const page = pageBody(await site.html("/tools/mig"))
    const at = page.indexOf('id="mig-compose"')
    assert(at !== -1, "no compose file")
    const code = visibleText(
      `<x ${page.slice(at, page.indexOf("</code>", at))}`,
    )
    const version = page.match(/antonshubin\/mig:(v[\d.]+)/)?.[1]
    assert(version, "no pinned image")
    assertEquals(code, visibleText(composeFile(version)))
    const facts = page.slice(page.indexOf('aria-label="Tool facts"'))
    assert(
      visibleText(facts).includes(`${version} on Docker Hub`),
      "facts version",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("/tools/mig offers its calendar only as a press-to-load link to /book#book, with no iframe before the press", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const page = pageBody(await site.html("/tools/mig"))
    assert(visibleText(page).includes("Try it here"), "no Try it here")
    assert(
      /<a href="\/book#book" data-mig-try="button"[^>]*>Load my calendar here<\/a>/
        .test(page),
      "the button is not a link to /book#book",
    )
    assertEquals(count(page, /<iframe\b/g), 0, "an iframe before the press")
    assert(!preconnectsToScheduler(page), "a preconnect to the scheduler")
  } finally {
    await site.stop()
  }
})

/** True when the page asks the browser to connect to the scheduler early. */
function preconnectsToScheduler(page: string): boolean {
  return /rel="(preconnect|dns-prefetch)"[^>]*meet\.example\.com/.test(page)
}

Deno.test("/tools/mig's one action to the live calendar is the hero's Open my live booking page, with no new-tab link beside Try it here (#507)", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const page = pageBody(await site.html("/tools/mig"))
    const start = page.indexOf("data-tool-hero")
    const hero = page.slice(start, page.indexOf("</header>", start))
    // Attribute values may hold ">" (Tailwind variants), so skip quoted ones whole.
    const action = hero.match(
      /<a\b(?:[^>"]|"[^"]*")*>Open my live booking page/,
    )?.[0] ?? ""
    assert(
      action.includes('href="/book"'),
      "the hero's action is not Open my live booking page to /book",
    )
    assertEquals(
      count(page, /<a [^>]*href="https:\/\/meet\.example\.com/g),
      0,
      "a second link opens the scheduler",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("/tools/mig leaves out Try it here when no booking URL is set", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: "" } })
  try {
    const page = pageBody(await site.html("/tools/mig"))
    assert(!visibleText(page).includes("Try it here"), "Try it here")
    assertEquals(count(page, /data-mig-try/g), 0)
  } finally {
    await site.stop()
  }
})

Deno.test("/tools/mig lists the README's six reasons, the email card with its lazy screenshot, and the embed snippet", async () => {
  const site = await startSite({ env: { SCHEDULE_URL: SCHEDULE } })
  try {
    const page = pageBody(await site.html("/tools/mig"))
    const why = page.slice(
      page.indexOf("data-mig-why"),
      page.indexOf('id="embed"'),
    )
    const titles = [...why.matchAll(/<h3 id="why-\d"[^>]*>([^<]*)<\/h3>/g)]
      .map((m) => m[1])
    assertEquals(titles, [
      "Nothing to operate",
      "Config is code",
      "Both clocks, everywhere",
      "Invite and cancel built in",
      "No stranger's text in the guest's inbox",
      "Embeds anywhere",
    ])
    const shot = why.match(/<img\b[^>]*email-confirmation[^>]*>/)?.[0] ?? ""
    assert(shot.includes('loading="lazy"'), `email shot: ${shot}`)
    assert(page.includes('id="mig-embed"'), "no embed snippet")
    assert(
      visibleText(why).includes(
        "You can also have mig add bookings to your CalDAV calendar",
      ),
    )
    const text = visibleText(page)
    assert(text.includes("Skip it if You need teams, payments"))
    assert(text.includes("other calendar events to block slots"))
    assert(!/custom questions|calendar sync|signed cancel link/i.test(text))
  } finally {
    await site.stop()
  }
})

const README = await readFixture(`mig`, `README.md`)

/** The text of the first fenced `lang` block after the `## heading` line; throws when none. */
function fenced(lang: string, heading: string): string {
  const section = README.split(`\n## `).find((s) => s.startsWith(heading))
  const block = section?.match(
    new RegExp(`^\`\`\`${lang}\\n([\\s\\S]*?)^\`\`\`$`, "m"),
  )
  if (!block) throw new Error(`no \`${lang}\` block under "${heading}"`)
  return block[1].replace(/\n$/, "")
}

/** `text` on one line, without the README's backticks and bold marks. */
const plain = (text: string) =>
  text.replace(/[`*]/g, "").replace(/\s+/g, " ").trim()

Deno.test("mig's embed snippet is the one in the README's Embed it block", () => {
  assert(
    fenced("html", "Embed it").includes(EMBED_SNIPPET),
    "EMBED_SNIPPET is not in the README's html block",
  )
})

Deno.test("mig's compose file is the README's quick start at the pinned version", () => {
  assertEquals(
    composeFile(mig.registry!.version),
    fenced("yaml", "Quick start"),
  )
})

Deno.test("mig follows Why mig except Web standards and clarifies optional writes and cancel links", () => {
  const section = README.split(`\n## `).find((s) => s.startsWith("Why mig"))!
  const bullets = section.split(/^- /m).slice(1).map((b) =>
    plain(b).replace(
      "a signed cancel link. Optional push notifications through NTFY, and every booking written straight into your CalDAV calendar.",
      "a cancel link. Optional push notifications through NTFY. You can also have mig add bookings to your CalDAV calendar and remove them when cancelled.",
    )
  )
  const quoted = mig.features!.map((f) => plain(`${f.title}. ${f.text}`))
  assertEquals(bullets.filter((b) => !quoted.includes(b)).length, 1)
  assertEquals(quoted.filter((q) => !bullets.includes(q)), [])
  assert(
    bullets.find((b) => !quoted.includes(b))!.startsWith("Web standards."),
    "the bullet the page leaves out is not Web standards",
  )
})

Deno.test("mig keeps the README's fit guidance and specifies which calendar conflicts it misses", () => {
  const paragraph = README.split(/\n\n/).find((p) =>
    p.startsWith("**Use it if**")
  )
  const [, use, skip] = plain(paragraph ?? "").match(
    /^Use it if (.+?\.) Skip it if (.+)$/,
  ) ?? []
  assert(use && skip, "no Use it if / Skip it if paragraph in the README")
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
  assertEquals(mig.useIf, [cap(use)])
  assertEquals(mig.dontUseIf, [
    cap(skip).replace("calendar sync", "other calendar events to block slots"),
  ])
})
