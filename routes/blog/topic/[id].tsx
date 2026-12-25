import { page } from "fresh"
import { define } from "../../../lib/utils.ts"
import { getBreadcrumb, head } from "../../../lib/head.ts"
import { SEOHead } from "../../../components/SEOHead.tsx"
import { Breadcrumb } from "../../../components/Breadcrumb.tsx"
import { Layout } from "../../../components/Layout.tsx"
import { NotFound } from "../../../components/NotFound.tsx"
import { BlogIndex } from "../../../components/BlogIndex.tsx"
import LinkChipsScroll from "../../../islands/LinkChipsScroll.tsx"
import {
  blogNode,
  currentPosts,
  findTopic,
  postHref,
  type Topic,
  TOPIC_INDEX_MIN,
  topicHref,
  topicPosts,
} from "../../../lib/blog.ts"
import { toJsonLd } from "../../../lib/json-ld.ts"

const SITE = "https://antonshubin.com"

interface PageData {
  topic: Topic | null
}

export const handler = define.handlers({
  GET(ctx) {
    const found = findTopic(ctx.params.id)
    if (!found) {
      return page<PageData>({ topic: null }, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      })
    }
    return page<PageData>({ topic: found })
  },
})

export default define.page(function BlogTopic(ctx) {
  const { topic: activeTopic } = ctx.data as PageData

  if (!activeTopic) {
    return <NotFound pathname={ctx.url.pathname} />
  }

  const allCurrent = currentPosts()
  const posts = topicPosts(activeTopic.id, allCurrent)
  const canonical = `${SITE}${topicHref(activeTopic.id)}`

  head.value = {
    ...head.value,
    title: activeTopic.seoTitle,
    pageName: activeTopic.title,
    description: activeTopic.intro,
    canonical,
    ogType: "website",
    robots: posts.length < TOPIC_INDEX_MIN ? "noindex, follow" : undefined,
  }

  return (
    <Layout currentPath={ctx.url.pathname}>
      <SEOHead />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toJsonLd({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            "@id": `${canonical}#page`,
            "url": canonical,
            "name": activeTopic.h1 ?? activeTopic.title,
            "description": activeTopic.intro,
            "inLanguage": "en-US",
            "isPartOf": blogNode(SITE),
            "breadcrumb": { "@id": `${canonical}#breadcrumb` },
            "mainEntity": {
              "@type": "ItemList",
              "@id": `${canonical}#list`,
              "numberOfItems": posts.length,
              "itemListElement": posts.map((a, i) => ({
                "@type": "ListItem",
                "position": i + 1,
                "url": `${SITE}${postHref(a.slug)}`,
                "name": a.title,
                "item": { "@id": `${SITE}${postHref(a.slug)}#article` },
              })),
            },
          }),
        }}
      />
      <BlogIndex
        posts={posts}
        allCurrent={allCurrent}
        activeTopic={activeTopic}
        breadcrumb={
          <Breadcrumb
            items={getBreadcrumb(head.value.canonical, activeTopic.title)}
          />
        }
      />
      <LinkChipsScroll />
    </Layout>
  )
})
