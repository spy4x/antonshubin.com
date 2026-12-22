import { ROLE } from "./home.ts"
import { archiveProjects, highlightProjects, type Project, projectShortName } from "./projects.ts"
import {
  projectTestimonials,
  type RepeatClients,
  repeatClients,
  repeatClientsLine,
  type Testimonial,
} from "./testimonials.ts"

/** The small words the `/work` page prints around its data. */
export const WORK_WORDS = {
  heading: `Client work`,
  /** The breadcrumb's name for this page, as the old site's BreadcrumbList had it. */
  crumb: `Work`,
  highlights: `Highlights`,
  archive: `Archive`,
  hiredAgain: `Hired again`,
  company: `The company:`,
  dash: ` — `,
  services: `Services and prices`,
  howIWork: `How I work`,
  infrastructure: `Infrastructure`,
  tools: `My own open-source tools`,
} as const

/** The `/work` page's title: the old website's, in English only. */
export const WORK_TITLE = `Client work and case studies — Anton Shubin`

/** The `/work` page's head: its title and a description counted from the data. */
export function workHead(): { title: string; description: string } {
  return { title: WORK_TITLE, description: metaDescription(workDescription(ROLE)) }
}

/** The day the `/work` page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const WORK_UPDATED = `2026-12-20`

/** The section's index path; every work URL starts with it. */
export const WORK_PATH = `/work`

/** A project page's path: `/work/<slug>`. */
export function workHref(slug: string): string {
  return `${WORK_PATH}/${slug}`
}

/** Text up to and including the first full stop and space: a one-line summary of a longer text. */
export function firstSentence(text: string): string {
  const end = text.indexOf(`. `)
  return end === -1 ? text : text.slice(0, end + 1)
}

/** The line under a project's name: its `outcome`, or the first sentence of its description. */
export function projectLead(p: Project): string {
  return p.outcome ?? firstSentence(p.description.replace(/\s+/g, ` `))
}

/**
 * `text` with its white space collapsed, cut to at most `max` characters at a word boundary, with
 * an ellipsis marking a cut: for a `<meta name="description">`. A cut that lands at the end of a
 * sentence keeps the sentence's own stop instead.
 */
export function metaDescription(text: string, max = 155): string {
  const flat = text.replace(/\s+/g, ` `).trim()
  if (flat.length <= max) return flat
  const room = flat.slice(0, max - 1)
  const space = room.lastIndexOf(` `)
  const cut = space > 0 ? room.slice(0, space) : room
  if (/[.!?]$/.test(cut)) return cut
  return `${cut.replace(/[\s,;:—–-]+$/, ``)}…`
}

/** One archive row: the project and the first of its visible reviews, if any. */
export interface ArchiveEntry {
  project: Project
  review?: Testimonial
}

/** The two sections of `/work`: highlights first, then the archive. */
export interface ClientWork {
  highlights: Project[]
  archive: ArchiveEntry[]
}

/**
 * The client work `/work` lists. Highlights keep their order; the archive is every other project,
 * newest first, with its first review.
 */
export function clientWork(): ClientWork {
  return {
    highlights: highlightProjects(),
    archive: archiveProjects().map((project) => ({
      project,
      review: projectTestimonials(project.slug)[0],
    })),
  }
}

/** The status a project shows: live, offline or archived, never colour alone. */
export type ProjectStatus = "live" | "offline" | "archived"

/**
 * A project's status from its data: archived, offline when its site is gone, live when it links
 * its own product. A link with its own label is not a running product: a published report, or a
 * coming-soon page.
 */
export function projectStatus(project: Project): ProjectStatus | null {
  if (project.archived) return `archived`
  if (project.externalURL && project.externalURLDead) return `offline`
  if (project.externalURL && !project.externalURLLabel) return `live`
  return null
}

/** A span of years, from the first to the last, or `now` while one runs. */
export interface YearSpan {
  from: number
  to: number | "now"
}

