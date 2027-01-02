import { useEffect } from "preact/hooks"
import { ZoomableImages } from "@spy4x/preact-ui/zoomable-images"
import type { UmamiTracker } from "./site-search.tsx"

/**
 * The one full-size viewer of a tool page's pictures, hero and screenshots alike. Opening one sends
 * a `zoom` event; a missing or blocked tracker does not stop the viewer. The labels come as props,
 * so the island does not pull the page's content into the browser.
 */
export default function ToolZoom(
  { item, labels }: {
    item: string
    labels: { zoom: string; viewer: string; close: string; previous: string; next: string }
  },
) {
  // A picture with a phone version is two images, one of them hidden, and the viewer would page
  // through both. Marked as the press arrives, before the viewer reads the list, so the current
  // width decides, also after a resize.
  useEffect(() => {
    const skipHidden = () => {
      for (const img of document.querySelectorAll<HTMLElement>(`[data-lightbox] img`)) {
        img.toggleAttribute(`data-zoom-skip`, img.offsetParent === null)
      }
    }
    const presses = [`click`, `keydown`] as const
    for (const press of presses) document.addEventListener(press, skipHidden, true)
    return () => {
      for (const press of presses) document.removeEventListener(press, skipHidden, true)
    }
  }, [])
  return (
    <ZoomableImages
      imageSelector="img:not(a img, [data-zoom-skip])"
      zoomLabel={labels.zoom}
      label={labels.viewer}
      closeLabel={labels.close}
      previousLabel={labels.previous}
      nextLabel={labels.next}
      onOpen={() => {
        try {
          ;(globalThis as { umami?: UmamiTracker }).umami?.track(`zoom`, { item })
        } catch {
          // A blocked tracker must not stop the viewer.
        }
      }}
    />
  )
}
