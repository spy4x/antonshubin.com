import { assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  changedCards,
  hashHtml,
  nextHashes,
  type OgCard,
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
