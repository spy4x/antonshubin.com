import { CopyButton as LibraryCopyButton } from "@spy4x/preact-ui/copy-button"
import { useHydrated } from "../components/use-hydrated.ts"
import type { EventAttrs } from "../lib/analytics.ts"

interface CopyButtonProps {
  elementId: string
  /**
   * Visible text. Defaults to `title`, so what a visitor reads is what a
   * screen reader announces (#236).
   */
  label?: string
  class?: string
  title?: string
  /** The Umami event the press records (`eventAttrs()`), if any. */
  analytics?: EventAttrs
}

/**
 * The library's copy button for the text of the element `elementId`. It is
 * disabled in the server HTML and until hydration (#671): before that the
 * button has no click handler, so a press would silently do nothing.
 */
export default function CopyButton(
  { elementId, label, class: className, title, analytics }: CopyButtonProps,
) {
  const hydrated = useHydrated()
  return (
    <LibraryCopyButton
      {...analytics}
      data-copy-button
      textToCopy={() => {
        const text = document.getElementById(elementId)?.textContent?.trim()
        // The library shows a throw as a failed copy, never a false "Copied".
        if (!text) throw new Error(`#${elementId} has no text to copy`)
        return text
      }}
      text={label ?? title ?? "Copy address"}
      copyLabel={title}
      aria-label={title}
      failedLabel="Copy failed"
      copiedForMs={3000}
      disabled={!hydrated}
      class={`rounded-lg! ${className ?? ""}`.trim()}
    />
  )
}
