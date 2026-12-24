import type { ComponentChildren, JSX } from "preact"
import {
  buttonClassesJoined,
  type ButtonSize,
} from "@spy4x/preact-ui/button-classes"
import { join } from "@spy4x/preact-cn/join"

export type { ButtonSize }
export type ButtonVariant = "primary" | "secondary"

/** What the site sets itself and never takes from a call site. */
type SiteOwned = "class" | "className" | "children"

interface SharedProps {
  variant?: ButtonVariant
  size?: ButtonSize
  class?: string
  children: ComponentChildren
}

type AnchorProps =
  & SharedProps
  & { href: string }
  & Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, SiteOwned | "href">

type ButtonProps =
  & SharedProps
  & { href?: undefined }
  & Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, SiteOwned | "href">

/**
 * The `@spy4x/preact-ui/button` variant each site variant renders. The site's
 * secondary button is the library's `ghost` (a transparent box) with a border
 * added in `SITE_VARIANT`: the library's `outline` fills itself with Paper,
 * which the site's outline button never had.
 */
export const LIBRARY_VARIANT = {
  primary: "primary",
  secondary: "ghost",
} as const

/**
 * What the site adds to the library's classes, per variant. Geist, not
 * the inherited font; the radius the site's buttons always had, marked
 * important because the library appends a caller's classes after its own
 * `rounded-md` instead of merging them (no call site sets a radius of its
 * own). The library's `font-medium` already renders 600 here, since
 * `--font-weight-medium` is 600 (the site ships no Geist 500). Sizing comes
 * from the library's `sm` / `md` / `lg` scale via `buttonClassesJoined`.
 */
export const SITE_VARIANT: Record<ButtonVariant, string> = {
  // A transparent border, so Book is the same size as an outline button beside it.
  primary: "font-sans rounded-lg! border border-transparent",
  // Rule strong, the control border colour. test/frame.test.ts finds the
  // not-found page's buttons by this class.
  secondary: "font-sans rounded-lg! border border-rule-strong",
}

/**
 * The primary/secondary button classes as a plain string, for the call sites
 * that style their own `<a>` and for `Button` itself. Built on the library's
 * `buttonClassesJoined`, which composes with `join`: `extra` (layout classes
 * only, no padding or text size) is appended, and no tailwind-merge reaches
 * an island. `variant="primary"` is reserved for the Book action — see
 * `Button`'s own doc comment.
 */
export function buttonClass(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  extra = "",
): string {
  return buttonClassesJoined(
    LIBRARY_VARIANT[variant],
    size,
    join(SITE_VARIANT[variant], extra),
  )
}

/**
 * The site's one button component (#184): a plain `<a>` or `<button>` with
 * the library's button classes from `buttonClass`. It does not render
 * `@spy4x/preact-ui/button`'s `Button`, because that one merges classes
 * through `cn()` since 15.0.0 and would bring tailwind-merge into every
 * island that shows a site button (#717). `variant` defaults to `secondary`
 * and `size` defaults to `md`. `variant="primary"` is reserved for the booking
 * action — never use it for anything else, or the accent-is-only-for-Book
 * contrast test fails. Renders an `<a>` when `href` is given and a `<button>`
 * (defaulting to `type="button"`) otherwise. A primary button also gets
 * `data-primary-book`, the marker `test/visual-system.browser.test.ts`'s
 * accent-usage guard looks for instead of guessing from text content or
 * element shape.
 */
export default function Button(
  {
    variant = "secondary",
    size = "md",
    class: className,
    href,
    children,
    ...rest
  }: AnchorProps | ButtonProps,
) {
  const marker = variant === "primary" ? { "data-primary-book": true } : {}
  const look = buttonClass(variant, size, className)
  if (href !== undefined) {
    // A button is never "you are here" (#561, #692): without this, Fresh's
    // renderer marks one to `/` or to the page's section current.
    return (
      <a
        {...(rest as Omit<AnchorProps, "href" | keyof SharedProps>)}
        {...marker}
        aria-current="false"
        href={href}
        class={look}
      >
        {children}
      </a>
    )
  }
  const { type = "button", ...buttonRest } = rest as Omit<
    ButtonProps,
    "href" | keyof SharedProps
  >
  return (
    <button
      {...buttonRest}
      {...marker}
      type={type}
      class={look}
    >
      {children}
    </button>
  )
}
