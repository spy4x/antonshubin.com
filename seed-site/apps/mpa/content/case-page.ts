// What a client case page (`/work/<slug>`) says about its project beyond the raw data: the
// headline, the `<title>`, the meta description, the top line, the hero picture. Every word comes
// from `content/projects.ts`; this file only arranges it, so nothing here is new copy.
import { SITE_NAME } from "../brand.ts"
import {
  archiveProjects,
  formatPeriod,
  highlightProjects,
  type Project,
  projectScreenshots,
  projectShortName,
  requireProject,
} from "./projects.ts"
import { FOLLOW_ON_HIRES } from "./testimonials.ts"

/** The longest `<title>` that still keeps the site name after it. */
export const TITLE_MAX = 60

/** The longest meta description a case page has; it is never cut mid-way. */
export const CASE_DESCRIPTION_MAX = 155

/** What follows a page's own title when it fits within `TITLE_MAX`. */
const SITE_SUFFIX = ` · ${SITE_NAME}`

/** The small words a case page prints around its data. */
export const CASE_WORDS = {
  back: `Work`,
  built: `What I built`,
  stack: `How it is built`,
  more: `More client work`,
  allWork: `All client work`,
  sameFounder: `The same founder, twice`,
  screenshots: `Screenshots`,
  facts: `Project facts`,
  client: `Client`,
  role: `Role`,
  when: `When`,
  status: `Status`,
  link: `Link`,
  liveSite: `Live site`,
  said: (name: string | undefined): string => name ? `What ${name} said` : `What the client said`,
  building: (name: string): string => `Building something like ${name}?`,
  see: (name: string): string => `See ${name}`,
  howIWork: `How I work`,
  previous: `Previous screenshot`,
  next: `Next screenshot`,
  close: `Close`,
  counter: (position: number, total: number): string => `${position} / ${total}`,
} as const

/** A figure with its noun: "200 lamp poles", "10 countries", "200K+ users". */
const FIGURE = /\d[\d.,]*[Kk]?\+?\s+\p{L}+(?:\s\p{L}+)?/gu

/**
 * The projects that have a page of their own (`routes/work/<slug>.tsx`). The generic route answers
 * for no slug in this list: a page whose own route has not landed yet is a 404 until it does, and
 * once it lands its route is matched first.
 */
export const CUSTOM_CASE_SLUGS: readonly string[] = [
  `connectful`,
  `corecircle`,
  `foodrazor`,
  `roley`,
  `smartlite`,
  `sogroya`,
  `truth-or-dare`,
]

/** The project the generic case page shows for `slug`: none for an unknown slug or a custom page. */
export function genericCaseProject(slug: string | undefined): Project | undefined {
  if (!slug || CUSTOM_CASE_SLUGS.includes(slug)) return undefined
  return [...highlightProjects(), ...archiveProjects()].find((p) => p.slug === slug)
}

/** `text` with its first letter in upper case, for a `kind` on a line of its own. */
export function upperFirst(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}

/** The product's name and what it is: "SmartLite: real-time IoT control for about 200 lamp poles". */
export function projectHeadline(p: Project): string {
  return p.kind ? `${p.title}: ${p.kind}` : p.title
}

/** Whether `kind` states a figure ("about 200 lamp poles") that `text` already says. */
function kindRepeatsFigure(p: Project, text: string): boolean {
  return (p.kind?.match(FIGURE) ?? []).some((f) => text.includes(f))
}

/**
 * The page's `<title>`: the headline and the site name when both fit in `TITLE_MAX`, else the
 * headline alone, so a search result always says what the product is.
 */
export function caseTitle(p: Project): string {
  const headline = projectHeadline(p)
  const full = `${headline}${SITE_SUFFIX}`
  return full.length <= TITLE_MAX ? full : headline
}

/** "For Yumetronics · 2024–now", or "Client work · 2017" for a project with no named client. */
export function caseTopLine(p: Project): string {
  const when = p.period ? ` · ${formatPeriod(p.period)}` : ``
  return p.madeForName ? `For ${p.madeForName}${when}` : `Client work${when}`
}

/** `text` ending in sentence punctuation. */
function sentence(text: string): string {
  const flat = text.replace(/\s+/g, ` `).trim()
  return /[.!?]$/.test(flat) ? flat : `${flat}.`
}

/**
 * The page's meta description: the outcome first, then what the product is (the description's
 * first sentence, or `kind` when that sentence does not fit beside the outcome), who it was built
 * for and when, then the description's other sentences in order. A part that would pass
 * `CASE_DESCRIPTION_MAX` is left out whole and the next one is tried, so the text is never cut
 * inside a sentence. A sentence about the screenshots is left out (a search result shows none),
 * and so is a `kind` that repeats a figure the outcome already states ("about 200 lamp poles").
 */
