import type postgres from "postgres"
import { extract } from "@std/front-matter/yaml"
import { fromFileUrl, join } from "@std/path"
import type { FileSystemPort } from "@spy4x/platform/server"
import { createLogger, type Logger } from "@spy4x/platform/universal/logger"
import { BLOG_COVER_ALT_MAX_LENGTH, parseBlogPostFields } from "@domain/blog"
import { queueDueBlogJobs } from "./blog-publish-job.ts"
import { type SeedPost, writeSeedPosts } from "./seed-posts.ts"

/**
 * The posts of the old website, kept as it wrote them (`old-posts/`), and the import that puts
 * them in the blog: at their old addresses and dates, already settled for the newsletter and
 * Dev.to, so none is mailed or cross-posted again. `deno task blog:import` runs it. Each file is
 * imported once: a later run takes only new files, and a file edited since does not change its post.
 *
 * @module
 */

/** The folder of the old website's post files, next to this module. */
export const OLD_POSTS_DIR = fromFileUrl(new URL(`./old-posts/`, import.meta.url))

const AUTHOR = { name: `Anton Shubin`, url: `https://antonshubin.com` }

/** The old site's topic ids and their titles: the new blog's topic is the title. */
export const OLD_TOPICS: Record<string, string> = {
  founders: `For founders`,
  developers: `Developer craft`,
  "ai-mcp": `AI and MCP`,
  "self-hosting": `Self-hosting`,
  scars: `Scars`,
}

/** The values of the old site's `{proof:<id>}` placeholders that its posts use. */
const PROOF: Record<string, string> = { projects: `80+` }

interface Tool {
  name: string
  repo?: string
  live?: { label: string; href: string }
}

/** The tools a post's `relatedTool` names, as the old site linked them under the title. */
export const OLD_TOOLS: Record<string, Tool> = {
  "caldav-mcp": { name: `caldav-mcp`, repo: `spy4x/caldav-mcp` },
  "caldav-tasks-web": { name: `caldav-tasks-web`, repo: `spy4x/caldav-tasks-web` },
  dotfiles: { name: `My AI agent workflow` },
  issuemill: {
    name: `Issuemill`,
    live: { label: `See issuemill.com`, href: `https://issuemill.com` },
  },
  mig: {
    name: `mig`,
    repo: `spy4x/mig`,
    live: { label: `Open my live booking page`, href: `/book` },
  },
  oko: {
    name: `oko`,
    repo: `spy4x/oko`,
    live: { label: `Open the live dashboard`, href: `https://dash.antonshubin.com` },
  },
  "preact-components": {
    name: `preact-components`,
    repo: `spy4x/preact-components`,
    live: { label: `Open the live UI guide`, href: `https://ui.antonshubin.com` },
  },
  rostok: { name: `rostok`, repo: `spy4x/rostok` },
  seed: {
    name: `Seed`,
    repo: `spy4x/seed`,
    live: { label: `Open the live demo`, href: `https://app.seedsaas.com` },
  },
  zond: { name: `zond`, repo: `spy4x/zond` },
}

/** A post file of the old site, read: what the loader writes, and its "updated" date. */
export interface OldPost extends SeedPost {
  updatedAt: Date | null
}

/** A `YYYY-MM-DD` day at noon UTC, so it reads as the same day in every zone near it. */
function day(file: string, key: string, value: unknown): Date {
  const date = value instanceof Date ? value.toISOString().slice(0, 10) : value
  if (typeof date !== `string` || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${file}: ${key}: a date as YYYY-MM-DD`)
  }
  return new Date(`${date}T12:00:00Z`)
}

/**
 * The lines the old site drew between a post's title and its text, as Markdown: the note of an
 * archived post, with the post that replaces it, and the links of the tool the post is about.
 */
function notes(
  attrs: Record<string, unknown>,
  publishAt: Date,
  titleOf: (slug: string) => string,
  file: string,
): string[] {
  const lines: string[] = []
  if (attrs.archived === true) {
    const month = new Intl.DateTimeFormat(`en-US`, {
      month: `long`,
      year: `numeric`,
      timeZone: `UTC`,
    }).format(publishAt)
    const next = attrs.supersededBy as string | undefined
    lines.push(
      [
        `> Written in ${month}. Kept as written.`,
        attrs.archiveNote as string | undefined,
        next && `The current post: [${titleOf(next)}](/blog/${next}).`,
      ].filter(Boolean).join(` `),
    )
  }
  if (attrs.relatedTool !== undefined) {
    const slug = String(attrs.relatedTool)
    const tool = OLD_TOOLS[slug]
    if (!tool) throw new Error(`${file}: relatedTool: no tool "${slug}"`)
    lines.push(
      [
        `The tool: [${tool.name}](/tools/${slug})`,
        tool.live && `[${tool.live.label}](${tool.live.href})`,
        tool.repo && `Code: [github.com/${tool.repo}](https://github.com/${tool.repo})`,
      ].filter(Boolean).join(` · `),
    )
  }
  return lines
}

