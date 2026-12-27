/**
 * Blog post metadata, read from each post's own front matter (#191, #274).
 * `content/blog/<slug>.md` is the only place a post's title, dates, topic or
 * links are written: `lib/data.ts` re-exports the list this module builds, so
 * every page, feed and script that reads `blogArticles` sees the front matter.
 *
 * The files are read once, synchronously, when this module is first
 * imported, relative to the working directory — the same place
 * `routes/blog/[slug].tsx` reads each post's body from. The production image
 * copies `content/` next to `_fresh/`, and tests, scripts and the server all
 * run from the repository root.
 *
 * A malformed front matter block throws naming the file, so a typo fails the
 * first test that imports `lib/data.ts` instead of reaching a visitor.
 */
import { extract as extractYaml } from "@std/front-matter/yaml"
import { proof } from "./proof.ts"

/**
 * The topics, in the order `/blog` lists them: the three #191 decided, plus
 * Scars (Anton, 9 October 2026), posts about a mistake of mine and what I
 * changed after it, plus Developer craft (Anton, 13 November 2026, renamed
 * from "For developers" in #728), so a post written for developers ends with
 * the newsletter, not Book.
 */
export type TopicId =
  | "founders"
  | "developers"
  | "ai-mcp"
  | "self-hosting"
  | "scars"

export interface Topic {
  id: TopicId
  title: string
  /** `<title>` and `og:title` for `/blog/topic/<id>`. */
  seoTitle: string
  /** `<h1>` for `/blog/topic/<id>` when it differs from `title`. */
  h1?: string
  /** Lead paragraph on `/blog/topic/<id>` and its meta description. */
  intro: string
}

export const topics: Topic[] = [
  {
    id: "founders",
    title: "For founders",
    seoTitle: "For founders: MVP cost, hiring, AI-built apps — Anton Shubin",
    intro:
      "What to decide before and while you build: cost, scope, hiring, and whether your AI-built app is ready to launch.",
  },
  {
    id: "developers",
    title: "Developer craft",
    seoTitle: "Developer craft: patterns and components — Anton Shubin",
    intro:
      "Patterns and components from my own code, and the reasons behind them. The AI and MCP and Self-hosting posts are written for developers too.",
  },
  {
    id: "ai-mcp",
    title: "AI and MCP",
    seoTitle: "AI coding agents and MCP servers — Anton Shubin",
    intro:
      "How I run AI coding agents and what they cost, and how to add an MCP server, the part that lets AI assistants use your app.",
  },
  {
    id: "self-hosting",
    title: "Self-hosting",
    seoTitle: "Self-hosted CI, dashboards and tools — Anton Shubin",
    intro:
      "Running your own servers, and the open-source tools I built for it: CI, a dashboard, scheduling and tasks.",
  },
  {
    id: "scars",
    title: "Scars",
    seoTitle: "Scars: my mistakes and what I changed — Anton Shubin",
    h1: "Scars: my mistakes and what I changed",
    intro:
      "Things I got wrong in my own projects and agents, and what I changed after each one.",
  },
]

/** Looks a topic up by id and throws on a typo. */
export function topic(id: TopicId): Topic {
  const found = topics.find((t) => t.id === id)
  if (!found) throw new Error(`lib/blog-posts.ts: no topic "${id}"`)
  return found
}

