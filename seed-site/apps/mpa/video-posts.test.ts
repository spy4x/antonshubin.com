import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { readOldPosts } from "@server/blog/old-posts.ts"
import { securityHeadersMiddleware, VIDEO_POSTS } from "./middleware.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

const config: MpaConfig = {
  apiUrl: `http://api:8000`,
  webAppOrigin: `https://app.example.com`,
  apiOrigin: `https://app.example.com`,
}
const info = {
  remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

describe(`the posts with a video`, () => {
  it(`lets each frame its player and still show its pictures`, async () => {
    const app = new App<State>()
      .use(await securityHeadersMiddleware(config))
      .get(`*`, (ctx) => ctx.html(`<p>post</p>`))
      .handler()

    for (const path of VIDEO_POSTS) {
      const response = await app(new Request(`${config.webAppOrigin}${path}`), info)
      await response.body?.cancel()
      const policy = response.headers.get(`content-security-policy`)!
      expect(policy).toContain(`frame-src 'self' https://www.youtube-nocookie.com`)
      expect(policy).toMatch(/img-src [^;]*https:/)
    }
  })

  it(`names every old post that has a video`, async () => {
    const posts = await readOldPosts(runtimeFileSystem)
    const withVideo = posts.filter((post) => post.fields.bodyMd.includes(`<YouTube `))

    expect(withVideo.map((post) => `/blog/${post.fields.slug}`)).toEqual(VIDEO_POSTS)
  })
})
