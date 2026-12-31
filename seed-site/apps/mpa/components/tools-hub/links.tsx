import { type JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { type STATUS_MEANINGS, TOOLS_PATH } from "../../content/tools-page.ts"
import { TOOLS } from "../../content/tools.ts"
import { TEXT_LINK } from "../home-section.tsx"

export type Slug = keyof typeof TOOLS

/** The fields of a registry entry the hub draws. */
export interface HubTool {
  name: string
  job: string
  status: keyof typeof STATUS_MEANINGS
  headline?: string
  lede?: string
  proof?: string
  live?: { label: string; href: string }
  registry?: string
  version?: string
  install?: string
  repo?: string
  repoUrl?: string
  credit?: { text: string; links: readonly { label: string; href: string }[] }
  media?: {
    src: string
    srcset?: string
    alt?: string
    title?: string
    sources?: readonly unknown[]
    width: number
    height: number
  }
}

/** A lone link is 44 px tall on a phone. */
export const LONE_LINK =
  `inline-flex min-h-11 items-center gap-1 self-start sm:min-h-9 ${TEXT_LINK}`

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const toolPath = (slug: string) => `${TOOLS_PATH}/${slug}`

/** The event of a tool's live link: the booking page is `book`, another site `outbound`. */
export function liveEvent(href: string, item: string, place: string) {
  return href.startsWith(`/`)
    ? eventAttrs(`book`, { place, item })
    : eventAttrs(`outbound`, { to: `live`, item, place })
}

export function NameLink({ slug, place }: { slug: Slug; place: `card` | `body` }): JSX.Element {
  return (
    <a
      href={toolPath(slug)}
      {...eventAttrs(`cta`, { place, target: toolPath(slug) })}
      class={`inline-flex min-h-11 items-center sm:min-h-9 ${TEXT_LINK}`}
    >
      {TOOLS[slug].name}
    </a>
  )
}