/** One post's metadata, as its front matter declares it. */
export interface BlogArticle {
  /** The file name without `.md`, and the URL segment under `/blog/`. */
  slug: string
  title: string
  description: string
  /**
   * The TL;DR every post opens with: two to four short, plain claims a
   * skimming reader can act on (docs/voice.md "TL;DR"). Required, so a post
   * without one fails the build. Separate from `description`, which stays the
   * search snippet.
   */
  tldr: string[]
  /** `<title>` and `og:title` only, for a title too long for a search result. */
  seoTitle?: string
  readTime: number
  /** ISO date, `YYYY-MM-DD`. */
  publishedAt: string
  /** ISO date of the last significant edit; an archive note is not one. */
  updatedAt?: string
  topic: TopicId
  /** Listed under Archive on `/blog`, with a dated note at the top of the post. */
  archived?: boolean
  /** What changed since, added after the archive note's date line. */
  archiveNote?: string
  /** The slug of the current post that replaces this archived one, linked from its note. */
  supersededBy?: string
  /**
   * The tool the post is about, a slug in `lib/tools.ts`.
   * `lib/blog.ts`'s `relatedToolLink()` throws on a typo.
   */
  relatedTool?: string
  /** A `lib/catalog.ts` slug, checked through `catalogItem()`. */
  catalogSlug?: string
  youtubeVideoId?: string
  /**
   * The cover, a site path to a 1000×420 PNG under `static/img/`: a meme or
   * picture that sets the post's mood, not a cropped screenshot. Required.
   * `/blog` shows it on the post's row through the two WebP copies beside it,
   * and the post page shows the picture alone at its own shape, through the
   * two `cover-full` copies ({@linkcode coverWebp}, {@linkcode coverSize});
   * `scripts/devto.ts` sends the PNG as the Dev.to `main_image`, and the
   * newsletter mail shows its JPEG copy ({@linkcode coverMail}).
   */
  coverImage: string
  /**
   * The post's finding in one or two sentences, in Anton's voice
   * (docs/publishing.md). It opens the newsletter mail and the Dev.to
   * article, and can open a LinkedIn post. Required from
   * {@linkcode LETTER_FIELDS_FROM}; see {@linkcode postIntro}.
   */
  intro?: string
  /** The cover's alt text, read on the post page. Required. */
  coverAlt: string
  /**
   * The size of `cover-full.webp`, written as `"552x414"` in the front matter
   * (`scripts/blog-cover.sh` prints it): the post page sizes the cover from it,
   * so its box has its final size before the file loads.
   */
  coverSize: { width: number; height: number }
}

/**
 * The day #364 merged. A post published on or after it must carry `intro` or
 * the build fails; an older post falls back to its description
 * (`postIntro()`), so no old post is edited just to keep building.
 */
export const LETTER_FIELDS_FROM = "2026-10-02"

/** The post's intro: its `intro`, else its `description`. */
export function postIntro(article: BlogArticle): string {
  return article.intro ?? article.description
}

/**
 * The WebP copies of a cover PNG, which sit beside it: `full` is 1000×420,
 * `mid` 720×302 (a phone at about 1.75x density) and `small` 480×202, the
 * banner for `/blog`; `whole` (at most 1000px on a side) and `wholeSmall`
 * (480px wide, only for a `whole` wider than that) are the picture alone, for
 * the post page. `zoom` is the picture alone at the largest size we have (at
 * most 1000px on a side), for the lightbox only: the page never loads it.
 */
export function coverWebp(coverImage: string): {
  full: string
  small: string
  mid: string
  whole: string
  wholeSmall: string
  zoom: string
} {
  const base = coverImage.replace(/\.png$/, "")
  return {
    full: `${base}.webp`,
    small: `${base}-480.webp`,
    mid: `${base}-720.webp`,
    whole: `${base}-full.webp`,
    wholeSmall: `${base}-full-480.webp`,
    zoom: `${base}-zoom.webp`,
  }
}

/**
 * The mail's copy of a cover PNG, beside it: a JPEG, far lighter on a phone,
 * since some mail programs show no WebP.
 */
export function coverMail(coverImage: string): string {
  return coverImage.replace(/\.png$/, "-mail.jpg")
}

const TOPIC_IDS = new Set<string>(topics.map((t) => t.id))
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
/**
 * A cover's site path: under `/img/`, no `..`, a PNG (a format Dev.to accepts
 * and `scripts/strip-metadata.ts` cleans).
 */
