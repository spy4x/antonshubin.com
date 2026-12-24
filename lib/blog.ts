/**
 * What the Writing pages (#274) derive from a post's front matter: its tool
 * and service links, "Read next", the archive note, the `<title>` and the
 * llms-file lines. Metadata itself is read by `lib/blog-posts.ts`; this file
 * writes no claim of its own beyond the fixed labels below.
 */
import { dayLabel, monthLabel } from "@spy4x/time/locale"
import { blogArticles } from "./data.ts"
import {
  type BlogArticle,
  byNewest,
  type Topic,
  topic,
  type TopicId,
  topics,
} from "./blog-posts.ts"
import { type CatalogItem, catalogItem } from "./catalog.ts"
import { findTool, repoUrl, type ToolLink as LiveLink } from "./tools.ts"

export { type Topic, topic, type TopicId, topics }

/** Posts of this many minutes or more get a contents list (#191, #274). */
export const TOC_MIN_MINUTES = 8

/** Minimum number of current posts for a topic page to be indexed and listed in the sitemap. */
export const TOPIC_INDEX_MIN = 5

/** The post's path. */
export function postHref(slug: string): string {
  return `/blog/${slug}`
}

/** The topic filter page's path. */
export function topicHref(id: TopicId): string {
  return `/blog/topic/${id}`
}

/** Looks up a topic by an untrusted route/query id, returning undefined if not found. */
export function findTopic(id: string): Topic | undefined {
  return topics.find((t) => t.id === id)
}

/** The tool a post links to, resolved to a page and a repository. */
export interface ToolLink {
  /** The tool's `lib/tools.ts` slug. */
  slug: string
  name: string
  href: string
  /** The public repository, `https://github.com/<owner>/<repo>`. */
  repoUrl?: string
  /** The tool's running instance or demo, its `lib/tools.ts` `live` link. */
  live?: LiveLink
}

/**
 * Resolves a post's `relatedTool` to a link, or undefined when it has none:
 * the tool's own `/tools/<slug>` page (one hop, never an old `/work` path),
 * its running instance or demo and its public repository, all read from
 * `lib/tools.ts` so a post never writes them by hand. A slug that is not in
 * `lib/tools.ts` throws, naming the post, so a typo fails the test run
 * instead of shipping a broken link.
 */
export function relatedToolLink(article: BlogArticle): ToolLink | undefined {
  const slug = article.relatedTool
  if (!slug) return undefined
  const found = findTool(slug)
  if (!found) {
    throw new Error(
      `content/blog/${article.slug}.md: relatedTool "${slug}" is not a tool in lib/tools.ts`,
    )
  }
  return {
    slug: found.slug,
    name: found.name,
    href: `/tools/${found.slug}`,
    repoUrl: repoUrl(found),
    live: found.live,
  }
}

/** The catalog item a post's `catalogSlug` names, or undefined; throws on a typo. */
export function relatedService(article: BlogArticle): CatalogItem | undefined {
  return article.catalogSlug ? catalogItem(article.catalogSlug) : undefined
}

/**
 * "Read next" (#191, #274): up to `count` current posts in the same topic,
 * newest first. An archived post is never suggested, and when fewer posts
 * share the topic the list is shorter, never padded with another topic.
 */
export function readNext(
  article: BlogArticle,
  count = 3,
  list: readonly BlogArticle[] = blogArticles,
): BlogArticle[] {
  return list
    .filter((a) =>
      a.slug !== article.slug && !a.archived && a.topic === article.topic
    )
    .sort(byNewest)
    .slice(0, count)
}

/**
 * The note at the top of an archived post: "Written in April 2022. Kept as
 * written." plus the post's own `archiveNote` when Anton writes one (#301).
 */
export function archiveNoteText(article: BlogArticle): string {
  const written = monthLabel(article.publishedAt, "en-US")
  const base = `Written in ${written}. Kept as written.`
  return article.archiveNote ? `${base} ${article.archiveNote}` : base
}

/**
 * The current post an archived one points to (`supersededBy`), or undefined.
 * Throws, naming the post, when the slug is not a post or is archived itself,
 * so a typo fails the test run instead of shipping a broken link.
 */
export function supersedingPost(
  article: BlogArticle,
  list: readonly BlogArticle[] = blogArticles,
): BlogArticle | undefined {
  const slug = article.supersededBy
  if (!slug) return undefined
  const found = list.find((a) => a.slug === slug)
  if (!found || found.archived) {
    throw new Error(
      `content/blog/${article.slug}.md: supersededBy "${slug}" is not a current post`,
    )
  }
  return found
}

/**
 * The post's `<title>`: `seoTitle` when set; otherwise the title, with
 * " — Anton Shubin" only when the whole fits in 55 characters, the length a
 * search result shows (SEO 9).
 */
export function postTitleTag(article: BlogArticle): string {
  if (article.seoTitle) return article.seoTitle
  const withName = `${article.title} — Anton Shubin`
  return withName.length <= 55 ? withName : article.title
}

/** The newest date any current post was published or updated, for feeds and the sitemap. */
export function latestPostDate(
  list: readonly BlogArticle[] = blogArticles,
): string {
  return list
    .filter((a) => !a.archived)
    .map((a) => a.updatedAt ?? a.publishedAt)
    .sort()
    .at(-1)!
}

/** Current (non-archived) posts, newest first. */
export function currentPosts(
  list: readonly BlogArticle[] = blogArticles,
): BlogArticle[] {
  return list.filter((a) => !a.archived).sort(byNewest)
}

