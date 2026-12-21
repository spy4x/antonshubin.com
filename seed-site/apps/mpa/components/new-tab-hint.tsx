import type { JSX } from "preact"
import { WORDS } from "../content/home.ts"

/**
 * Screen-reader-only text saying that the link it sits inside opens in a new tab. It changes
 * nothing a sighted visitor sees. A link with its own `aria-label` puts the hint in the label.
 */
export function NewTabHint(): JSX.Element {
  return <span class="sr-only">{WORDS.newTab}</span>
}
