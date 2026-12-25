import type { ComponentChildren } from "preact"
import { Card } from "@spy4x/preact-ui/card"

export { FACT_LINK } from "./fact-link.ts"

/** One `<dt>`/`<dd>` pair of a fact card, wrapped in a `<div>` as `<dl>` allows. */
export function Fact(
  { term, children, class: extra, ...rest }: {
    term: string
    children: ComponentChildren
    /** Extra classes for the row, such as a breakpoint that hides it. */
    class?: string
    "data-project-period"?: boolean
  },
) {
  return (
    <div
      class={`grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3${
        extra ? ` ${extra}` : ""
      }`}
      {...rest}
    >
      <dt class="text-graphite">{term}</dt>
      <dd class="text-parchment min-w-0">{children}</dd>
    </div>
  )
}

/**
 * The shell of a fact card (#246, #269): a named `<aside>` around the
 * library's `Card`, which holds a `<dl>` of `Fact` rows and the actions under
 * it. The project page's card (`components/ProjectFactCard.tsx`) and the home
 * page's card (`routes/index.tsx`) both render inside it, so the box is styled
 * in one place. Extra attributes (a `data-*` marker) go on the `<aside>`.
 */
export function FactCard(
  {
    label,
    children,
    "data-project-facts": projectFacts,
    "data-home-facts": homeFacts,
  }: {
    /** The landmark's accessible name, e.g. "Project facts". */
    label: string
    children: ComponentChildren
    "data-project-facts"?: boolean
    "data-home-facts"?: boolean
  },
) {
  return (
    <aside
      aria-label={label}
      data-project-facts={projectFacts}
      data-home-facts={homeFacts}
    >
      <Card class="p-5">{children}</Card>
    </aside>
  )
}
