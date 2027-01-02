import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import { App } from "@spy4x/preact-server"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { readOldPosts } from "@server/blog/old-posts.ts"
import { renderBlogBody } from "@server/blog/render.ts"
import { PostSegments } from "./components/post-segments.tsx"
import { figureCatalog } from "./languages.ts"
import { CHART_POSTS, securityHeadersMiddleware } from "./middleware.ts"
import { postFigures, resolveBody } from "./post-figures.tsx"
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

describe(`the posts with a chart`, () => {
  it(`allows style attributes on them and on no other blog page`, async () => {
    const app = new App<State>()
      .use(await securityHeadersMiddleware(config))
      .get(`*`, (ctx) => ctx.html(`<p>post</p>`))
      .handler()
    const policy = async (path: string) => {
      const response = await app(new Request(`${config.webAppOrigin}${path}`), info)
      await response.body?.cancel()
      return response.headers.get(`content-security-policy`)!
    }

    for (const path of CHART_POSTS) {
      expect(await policy(path)).toContain(`style-src-attr 'unsafe-inline'`)
      expect(await policy(path)).toMatch(/style-src 'self'(;|$)/)
    }
    expect(await policy(`/blog/a-new-post`)).not.toContain(`style-src-attr`)
  })

  it(`names every old post whose figures carry a style attribute`, async () => {
    const figures = await postFigures()
    const styled = (await readOldPosts(runtimeFileSystem)).filter((post) => {
      const body = renderBlogBody(post.fields.bodyMd)
      const { parts } = resolveBody(body.segments, body.headings, figures)
      return / style="/.test(
        renderToString(
          <PostSegments parts={parts} language="en" messages={figureCatalog(`en`)} />,
        ).replace(/<pre[\s\S]*?<\/pre>/g, ``),
      )
    })

    expect(styled.map((post) => `/blog/${post.fields.slug}`)).toEqual(CHART_POSTS)
  })
})
