import { useSignal } from "@preact/signals"
import { useEffect } from "preact/hooks"
import { copyToClipboard } from "@spy4x/platform/browser/clipboard"
import {
  IconCheck as CheckIcon,
  IconClipboardCopy as CopyIcon,
} from "@spy4x/preact-icons"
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

export default function CopyButton(
  { elementId, label, class: className, title, analytics }: CopyButtonProps,
) {
  const copied = useSignal(false)
  const failed = useSignal(false)
  // Disabled in the server HTML and until hydration (#671): before that the
  // button has no click handler, so a press would silently do nothing.
  const ready = useSignal(false)
  useEffect(() => {
    ready.value = true
  }, [])

  const handleCopy = async () => {
    const el = document.getElementById(elementId)
    if (!el) return
    const txt = el.textContent?.trim() || ""
    if (!(await copyToClipboard(txt))) {
      failed.value = true
      setTimeout(() => {
        failed.value = false
      }, 3000)
      return
    }
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 10000)
  }

  // One colour class at a time: a failure reads in Brick (error); idle and
  // copied stay neutral, since Sage is a status colour and Accent is for Book.
  const colorClass = failed.value
    ? "text-brick hover:text-brick"
    : copied.value
    ? "text-parchment hover:text-parchment"
    : "text-graphite hover:text-parchment"
  const baseClass =
    `inline-flex items-center min-h-11 sm:min-h-6 gap-1 text-xs ${colorClass} transition-colors`

  return (
    <button
      onClick={handleCopy}
      disabled={!ready.value}
      class={`${className || ""} ${baseClass}`.trim()}
      aria-live="polite"
      {...analytics}
      {...(title && !copied.value && !failed.value
        ? { title, "aria-label": title }
        : {})}
    >
      {copied.value
        ? (
          <>
            <CheckIcon class="w-3.5 h-3.5" /> Copied
          </>
        )
        : failed.value
        ? <>Copy failed</>
        : (
          <>
            <CopyIcon class="w-3.5 h-3.5" /> {label ?? title ?? "Copy address"}
          </>
        )}
    </button>
  )
}
