import type { ComponentChildren } from "preact"
import { type LinkChipOption, LinkChips } from "@spy4x/preact-ui/link-chips"
import { PostList, type PostListItem } from "@spy4x/preact-ui/post-list"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import { NewsletterBlock, WritingHeader } from "./NewsletterBlock.tsx"
import { SearchFieldTrigger } from "./SearchFieldTrigger.tsx"
import { ROLE } from "../lib/head.ts"
import { type BlogArticle, coverWebp } from "../lib/blog-posts.ts"
import {
  groupByMonth,
  postDate,
  postHref,
  type Topic,
  topic,
  topicHref,
  topicPosts,
  topics,
} from "../lib/blog.ts"

const BASE_FORMAT = createFormatters({ locale: "en-GB", timeZone: "UTC" })

/**
 * Formats dates as `"16 November 2026"` in UTC, matching `postDate()` across
 * every Writing page. `PostList` calls `useFormat().utc().date(iso)`.
 */
export const BLOG_FORMAT = {
  ...BASE_FORMAT,
  date(value: Parameters<typeof BASE_FORMAT.date>[0]) {
    return typeof value === "string"
      ? postDate(value)
      : BASE_FORMAT.date(value, "long")
  },
  utc() {
    return BLOG_FORMAT
  },
}

/**
 * `PostList` puts the cover beside the text once the list is 576px wide: from a
 * 608px screen, except at 1024-1101px, where the newsletter column narrows it.
 */
const COVER_SIZES =
  "(min-width: 1024px) and (max-width: 1101px) calc(100vw - 33rem), (min-width: 608px) 224px, calc(100vw - 2rem)"

function toPostListItem(
  article: BlogArticle,
  {
    showTopic,
    withCover,
  }: { showTopic: boolean; withCover: boolean },
): PostListItem {
  const meta: string[] = [
    ...(article.updatedAt ? [`Updated ${postDate(article.updatedAt)}`] : []),
    ...(showTopic ? [topic(article.topic).title] : []),
    ...(article.youtubeVideoId ? ["With video"] : []),
  ]
  const cover = withCover ? coverWebp(article.coverImage) : undefined
  return {
    href: postHref(article.slug),
    title: article.title,
    description: article.description,
    publishedAt: article.publishedAt,
    readMinutes: article.readTime,
    meta: meta.length > 0 ? meta : undefined,
    image: cover
      ? {
        src: cover.full,
        srcset: `${cover.small} 480w, ${cover.mid} 720w, ${cover.full} 1000w`,
        sizes: COVER_SIZES,
        width: 1000,
        height: 420,
      }
      : undefined,
  }
}

export interface BlogIndexProps {
  /** Current posts shown in the newest-first month-grouped list. */
  posts: readonly BlogArticle[]
  /** All current posts across all topics, used for the filter chip counts. */
  allCurrent: readonly BlogArticle[]
  /** Active topic on `/blog/topic/<id>`, or undefined on `/blog`. */
  activeTopic?: Topic
  /** Archived posts, shown in a text-only section at the bottom of `/blog`. */
  archive?: readonly BlogArticle[]
  /** Optional breadcrumb placed above the H1 inside the content column. */
  breadcrumb?: ComponentChildren
}

/**
 * Shared body for `/blog` and `/blog/topic/<id>` (#728): header, server-rendered
 * `LinkChips` filter row, month-grouped `PostList` on the left, and a single
 * sticky `NewsletterBlock` on the right from `lg:` (1024px) up.
 */
export function BlogIndex(
  { posts, allCurrent, activeTopic, archive = [], breadcrumb }: BlogIndexProps,
) {
  const chipOptions: LinkChipOption[] = [
    {
      href: "/blog",
      label: "All",
      count: allCurrent.length,
      current: !activeTopic,
    },
    ...topics
      .map((t) => ({
        topic: t,
        count: topicPosts(t.id, allCurrent).length,
      }))
      .filter((entry) => entry.count > 0)
      .map(({ topic: t, count }) => ({
        href: topicHref(t.id),
        label: t.title,
        count,
        current: activeTopic?.id === t.id,
      })),
  ]

  const monthGroups = groupByMonth(posts)

  return (
    <div class="max-w-[65rem] mx-auto py-4 sm:py-8">
      <WritingHeader href="#newsletter-heading">
        {activeTopic
          ? breadcrumb
          : <h1 class="post-title text-parchment">Writing</h1>}
      </WritingHeader>
      {activeTopic && (
        <h1 class="post-title text-parchment">
          {activeTopic.h1 ?? activeTopic.title}
        </h1>
      )}
      {activeTopic
        ? <p class="mt-4 text-graphite max-w-2xl">{activeTopic.intro}</p>
        : (
          <p data-who-writes class="mt-4 text-graphite max-w-2xl">
            <span class="text-parchment font-semibold">Anton Shubin</span>,{" "}
            {ROLE}. Notes from client work and the tools I build.{" "}
            <a
              href="/how-i-work"
              class="text-parchment underline underline-offset-4 hover:text-graphite"
            >
              How I work
            </a>
          </p>
        )}

      <SearchFieldTrigger class="mt-6" />

      <LinkChips
        ariaLabel="Topics"
        countUnit={(n) => n === 1 ? " post" : " posts"}
        options={chipOptions}
        class="mt-8"
      />

      <div class="mt-10 lg:grid lg:grid-cols-[minmax(0,1fr)_18.75rem] lg:gap-10 lg:items-start">
        <div class="min-w-0">
          {posts.length === 0
            ? (
              <p class="text-graphite">
                No posts on this topic yet.{" "}
                <a
                  href="/blog"
                  class="text-parchment underline underline-offset-4 hover:text-graphite"
                >
                  See all posts
                </a>
              </p>
            )
            : (
              <FormatContext.Provider value={BLOG_FORMAT}>
                {monthGroups.map((group, monthIdx) => (
                  <section
                    key={group.key}
                    aria-labelledby={`month-${group.key}`}
                    class={monthIdx === 0 ? "" : "mt-12"}
                  >
                    <h2
                      id={`month-${group.key}`}
                      class="text-2xl text-parchment scroll-mt-6"
                    >
                      {group.label}
                    </h2>
                    <PostList
                      posts={group.posts.map((a) =>
                        toPostListItem(a, {
                          showTopic: !activeTopic,
                          withCover: true,
                        })
                      )}
                      headingLevel={3}
                      eagerFirst={monthIdx === 0}
                      class="mt-2"
                    />
                  </section>
                ))}
                {archive.length > 0 && (
                  <section
                    data-archive
                    aria-labelledby="archive"
                    class="mt-16 border-t-2 border-rule-strong pt-8"
                  >
                    <h2
                      id="archive"
                      class="text-2xl text-parchment scroll-mt-6"
                    >
                      Archive
                    </h2>
                    <p class="mt-2 text-graphite">
                      Older posts, kept as written. Each one says when it was
                      written.
                    </p>
                    <PostList
                      posts={archive.map((a) =>
                        toPostListItem(a, {
                          showTopic: false,
                          withCover: false,
                        })
                      )}
                      headingLevel={3}
                      class="mt-2"
                    />
                  </section>
                )}
              </FormatContext.Provider>
            )}
        </div>

        <aside class="mt-12 border-t border-rule pt-8 lg:mt-0 lg:border-t-0 lg:border-l lg:border-rule lg:pt-0 lg:pl-8 lg:sticky lg:top-8">
          <NewsletterBlock />
        </aside>
      </div>
    </div>
  )
}
