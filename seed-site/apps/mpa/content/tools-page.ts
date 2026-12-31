/** Words, head and structured data of the `/tools` page. The tools themselves are in `tools.ts`. */
import { AUTHOR_URL } from "../brand.ts"
import { PERSON_JSON_LD } from "../site.tsx"
import { ARCHIVE, SECTIONS, SPOTLIGHT, TOOLS } from "./tools.ts"

/** The hub's path; every tool's page is under it. */
export const TOOLS_PATH = `/tools`

/** The day the page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const TOOLS_UPDATED = `2026-12-31`

export const TOOLS_WORDS = {
  heading: `Tools I build and run myself`,
  crumb: `Tools`,
  intro:
    `I build small tools that each do one job, and I use them in my own work. Each entry says where it stands.`,
  description:
    `Tools Anton Shubin builds and uses in his own work: libraries, services and apps, each with its status.`,
  see: `See`,
  archived: `Archived`,
  github: `View on GitHub`,
  install: `Install`,
  copy: `Copy`,
  copyName: `Copy the install command for`,
  from: `From`,
  pinned: `pinned to`,
  services: `Services`,
  bandLine: `Need something like this for your team? That's my day job.`,
  versions: `Versions:`,
  statusKey: `What the status marks mean`,
} as const

/** What each status word means, for the status key. */
export const STATUS_MEANINGS = {
  "in-use": `Running in my own work today.`,
  ready: `Published on its registry and used in my own projects.`,
  beta: `Works and is in use, but the API may still change before 1.0.`,
  wip: `Being built. Not ready for someone else to depend on.`,
  paused: `Works as it is, but I am not working on it right now.`,
  archived: `No longer maintained. Kept for reference.`,
} as const

/** The `/tools` page's head: its whole title and its description. */
export function toolsHead(): { title: string; description: string } {
  return { title: `${TOOLS_WORDS.heading} — Anton Shubin`, description: TOOLS_WORDS.description }
}

interface ToolEntry {
  slug: string
  name: string
  url: string
}

/** Every entry in page order, with its name and the address the structured list gives it. */
export function toolEntries(): ToolEntry[] {
  const page = (slug: keyof typeof TOOLS): ToolEntry => ({
    slug,
    name: TOOLS[slug].name,
    url: `${AUTHOR_URL}${TOOLS_PATH}/${slug}`,
  })
  return [
    page(SPOTLIGHT),
    ...SECTIONS.flatMap((section): ToolEntry[] =>
      `slugs` in section
        ? section.slugs.map(page)
        : section.rows.map(({ slug, name, repoUrl }) => ({ slug, name, url: repoUrl }))
    ),
    ...ARCHIVE.map(page),
  ]
}

/** The `CollectionPage` with its `ItemList` of every entry. */
export function toolsJsonLd(origin: string): Record<string, unknown> {
  const url = `${origin}${TOOLS_PATH}`
  const entries = toolEntries()
  return {
    "@context": `https://schema.org`,
    "@type": `CollectionPage`,
    "@id": `${url}#page`,
    "name": TOOLS_WORDS.heading,
    "url": url,
    "author": { "@id": PERSON_JSON_LD[`@id`] },
    "mainEntity": {
      "@type": `ItemList`,
      "numberOfItems": entries.length,
      "itemListElement": entries.map((entry, i) => ({
        "@type": `ListItem`,
        "position": i + 1,
        "name": entry.name,
        "url": entry.url,
      })),
    },
  }
}
