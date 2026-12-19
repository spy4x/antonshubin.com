import type { ComponentChildren, JSX } from "preact"
import { IconArrowRight } from "@spy4x/preact-icons"
import type { EventAttrs } from "../content/analytics.ts"
import { Band } from "./band.tsx"
import { NewTabHint } from "./new-tab-hint.tsx"

/** The link style of the home page's text links: underlined, the underline brightens on hover. */
export const TEXT_LINK =
  `underline decoration-border-strong underline-offset-4 hover:decoration-current`

/**
 * A text link alone on its line, in a heading of 24px or taller lines: an invisible box reaching
 * 10px above and below makes it at least 44px tall to tap, while the text keeps its layout and
 * rhythm on any number of lines.
 */
export const STANDALONE_LINK = `relative after:absolute after:inset-x-0 after:-inset-y-2.5`

/** The same for a link inside a sentence of 20px lines. */
export const IN_TEXT_LINK = `relative after:absolute after:inset-x-0 after:-inset-y-3`

/** The arrow after a section link or a "more" link. */
export const ARROW = <IconArrowRight class="ml-1 inline size-3.5" aria-hidden="true" />

/** A section's one "All …" link: where it goes, its words and its event. */
export interface SectionLink {
  href: string
  label: string
  /** True for a link to another site: it opens a new tab and says so. */
  external?: boolean
  event: EventAttrs
}

/**
 * The frame every home section under the hero shares: the `<h2>` on the left and its one "All …"
 * link on the same baseline on the right from 1024px, under the content on a phone. The link comes
 * after the content in the source, so the Tab order follows the phone's reading order. The link
 * is alone on its line, so it is at least 44px tall.
 */
export function HomeSection(
  { id, heading, link, children }: {
    id: string
    heading: string
    link?: SectionLink
    children: ComponentChildren
  },
): JSX.Element {
  return (
    <Band labelledBy={`home-${id}`}>
      <div
        data-home-section={id}
        class="grid gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-baseline lg:gap-x-8"
      >
        <h2
          id={`home-${id}`}
          class="text-2xl font-semibold tracking-tight text-balance lg:text-3xl"
        >
          {heading}
        </h2>
        <div class="min-w-0 lg:col-span-2 lg:row-start-2">{children}</div>
        {link && (
          <p data-section-link class="text-sm lg:col-start-2 lg:row-start-1 lg:justify-self-end">
            <a
              href={link.href}
              {...(link.external ? { target: `_blank`, rel: `noopener noreferrer` } : {})}
              {...link.event}
              class={`inline-flex min-h-11 items-center ${TEXT_LINK}`}
            >
              {link.label}
              {ARROW}
              {link.external && <NewTabHint />}
            </a>
          </p>
        )}
      </div>
    </Band>
  )
}
