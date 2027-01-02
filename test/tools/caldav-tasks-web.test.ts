// #465: /tools/caldav-tasks-web wears the tool frame and adds its own middle:
// "Same file, two apps" (the made-up Tasks.org task file with its fields lit
// one at a time) and "What was tested", with the page's own events.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { count, pageBody, visibleText } from "../html.ts"
import { tool } from "../../lib/tools.ts"
import { readFixture } from "../tool-fixtures.ts"
import {
  fieldOf,
  TASK_FIELDS,
  TASK_FILE,
} from "../../components/tools/caldav-tasks-web/data.ts"

/** The file lines each field must light, as compatibility.md names them. */
const LIT = {
  title: ["SUMMARY:Buy seeds"],
  priority: ["PRIORITY:1"],
  parent: ["RELATED-TO:100200300"],
  order: ["X-APPLE-SORT-ORDER:792512300"],
  reminder: [
    "BEGIN:VALARM",
    "TRIGGER;RELATED=END:PT0S",
    "ACTION:DISPLAY",
    "DESCRIPTION:Default Tasks.org description",
    "END:VALARM",
  ],
}

Deno.test("each field lights exactly its own lines of the task file, and no other line is lit", () => {
  for (const f of TASK_FIELDS) {
    assertEquals(
      TASK_FILE.filter((line) => fieldOf(line) === f.id),
      LIT[f.id],
      f.id,
    )
  }
  const lit = TASK_FILE.filter((line) => fieldOf(line))
  assertEquals(lit.length, Object.values(LIT).flat().length)
})

