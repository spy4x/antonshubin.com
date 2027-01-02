// deno-lint-ignore-file ui-text/no-literal -- the words of one English post
import type { JSX } from "preact"
import type { FigureFrame } from "../../components/post-figure.tsx"

const CLIP = `/video/blog/rear-wheel-squeak`

/** The figure's id on the page: the address the old site gave it. */
export const anchor = `recording`
export const props = { "+": `reject` }

/**
 * The squeak post's recording, original and filtered, with captions. The browser's own controls
 * play it, so it works without JavaScript; the file loads only when the reader presses play.
 */
export default function Recording({ figure }: { figure: FigureFrame }): JSX.Element {
  return (
    <figure id={figure.id} data-live class="scroll-mt-16">
      <video
        controls
        playsInline
        preload="none"
        width="960"
        height="800"
        aria-label="Rear wheel squeak, original and filtered"
        poster={`${CLIP}.webp`}
        src={`${CLIP}.mp4`}
        class="h-auto w-full rounded-xl border border-subtle"
      >
        <track kind="captions" srclang="en" label="English" src={`${CLIP}.vtt`} />
      </video>
    </figure>
  )
}
