/// <reference types="vite/client" />
import { define } from "../lib/utils.ts"
import { type ChangedOn, sitemapXml } from "../lib/sitemap.ts"

// Written by `deno task deploy` from git history and gitignored, so CI and
// local builds have none and the sitemap then dates only the posts and /blog
// (#495). A glob, because a plain import of a missing file fails the build.
const changedOn: ChangedOn = Object.values(
  import.meta.glob<ChangedOn>("../lib/sitemap-lastmod.json", {
    eager: true,
    import: "default",
  }),
)[0] ?? {}

export const handler = define.handlers({
  GET() {
    return new Response(sitemapXml(changedOn), {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "max-age=3600",
      },
    })
  },
})
