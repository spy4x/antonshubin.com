import { assert, assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  browserTestFiles,
  parseShard,
  SECONDS,
  shardFiles,
  shards,
} from "./browser-shard.ts"

/** The `<index>/<count>` of every browser shard step in .woodpecker/woodpecker.yml. */
async function ciShards(): Promise<{ index: number; count: number }[]> {
  const yml = await Deno.readTextFile(
    new URL("../.woodpecker/woodpecker.yml", import.meta.url),
  )
  return [...yml.matchAll(/browser-shard\.ts (\d+\/\d+)/g)].map((m) =>
    parseShard(m[1])
  )
}

Deno.test("the CI shard steps run every browser test file exactly once", async () => {
  const files = await browserTestFiles()
  assert(files.length >= 37, `found only ${files.length} browser test files`)
  const steps = await ciShards()
  const count = steps[0]?.count
  assert(count > 1, "no browser-shard step in .woodpecker/woodpecker.yml")
  assertEquals(
    steps.map((s) => `${s.index}/${s.count}`).toSorted(),
    Array.from({ length: count }, (_, i) => `${i + 1}/${count}`),
  )
  const assigned = steps.flatMap((s) =>
    shardFiles(`${s.index}/${s.count}`, files).files
  )
  assertEquals(assigned.toSorted(), files)
})

Deno.test("no CI shard carries more than half the browser test seconds", async () => {
  const files = await browserTestFiles()
  const cost = (f: string) => SECONDS[f] ?? 7
  const total = files.reduce((s, f) => s + cost(f), 0)
  for (const shard of shards(files, (await ciShards())[0].count)) {
    assert(shard.reduce((s, f) => s + cost(f), 0) <= total / 2)
  }
})

Deno.test("the slowest file gets a shard to itself when the rest fill another", () => {
  assertEquals(shards(["a", "b", "c"], 2, { a: 10, b: 3, c: 3 }), [["a"], [
    "b",
    "c",
  ]])
})

Deno.test("a weight for a file that no longer exists fails the split", () => {
  assertThrows(() => shards(["a"], 1, { gone: 5 }), Error, "gone")
})

Deno.test("more shards than files fails instead of leaving one empty", () => {
  assertThrows(() => shards(["a"], 2, {}), Error, "cannot fill 2 shards")
})

Deno.test("a shard argument is index/count with the index in range", () => {
  assertEquals(parseShard("2/3"), { index: 2, count: 3 })
  for (const bad of [undefined, "3", "0/3", "4/3", "a/b"]) {
    assertThrows(() => parseShard(bad), Error, "usage")
  }
})

Deno.test("each shard argument picks its own shard of the split", async () => {
  const files = await browserTestFiles()
  const picked = ["1/3", "2/3", "3/3"].map((arg) => shardFiles(arg, files))
  assertEquals(picked.map((p) => [p.index, p.count]), [[1, 3], [2, 3], [
    3,
    3,
  ]])
  assertEquals(picked.map((p) => p.files), shards(files, 3))
  assertThrows(() => shardFiles("4/3", files), Error, "usage")
})

Deno.test("browser tests are found anywhere in the repository but skipped folders", async () => {
  const root = await Deno.makeTempDir()
  try {
    for (
      const path of [
        "test/a.browser.test.ts",
        "test/deep/b.browser.test.ts",
        "lib/c.browser.test.ts",
        "d.browser.test.ts",
        "lib/e.test.ts",
        "seed-site/f.browser.test.ts",
        "node_modules/g.browser.test.ts",
        "_fresh/h.browser.test.ts",
        "launches/i.browser.test.ts",
        "videos/j.browser.test.ts",
        ".ci/k.browser.test.ts",
        ".git/l.browser.test.ts",
      ]
    ) {
      await Deno.mkdir(`${root}/${path.split("/").slice(0, -1).join("/")}`, {
        recursive: true,
      })
      await Deno.writeTextFile(`${root}/${path}`, "")
    }
    assertEquals(await browserTestFiles(root), [
      "d.browser.test.ts",
      "lib/c.browser.test.ts",
      "test/a.browser.test.ts",
      "test/deep/b.browser.test.ts",
    ])
  } finally {
    await Deno.remove(root, { recursive: true })
  }
})
