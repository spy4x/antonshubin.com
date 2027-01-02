import SIZES from "./old-pictures.json" with { type: "json" }
import type { PictureSize } from "./body-pictures.ts"

/**
 * The pictures of the old website's posts, `static/img/blog/<slug>/`, at the addresses it served
 * them from. `old-pictures.json` holds every picture's size by `<slug>/<file>`, so a page reserves
 * its room without reading a file; `old-pictures.test.ts` holds it to the files.
 *
 * @module
 */

/** Where the website serves them. */
export const OLD_PICTURES_PATH = `/img/blog`

const sizes = new Map(Object.entries(SIZES as unknown as Record<string, [number, number]>))

/** The size of `<slug>/<file>`, or `undefined` for a picture the old posts do not have. */
export function oldPictureSize(name: string): PictureSize | undefined {
  const size = sizes.get(name)
  return size && { width: size[0], height: size[1] }
}