export function caseDescription(p: Project): string {
  const when = p.period ? `, ${formatPeriod(p.period)}` : ``
  const outcome = p.outcome && sentence(p.outcome)
  const [first, ...rest] = p.description.replace(/\s+/g, ` `).trim()
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !/\bscreenshots?\b/i.test(s))
  const repeats = kindRepeatsFigure(p, outcome ?? ``)
  const product = p.kind && `${outcome ?? ``} ${first}`.length > CASE_DESCRIPTION_MAX
    ? (repeats ? undefined : sentence(upperFirst(p.kind)))
    : first
  const parts = [
    outcome,
    product,
    p.madeForName && `Built for ${p.madeForName}${when}.`,
    ...rest,
  ].filter((part): part is string => Boolean(part))
  let text = ``
  for (const part of parts) {
    const next = text ? `${text} ${part}` : part
    if (next.length <= CASE_DESCRIPTION_MAX && !text.includes(part)) text = next
  }
  return text
}

/** The case page's first picture: the first screenshot, as the file browsers load. */
export interface HeroShot {
  src: string
  alt: string
  width?: number
  height?: number
  /** Other widths of the picture, as an `<img srcset>`. */
  srcset?: string
  /** A bare phone screen (its file name ends in `-mobile`), drawn in a phone frame. */
  phone: boolean
  /** Taller than wide: the hero keeps it narrow so it never towers over the title. */
  portrait: boolean
}

/**
 * The hero picture: the project's first screenshot, sized from `screenshotSize` or `heroSize`.
 * Only a bare phone screen gets the phone frame: a store graphic that already draws a phone
 * (Corecircle's, Connectful's) stays in the plain frame. Undefined for a project with no
 * screenshot.
 */
export function heroShot(p: Project): HeroShot | undefined {
  const first = projectScreenshots(p)[0]
  if (!first) return undefined
  const size = p.screenshotSize ?? p.heroSize
  return {
    src: first.src,
    alt: first.alt,
    width: size?.width,
    height: size?.height,
    srcset: p.heroSrcset,
    phone: /[-_]mobile\.[a-z]+$/i.test(first.src),
    portrait: size ? size.height > size.width : false,
  }
}

/**
 * The hero picture's width from 1024px, in rem: the right column of the hero
 * (`minmax(0,33rem)`), or `lg:max-w-64` for a portrait shot.
 */
export const HERO_WIDTH_REM = { landscape: 33, portrait: 16 } as const

/** A strip picture's largest size from 1024px, in rem. */
export interface StripTile {
  width: number
  height: number
}

/**
 * The largest picture of the strip from 1024px: as tall as the hero picture, so a phone screen
 * never towers over it, and as wide as the hero's column, so a landscape screenshot stays readable
 * after a portrait hero. Undefined when the hero has no known size, and the strip keeps the
 * library's own widths.
 */
export function stripTile(shot: HeroShot | undefined): StripTile | undefined {
  if (!shot?.width || !shot.height) return undefined
  const heroWidth = shot.portrait ? HERO_WIDTH_REM.portrait : HERO_WIDTH_REM.landscape
  // The hero's frame takes 1px a side, so its picture is 2px narrower.
  const inner = heroWidth - 0.125
  return {
    width: HERO_WIDTH_REM.landscape,
    height: Math.round(inner * shot.height / shot.width * 100) / 100,
  }
}

/**
 * One strip picture's width from 1024px, in rem, its button's 1px borders included: as large as
 * fits the tile in its own shape. A picture with no known size gets the whole tile's width.
 */
export function stripSlideWidth(
  shot: { width?: number; height?: number },
  tile: StripTile,
): number {
  if (!shot.width || !shot.height) return tile.width
  const width = Math.min(tile.width, tile.height * shot.width / shot.height + 0.125)
  return Math.round(width * 100) / 100
}

/**
 * The 2014–2018 projects show their reviews before "What I built": dated screens, strong
 * reviews. It matters only on a page whose middle the frame builds; a route with its own middle
 * places its reviews itself.
 */
export function reviewsFirst(p: Project): boolean {
  return (p.period?.from ?? 0) <= 2018
}

/** The other project of a founder who hired Anton twice, and the sentence that says so. */
export interface SameFounder {
  other: Project
  line: string
}

/**
 * The follow-on hire `p` belongs to (`FOLLOW_ON_HIRES`), seen from either side: "Nastassia
 * Ponomarenko first hired me for Connectful, then again for Corecircle, her next product."
 * Undefined for any other project.
 */
export function sameFounder(p: Project): SameFounder | undefined {
  const hire = FOLLOW_ON_HIRES.find((h) => h.from === p.slug || h.to === p.slug)
  if (!hire) return undefined
  const from = requireProject(hire.from)
  const to = requireProject(hire.to)
  const who = from.madeForName ?? `${projectShortName(from)}'s founder`
  return {
    other: p.slug === from.slug ? to : from,
    line: `${who} first hired me for ${projectShortName(from)}, then again for ${
      projectShortName(to)
    }, ${hire.possessive} next product.`,
  }
}

/**
 * Other client projects to show under "More client work": ranked by how many `tags` they share
 * with `project`, with the `/work` order (the highlights, then the archive) breaking ties.
 * `project` itself is never in the list.
 */
export function relatedProjects(project: Project, count = 3): Project[] {
  const order = [...highlightProjects(), ...archiveProjects()]
  const tags = new Set(project.tags ?? [])
  const shared = (p: Project) => (p.tags ?? []).filter((t) => tags.has(t)).length
  return order
    .filter((p) => p.slug !== project.slug)
    .map((p, i) => ({ p, i, score: shared(p) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, count)
    .map(({ p }) => p)
}
