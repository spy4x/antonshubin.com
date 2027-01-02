import type { StatusMarkStatus } from "@spy4x/preact-ui/status-mark"
import { AUTHOR_URL } from "../brand.ts"
import { TOOLS } from "./tools.ts"
import { metaDescription } from "./work.ts"

/** The tools that have a page at `/tools/<slug>`. */
export const TOOL_PAGES = [
  `air-quality-sensor`,
  `caldav-mcp`,
  `caldav-tasks-web`,
  `dotfiles`,
  `issuemill`,
  `mig`,
  `oko`,
  `preact-components`,
  `pursekin`,
  `rostok`,
  `seed`,
  `toread-today`,
  `ts-libs`,
  `zond`,
] as const
export type ToolSlug = typeof TOOL_PAGES[number]

/** The day the tool pages' content last changed: the sitemap's `lastmod`. Change it with it. */
export const TOOL_PAGE_UPDATED = `2026-12-31`

/** The three tools "More tools" shows on each page, picked by hand. */
export const MORE_TOOLS = {
  "air-quality-sensor": [`oko`, `zond`, `rostok`],
  "caldav-mcp": [`caldav-tasks-web`, `mig`, `dotfiles`],
  "caldav-tasks-web": [`caldav-mcp`, `mig`, `preact-components`],
  dotfiles: [], // a workflow page shows no "More tools"
  issuemill: [`dotfiles`, `seed`, `pursekin`],
  mig: [`zond`, `caldav-mcp`, `rostok`],
  oko: [`zond`, `rostok`, `dotfiles`],
  "preact-components": [`ts-libs`, `seed`, `caldav-tasks-web`],
  pursekin: [`seed`, `issuemill`, `preact-components`],
  rostok: [`oko`, `zond`, `seed`],
  seed: [`issuemill`, `pursekin`, `preact-components`],
  "toread-today": [`preact-components`, `ts-libs`, `caldav-tasks-web`],
  "ts-libs": [`preact-components`, `mig`, `seed`],
  zond: [`oko`, `rostok`, `dotfiles`],
} as const satisfies Record<ToolSlug, readonly (keyof typeof TOOLS)[]>

/** The words the tool pages print around the data. */
export const TOOL_WORDS = {
  crumb: `Tools`,
  back: `‹ Tools`,
  separator: `·`,
  viewOnGitHub: `View on GitHub`,
  features: `What you get`,
  about: `What it is`,
  proof: `Live proof`,
  screenshots: `Screenshots`,
  fits: `How it fits with my other repos`,
  today: `Today`,
  standing: `Where it stands`,
  works: `Works today`,
  notYet: `Not built yet`,
  rest: `The rest is on the`,
  notYetFooter: `What is not built yet is on the`,
  openIssues: `open issues`,
  useIf: `Use it if`,
  skipIf: `Skip it if`,
  posts: `Posts about it`,
  factsLabel: `Tool facts`,
  facts: `Facts`,
  status: `Status`,
  builtOn: `Built on`,
  builtOnRole: `, the`,
  licence: `Licence`,
  runsOn: `Runs on`,
  version: `Version`,
  on: ` on `,
  website: `Website`,
  live: `Live`,
  code: `Code`,
  stars: `stars`,
  ci: `CI`,
  twoWays: `Two ways to use it`,
  yourself: `Use it yourself`,
  paidCloud: `Use the paid cloud`,
  orSelfHost: `or run it free on your server with the`,
  archived: `The repository is archived, kept for reference.`,
  build: `Have me build it`,
  buildLine: `Need something like this for your team? That's my day job.`,
  offer: `See the MVP offer`,
  services: `Services`,
  more: `More tools`,
  allTools: `All tools`,
  zoom: `Open full size`,
  viewer: `Screenshot viewer`,
  close: `Close`,
  previous: `Previous screenshot`,
  next: `Next screenshot`,
} as const

export interface ToolLink {
  label: string
  href: string
}

export interface ToolShot {
  src: string
  srcset?: string
  alt: string
  width: number
  height: number
}

