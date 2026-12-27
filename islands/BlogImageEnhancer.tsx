import { useSignal } from "@preact/signals"
import { useEffect, useRef } from "preact/hooks"
import { IconXMark } from "@spy4x/preact-icons"
import { copyToClipboard } from "@spy4x/platform/browser/clipboard"
import { useHydrated } from "../components/use-hydrated.ts"

/**
 * The post body's interactive parts, wired to markup `lib/markdown.ts`
 * renders on the server (#274):
 *
 * - Each post image, and the cover (`[data-post-cover]`), is already a
 *   `<button data-lightbox>` in the HTML, so a
 *   keyboard reaches it without JS; this opens it in a full-screen
 *   `<dialog>` (UX 8), showing the image's `data-zoom-src` file (the
 *   cover's sharper copy, loaded only now) when it has one. The close
 *   button clears the notch and home bar (`env(safe-area-inset-*)`, the
 *   site sets `viewport-fit=cover`), and a tap anywhere but the image
 *   closes it. The image opens fitted to the screen; when its file is
 *   larger than that, an "Actual size" button (top left, #867) or a tap on
 *   the image shows it at its natural size, scrolling both ways (the caption
 *   hides), and "Fit to screen" undoes it, moving focus to the button if the
 *   scroller had it. A picture that fits offers neither. Tab order is the
 *   toggle, Close, then the zoomed scroller (`role="region"`, a `div` around
 *   the figure, which keeps its own role). Every opening starts fitted.
 * - Each code block's Copy button (`[data-copy-code]`) is `hidden` in the
 *   HTML, since it does nothing without JS; this shows it and copies the
 *   block's text. `islands/CopyButton.tsx` can't be used here: an island
 *   can't hydrate inside the post's `dangerouslySetInnerHTML` markup.
 * - A post recording's Play button (in `#recording`) is `hidden` in the HTML
 *   too; this shows it over the paused video, plays the video on click and
 *   explains playback failures above the MP4 link.
 */
export default function BlogImageEnhancer() {
  const hydrated = useHydrated()
  const activeImage = useSignal<{ src: string; alt: string } | null>(null)
  // Shown at the picture's natural size, and whether it is larger than its
  // fitted box, set once it loads, so the toggle is hidden until then.
  const zoomed = useSignal(false)
  const canZoom = useSignal(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  // Set by the toggle, so the arrow keys scroll the zoomed picture next.
  const focusScroll = useRef(false)
  useEffect(() => {
    if (zoomed.value && focusScroll.current) {
      scrollRef.current?.focus({ preventScroll: true })
    }
    focusScroll.current = false
  }, [zoomed.value])
  // The button that opened the lightbox, so closing it returns keyboard
  // focus there instead of dropping it to <body>.
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    // Aborting removes every listener below when the island unmounts.
    const listeners = new AbortController()
    const { signal } = listeners
    // One feedback timer per Copy button, so a repeat click restarts it.
    const timers = new Map<HTMLButtonElement, number>()

    const video = document.querySelector<HTMLVideoElement>("#recording video")
    const play = document.querySelector<HTMLButtonElement>("#recording button")
    const status = document.querySelector('#recording [role="status"]')
    if (video && play && status) {
      const failed = () => {
        if (signal.aborted || status.textContent) return
        play.hidden = true
        status.textContent =
          "The recording couldn’t play here. Try opening the MP4."
      }
      play.hidden = !video.paused
      play.addEventListener("click", () => {
        video.focus({ preventScroll: true })
        play.hidden = true
        video.play().catch((error) => {
          // Pausing while the recording loads cancels the pending play().
          if (error?.name !== "AbortError") failed()
        })
      }, { signal })
      video.addEventListener("error", failed, { signal })
      video.addEventListener("playing", () => {
        play.hidden = true
        status.textContent = ""
      }, { signal })
    }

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
  const toggleZoom = () => {
    // Un-zooming drops the scroller's tab stop, so focus moves to the toggle
    // instead of <body>.
    if (scrollRef.current?.contains(document.activeElement)) {
      toggleRef.current?.focus()
    }
    zoomed.value = !zoomed.value
  }
  const onClosed = () => {
    activeImage.value = null
    zoomed.value = false
    canZoom.value = false
    triggerRef.current?.focus()
  }

  return (
    <dialog
      ref={dialogRef}
      data-hydrated={hydrated}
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
        <>
          {canZoom.value && (
            <button
              ref={toggleRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                focusScroll.current = !zoomed.value
                toggleZoom()
              }}
              class="lightbox-zoom z-10 px-4 h-12 flex items-center text-sm font-semibold text-parchment bg-desk border border-rule-strong rounded-full hover:bg-lamp transition-colors"
            >
              {zoomed.value ? "Fit to screen" : "Actual size"}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              closeLightbox()
            }}
            class="lightbox-close z-10 w-12 h-12 flex items-center justify-center text-parchment bg-desk border border-rule-strong rounded-full hover:bg-lamp transition-colors"
            aria-label="Close"
          >
            <IconXMark class="w-8 h-8" />
          </button>
          <div
            ref={scrollRef}
            class="lightbox-scroll"
            data-zoomed={zoomed.value ? "" : undefined}
            {
              // Arrow keys scroll only a focused scroller, so zoomed it is one.
              ...(zoomed.value
                ? {
                  tabIndex: 0,
                  role: "region",
                  "aria-label": "Zoomed image, scroll to pan",
                }
                : {})
            }
          >
            <figure class="lightbox-frame">
              <img
                onLoad={(e) => {
                  // A picture closed before it loaded still fires this.
                  const img = e.currentTarget
                  if (
                    !img.isConnected ||
                    img.getAttribute("src") !== activeImage.value?.src
                  ) return
                  // Measured while fitted, which is how every opening starts.
                  const box = img.getBoundingClientRect()
                  canZoom.value = img.naturalWidth > box.width + 1 ||
                    img.naturalHeight > box.height + 1
                }}
                src={activeImage.value.src}
                alt={activeImage.value.alt}
                class="lightbox-image object-contain"
                data-can-zoom={canZoom.value ? "" : undefined}
                onClick={canZoom.value ? toggleZoom : undefined}
              />
              <figcaption class="mt-3 text-center text-sm text-graphite">
                {activeImage.value.alt}
              </figcaption>
            </figure>
          </div>
        </>
      )}
    </dialog>
  )
}
