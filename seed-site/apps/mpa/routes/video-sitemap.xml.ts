import { sitemapXml } from "@spy4x/platform/universal/seo"
import { ADMIN_VIDEO } from "../admin-video.ts"
import { define } from "../utils.ts"
import { ADMIN_HERO } from "./[[lang]]/admin.tsx"

/**
 * The admin panel video on its page, so search engines index it. It stays a sitemap of its own, the
 * one `robots.txt` names, so the page sitemap keeps its entries.
 */
export const handler = define.handlers({
  GET(ctx) {
    const origin = ctx.state.webAppOrigin
    const body = sitemapXml([
      {
        url: `${origin}/admin`,
        videos: [{
          thumbnailUrl: `${origin}${ADMIN_VIDEO.poster}`,
          title: ADMIN_HERO.title,
          description: ADMIN_HERO.lead,
          contentUrl: `${origin}${ADMIN_VIDEO.mp4}`,
          duration: ADMIN_VIDEO.seconds,
          publicationDate: new Date(ADMIN_VIDEO.uploadDate),
        }],
      },
    ])
    return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8" } })
  },
})
