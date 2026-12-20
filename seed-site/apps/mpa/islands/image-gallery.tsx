import { ImageGallery as LibraryGallery } from "@spy4x/preact-ui/image-gallery"
import { CASE_WORDS } from "../content/case-page.ts"

interface GalleryImageData {
  src: string
  /** The caption: shown under the slide and used as the `alt` text. */
  alt: string
  width?: number
  height?: number
}

/**
 * A project's screenshots as `@spy4x/preact-ui`'s strip, after the case page's hero, which shows
 * the first one: every image in the strip is lazy, so none competes with the hero for bandwidth,
 * and the counter numbers each slide among all the project's screenshots (the strip's first slide
 * is the second one: "2 / 12"). Every slide shows its caption (the `alt`), a counter sits under
 * the row with Previous and Next buttons while it overflows, and a click opens the lightbox.
 * `class` goes on the row (the case frame sizes the slides with it). Function props cannot cross
 * an island boundary, so the labels are set here.
 */
export default function ImageGallery(
  { images, class: className }: {
    images: GalleryImageData[]
    /** Extra classes for the strip's row. */
    class?: string
  },
) {
  return (
    <LibraryGallery
      layout="strip"
      lazy
      captions
      navigation
      navigationVariant="ghost"
      snap="center"
      slideWidth="orientation"
      controls="below"
      lightboxCaption={false}
      class={className}
      images={images}
      label={(image) => image.alt}
      counterLabel={(position, total) => `${position + 1} / ${total + 1}`}
      stripPreviousLabel={CASE_WORDS.previous}
      stripNextLabel={CASE_WORDS.next}
    />
  )
}
