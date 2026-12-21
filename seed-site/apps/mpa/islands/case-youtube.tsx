import type { JSX } from "preact"
import { YouTubeVideo } from "@spy4x/preact-ui/youtube-video"

/**
 * A case page's YouTube video: the library's `YouTubeVideo`, which asks YouTube for nothing until
 * its play link is pressed. The press is counted as `demo-play` by the site's `analytics.js`
 * (`data-analytics-press`), the way the home video's is, never by a `data-umami-event` attribute,
 * which Umami's tracker would follow to youtube.com. The poster becomes the player on the first
 * press, so the link is gone and one view sends one event.
 */
export default function CaseYouTube(
  { videoId, poster, title }: {
    videoId: string
    /** The self-hosted still, the page's one eager, high-priority image. */
    poster: { src: string; srcset?: string; sizes?: string; width: number; height: number }
    title: string
  },
): JSX.Element {
  return (
    <YouTubeVideo
      videoId={videoId}
      poster={poster}
      title={title}
      eager
      data-analytics-press="demo-play"
    />
  )
}
