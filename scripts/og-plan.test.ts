import { assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  changedCards,
  hashHtml,
  nextHashes,
  type OgCard,
  ogSubtitle,
  planRun,
  selectCards,
} from "./og-plan.ts"

const cards: OgCard[] = [
  { file: "blog/my-post.png", html: "<h1>My post</h1>" },
  { file: "projects/foodrazor.png", html: "<h1>FoodRazor</h1>" },
  { file: "tools/oko.png", html: "<h1>oko</h1>" },
  { file: "tools.png", html: "<h1>Tools</h1>" },
  { file: "work.png", html: "<h1>Work</h1>" },
]
const files = (list: OgCard[]) => list.map((c) => c.file)

Deno.test("a slug selects only that card", () => {
  assertEquals(files(selectCards(cards, ["my-post"])), ["blog/my-post.png"])
})

Deno.test("a file path or page path selects the same card", () => {
  for (
    const arg of [
      "static/img/og/blog/my-post.png",
      "blog/my-post.png",
      "blog/my-post",
      "/blog/my-post",
    ]
  ) {
    assertEquals(files(selectCards(cards, [arg])), ["blog/my-post.png"])
  }
  assertEquals(files(selectCards(cards, ["/work/foodrazor"])), [
    "projects/foodrazor.png",
  ])
})

Deno.test("an exact file wins over a slug of the same name", () => {
  const withTwin = [...cards, { file: "tools/work.png", html: "<h1>w</h1>" }]
  assertEquals(files(selectCards(withTwin, ["work"])), ["work.png"])
  assertEquals(files(selectCards(withTwin, ["tools/work"])), [
    "tools/work.png",
  ])
})

Deno.test("an argument that names no card throws instead of doing nothing", () => {
  assertThrows(() => selectCards(cards, ["my-psot"]), Error, `"my-psot"`)
  assertThrows(() => selectCards(cards, ["/"]), Error, "No OG card")
})

Deno.test("a run without arguments renders only changed or missing cards", async () => {
  const hashes = Object.fromEntries(
    await Promise.all(cards.map(async (c) => [c.file, await hashHtml(c.html)])),
  )
  const recorded = { ...hashes, "blog/my-post.png": "old" }
  const missing = new Set(["work.png"])
  assertEquals(
    files(changedCards(cards, hashes, recorded, (f) => !missing.has(f))),
    ["blog/my-post.png", "work.png"],
  )
  assertEquals(changedCards(cards, hashes, hashes, () => true), [])
})

Deno.test("the hash changes with the card's HTML and only then", async () => {
  assertEquals(await hashHtml("<h1>a</h1>"), await hashHtml("<h1>a</h1>"))
  const a = await hashHtml("<h1>a</h1>")
  const b = await hashHtml("<h1>b</h1>")
  assertEquals(a === b, false)
})

Deno.test("a named run keeps the other recorded hashes", () => {
  const recorded = { "blog/my-post.png": "old", "gone.png": "x" }
  const hashes = { "blog/my-post.png": "new", "work.png": "w" }
  assertEquals(
    nextHashes(recorded, hashes, [cards[0]], false),
    { "blog/my-post.png": "new", "gone.png": "x" },
  )
})

Deno.test("a full run drops hashes of cards that no longer exist", () => {
  const recorded = { "gone.png": "x", "work.png": "w" }
  const hashes = { "blog/my-post.png": "new", "work.png": "w" }
  assertEquals(
    nextHashes(recorded, hashes, [cards[0]], true),
    { "blog/my-post.png": "new", "work.png": "w" },
  )
})

Deno.test("a subtitle keeps a dotted name whole", () => {
  assertEquals(
    ogSubtitle("A web UI for Tasks.org lists. It syncs over CalDAV."),
    "A web UI for Tasks.org lists.",
  )
  assertEquals(
    ogSubtitle("Notes from antonshubin.com and its blog"),
    "Notes from antonshubin.com and its blog",
  )
})

