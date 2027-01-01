// #464: /tools/oko keeps the tool frame and adds "From config to card" (a
// config entry, its numbered fields and the card's three real states), "What
// it is not" and the README's quick start.
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { assertToolFrame } from "../tool-frame.ts"
import { visibleText } from "../html.ts"
import { tool } from "../../lib/tools.ts"
import { PAGE_CSS } from "../../components/tools/oko/ConfigToCard.tsx"

async function okoPage(): Promise<string> {
  const site = await startSite({
    // Book renders only with a booking URL; RFC 2606 host.
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    return await site.html("/tools/oko")
  } finally {
    await site.stop()
  }
}

/** The visible text of the `<code>` with this id. */
function codeText(page: string, id: string): string {
  const m = page.match(new RegExp(`<code id="${id}">([\\s\\S]*?)</code>`))
  assert(m, `no <code id="${id}">`)
  return visibleText(m[1])
}

Deno.test("the oko page wears the tool frame and plays its committed clip", async () => {
  const html = await okoPage()
  assertToolFrame(tool("oko"), html)
  assert(html.includes("/video/tools/oko/demo.webm"), "no clip")
})

Deno.test("the oko page says what the search and theme do today, and that v1.0.0, the clip and the cards are older", async () => {
  const text = visibleText(await okoPage())
  const launcher =
    /In oko, press Ctrl\+K \(Cmd\+K on a Mac\), type part of a name and press Enter to open/
  const theme = /The dashboard follows your system's light or dark theme/
  // The structured data and the site's own search read the summary.
  assertMatch(tool("oko").summary, launcher)
  assertMatch(tool("oko").summary, theme)
  const facts = {
    launcher,
    theme,
    clipDate: /servers, recorded in October 2026/,
    clip: /Opening a service from the search and the light theme came later/,
    cards:
      /pictures come from the October 2026 demo.*a down card now also says “down”/,
    release:
      /older 1\.0\.0 image, the search only filters the cards and the page is always dark/,
  }
  const missing = Object.entries(facts)
    .filter(([, fact]) => !fact.test(text)).map(([name]) => name)
  assertEquals(missing, [])
})

Deno.test("From config to card offers up, down and no answer, with Up chosen, each picture and note wired to the page's own swap CSS and each choice counted on its radio alone", async () => {
  const page = await okoPage()
  const radios = [...page.matchAll(/<input[^>]*name="oko-card-state"[^>]*>/g)]
    .map(([tag]) => tag)
  assertEquals(radios.length, 3)
  // A label click is passed on to its radio as a second click, so an event
  // on the label would count every choice twice.
  const labels = [
    ...page.matchAll(
      /<label[^>]*>(?:(?!<\/label>)[\s\S])*?name="oko-card-state"/g,
    ),
  ]
    .map(([match]) => match.slice(0, match.indexOf(">") + 1))
  assertEquals(labels.length, 3)
  for (const label of labels) {
    assert(!label.includes("data-umami"), `label sends an event: ${label}`)
  }
  for (const state of ["up", "down", "unknown"]) {
    const radio = radios.find((r) => r.includes(`value="${state}"`))
    assert(radio, `no ${state} radio`)
    assertEquals(radio.includes("checked"), state === "up", `${state} checked`)
    assert(
      radio.includes(`data-umami-event="tool-try"`) &&
        radio.includes(`data-umami-event-part="state:${state}"`) &&
        radio.includes(`data-umami-event-item="oko"`),
      `${state} radio sends no tool-try`,
    )
    const img = page.match(
      new RegExp(`<img[^>]*card-${state}\\.webp[^>]*>`),
    )?.[0]
    assert(img, `no ${state} picture`)
    assert(img.includes(`loading="lazy"`), `${state} picture is not lazy`)
    assert(img.includes(`data-oko-state="${state}"`), `${state} picture`)
    assert(
      new RegExp(`<p[^>]*data-oko-state="${state}"`).test(page),
      `no ${state} note`,
    )
  }
  // What each state shows is checked in a browser
  // (oko.browser.test.ts); here, that the CSS doing it is on the page.
  assert(page.includes(`>${PAGE_CSS}</style>`), "the page lacks its swap CSS")
})

Deno.test("oko's swap and marker CSS reaches /tools/oko only, never the stylesheet every page loads", async () => {
  const site = await startSite()
  try {
    const home = await site.html("/")
    const href = home.match(/href="(\/assets\/client-entry-[^"?]+\.css)/)
      ?.[1]
    assert(href, "no client CSS on /")
    const css = await site.html(href)
    for (const needle of ["oko-state", "data-line", "data-oko", "oko-config"]) {
      assert(!css.includes(needle), `shared CSS carries ${needle}`)
    }
  } finally {
    await site.stop()
  }
})

Deno.test("the config entry shows the focus hint immediately above #oko-config-entry", async () => {
  const page = await okoPage()
  const hint = page.match(
    /<p id="oko-config-hint"[^>]*>([\s\S]*?)<\/p>\s*<div[^>]*>\s*<div[^>]*>\s*<span[^>]*>config\.json \(one service\)/,
  )
  assert(
    hint,
    "no #oko-config-hint immediately above config.json (one service)",
  )
  assertEquals(
    visibleText(hint[1]),
    "Hover or focus a line to see its field on the card.",
  )
  assert(
    page.indexOf(`id="oko-config-hint"`) <
      page.indexOf(`id="oko-config-entry"`),
    "hint must appear before #oko-config-entry",
  )
})

Deno.test("the config entry and the quick start's config.json are valid JSON that oko can read", async () => {
  const page = await okoPage()
  const entry = JSON.parse(codeText(page, "oko-config-entry"))
  assertEquals(entry.name, "Audiobooks")
  assertEquals(entry.icon, "\u{1F4DA}")
  const config = JSON.parse(codeText(page, "oko-config"))
  assertEquals(config.servers[0].services[0].endpoint, "home_photos")
})

Deno.test("every numbered marker on the config lines has its line in the legend", async () => {
  const page = await okoPage()
  const fields = new Set(
    [...page.matchAll(/data-line="(\d)"/g)].map(([, n]) => Number(n)),
  )
  assertEquals([...fields].sort(), [1, 2, 3, 4, 5, 6])
  const legend = page.slice(
    page.indexOf("<ol", page.indexOf("config-to-card")),
  )
  assertEquals(
    [...legend.slice(0, legend.indexOf("</ol>")).matchAll(/<li/g)].length,
    6,
  )
})
