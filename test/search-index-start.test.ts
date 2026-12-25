// The search index is built when the server's module loads, not by the first
// visitor. A file of its own: in a process where another import had already
// built the index, the check below would pass without main.ts doing anything.
import { assertEquals } from "jsr:@std/assert@^1.0.0"
import "../main.ts"
import { getSearchIndex } from "../lib/search-index.ts"

Deno.test("importing main.ts has already built the search index", () => {
  const read = Deno.readTextFileSync
  let postReads = 0
  Deno.readTextFileSync = (path) => {
    if (String(path).startsWith("content/blog/")) postReads++
    return read(path)
  }
  try {
    getSearchIndex()
  } finally {
    Deno.readTextFileSync = read
  }
  assertEquals(postReads, 0)
})
