/**
 * Dev.to cross-posting, used by `scripts/publish-blog.ts` after a post is
 * published on antonshubin.com. The article goes out published, never as a
 * draft, and a second run updates the article the first one made instead of
 * adding another (see {@linkcode publishOnDevTo}).
 *
 * A missing `DEVTO_API_KEY` or a failed request warns and reports failure;
 * it never throws, so the newsletter send that runs next is never blocked.
 */

import { marked } from "marked"
import { channelUrl } from "./utm.ts"
import { envValue } from "./cloudflare-purge.ts"
import type { BlogArticle } from "@/lib/data.ts"
import { postIntro } from "@/lib/blog-posts.ts"
import { relatedToolLink } from "@/lib/blog.ts"
import { toDevToMarkdown } from "@/lib/markdown.ts"

// Hardcoded on purpose, never read from an env var: Dev.to's canonical_url
// must point at production, since it tells search engines which copy is the
// original. Pointing it at any other host would misattribute the source.
const DEVTO_BASE_URL = "https://antonshubin.com"

/**
 * The line a Dev.to cross-post ends with: a link back to the original,
 * tagged as the `devto` channel so a reader who clicks through is counted.
 */
export function firstPublishedLine(taggedUrl: string): string {
  return `_First published on [antonshubin.com](${taggedUrl})._`
}

/**
 * What a Dev.to article opens with: the post's intro (`postIntro()`: its
 * finding in one or two sentences), then what the post's page opens with, the
 * TL;DR list and, for a post with `relatedTool`, the project's live and
 * repository links. All come from the data the page reads (`intro`, `tldr`,
 * `relatedToolLink()`), and the links go straight to the project, not through
 * antonshubin.com.
 */
export function devToOpening(article: BlogArticle): string {
  const parts = [
    postIntro(article),
    `**TL;DR**\n\n${article.tldr.map((line) => `- ${line}`).join("\n")}`,
  ]
  const tool = relatedToolLink(article)
  const links: string[] = []
  if (tool?.live) {
    // A live instance on this site (mig's /book) is a relative path; on Dev.to
    // it would resolve against dev.to.
    const href = tool.live.href.startsWith("/")
      ? `${DEVTO_BASE_URL}${tool.live.href}`
      : tool.live.href
    links.push(`Live: [${tool.live.label}](${href})`)
  }
  if (tool?.repoUrl) {
    links.push(
      `Code: [${tool.repoUrl.replace(/^https:\/\//, "")}](${tool.repoUrl})`,
    )
  }
  if (links.length > 0) {
    parts.push(`**${tool!.name}**: ${links.join(" · ")}`)
  }
  return parts.join("\n\n")
}

export interface DevToArticlePayload {
  article: {
    title: string
    body_markdown: string
    published: boolean
    canonical_url: string
    /** The cover Dev.to shows above the post (1000×420), a full URL. */
    main_image?: string
  }
}

/** The Dev.to API, hardcoded like {@linkcode DEVTO_BASE_URL}. */
const DEVTO_API = "https://dev.to/api"

/**
 * How long each Dev.to request waits before it counts as failed, so a silent
 * Dev.to cannot hold up the newsletter. A create that times out may still have
 * succeeded: a rerun finds the article by its `canonical_url` and updates it.
 */
export const DEVTO_TIMEOUT_MS = 30_000

/**
 * Matches what stands before a destination that is a path on this site (one
 * `/`, never `//`): the `](` of a link or image, or the `[name]:` of a
 * reference definition, which may sit in quotes and list items, each with an
 * optional `<`.
 */
const BEFORE_SITE_PATH =
  /(?:\]\(<?|^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])[ \t]))*[ \t]*\[[^\]\n]+\]:[ \t]*<?)(?=\/(?!\/))/gm

/**
 * Turns the site-relative destinations of markdown links, images and reference
 * definitions into absolute production URLs: Dev.to resolves a relative path
 * against dev.to, not antonshubin.com. Code blocks, fenced or indented, at any
 * depth of lists and quotes, stay as written. Inline code spans are not
 * protected: a link written inside one is still rewritten.
 *
 * `marked` decides what is a code block: it parses a copy of the document in
 * which every destination carries a number, and the numbers found in its code
 * tokens are the destinations to skip. The number follows the destination's
 * `/`, where it cannot change the block structure.
 */
export function absolutizeSiteUrls(markdown: string): string {
  let index = 0
  const numbered = markdown.replace(
    BEFORE_SITE_PATH,
    (before) => `${before}/\uE000${index++}\uE000`,
  )
  const inCode = new Set<number>()
  marked.walkTokens(marked.lexer(numbered), (token) => {
    if (token.type !== "code") return
    for (const [, number] of token.raw.matchAll(/\uE000(\d+)\uE000/g)) {
      inCode.add(Number(number))
    }
  })
  index = 0
  return markdown.replace(
    BEFORE_SITE_PATH,
    (before) => inCode.has(index++) ? before : before + DEVTO_BASE_URL,
  )
}