/** Reads every old post file of `dir`, in slug order. Throws, naming the file, on a bad one. */
export async function readOldPosts(
  fs: Pick<FileSystemPort, `readDir` | `readText`>,
  dir = OLD_POSTS_DIR,
): Promise<OldPost[]> {
  const names = (await fs.readDir(dir)).map((entry) => entry.name)
    .filter((name) => name.endsWith(`.md`)).sort()
  const files = await Promise.all(names.map(async (file) => {
    const { attrs, body } = extract<Record<string, unknown>>((await fs.readText(join(dir, file)))!)
    return { file, slug: file.replace(/\.md$/, ``), attrs, body }
  }))
  const titles = new Map(files.map(({ slug, attrs }) => [slug, String(attrs.title)]))
  const titleOf = (slug: string) => {
    const title = titles.get(slug)
    if (title === undefined) throw new Error(`supersededBy: no post "${slug}"`)
    return title
  }

  return files.map(({ file, slug, attrs, body }) => {
    const text = (key: string) =>
      attrs[key] === undefined ? null : String(attrs[key]).replace(
        /\{proof:([a-z-]+)\}/g,
        (_, id: string) => {
          if (!PROOF[id]) throw new Error(`${file}: ${key}: no proof figure "${id}"`)
          return PROOF[id]
        },
      )
    const publishAt = day(file, `publishedAt`, attrs.publishedAt)
    const topic = OLD_TOPICS[String(attrs.topic)]
    if (!topic) throw new Error(`${file}: topic: no topic "${attrs.topic}"`)
    const coverAlt = (text(`coverAlt`) ?? ``).trim()
    if (!coverAlt || Array.from(coverAlt).length > BLOG_COVER_ALT_MAX_LENGTH) {
      throw new Error(`${file}: coverAlt: 1 to ${BLOG_COVER_ALT_MAX_LENGTH} characters`)
    }
    const fields = parseBlogPostFields({
      slug,
      language: `en`,
      title: text(`title`) ?? ``,
      seoTitle: text(`seoTitle`),
      description: text(`description`) ?? ``,
      tldr: (attrs.tldr as string[] | undefined) ?? [],
      topic,
      coverUrl: null,
      coverAlt: null,
      authorUrl: AUTHOR.url,
      intro: text(`intro`),
      relatedFeature: null,
      bodyMd: [...notes(attrs, publishAt, titleOf, file), body.trim()].join(`\n\n`) + `\n`,
      translationOf: null,
    })
    return {
      file,
      fields: { ...fields, coverAlt },
      translationOf: null,
      author: AUTHOR.name,
      publishAt,
      newsletter: false,
      devto: false,
      // The website draws it from `static/img/blog/<slug>/`, not from the Seed covers folder.
      coverFile: `${slug}.webp`,
      updatedAt: attrs.updatedAt === undefined ? null : day(file, `updatedAt`, attrs.updatedAt),
    }
  })
}

/**
 * Writes the old posts into the blog, each with its "updated" date, and answers how many posts it
 * created. Each file is imported once: `blog_imported_posts` remembers its name, so a later run
 * leaves its post as it is, even one since edited, unpublished, renamed or deleted. None is queued for the newsletter, Dev.to or a social account: each arrives live and
 * already settled. An operator's own post holding a slug stays, with a warning.
 */
export async function importOldPosts(
  sql: postgres.Sql,
  options: {
    fs: Pick<FileSystemPort, `readDir` | `readText`>
    dir?: string
    now?: Date
    log?: Logger
  },
): Promise<number> {
  const posts = await readOldPosts(options.fs, options.dir)
  const log = options.log ?? createLogger({ fields: { service: `blog` } })
  const written = await sql.begin(async (tx) => {
    const imported = await tx<{ slug: string }[]>`SELECT slug FROM blog_imported_posts`
    const done = new Set(imported.map((row) => row.slug))
    const fresh = posts.filter((post) => !done.has(post.fields.slug))
    const count = await writeSeedPosts(tx, fresh, options.now ?? new Date(), log)
    for (const { fields, updatedAt } of fresh) {
      // The loader of post files has no such column.
      await tx`
        UPDATE blog_posts SET content_updated_at = ${updatedAt}
        WHERE slug = ${fields.slug} AND author_id IS NULL
      `
    }
    // A file skipped for an operator's own post is not recorded, so a later run takes it.
    await tx`
      INSERT INTO blog_imported_posts (slug)
      SELECT slug FROM blog_posts
      WHERE slug = ANY(${fresh.map((post) => post.fields.slug)}) AND author_id IS NULL
    `
    return count
  })
  await queueDueBlogJobs(sql)
  return written
}