/** The years `list` covers, read from each project's `period`. */
export function yearSpan(list: Project[]): YearSpan {
  const periods = list.flatMap((p) => p.period ? [p.period] : [])
  if (periods.length === 0) throw new Error(`yearSpan: no project has a period`)
  const from = Math.min(...periods.map((p) => p.from))
  if (periods.some((p) => p.ongoing)) return { from, to: `now` }
  return { from, to: Math.max(...periods.map((p) => p.to ?? p.from)) }
}

/** `2014–2023`, or `2024` when the span is one year. */
export function formatYearSpan(span: YearSpan): string {
  return span.to === span.from ? `${span.from}` : `${span.from}–${span.to}`
}

/** Every client project `/work` lists, in page order: highlights, then the archive. */
export function clientWorkInOrder(work: ClientWork = clientWork()): Project[] {
  return [...work.highlights, ...work.archive.map((e) => e.project)]
}

/** The line under the `/work` lead: `<role> · 12 client projects, 2014–now`, counted from the data. */
export function workScopeLine(role: string, work = clientWork()): string {
  const list = clientWorkInOrder(work)
  return `${role} · ${list.length} client projects, ${formatYearSpan(yearSpan(list))}`
}

/**
 * The `/work` meta description: the role, the count and span, and up to the first four highlights
 * by name. Names drop from the end until the sentence fits in `max` characters, so a search result
 * never cuts it mid-word.
 */
export function workDescription(role: string, work = clientWork(), max = 155): string {
  const list = clientWorkInOrder(work)
  const scope = `${role}. ${list.length} client projects, ${formatYearSpan(yearSpan(list))}`
  const tail = `: what I built and what happened.`
  const names = work.highlights.slice(0, 4).map(projectShortName)
  for (let n = names.length; n > 0; n--) {
    const shown = names.slice(0, n)
    const listed = n > 1 ? `${shown.slice(0, -1).join(`, `)} and ${shown[n - 1]}` : shown[0]
    const text = `${scope}, including ${listed}${tail}`
    if (text.length <= max) return text
  }
  return `${scope}${tail}`
}

/**
 * The sentence under the Archive heading: what the list is, and how many of its products are no
 * longer online, counted from the data.
 */
export function archiveFrame(archive: ArchiveEntry[]): string {
  const offline = archive.filter((e) => projectStatus(e.project) === `offline`).length
  const first = `Earlier client work, newest first.`
  if (offline === 0) return first
  return `${first} ${offline} of these ${archive.length} projects ${
    offline === 1 ? `is` : `are`
  } no longer online.`
}

/**
 * The slugs of the projects whose client hired Anton again: a client who signed more than one
 * contract on the project, or the follow-on product a reviewed founder hired him for.
 */
export function hiredAgainSlugs(r: RepeatClients = repeatClients()): string[] {
  return [
    ...r.rehiredOnSameProject.map((p) => p.slug),
    ...r.followOn.map((x) => x.to.slug),
  ]
}

/** A run of the repeat-clients line: plain text, or a project name to link. */
export interface LineSegment {
  text: string
  slug?: string
}

/**
 * The repeat-clients line cut into runs, with every project name it mentions marked by its slug,
 * so `/work` can link each name to its page. Joining the runs' text gives the line back unchanged.
 */
export function repeatClientsSegments(r: RepeatClients = repeatClients()): LineSegment[] {
  const line = repeatClientsLine(r)
  const named = [...r.rehiredOnSameProject, ...r.followOn.flatMap((x) => [x.from, x.to])]
  const bySlug = new Map(named.map((p) => [projectShortName(p), p.slug]))
  const names = [...bySlug.keys()].sort((a, b) => b.length - a.length)
  if (names.length === 0) return [{ text: line }]
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, `\\$&`))
  const pattern = new RegExp(`(${escaped.join(`|`)})`)
  return line.split(pattern).filter(Boolean).map((text) =>
    bySlug.has(text) ? { text, slug: bySlug.get(text) } : { text }
  )
}
