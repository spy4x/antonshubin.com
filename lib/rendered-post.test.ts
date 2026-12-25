import { assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { renderBlogPost } from "./markdown.ts"
import { createRenderedPost } from "./rendered-post.ts"

/** A renderer over a fake file per slug that counts its reads and renders. */
function fixture({ keep }: { keep?: boolean } = {}) {
  const counts = { reads: 0, renders: 0 }
  const fail = { read: false, render: false }
  const post = createRenderedPost({
    keep,
    read: (slug) => {
      counts.reads++
      if (fail.read) return Promise.reject(new Deno.errors.NotFound(slug))
      return Promise.resolve(`---\ntitle: x\n---\n\n## ${slug}\n`)
    },
    render: (body, options) => {
      counts.renders++
      if (fail.render) throw new Error("bad component")
      return renderBlogPost(body, options)
    },
  })
  return { post, counts, fail }
}

Deno.test("a post asked for twice is read and rendered once", async () => {
  const { post, counts } = fixture()
  const first = await post("a")
  const second = await post("a")
  assertEquals(counts, { reads: 1, renders: 1 })
  assertEquals(second, first)
  assertEquals(first?.headings.map((h) => h.id), ["a"])
})

Deno.test("two requests at the same time share one read and render", async () => {
  const { post, counts } = fixture()
  const [first, second] = await Promise.all([post("a"), post("a")])
  assertEquals(counts, { reads: 1, renders: 1 })
  assertEquals(second, first)
})

Deno.test("each slug gets its own post", async () => {
  const { post, counts } = fixture()
  const a = await post("a")
  const b = await post("b")
  assertEquals(counts, { reads: 2, renders: 2 })
  assertEquals(a?.headings.map((h) => h.id), ["a"])
  assertEquals(b?.headings.map((h) => h.id), ["b"])
})

Deno.test("a post whose file cannot be read is null, and the next request reads it again", async () => {
  const { post, counts, fail } = fixture()
  fail.read = true
  assertEquals(await post("a"), null)
  fail.read = false
  assertEquals((await post("a"))?.headings.map((h) => h.id), ["a"])
  assertEquals(counts, { reads: 2, renders: 1 })
})

Deno.test("a post that fails to render rejects, and the next request tries again", async () => {
  const { post, counts, fail } = fixture()
  fail.render = true
  await assertRejects(() => post("a"), Error, "bad component")
  fail.render = false
  assertEquals((await post("a"))?.headings.map((h) => h.id), ["a"])
  assertEquals(counts, { reads: 2, renders: 2 })
})

Deno.test("with keeping off, as in development, every request reads and renders", async () => {
  const { post, counts } = fixture({ keep: false })
  await post("a")
  await post("a")
  assertEquals(counts, { reads: 2, renders: 2 })
})
