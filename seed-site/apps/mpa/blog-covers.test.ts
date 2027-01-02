import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { handler } from "./routes/blog/covers/[file].ts"
import { coverImage } from "./blog-covers.ts"
import type { State } from "./utils.ts"

const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const serve = new App<State>().get("/blog/covers/:file", handler.GET!).handler()
const get = (name: string) =>
  serve(new Request(`https://www.example.com/blog/covers/${name}`), info)

describe("the blog's cover files (#733)", () => {
  it("draws an SVG cover once at the cover size, without srcset", () => {
    expect(coverImage({ coverFile: `welcome-to-the-seed-blog.svg`, coverUrl: null })).toEqual({
      src: `/blog/covers/welcome-to-the-seed-blog.svg`,
      width: 1600,
      height: 900,
    })
  })

  it("names all three widths of a WebP cover in its srcset, the 960 px copy among them", () => {
    const srcset = coverImage({ coverFile: `hello.webp`, coverUrl: null })!.srcset!
    expect(srcset).toBe(
      `/blog/covers/hello-640.webp 640w, /blog/covers/hello-960.webp 960w, /blog/covers/hello.webp 1600w`,
    )
  })

  it("answers 404 for a name it does not hold, and for one that climbs out of the folder", async () => {
    for (
      const name of [
        `no-such-post.svg`,
        `no-such-post.webp`,
        `README.md`,
        `..%2F..%2Fseed-posts.ts`,
      ]
    ) {
      const response = await get(name)
      expect(response.status).toBe(404)
      await response.body?.cancel()
    }
  })
})