/** What a tool page reads of its `TOOLS` entry. */
export interface ToolEntry {
  name: string
  job: string
  status: StatusMarkStatus
  /** `workflow` is a way of working, not a thing: its page is the status and its own text. */
  kind?: string
  pageTitle: string
  summary: string
  headline?: string
  lede?: string
  live?: ToolLink
  demo?: ToolLink
  selfHost?: ToolLink
  proofLinks?: readonly ToolLink[]
  website?: string
  repo?: string
  version?: string
  install?: string
  registry?: string
  registryUrl?: string
  programmingLanguage?: string
  runtime?: string
  builtOn?: keyof typeof TOOLS
  ciUrl?: string
  deployable?: boolean
  appCategory?: string
  catalogSlug?: string
  clip?: {
    title?: string
    caption: string
    poster: ToolShot
    video?: { duration: string; uploadDate: string }
  }
  screenshots?: readonly ToolShot[]
  features?: readonly {
    title: string
    text: string
    shot?: ToolShot
    /** Replaces `shot` below 640px. */
    phoneShot?: ToolShot
    /** The card's share of the desktop grid. */
    size?: `third` | `half` | `wide`
  }[]
  fits?: readonly { text: string; href: string }[]
  works?: readonly string[]
  notYet?: readonly string[]
  knownIssue?: { text: string; link: ToolLink }
  useIf?: readonly string[]
  dontUseIf?: readonly string[]
  packages?: readonly string[]
  credit?: { text: string; links: readonly ToolLink[] }
  posts?: readonly ToolLink[]
}

export const toolEntry = (slug: ToolSlug): ToolEntry => TOOLS[slug]

/** The picture of the hero and of the JSON-LD: the clip's poster, else the first screenshot. */
export const heroShot = (tool: ToolEntry): ToolShot | undefined =>
  tool.clip?.poster ?? tool.screenshots?.[0]

/**
 * The lede under the `<h1>` and what is left for "What it is": the entry's own `lede`, with the
 * whole summary left, else the summary's first two sentences, with the rest left.
 */
export function toolText(tool: ToolEntry): { lede: string; about: string } {
  if (tool.lede) return { lede: tool.lede, about: tool.summary }
  const sentences = tool.summary.split(/(?<=[.!?])\s+/)
  return { lede: sentences.slice(0, 2).join(` `), about: sentences.slice(2).join(` `) }
}

/** The page's `<title>`, whole, and its meta description. */
export function toolHead(slug: ToolSlug): { title: string; description: string } {
  const tool = toolEntry(slug)
  return {
    title: `${tool.pageTitle} — Anton Shubin`,
    description: metaDescription(tool.lede ?? tool.summary),
  }
}

/**
 * The tool's JSON-LD nodes: `SoftwareSourceCode` when the code is public and `SoftwareApplication`
 * when someone can run it. A field without data is left out; no offer, rating or review.
 */
export function toolJsonLd(
  slug: ToolSlug,
  origin: string,
  licence: string | undefined,
  version?: string,
): Record<string, unknown>[] {
  const tool = toolEntry(slug)
  const url = `${origin}/tools/${slug}`
  const id = `${AUTHOR_URL}/tools/${slug}`
  const repository = tool.repo && `https://github.com/${tool.repo}`
  const still = heroShot(tool)
  const shared = {
    "@context": `https://schema.org`,
    "name": tool.name,
    "description": tool.summary,
    "author": { "@id": `${AUTHOR_URL}/#person` },
    "mainEntityOfPage": { "@type": `WebPage`, "@id": url },
  }
  const nodes: Record<string, unknown>[] = []
  if (repository) {
    nodes.push({
      ...shared,
      "@type": `SoftwareSourceCode`,
      "@id": `${id}#tool`,
      "url": url,
      "codeRepository": repository,
      ...(tool.programmingLanguage ? { "programmingLanguage": tool.programmingLanguage } : {}),
      ...(licence ? { "license": `https://spdx.org/licenses/${licence}` } : {}),
      ...(version ? { "version": version } : {}),
      ...(still ? { "image": `${origin}${still.src}` } : {}),
      ...(tool.website ? { "sameAs": [repository, tool.website] } : {}),
      // A tool with its own `headline` also names the posts about it.
      ...(tool.headline && tool.posts?.length
        ? {
          "subjectOf": tool.posts.map((post) => ({ "@id": `${AUTHOR_URL}${post.href}#article` })),
        }
        : {}),
    })
  }
  if (tool.deployable) {
    nodes.push({
      ...shared,
      "@type": `SoftwareApplication`,
      "@id": `${id}#app`,
      ...(tool.appCategory ? { "applicationCategory": tool.appCategory } : {}),
      ...(tool.live
        ? {
          "url": tool.live.href.startsWith(`/`) ? `${origin}${tool.live.href}` : tool.live.href,
        }
        : {}),
      ...(tool.website ? { "sameAs": [tool.website] } : {}),
    })
  }
  if (tool.clip?.video) {
    nodes.push({
      "@context": `https://schema.org`,
      "@type": `VideoObject`,
      "@id": `${id}#demo`,
      "name": tool.clip.title ?? tool.name,
      "description": tool.clip.caption,
      "thumbnailUrl": `${origin}${tool.clip.poster.src}`,
      "contentUrl": `${origin}/video/tools/${slug}/demo.mp4`,
      "uploadDate": tool.clip.video.uploadDate,
      "duration": tool.clip.video.duration,
      ...(repository ? { "about": { "@id": `${id}#tool` } } : {}),
    })
  }
  return nodes
}