Deno.test("the caldav-tasks-web page renders the frame, five field chips with Title checked, the task file and the tested tables", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    const html = await site.html("/tools/caldav-tasks-web")
    assertToolFrame(tool("caldav-tasks-web"), html)
    const page = pageBody(html)
    const text = visibleText(page)

    // Five radios, Title checked, each sending tool-try with its field.
    assertEquals(count(page, /name="ctw-field"/g), 5)
    assert(
      /id="ctw-field-title"[^>]*\schecked/.test(page),
      "Title not checked",
    )
    for (const f of TASK_FIELDS) {
      assert(
        page.includes(`data-umami-event-part="field:${f.id}"`),
        `${f.id}: no tool-try`,
      )
      assertEquals(
        count(page, new RegExp(`data-line="${f.id}"`, "g")),
        LIT[f.id].length,
        `${f.id}: lines marked`,
      )
      assertEquals(count(page, new RegExp(`data-note="${f.id}"`, "g")), 1)
    }

    // The whole file is on the page, in order, in a focusable, named box.
    const pre = page.match(
      /<pre[^>]*aria-label="Buy seeds.ics"[^>]*>([\s\S]*?)<\/pre>/,
    )
    assert(pre, "no task file")
    assert(pre[0].includes('tabindex="0"'), "the file box is not focusable")
    assertEquals(
      [...pre[1].matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]),
      [...TASK_FILE],
    )

    // What was tested: Radicale tested, Stalwart in daily use, the rest not.
    assertEquals(count(page, /data-tested="Tested"/g), 2)
    assertEquals(count(page, /data-tested="In daily use, not in CI"/g), 1)
    assertEquals(count(page, /data-tested="Untested"/g), 3)

    // The page follows the README: no warning of the old version is left.
    for (const gone of ["lose data", "being rewritten", "Do not install"]) {
      assert(!text.toLowerCase().includes(gone.toLowerCase()), gone)
    }
    assert(
      text.includes(
        "with captions and music: demo tasks on a local Radicale",
      ),
      "clip caption",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("caldav-tasks-web shows daily use and the conditions for released features (#1249)", async () => {
  const site = await startSite()
  try {
    const html = await site.html("/tools/caldav-tasks-web")
    const page = pageBody(html)
    const standing = page.match(
      /<section aria-labelledby="standing">([\s\S]*?)<\/section>/,
    )
    assert(standing, "no Where it stands")
    const works = [...standing[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)]
      .map((item) => visibleText(item[1]))
    const missing = [
      /online.*recolour.*lists/i,
      /due date.*completion.*each app/i,
      /install.*app.*Web Push.*HTTPS/i,
      /Web Push.*off.*server.*device/i,
    ].filter((feature) => !works.some((item) => feature.test(item)))
    assertEquals({
      hero: page.includes('data-tool-status="in-use"'),
      facts: visibleText(page).includes("Status In use"),
      relayOnly: html.includes("The server only relays"),
      missing,
    }, { hero: true, facts: true, relayOnly: false, missing: [] })
  } finally {
    await site.stop()
  }
})

Deno.test("the caldav-tasks-web hero offers the pinned docker pull under an Install label (#507)", async () => {
  const site = await startSite()
  try {
    const page = pageBody(await site.html("/tools/caldav-tasks-web"))
    const start = page.indexOf("data-tool-hero")
    const hero = page.slice(start, page.indexOf("</header>", start))
    const install = tool("caldav-tasks-web").registry!.install
    assert(
      visibleText(
        `<x ${hero.replaceAll(/<wbr\s*\/?>|<\/?span[^>]*>/g, "")}`,
      ).includes(
        `Install ${install}`,
      ),
      "the hero has no labelled install line",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("the caldav-tasks-web page shows the known issue from caldav-tasks-web#119 in Where it stands, linked to that issue", async () => {
  const site = await startSite()
  try {
    const page = pageBody(await site.html("/tools/caldav-tasks-web"))
    const standing = page.match(
      /<section aria-labelledby="standing">([\s\S]*?)<\/section>/,
    )
    assert(standing, "no Where it stands")
    const line = standing[1].match(/<p data-known-issue[^>]*>([\s\S]*?)<\/p>/)
    assert(line, "no known-issue line in Where it stands")
    const text = visibleText(line[1])
    assert(text.startsWith("Known issue"), text)
    assert(
      text.includes(
        "two offline edits made from the same stale copy, or a task deleted on another device while you edit it",
      ),
      text,
    )
    assert(
      /<a href="https:\/\/github\.com\/spy4x\/caldav-tasks-web\/issues\/119"[^>]*data-umami-event="outbound"[^>]*>Issue #119<\/a>/
        .test(line[1]),
      "no outbound link to #119",
    )
  } finally {
    await site.stop()
  }
})

Deno.test("the caldav-tasks-web page's Every field and compatibility guide links go to the guide and send an outbound event", async () => {
  const site = await startSite()
  try {
    const page = pageBody(await site.html("/tools/caldav-tasks-web"))
    const guide =
      "https://github.com/spy4x/caldav-tasks-web/blob/main/docs/compatibility.md"
    for (
      const [text, href] of [
        ["Every field", `${guide}#which-tasksorg-fields-round-trip`],
        ["The compatibility guide", guide],
      ]
    ) {
      const tag = page.match(new RegExp(`<a\\b([^>]*)>\\s*${text}\\s*</a>`))
        ?.[1]
      assert(tag, `no "${text}" link`)
      for (
        const attr of [
          `href="${href}"`,
          'data-umami-event="outbound"',
          'data-umami-event-to="github"',
          'data-umami-event-item="caldav-tasks-web"',
          'data-umami-event-place="body"',
        ]
      ) {
        assert(tag.includes(attr), `"${text}" lacks ${attr}: ${tag}`)
      }
    }
  } finally {
    await site.stop()
  }
})

Deno.test("the field switch's rules are in one style element on the caldav-tasks-web page and never in the shared stylesheet", async () => {
  const site = await startSite()
  try {
    const home = await site.html("/")
    const cssHref = home.match(/href="(\/assets\/client-entry-[^"?]+\.css)/)
      ?.[1]
    assert(cssHref, "no shared stylesheet linked from /")
    const css = await site.html(cssHref)
    assert(css.length > 10_000, "the shared stylesheet looks empty")
    assert(!css.includes("ctw-field"), "a ctw-field rule is in the shared CSS")
    assert(!home.includes("ctw-field"), "a ctw-field rule is on /")

    const page = await site.html("/tools/caldav-tasks-web")
    const styles = [...page.matchAll(/<style([^>]*)>([^<]*)<\/style>/g)]
      .filter((m) => m[2].includes("#ctw-field-"))
    assertEquals(styles.length, 1, "one style element for the switch")
    // Fresh sets the nonce itself (a nonce="" in the page is overwritten);
    // test/csp.browser.test.ts finds no violation on this page, and the
    // browser test sees the rules light the lines.
    assert(/\snonce="[^"]+"/.test(styles[0][1]), "the style has no nonce")
    for (const f of TASK_FIELDS) {
      assert(styles[0][2].includes(`#ctw-field-${f.id}:checked`), f.id)
    }
  } finally {
    await site.stop()
  }
})

/** The non-empty backtick literals of `code`; throws when there is none, so a moved shape fails loudly. */
function literals(code: string | undefined, what: string): string[] {
  const found = [...(code ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1])
  if (found.length === 0) throw new Error(`no string literals found in ${what}`)
  return found
}

Deno.test("the page's task file is the Buy seeds task of caldav-tasks-web's Tasks.org fixture", async () => {
  const source = await readFixture(
    `caldav-tasks-web`,
    `libs/tasks/fixtures/tasksorg.ts`,
  )
  const vtodo = source.match(/function vtodo\([^]*?\n {2}\]/)?.[0]
  const [head, tail] = vtodo?.split(`...lines,`) ?? []
  const stamps = source.match(/const STAMPS = \[([^\]]*)\]/)?.[1]
  const rest = source.match(
    /"100200301": task\(`100200301`, `Buy seeds`, \[([^\]]*)\]\)/,
  )?.[1]
  assertEquals(
    [
      ...literals(head, `vtodo's lines before the task's own`),
      ...literals(stamps, `STAMPS`),
      `UID:100200301`,
      `SUMMARY:Buy seeds`,
      ...literals(rest, `the 100200301 entry of ERRANDS`),
      ...literals(tail, `vtodo's lines after the task's own`),
    ],
    TASK_FILE,
  )
})
