import type { JSX } from "preact"
import { eventAttrs } from "../content/analytics.ts"
import { PROMISES } from "../content/home.ts"
import { STANDALONE_LINK, TEXT_LINK } from "./home-section.tsx"

/**
 * The five promises as a timeline, in the order a project meets them: the `when` label, the title
 * as an `<h3>` linked to `/how-i-work#<id>` (the link's name is the promise, not the whole step)
 * and the description. Vertical below 1024px with the rail down the left; from 1024px five columns
 * with the rail as a horizontal rule on top.
 */
export function PromiseTimeline(): JSX.Element {
  return (
    <ol data-promise-timeline class="grid gap-8 lg:grid-cols-5 lg:gap-6">
      {PROMISES.map((p) => (
        <li
          key={p.id}
          id={p.id}
          class="relative scroll-mt-8 border-l-2 border-border-strong pl-6 lg:border-l-0 lg:border-t-2 lg:pl-0 lg:pt-6"
        >
          <span
            aria-hidden="true"
            class="absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-border-strong bg-canvas lg:left-0 lg:-top-[7px]"
          />
          <p class="text-sm text-muted">{p.when}</p>
          <h3 class="mt-1 text-lg font-semibold leading-snug">
            <a
              href={`/how-i-work#${p.id}`}
              {...eventAttrs(`cta`, { place: `body`, target: `/how-i-work#${p.id}` })}
              class={`${STANDALONE_LINK} ${TEXT_LINK}`}
            >
              {p.title}
            </a>
          </h3>
          <p class="mt-2 text-sm leading-relaxed text-muted">{p.desc}</p>
        </li>
      ))}
    </ol>
  )
}