const COVER_PATH = /^\/img\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.png$/
/** `coverSize`: width x height in pixels, as `scripts/blog-cover.sh` prints. */
const COVER_SIZE = /^([1-9]\d{1,3})x([1-9]\d{1,3})$/
/** How many lines a TL;DR may have (Anton, 30 September 2026). */
export const TLDR_MIN_LINES = 2
export const TLDR_MAX_LINES = 4
/** One line is one short sentence; longer is a paragraph, not a summary. */
export const TLDR_MAX_CHARS = 200
const KNOWN_KEYS = new Set([
  "title",
  "description",
  "tldr",
  "seoTitle",
  "readTime",
  "publishedAt",
  "updatedAt",
  "topic",
  "archived",
  "archiveNote",
  "supersededBy",
  "relatedTool",
  "catalogSlug",
  "youtubeVideoId",
  "coverImage",
  "intro",
  "coverAlt",
  "coverSize",
  // The post's UTM campaign, read by scripts/utm.ts (docs/utm.md).
  "utmCampaign",
])

/** Whether `path` names an existing file; a missing path is not an error. */
function isFile(path: string): boolean {
  try {
    return Deno.statSync(path).isFile
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return false
    throw err
  }
}

/**
 * Replaces each `{proof:<id>}` with that `lib/proof.ts` figure, so a title
 * that cites an Upwork number reads it from the one place it is written.
 */
export function fillProof(text: string): string {
  return text.replace(/\{proof:([a-z-]+)\}/g, (_m, id: string) => proof(id))
}

/**
 * Parses one post file into its metadata. Throws, naming `slug`, on a
 * missing or mistyped field and on any key this module does not know, so a
 * misspelt `updatedat` fails instead of being ignored.
 */
