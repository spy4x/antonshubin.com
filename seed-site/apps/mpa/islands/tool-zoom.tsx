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
  return (
    <ZoomableImages
      imageSelector="img:not(a img)"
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
