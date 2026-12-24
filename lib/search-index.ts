/**
 * Prebuilt site-search index (`@spy4x/search`) shared by `/search.json`,
 * the no-JS `/search` page and the 404 page's closest matches.
 *
 * Every entry comes from the same data modules `lib/sitemap.ts` and
 * `routes/llms.txt.ts` read (`lib/pages.ts`, `lib/data.ts`, `lib/work.ts`,
 * `lib/catalog.ts`, `lib/tools.ts`). Markdown bodies are read from
 * `content/blog/<slug>.md` with the same heading `slugify()` logic as
 * `lib/markdown.ts`, so section anchors always match rendered post headings.
 */
import { extract as extractYaml } from "@std/front-matter/yaml"
import { Marked, type Tokens } from "marked"
import { createIndex, type SearchEntry, type SearchIndex } from "@spy4x/search"
import { corePages } from "./pages.ts"
import { blogArticles, hackathons } from "./data.ts"
import { postHref } from "./blog.ts"
import { workHref, workProjects } from "./work.ts"
import { catalogItems, priceLabel } from "./catalog.ts"
import { tools } from "./tools.ts"
import { slugify } from "./markdown.ts"
import { PAGE_DESCRIPTIONS } from "./page-descriptions.ts"
import { NOT_A_FIT } from "./how-i-work.ts"

/** Group ordering shared between the palette and the index. */
export const SEARCH_GROUPS = [
  "Work",
  "Services",
  "Writing",
  "Tools",
  "Pages",
  "Sections",
] as const

/**
 * Plain-text cap per blog section: a phrase is found only if it opens a section
 * (or sits in a post's first `BODY_TEXT_LIMIT` characters). 60 puts gzipped
 * `/search.json` at about 94 KB of its 100 KB budget. Lower it when a new post
 * pushes the file over: `test/search.test.ts` fails then.
 */
const SECTION_TEXT_LIMIT = 60

/** Plain-text cap for work / catalog / tool / post descriptions. */
const BODY_TEXT_LIMIT = 350

const MONTH_YEAR = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

function formatMonthYear(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "" : MONTH_YEAR.format(date)
}

/** Strips Markdown and HTML tags down to single-spaced plain text. */
export function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function capText(text: string, limit: number): string {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  const space = cut.lastIndexOf(" ")
  return (space > limit * 0.6 ? cut.slice(0, space) : cut).trim()
}

interface ParsedSection {
  depth: 2 | 3
  id: string
  heading: string
  text: string
}

/**
 * Extracts `h2` and `h3` sections from a post's markdown body using the same
 * `slugify()` and duplicate-id counter as `lib/markdown.ts`.
 */
function extractSections(body: string): ParsedSection[] {
  const marked = new Marked()
  const tokens = marked.lexer(body)
  const headingIds = new Map<string, number>()
  const sections: ParsedSection[] = []
  let current: ParsedSection | null = null
  let buf: string[] = []

  const flush = () => {
    if (current) {
      current.text = capText(
        stripMarkdown(buf.join(" ")),
        SECTION_TEXT_LIMIT,
      )
      sections.push(current)
    }
    buf = []
  }

  const uniqueId = (base: string): string => {
    const seen = headingIds.get(base) ?? 0
    headingIds.set(base, seen + 1)
    return seen === 0 ? base : `${base}-${seen + 1}`
  }

  for (const token of tokens) {
    if (token.type === "heading" && (token.depth === 2 || token.depth === 3)) {
      flush()
      const headingToken = token as Tokens.Heading
      const heading = stripMarkdown(headingToken.text)
      if (!heading) {
        current = null
        continue
      }
      const id = uniqueId(slugify(heading))
      current = { depth: token.depth, id, heading, text: "" }
      continue
    }
    if (!current) continue
    if (token.type !== "code") buf.push(token.raw)
  }
  flush()
  return sections
}

function readPostBody(slug: string): string {
  try {
    const raw = Deno.readTextFileSync(`content/blog/${slug}.md`)
    return extractYaml(raw).body
  } catch {
    return ""
  }
}