/**
 * Builds the Dev.to API payload for a published cross-post. `canonical_url` is
 * the clean blog URL, with no UTM params — it is Dev.to's canonicalization
 * field, not a tracked link, so tagging it would point the canonical at a
 * URL that isn't the one search engines should treat as the source. The
 * body ends with {@linkcode firstPublishedLine}, whose link does carry the
 * `devto` channel's tags and `campaign` (the article's, see `docs/utm.md`).
 * Each interactive component tag becomes its generated Markdown fallback.
 * `coverImage`, the post's front matter site path, becomes `main_image` on
 * the production origin.
 */
export function buildDevToPayload(
  title: string,
  slug: string,
  bodyMarkdown: string,
  campaign: string = slug,
  coverImage?: string,
): DevToArticlePayload {
  const tagged = channelUrl(DEVTO_BASE_URL, `/blog/${slug}`, "devto", campaign)
  const payload: DevToArticlePayload = {
    article: {
      title,
      body_markdown: `${
        absolutizeSiteUrls(toDevToMarkdown(bodyMarkdown, tagged))
      }\n\n---\n\n${firstPublishedLine(tagged)}\n`,
      published: true,
      canonical_url: `${DEVTO_BASE_URL}/blog/${slug}`,
    },
  }
  if (coverImage) payload.article.main_image = `${DEVTO_BASE_URL}${coverImage}`
  return payload
}

/** The fields of one of my Dev.to articles that the lookup below reads. */
interface MyDevToArticle {
  id: number
  canonical_url: string | null
}

/**
 * Finds my Dev.to article whose `canonical_url` is `canonical`, published or
 * not, among the newest 1000 (`/articles/me/all`, one page). Throws when the
 * request fails or the answer is not a list, so the caller never mistakes a
 * failed lookup for "not on Dev.to yet" and makes a second article.
 */
async function findMyArticle(
  apiKey: string,
  canonical: string,
): Promise<MyDevToArticle | undefined> {
  const res = await fetch(`${DEVTO_API}/articles/me/all?per_page=1000`, {
    headers: { "api-key": apiKey, accept: "application/json" },
    signal: AbortSignal.timeout(DEVTO_TIMEOUT_MS),
  })
  if (!res.ok) {
    await res.body?.cancel()
    throw new Error(`listing my articles: ${res.status} ${res.statusText}`)
  }
  const list = await res.json()
  if (!Array.isArray(list)) {
    throw new Error("listing my articles: the answer is not a list")
  }
  return (list as MyDevToArticle[]).find((a) => a.canonical_url === canonical)
}

/**
 * Reads `DEVTO_API_KEY` from the environment or the local `.env.deploy`, which
 * is never uploaded to the server: the container does not need the key.
 */
export function devToApiKey(
  readDeployEnv: () => string = () => Deno.readTextFileSync(".env.deploy"),
  fromEnv: string | undefined = Deno.env.get("DEVTO_API_KEY"),
): string | undefined {
  if (fromEnv) return fromEnv
  try {
    return envValue(readDeployEnv(), "DEVTO_API_KEY")
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return undefined
    throw err
  }
}

/**
 * Publishes the post on Dev.to: creates the article, or updates the one that
 * already has its `canonical_url` (`PUT /articles/{id}`), published or not,
 * so running `publish:blog` twice never leaves two articles.
 *
 * Resolves to `true` once Dev.to accepted the article. Never throws: when
 * `DEVTO_API_KEY` is unset or a request fails it warns and resolves to
 * `false`. A failed lookup creates nothing, since creating then could be the
 * duplicate this function exists to prevent.
 */
export async function publishOnDevTo(
  title: string,
  slug: string,
  bodyMarkdown: string,
  campaign: string = slug,
  coverImage?: string,
  apiKey: string | undefined = devToApiKey(),
): Promise<boolean> {
  if (!apiKey) {
    console.warn(`  ⚠ DEVTO_API_KEY not set — not published on Dev.to`)
    return false
  }
  try {
    const payload = buildDevToPayload(
      title,
      slug,
      bodyMarkdown,
      campaign,
      coverImage,
    )
    const existing = await findMyArticle(apiKey, payload.article.canonical_url)
    const res = await fetch(
      existing
        ? `${DEVTO_API}/articles/${existing.id}`
        : `${DEVTO_API}/articles`,
      {
        method: existing ? `PUT` : `POST`,
        headers: {
          "api-key": apiKey,
          "content-type": `application/json`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(DEVTO_TIMEOUT_MS),
      },
    )
    await res.body?.cancel()
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    console.log(
      existing
        ? `  ✓ Dev.to article updated and published (id ${existing.id})`
        : `  ✓ Dev.to article published`,
    )
    return true
  } catch (err) {
    console.warn(`  ⚠ Dev.to publish failed: ${(err as Error).message}`)
    return false
  }
}
