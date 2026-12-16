import { useSignal } from "@preact/signals"
import { useEffect, useRef } from "preact/hooks"
import { IconXMark } from "@spy4x/preact-icons"
import { copyToClipboard } from "@spy4x/platform/browser/clipboard"

/**
 * The post body's two interactive parts, wired to markup `lib/markdown.ts`
 * renders on the server (#274):
 *
 * - Each post image, and the cover (`[data-post-cover]`), is already a
 *   `<button data-lightbox>` in the HTML, so a
 *   keyboard reaches it without JS; this opens it in a full-screen
 *   `<dialog>` (UX 8), showing the image's `data-zoom-src` file (the
 *   cover's sharper copy, loaded only now) when it has one. The close
 *   button clears the notch and home bar (`env(safe-area-inset-*)`, the
 *   site sets `viewport-fit=cover`), and a tap anywhere but the image
 *   closes it.
 * - Each code block's Copy button (`[data-copy-code]`) is `hidden` in the
 *   HTML, since it does nothing without JS; this shows it and copies the
 *   block's text. `islands/CopyButton.tsx` can't be used here: an island
 *   can't hydrate inside the post's `dangerouslySetInnerHTML` markup.
 */
export default function BlogImageEnhancer() {
  const activeImage = useSignal<{ src: string; alt: string } | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  // The button that opened the lightbox, so closing it returns keyboard
  // focus there instead of dropping it to <body>.
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    // Aborting removes every listener below when the island unmounts.
    const listeners = new AbortController()
    const { signal } = listeners
    // One feedback timer per Copy button, so a repeat click restarts it.
    const timers = new Map<HTMLButtonElement, number>()

    // A post with a component has one `.blog-content` box per chunk (#537).
    document.querySelectorAll<HTMLButtonElement>(
      ".blog-content [data-lightbox], [data-post-cover] [data-lightbox]",
    )
      .forEach((button) => {
        button.addEventListener("click", () => {
          const img = button.querySelector("img")
          if (!img) return
          triggerRef.current = button
          activeImage.value = {
            src: img.dataset.zoomSrc || img.src,
            alt: img.alt || "Blog image",
          }
          dialogRef.current?.showModal()
        }, { signal })
      })

    document.querySelectorAll<HTMLButtonElement>(
      ".blog-content [data-copy-code]",
    )
      .forEach((button) => {
        const label = button.getAttribute("aria-label")
        button.hidden = false
        button.setAttribute("aria-live", "polite")
        button.addEventListener("click", async () => {
          const code = button.closest(".code-block")?.querySelector("pre")
          const text = code?.textContent ?? ""
          const copied = await copyToClipboard(text.replace(/\n$/, ""))
          // Without its aria-label the button is named by its text, so a
          // screen reader announces the feedback a visitor reads.
          button.removeAttribute("aria-label")
          button.textContent = copied ? "Copied" : "Copy failed"
          clearTimeout(timers.get(button))
          timers.set(
            button,
            setTimeout(() => {
              button.textContent = "Copy"
              if (label) button.setAttribute("aria-label", label)
            }, 3000),
          )
        }, { signal })
      })

    return () => {
      listeners.abort()
      timers.forEach((timer) => clearTimeout(timer))
    }
  }, [])

  // Every way the dialog closes (Escape, the Close button, a tap outside the
  // image, a script calling `close()`) ends here through its `close` event.
  const closeLightbox = () => dialogRef.current?.close()
  const onClosed = () => {
    activeImage.value = null
    triggerRef.current?.focus()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={activeImage.value?.alt}
      onClose={onClosed}
      class="lightbox fixed inset-0 w-full h-full max-w-none max-h-none m-0 p-0 bg-ink"
      onClick={(e) => {
        // Anything but the image itself (or the close button, which closes
        // on its own) closes the lightbox: the backdrop, the frame around
        // the image and the caption alike.
        if ((e.target as HTMLElement).tagName !== "IMG") closeLightbox()
      }}
    >
      {activeImage.value && (
        <figure class="lightbox-frame">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              closeLightbox()
            }}
            class="lightbox-close z-10 p-2 text-parchment bg-desk border border-rule-strong rounded-full hover:bg-lamp transition-colors"
            aria-label="Close"
          >
            <IconXMark class="w-8 h-8" />
          </button>
          <img
            src={activeImage.value.src}
            alt={activeImage.value.alt}
            class="lightbox-image object-contain"
          />
          <figcaption class="mt-3 text-center text-sm text-graphite">
            {activeImage.value.alt}
          </figcaption>
        </figure>
      )}
    </dialog>
  )
}
