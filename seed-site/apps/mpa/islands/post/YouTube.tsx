import type { JSX } from "preact"
import { YouTubeVideo } from "@spy4x/preact-ui/youtube-video"
import type { FigureFrame } from "../../components/post-figure.tsx"

/** The figure's id on the page. */
export const anchor = `video`
export const props = {
  videoId: `/^[\\w-]{11}$/`,
  title: `string > 0`,
  poster: `/^\\/img\\/[\\w\\/-]+\\.webp$/`,
  "+": `reject`,
}

/**
 * A post's YouTube video: its own still and a play link. YouTube is asked for nothing until the
 * press, and without JavaScript the link opens the video.
 */
export default function YouTube(
  { videoId, title, poster, figure }: {
    videoId: string
    title: string
    poster: string
    figure: FigureFrame
  },
): JSX.Element {
  return (
    <figure id={figure.id} data-live class="scroll-mt-16">
      <YouTubeVideo
        videoId={videoId}
        title={title}
        poster={{ src: poster, width: 1000, height: 420 }}
      />
    </figure>
  )
}
