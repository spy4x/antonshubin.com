/**
 * The pixel size of each picture a post body shows (#585), so the renderer
 * can give every WebP, PNG and SVG `<img>` its `width` and `height` and the
 * page reserves the picture's space before the file loads.
 *
 * Only a site path under `/img/` with no `..` segment is read, from
 * `static/` relative to the working directory, the same place
 * `lib/blog-posts.ts` checks each cover. Anything else, a file that is
 * missing or unreadable, a format `imageSize()` does not know, and an SVG
 * whose root has no size get no size, so the post still renders. Each file's
 * first bytes are read once per process: the files do not change within a
 * deploy.
 */
import { marked } from "marked"
import { type ImageSize, imageSize } from "@spy4x/platform/universal/image-size"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"

/** How `postImageSizes()` reads files; tests pass their own. */
export interface PostImageSizeOptions {
  /** Every size read so far, by site path; one per process by default. */
  cache?: Map<string, Promise<ImageSize | undefined>>
  /** A file's first bytes, or `null` when it is absent. */
  readHead?: (path: string) => Promise<Uint8Array | null>
}

/**
 * `imageSize()` reads at most 30 bytes of a WebP or PNG header and the first
 * 4096 of an SVG.
 */
const HEADER_BYTES = 4096

const sizeCache = new Map<string, Promise<ImageSize | undefined>>()

function readHeadFromDisk(path: string): Promise<Uint8Array | null> {
  return runtimeFileSystem.readBytes!(path, { offset: 0, length: HEADER_BYTES })
}

/** Whether `src` is a site path under `/img/` that cannot climb out of it. */
function isLocalImage(src: string): boolean {
  return src.startsWith("/img/") && !src.split("/").includes("..")
}

/** Every image source in `markdown`, in order, as marked reads it. */
function imageSources(markdown: string): Set<string> {
  const sources = new Set<string>()
  marked.walkTokens(marked.lexer(markdown), (token) => {
    if (token.type === "image") sources.add(token.href)
  })
  return sources
}

/**
 * The size of each local WebP, PNG or SVG picture in a post's `markdown`, by its
 * source as written, for `renderBlogPost()`'s `imageSizes` option.
 */
export async function postImageSizes(
  markdown: string,
  { cache = sizeCache, readHead = readHeadFromDisk }: PostImageSizeOptions = {},
): Promise<Map<string, ImageSize>> {
  const sizes = new Map<string, ImageSize>()
  await Promise.all(
    [...imageSources(markdown)].filter(isLocalImage).map(async (src) => {
      let size = cache.get(src)
      if (!size) {
        size = readHead(`static${src}`).then(
          (bytes) => bytes ? imageSize(bytes) : undefined,
          () => undefined,
        )
        cache.set(src, size)
      }
      const found = await size
      if (found) sizes.set(src, found)
    }),
  )
  return sizes
}
