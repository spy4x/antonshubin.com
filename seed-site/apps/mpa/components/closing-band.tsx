import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { eventAttrs } from "../content/analytics.ts"
import { BOOK_HREF, BOOK_LABEL, BRIEF_HREF, BRIEF_LABEL, promise } from "../content/home.ts"
import { Band } from "./band.tsx"
import { ARROW, TAP_AREA, TEXT_LINK } from "./home-section.tsx"

/** The promises the band shows unless a page names others: the two that lower a first engagement's risk. */
const BAND_PROMISES = [`refund`, `first-milestone`]

/**
 * A page's closing band: two promises, then the two ways to start, Book and the written brief,
 * and a page's own links after them. Book is the page's one filled button.
 */
export function ClosingBand(
  { heading, scheduleUrl, promiseIds = BAND_PROMISES, links = [] }: {
    heading: string
    scheduleUrl?: string
    /** The promises to show, by id. */
    promiseIds?: readonly string[]
    /** Pages to link after the buttons. */
    links?: readonly { href: string; label: string }[]
  },
): JSX.Element {
  return (
    <Band id="cta-bottom" tone="glow" labelledBy="home-cta" class="border-t border-subtle">
      <div data-home-section="cta" class="flex flex-col gap-6">
        <h2 id="home-cta" class="text-2xl font-semibold tracking-tight text-balance lg:text-3xl">
          {heading}
        </h2>
        <ul class="grid gap-4 sm:grid-cols-2">
          {promiseIds.map(promise).map((p) => (
            <li key={p.id}>
              <p class="text-lg font-semibold">{p.title}</p>
              <p class="mt-1 text-sm text-muted">{p.desc}</p>
            </li>
          ))}
        </ul>
        <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {scheduleUrl && (
            <Button
              href={BOOK_HREF}
              size="lg"
              data-primary-cta=""
              {...eventAttrs(`book`, { place: `band` })}
            >
              {BOOK_LABEL}
            </Button>
          )}
          <Button
            href={BRIEF_HREF}
            variant="outline"
            size="lg"
            {...eventAttrs(`brief`, { place: `band` })}
          >
            {BRIEF_LABEL}
          </Button>
          {links.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              {...eventAttrs(`cta`, { place: `band`, target: href })}
              class={`${TAP_AREA} ${TEXT_LINK}`}
            >
              {label}
              {ARROW}
            </a>
          ))}
        </div>
      </div>
    </Band>
  )
}
