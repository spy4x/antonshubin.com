import { coverWebp } from "../lib/blog-posts.ts"

/**
 * A post's cover (#594): the three WebP copies (480, 720 and 1000px wide) for
 * browsers, the PNG as the fallback, in a 1000×420 frame. `sizes` is the drawn
 * width: 224px beside the row from 640px up, below that the screen less the
 * page's 1rem padding on each side (358px at 390px, measured, #599). With
 * `100vw` a 412px phone at 1.75x wanted 721px and fetched the 1000px copy; now
 * it takes the 720px one, and a 1x phone the 480px one. `/blog` rows show it lazily as decoration
 * (empty alt, hidden from screen readers: the title link names the row),
 * except the first row's, which is the phone's LCP image. The post page shows
 * the `cover-full` copies instead (`routes/blog/[slug].tsx`).
 */
export function PostCover(
  { src, alt, eager = false, class: extra }: {
    /** The post's `coverImage`, the 1000×420 PNG. */
    src: string
    alt: string
    /** Load now, at high priority: the first /blog row. */
    eager?: boolean
    class?: string
  },
) {
  const { full, mid, small } = coverWebp(src)
  return (
    <picture class={extra}>
      <source
        type="image/webp"
        srcset={`${small} 480w, ${mid} 720w, ${full} 1000w`}
        sizes="(min-width: 640px) 224px, calc(100vw - 2rem)"
      />
      <img
        src={src}
        alt={alt}
        aria-hidden={alt === "" ? "true" : undefined}
        width="1000"
        height="420"
        loading={eager ? "eager" : "lazy"}
        fetchpriority={eager ? "high" : undefined}
        decoding="async"
        class="block w-full h-auto aspect-[1000/420] object-cover rounded-lg border border-rule bg-paper"
      />
    </picture>
  )
}
