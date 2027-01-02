import type { JSX } from "preact"
import { eventAttrs } from "../content/analytics.ts"
import { PROMISES } from "../content/home.ts"
import { ARROW, TAP_AREA, TEXT_LINK } from "./home-section.tsx"

/** A quiet link under one promise of the full timeline. */
export interface PromiseLink {
  href: string
  label: string
}

/**
 * The five promises as a timeline, in the order a project meets them: the `when` label, the title
 * as an `<h3>` linked to `/how-i-work#<id>` (the link's name is the promise, not the whole step)
 * and the description. Vertical below 1024px with the rail down the left; from 1024px five columns
 * with the rail as a horizontal rule on top. A service page shows only its own promises (`items`),
 * vertical at every width (`stack`). Given `why`, the reason under each promise by id, it
 * is the how-I-work page's full timeline instead: the titles are not links, every step stays
 * vertical (the page's column is too narrow for five) and `links` adds a quiet link under a promise.
 */
export function PromiseTimeline(
  { why, links = {}, items = PROMISES, stack = false }: {
    items?: typeof PROMISES
    stack?: boolean
    why?: Readonly<Record<string, string>>
    links?: Readonly<Record<string, PromiseLink>>
  } = {},
): JSX.Element {
  const full = why !== undefined
  const vertical = full || stack
  return (
    <ol
      data-promise-timeline
      data-promise-layout={vertical ? `stack` : undefined}
      class={vertical ? "grid gap-8" : "grid gap-8 lg:grid-cols-5 lg:gap-6"}
    >
      {items.map((p) => (
        <li
          key={p.id}
          id={p.id}
          class={`relative scroll-mt-8 border-s-2 border-border-strong ps-6 ${
            vertical ? "" : "lg:border-s-0 lg:border-t-2 lg:ps-0 lg:pt-6"
          }`}
        >
          <span
            aria-hidden="true"
            class={`absolute -start-[7px] top-1 h-3 w-3 rounded-full border-2 border-border-strong bg-canvas ${
              vertical ? "" : "lg:start-0 lg:-top-[7px]"
            }`}
          />
          <p class="text-sm text-muted">{p.when}</p>
          <h3 class="mt-1 text-lg font-semibold leading-snug">
            {full ? p.title : (
              <a
                href={`/how-i-work#${p.id}`}
                {...eventAttrs(`cta`, { place: `body`, target: `/how-i-work#${p.id}` })}
                class={`${TAP_AREA} ${TEXT_LINK}`}
              >
                {p.title}
              </a>
            )}
          </h3>
          <p class={`mt-2 text-sm leading-relaxed ${full ? "" : "text-muted"}`}>{p.desc}</p>
          {full && <p class="mt-2 text-sm leading-relaxed text-muted">{why[p.id]}</p>}
          {full && links[p.id] && (
            <a
              href={links[p.id].href}
              {...eventAttrs(`cta`, { place: `body`, target: links[p.id].href })}
              class={`${TAP_AREA} ${TEXT_LINK} mt-2 inline-flex items-center text-sm`}
            >
              {links[p.id].label}
              {ARROW}
            </a>
          )}
        </li>
      ))}
    </ol>
  )
}