/** Topics with at least {@linkcode TOPIC_INDEX_MIN} current posts, in `topics` order. */
export function indexedTopics(
  list: readonly BlogArticle[] = blogArticles,
): Topic[] {
  return topics.filter((t) => topicPosts(t.id, list).length >= TOPIC_INDEX_MIN)
}

/** Groups posts by publication month (`YYYY-MM`), preserving input order within each group. */
export function groupByMonth(
  posts: readonly BlogArticle[],
): { key: string; label: string; posts: BlogArticle[] }[] {
  const groups: { key: string; label: string; posts: BlogArticle[] }[] = []
  for (const post of posts) {
    const key = post.publishedAt.slice(0, 7)
    const last = groups.at(-1)
    if (last && last.key === key) {
      last.posts.push(post)
    } else {
      groups.push({
        key,
        label: monthLabel(post.publishedAt, "en-US"),
        posts: [post],
      })
    }
  }
  return groups
}

/** Current posts of one topic, newest first. */
export function topicPosts(
  id: BlogArticle["topic"],
  list: readonly BlogArticle[] = blogArticles,
): BlogArticle[] {
  return list.filter((a) => !a.archived && a.topic === id).sort(byNewest)
}

/** Archived posts, newest first. */
export function archivedPosts(
  list: readonly BlogArticle[] = blogArticles,
): BlogArticle[] {
  return list.filter((a) => a.archived).sort(byNewest)
}

/**
 * The llms files' post list (SEO 10): current posts grouped under their
 * topic (with each topic's page URL), each with its tool link, then the
 * Archive. `detailed` adds the description, read time, date and TL;DR, for
 * llms-full.txt.
 */
export function llmsBlogSections(
  baseUrl: string,
  detailed: boolean,
  headingLevel = 3,
): string {
  const hashes = "#".repeat(headingLevel)
  const line = (a: BlogArticle) => {
    const tool = relatedToolLink(a)
    const toolPart = tool
      ? ` Tool: [${tool.name}](${baseUrl}${tool.href}).`
      : ""
    const detail = detailed
      ? ` — ${a.description} (${a.readTime} min read, ${a.publishedAt}${
        a.updatedAt ? `, updated ${a.updatedAt}` : ""
      })`
      : ""
    // The full file lists the post's TL;DR under it, so a crawler reads the
    // same points a skimming visitor sees first.
    const tldr = detailed
      ? `\n  TL;DR:\n${a.tldr.map((l) => `  - ${l}`).join("\n")}`
      : ""
    return `- [${a.title}](${baseUrl}${
      postHref(a.slug)
    })${detail}${toolPart}${tldr}`
  }
  const sections = topics.map((t) =>
    `${hashes} ${t.title} (${baseUrl}${topicHref(t.id)})\n${
      topicPosts(t.id).map(line).join("\n")
    }`
  )
  const archive = archivedPosts()
  if (archive.length > 0) {
    sections.push(
      `${hashes} Archive (kept as written)\n${archive.map(line).join("\n")}`,
    )
  }
  return sections.join("\n\n")
}

/**
 * "15 June 2026", as every Writing page prints a date. Formatted in UTC, so
 * the day never shifts with the server's time zone.
 */
export function postDate(iso: string): string {
  return dayLabel(iso, "en-GB")
}

/**
 * The author box's positioning line, in Anton's words from #249 (26 Sep
 * 2026): greenfield SaaS on his own stack, solo or with a senior team from
 * his pool, full-stack, DevOps and architecture.
 */
export const AUTHOR_LINE =
  "I build greenfield SaaS on a modern, lightweight stack, alone or with a team of senior developers from my own pool, and I cover full-stack, DevOps and architecture."

/**
 * What the newsletter covers (Anton, #301): the blog's topics in a reader's
 * words. The sign-up box and the welcome mail both read this list.
 */
export const NEWSLETTER_TOPICS = [
  "decisions for founders",
  "developer craft",
  "AI and MCP",
  "self-hosting",
  "my own mistakes",
]

/** How often the newsletter comes (Anton, #301). */
export const NEWSLETTER_CADENCE =
  "about once a week at most, and only when there is one"

/** `items` as "a, b, c, <word> d". */
function listed(items: readonly string[], word: "and" | "or"): string {
  return `${items.slice(0, -1).join(", ")}, ${word} ${items.at(-1)}`
}

/** The sign-up box's promise (#274, Mkt 5): the topics and how often. */
export const NEWSLETTER_LINE = `New posts on ${
  listed(NEWSLETTER_TOPICS, "and")
}, ${NEWSLETTER_CADENCE}. Unsubscribe with one click.`

/** The welcome mail's opening (#390): the same topics and cadence, said to a new subscriber. */
export const WELCOME_LINE =
  `You're in. You'll get a mail when I publish a post on ${
    listed(NEWSLETTER_TOPICS, "or")
  }: ${NEWSLETTER_CADENCE}.`

/** The heading of the newsletter ask that ends every post. */
export const NEWSLETTER_HEADING = "Get the next post by email"

/**
 * The `Blog` JSON-LD node's identity: the `/blog` page describes it in full and
 * each post describes it again inside `isPartOf`, so the two must agree.
 */
export function blogNode(site: string) {
  return {
    "@type": "Blog",
    "@id": `${site}/blog#blog`,
    "name": "Writing",
    "url": `${site}/blog`,
  }
}
