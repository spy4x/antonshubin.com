import type { ComponentChildren, JSX } from "preact"
import { StatusMark, type StatusMarkProps } from "@spy4x/preact-ui/status-mark"

/** One `<dt>`/`<dd>` pair of a fact card, wrapped in a `<div>` as `<dl>` allows, on one baseline. */
export function Fact(
  { term, children, class: className = "" }: {
    term: string
    children: ComponentChildren
    class?: string
  },
): JSX.Element {
  return (
    <div class={`grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-x-3 ${className}`}>
      <dt class="text-muted">{term}</dt>
      <dd class="min-w-0 text-foreground">{children}</dd>
    </div>
  )
}

/**
 * A status inside a {@link Fact}. A zero-width character gives the mark its word's baseline; without
 * it the row lines up on the bottom of the icon, 3px off.
 */
export function FactStatus(props: Omit<StatusMarkProps, "class">): JSX.Element {
  return (
    <StatusMark {...props} class="before:-me-1 before:self-baseline before:content-['\200b']" />
  )
}

/**
 * The box of a page's facts: an `<aside>` that holds a `<dl>` of {@link Fact} rows and the actions
 * under it. Extra attributes, such as a `data-*` marker, go on the `<aside>`.
 */
export function FactCard(
  { label, children, ...rest }: {
    /** The landmark's accessible name, such as "About facts". */
    label: string
    children: ComponentChildren
    "data-about-facts"?: boolean
    "data-contact-facts"?: boolean
    "data-project-facts"?: boolean
  },
): JSX.Element {
  return (
    <aside aria-label={label} class="rounded-xl border border-subtle bg-surface p-6" {...rest}>
      {children}
    </aside>
  )
}