Deno.test("a capped subtitle ends at a word boundary, never mid-word", () => {
  const long = "word ".repeat(40).trim()
  const subtitle = ogSubtitle(long, 23)
  assertEquals(subtitle, "word word word word…")
  assertEquals(ogSubtitle("alpha beta, gamma delta", 14), "alpha beta…")
  // A space right at the cap still ends a word that fits.
  assertEquals(ogSubtitle("aaaa bbbb cccc", 10), "aaaa bbbb…")
})

Deno.test("a short first sentence wins over a long paragraph", () => {
  assertEquals(
    ogSubtitle(`Short one. ${"more ".repeat(50)}`),
    "Short one.",
  )
})

Deno.test("a subtitle ends at the first '.', '!' or '?' sentence end", () => {
  assertEquals(ogSubtitle("Ship it! Then rest."), "Ship it!")
  assertEquals(ogSubtitle("Why now? Because."), "Why now?")
})

Deno.test("a subtitle reads only the first paragraph", () => {
  assertEquals(
    ogSubtitle("No end mark here\n\nSecond paragraph."),
    "No end mark here",
  )
  // A paragraph break is a break even when the line ends without a period.
  assertEquals(
    ogSubtitle(`${"long ".repeat(40)}\n\nShort second.`, 30),
    "long long long long long long…",
  )
})

Deno.test("a subtitle keeps an abbreviation such as 'e.g.' inside its sentence", () => {
  assertEquals(
    ogSubtitle("Pick a host, e.g. Hetzner, for a flat price. Then deploy."),
    "Pick a host, e.g. Hetzner, for a flat price.",
  )
  assertEquals(
    ogSubtitle("One store, i.e. SQLite, per app. More later."),
    "One store, i.e. SQLite, per app.",
  )
})

Deno.test("a sentence that ends inside quotes keeps its closing quote", () => {
  assertEquals(
    ogSubtitle(`He said "ship it." Then he left.`),
    `He said "ship it."`,
  )
  assertEquals(
    ogSubtitle(`It is called “Seed.” It is free.`),
    `It is called “Seed.”`,
  )
})

Deno.test("planRun renders the named cards and keeps the other hashes", () => {
  const hashes = Object.fromEntries(cards.map((c) => [c.file, `new-${c.file}`]))
  const recorded = {
    "blog/my-post.png": "old",
    "work.png": "old",
    "gone.png": "old",
  }
  const { todo, next } = planRun(
    cards,
    hashes,
    recorded,
    [`my-post`],
    () => true,
  )
  assertEquals(files(todo), ["blog/my-post.png"])
  assertEquals(next, {
    "blog/my-post.png": "new-blog/my-post.png",
    "gone.png": "old",
    "work.png": "old",
  })
})

Deno.test("planRun without arguments renders changed or missing cards and drops gone ones", () => {
  const hashes = Object.fromEntries(cards.map((c) => [c.file, `h-${c.file}`]))
  const recorded: Record<string, string> = { ...hashes, "gone.png": "old" }
  recorded["tools/oko.png"] = "stale"
  const { todo, next } = planRun(
    cards,
    hashes,
    recorded,
    [],
    (file) => file !== "work.png",
  )
  assertEquals(files(todo), ["tools/oko.png", "work.png"])
  assertEquals(next, hashes)
})

Deno.test("planRun with nothing changed renders nothing and records the same hashes", () => {
  const hashes = Object.fromEntries(cards.map((c) => [c.file, `h-${c.file}`]))
  const recorded = Object.fromEntries(
    Object.entries(hashes).sort(([a], [b]) => a.localeCompare(b)),
  )
  const { todo, next } = planRun(cards, hashes, recorded, [], () => true)
  assertEquals(todo, [])
  // `main()` rewrites og-hashes.json only when this text differs.
  assertEquals(JSON.stringify(next), JSON.stringify(recorded))
})