export function parseBlogArticle(
  slug: string,
  raw: string,
  staticDir = "static",
): BlogArticle {
  const where = `content/blog/${slug}.md`
  if (slug === "topic") {
    throw new Error(
      `${where}: slug "topic" is reserved for /blog/topic/<id> pages`,
    )
  }
  let attrs: Record<string, unknown>
  try {
    attrs = extractYaml<Record<string, unknown>>(raw).attrs ?? {}
  } catch (err) {
    throw new Error(`${where}: no readable front matter (${err})`)
  }
  for (const key of Object.keys(attrs)) {
    if (!KNOWN_KEYS.has(key)) {
      throw new Error(`${where}: unknown front matter field "${key}"`)
    }
  }
  const text = (key: string, required: boolean): string | undefined => {
    const value = attrs[key]
    if (value === undefined) {
      if (required) throw new Error(`${where}: "${key}" is missing`)
      return undefined
    }
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`${where}: "${key}" must be a non-empty string`)
    }
    return value
  }
  const date = (key: string, required: boolean): string | undefined => {
    const value = text(key, required)
    if (value !== undefined && !ISO_DATE.test(value)) {
      throw new Error(`${where}: "${key}" must be a YYYY-MM-DD date`)
    }
    return value
  }

  const readTime = attrs.readTime
  if (
    typeof readTime !== "number" || !Number.isInteger(readTime) ||
    readTime < 1
  ) {
    throw new Error(`${where}: "readTime" must be a whole number of minutes`)
  }
  const topicId = text("topic", true)!
  if (!TOPIC_IDS.has(topicId)) {
    throw new Error(
      `${where}: topic "${topicId}" is not one of ${[...TOPIC_IDS].join(", ")}`,
    )
  }
  if (attrs.archived !== undefined && typeof attrs.archived !== "boolean") {
    throw new Error(`${where}: "archived" must be true or false`)
  }
  const archived = attrs.archived === true
  const archiveNote = text("archiveNote", false)
  if (archiveNote && !archived) {
    throw new Error(`${where}: "archiveNote" needs "archived: true"`)
  }
  const supersededBy = text("supersededBy", false)
  if (supersededBy && !archived) {
    throw new Error(`${where}: "supersededBy" needs "archived: true"`)
  }

  const tldr = attrs.tldr
  if (tldr === undefined) throw new Error(`${where}: "tldr" is missing`)
  if (
    !Array.isArray(tldr) || tldr.length < TLDR_MIN_LINES ||
    tldr.length > TLDR_MAX_LINES
  ) {
    throw new Error(
      `${where}: "tldr" must be a list of ${TLDR_MIN_LINES} to ${TLDR_MAX_LINES} lines`,
    )
  }
  for (const line of tldr) {
    if (typeof line !== "string" || line.trim() === "") {
      throw new Error(`${where}: every "tldr" line must be a non-empty string`)
    }
    if (line.length > TLDR_MAX_CHARS) {
      throw new Error(
        `${where}: a "tldr" line is over ${TLDR_MAX_CHARS} characters: "${line}"`,
      )
    }
  }

  const coverImage = text("coverImage", true)!
  if (!COVER_PATH.test(coverImage)) {
    throw new Error(
      `${where}: "coverImage" must be a /img/... path to a .png file`,
    )
  }
  const coverAlt = text("coverAlt", true)!
  const size = COVER_SIZE.exec(text("coverSize", true)!)
  if (!size) {
    throw new Error(`${where}: "coverSize" must be "<width>x<height>"`)
  }
  const coverSize = { width: Number(size[1]), height: Number(size[2]) }
  const { wholeSmall, ...webp } = coverWebp(coverImage)
  // A cover 480px wide or less is its own small copy: the post page and
  // scripts/blog-cover.sh skip `wholeSmall` then (#604).
  const coverFiles = [
    coverImage,
    coverMail(coverImage),
    ...Object.values(webp),
  ]
  if (coverSize.width > 480) coverFiles.push(wholeSmall)
  for (const path of coverFiles) {
    if (!isFile(`${staticDir}${path}`)) {
      throw new Error(
        `${where}: cover ${path} is not a file under ${staticDir}/`,
      )
    }
  }

  const publishedAt = date("publishedAt", true)!
  const intro = text("intro", false)
  if (publishedAt >= LETTER_FIELDS_FROM && intro === undefined) {
    throw new Error(
      `${where}: "intro" is missing; a post published on or after ${LETTER_FIELDS_FROM} needs it`,
    )
  }

  const article: BlogArticle = {
    slug,
    title: fillProof(text("title", true)!),
    description: fillProof(text("description", true)!),
    tldr: tldr.map((line: string) => fillProof(line.trim())),
    readTime,
    publishedAt,
    topic: topicId as TopicId,
    coverImage,
    coverAlt,
    coverSize,
  }
  const optional = {
    seoTitle: text("seoTitle", false),
    updatedAt: date("updatedAt", false),
    archiveNote,
    supersededBy,
    relatedTool: text("relatedTool", false),
    catalogSlug: text("catalogSlug", false),
    youtubeVideoId: text("youtubeVideoId", false),
    intro: intro === undefined ? undefined : fillProof(intro),
  }
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined) {
      ;(article as unknown as Record<string, unknown>)[key] = key === "seoTitle"
        ? fillProof(value)
        : value
    }
  }
  if (archived) article.archived = true
  return article
}

/**
 * Newest first by `publishedAt`; posts published the same day keep a stable
 * order by slug, so every page and feed lists them the same way.
 */
export function byNewest(a: BlogArticle, b: BlogArticle): number {
  if (a.publishedAt !== b.publishedAt) {
    return a.publishedAt < b.publishedAt ? 1 : -1
  }
  return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0
}

/** Reads every `*.md` file in `dir` and returns the posts, newest first. */
export function loadBlogArticles(dir = "content/blog"): BlogArticle[] {
  const articles: BlogArticle[] = []
  for (const entry of Deno.readDirSync(dir)) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue
    const slug = entry.name.slice(0, -".md".length)
    articles.push(
      parseBlogArticle(slug, Deno.readTextFileSync(`${dir}/${entry.name}`)),
    )
  }
  return articles.sort(byNewest)
}
