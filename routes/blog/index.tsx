import { page } from "fresh"
import { define } from "../../lib/utils.ts"
import { getBreadcrumb, head } from "../../lib/head.ts"
import { SEOHead } from "../../components/SEOHead.tsx"
import { Breadcrumb } from "../../components/Breadcrumb.tsx"
import { Layout } from "../../components/Layout.tsx"
import { BlogIndex } from "../../components/BlogIndex.tsx"
import LinkChipsScroll from "../../islands/LinkChipsScroll.tsx"
import { blogArticles } from "../../lib/data.ts"
import {
  archivedPosts,
  blogNode,
  currentPosts,
  postHref,
} from "../../lib/blog.ts"
import { blogTabRedirect } from "../../lib/redirects.ts"
import { toJsonLd } from "../../lib/json-ld.ts"

const SITE = "https://antonshubin.com"

export const handler = define.handlers({
  GET(ctx) {
    // The old `?tab=` filters answer one 301 to the topic page or `/blog` (SEO 4, #728).
    const target = blogTabRedirect(ctx.url)
    if (target) {
      return new Response(null, {
        status: 301,
        headers: { Location: target },
      })
    }
    return page()
  },
})

export default define.page(function Blog(ctx) {
  const current = currentPosts()
  const archive = archivedPosts()

  head.value = {
    ...head.value,
    title: "Writing on SaaS, AI agents and self-hosting — Anton Shubin",
    pageName: "Writing",
    description:
      `Anton Shubin writes about decisions for founders, developer craft, AI and MCP, self-hosting, and his own mistakes, from the work and the tools he builds.`,
    canonical: `${SITE}/blog`,
    ogType: "website",
  }

  return (
    <Layout currentPath={ctx.url.pathname}>
      <SEOHead />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toJsonLd({
            "@context": "https://schema.org",
            ...blogNode(SITE),
            "inLanguage": "en-US",
            "author": { "@id": `${SITE}/#person` },
            "publisher": { "@id": `${SITE}/#person` },
            "blogPost": blogArticles.map((a) => ({
              "@type": "BlogPosting",
              "@id": `${SITE}${postHref(a.slug)}#article`,
              "headline": a.title,
              "url": `${SITE}${postHref(a.slug)}`,
              "datePublished": a.publishedAt,
            })),
          }),
        }}
      />
      <Breadcrumb items={getBreadcrumb(head.value.canonical, "Writing")} />
      <BlogIndex posts={current} allCurrent={current} archive={archive} />
      <LinkChipsScroll />
    </Layout>
  )
})
