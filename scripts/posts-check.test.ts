import { assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import { checkPosts } from "./posts-check.ts"

Deno.test("checkPosts refuses a deploy when a post fails to load", () => {
  const error = assertThrows(
    () =>
      checkPosts(() => {
        throw new Error("x.md: cover /a.png is not a file under static/")
      }),
    Error,
  )
  assertEquals(
    error.message,
    "a blog post fails to load, so the container would crash at start: " +
      "x.md: cover /a.png is not a file under static/",
  )
})

Deno.test("checkPosts passes when every post loads", () => {
  assertEquals(checkPosts(() => []), undefined)
})

Deno.test("checkPosts passes on the posts in this checkout", () => {
  checkPosts()
})
