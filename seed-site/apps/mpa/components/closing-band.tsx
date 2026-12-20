import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { eventAttrs } from "../content/analytics.ts"
import { BOOK_HREF, BOOK_LABEL, BRIEF_HREF, BRIEF_LABEL, promise, WORDS } from "../content/home.ts"
import { Band } from "./band.tsx"
import { ARROW, TEXT_LINK } from "./home-section.tsx"

/** The promises the band shows: the two that lower a first engagement's risk. */
const BAND_PROMISES = [`refund`, `first-milestone`].map(promise)

/** One quiet text link after Book. */
export interface BandLink {
  href: string
  label: string
}

/**
 * A page's closing band: two promises, then the ways to start. Book is the page's one filled
 * button. By default the second way is the written brief; a page that passes `links` shows those
 * quiet links after Book instead, and, without a `heading`, names the band "Next step".
 */
export function ClosingBand(
  { heading, scheduleUrl, links }: {
    heading?: string
    scheduleUrl?: string
    links?: readonly BandLink[]
  },
): JSX.Element {
  return (
    <Band
      id="cta-bottom"
      tone="glow"
      labelledBy={heading ? `home-cta` : undefined}
      label={heading ? undefined : WORDS.nextStep}
      class="border-t border-subtle"
    >
      <div data-home-section="cta" class="flex flex-col gap-6">
        {heading && (
          <h2 id="home-cta" class="text-2xl font-semibold tracking-tight text-balance lg:text-3xl">
            {heading}
          </h2>
        )}
        <ul class="grid gap-4 sm:grid-cols-2">
          {BAND_PROMISES.map((p) => (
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
          {links
            ? links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                {...eventAttrs(`cta`, { place: `band`, target: link.href })}
                class={`inline-flex min-h-11 items-center text-sm ${TEXT_LINK}`}
              >
                {link.label}
                {ARROW}
              </a>
            ))
            : (
              <Button
                href={BRIEF_HREF}
                variant="outline"
                size="lg"
                {...eventAttrs(`brief`, { place: `band` })}
              >
                {BRIEF_LABEL}
              </Button>
            )}
        </div>
      </div>
    </Band>
  )
}