/** Builds every `SearchEntry` for the site from the canonical data modules. */
export function buildSearchEntries(): SearchEntry[] {
  const entries: SearchEntry[] = []

  // Core pages (skipping /privacy, /pay and empty /hackathons via lib/pages.ts).
  for (const page of corePages) {
    if (!page.search) continue
    entries.push({
      id: `page:${page.path}`,
      label: page.search.title,
      detail: PAGE_DESCRIPTIONS[page.path as keyof typeof PAGE_DESCRIPTIONS],
      aliases: page.search.aliases,
      keywords: page.search.keywords,
      ...(page.path === "/how-i-work" ? { text: NOT_A_FIT.join(" ") } : {}),
      group: "Pages",
      href: page.path,
    })
  }

  // Client work & case studies.
  for (const project of workProjects()) {
    if (!project.slug) continue
    entries.push({
      id: `work:${project.slug}`,
      label: project.title,
      detail: project.outcome ?? project.madeForName ?? project.kind,
      keywords: [
        ...(project.tags ?? []),
        ...(project.kind ? [project.kind] : []),
        ...(project.role ? [project.role] : []),
        ...(project.madeForName ? [project.madeForName] : []),
      ],
      text: capText(stripMarkdown(project.description), BODY_TEXT_LIMIT),
      group: "Work",
      href: workHref(project.slug),
    })
  }

  // Services / catalog items.
  for (const item of catalogItems) {
    const extras = (item.alsoCovers ?? []).map((c) => `${c.title} ${c.desc}`)
    entries.push({
      id: `service:${item.slug}`,
      label: item.shortTitle,
      detail: `${priceLabel(item)} · ${item.summary}`,
      aliases: item.searchAliases,
      keywords: [
        ...(item.searchKeywords ?? []),
        ...item.tech,
        item.category,
      ],
      text: capText(
        [item.desc, ...item.includes, ...extras].join(" "),
        BODY_TEXT_LIMIT,
      ),
      group: "Services",
      href: `/catalog/${item.slug}`,
    })
  }

  // Open-source tools.
  for (const tool of tools) {
    entries.push({
      id: `tool:${tool.slug}`,
      label: tool.name,
      detail: tool.job,
      keywords: [
        tool.kind,
        ...(tool.programmingLanguage ? [tool.programmingLanguage] : []),
        ...(tool.runtime ? [tool.runtime] : []),
        ...(tool.packages ?? []),
        ...(tool.repo ? [tool.repo] : []),
      ],
      text: capText(
        stripMarkdown([tool.summary, tool.usedFor ?? ""].join(" ")),
        BODY_TEXT_LIMIT,
      ),
      group: "Tools",
      href: `/tools/${tool.slug}`,
    })
  }

  // Blog articles and their h2/h3 sections.
  for (const article of blogArticles) {
    const when = formatMonthYear(article.publishedAt)
    const href = postHref(article.slug)
    const body = readPostBody(article.slug)
    const sections = extractSections(body)
    const bodyPreview = capText(stripMarkdown(body), BODY_TEXT_LIMIT)

    entries.push({
      id: `post:${article.slug}`,
      label: article.title,
      detail: when ? `${when} · ${article.description}` : article.description,
      keywords: [article.topic],
      text: bodyPreview,
      group: "Writing",
      href,
    })

    for (const section of sections) {
      if (!section.id) continue
      entries.push({
        id: `section:${article.slug}#${section.id}`,
        label: section.heading,
        detail: `in ${article.title}`,
        ...(section.text
          ? { text: section.text }
          : {}),
        group: "Sections",
        href: `${href}#${section.id}`,
      })
    }
  }

  // Hackathons (only when non-empty).
  for (const h of hackathons) {
    entries.push({
      id: `hackathon:${h.slug}`,
      label: h.title,
      detail: h.description,
      group: "Work",
      href: `/hackathons/${h.slug}`,
    })
  }

  return entries
}

let cachedIndex: SearchIndex | null = null
let cachedJson: string | null = null

/** Cached server-side `@spy4x/search` index built from canonical site data. */
export function getSearchIndex(): SearchIndex {
  cachedIndex ??= createIndex(buildSearchEntries())
  return cachedIndex
}

/** Cached `JSON.stringify(getSearchIndex())` payload served by `/search.json`. */
export function getSearchIndexJson(): string {
  cachedJson ??= JSON.stringify(getSearchIndex())
  return cachedJson
}
