/**
 * The `/sitemap.xml` document, built from the site's data. Moved out of
 * `routes/sitemap.xml.ts` so the deploy's date step can list the same URLs and
 * a test can render it with or without dates (#495).
 */
import { HOME_LEAD } from "./home.ts"
import { blogArticles, hackathons } from "./data.ts"
import { workHref, workProjects } from "./work.ts"
import { BASE_URL } from "./config.ts"
import { catalogItems } from "./catalog.ts"
import { tools } from "./tools.ts"
import { proof } from "./proof.ts"
import { ROLE } from "./head.ts"
import { pagesFor } from "./pages.ts"
import { indexedTopics, latestPostDate, topicHref, topicPosts } from "./blog.ts"

/** Sitemap path → the day its sources last changed, `YYYY-MM-DD`. */
export type ChangedOn = Record<string, string>

/** One `<url>` of the sitemap. */
export interface SitemapEntry {
  loc: string
  priority: string
  changefreq: string
  lastmod?: string
}

/** Whether the page's own data dates it: `/blog` and the posts. */
export function datedByData(path: string): boolean {
  return path === "/blog" || path.startsWith("/blog/")
}

/**
 * Every sitemap URL. Posts and `/blog` carry their data dates; any other page
 * carries its date from `changedOn` (written by the deploy) or none at all,
 * never the build date.
 */
export function sitemapEntries(changedOn: ChangedOn = {}): SitemapEntry[] {
  const page = (loc: string, priority: string) => ({
    loc,
    priority,
    changefreq: "monthly",
    lastmod: changedOn[loc],
  })

  // `lib/pages.ts`'s core pages. /hackathons answers 404 until there is a
  // hackathon, so it stays out until then.
  const staticPages = pagesFor("sitemap")
    .filter((p) => p.path !== "/hackathons" || hackathons.length > 0)
    .map((p) => ({
      loc: p.path,
      priority: p.priority,
      changefreq: p.changefreq,
      // /blog: the newest current post's date (#274, SEO 10).
      lastmod: p.path === "/blog" ? latestPostDate() : changedOn[p.path],
    }))

  // Topic filter pages with at least TOPIC_INDEX_MIN current posts (#728).
  const topicUrls = indexedTopics().map((t) => ({
    loc: topicHref(t.id),
    priority: "0.7",
    changefreq: "weekly",
    lastmod: latestPostDate(topicPosts(t.id)),
  }))

  // Archived posts stay indexed, one step down (#274, SEO 7).
  const blogUrls = blogArticles.map((a) => ({
    loc: `/blog/${a.slug}`,
    priority: a.archived ? "0.3" : "0.7",
    changefreq: "monthly",
    lastmod: a.updatedAt ?? a.publishedAt,
  }))

  return [
    ...staticPages,
    ...topicUrls,
    ...blogUrls,
    ...workProjects().map((p) => page(workHref(p.slug!), "0.6")),
    ...catalogItems.map((i) => page(`/catalog/${i.slug}`, "0.7")),
    // Generated from lib/tools.ts, like the catalog pages above.
    ...tools.map((t) => page(`/tools/${t.slug}`, "0.7")),
    ...hackathons.map((h) => page(`/hackathons/${h.slug}`, "0.6")),
  ]
}

/** The sitemap document, with AI-friendly metadata in a comment. */
export function sitemapXml(changedOn: ChangedOn = {}): string {
  const urls = sitemapEntries(changedOn).map((u) => `
    <url>
      <loc>${BASE_URL}${u.loc}</loc>
      <priority>${u.priority}</priority>
      <changefreq>${u.changefreq}</changefreq>
      ${
    u.lastmod
      ? `<lastmod>${new Date(u.lastmod).toISOString().split("T")[0]}</lastmod>`
      : ""
  }
    </url>`).join("")

  return `<?xml version="1.0" encoding="UTF-8"?>
<!--
  Site: Anton Shubin — ${ROLE}
  Description: ${HOME_LEAD}
  ${proof("expert-vetted")} (${proof("top-percent")}). ${
    proof("job-success")
  } Job Success. ${proof("earned")} earned. ${proof("jobs")} jobs on Upwork.
-->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${urls}
</urlset>`
}
