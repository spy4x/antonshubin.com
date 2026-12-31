import type { JSX } from "preact"
import { useEffect, useState } from "preact/hooks"
import { DemoVideo, type DemoVideoPoster } from "@spy4x/preact-ui/demo-video"

/**
 * A `/tools` hub clip: the library's `DemoVideo`, which fetches no video byte before its play link
 * is pressed. The captions track is offered but off: the picture already carries the captions. The
 * press is counted as `demo-play` by the site's `analytics.js` (`data-analytics-press`), never by a
 * `data-umami-event` attribute, which Umami's tracker would follow to the video file.
 */
export default function ToolClip(
  { item, place, poster, title, eager = false }: {
    /** The tool's slug: the event's `item`, and the clip's folder under `/video/tools/`. */
    item: string
    place: `hero` | `card`
    poster: DemoVideoPoster
    title: string
    /** True only for the spotlight, whose poster is the page's one eager image. */
    eager?: boolean
  },
): JSX.Element {
  // Before hydration the play link opens the file itself; the browser tests wait for this.
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  const path = `/video/tools/${item}`
  return (
    <div class="w-full" data-hydrated={hydrated}>
      <DemoVideo
        poster={poster}
        sources={[
          { src: `${path}/demo.webm`, type: `video/webm` },
          { src: `${path}/demo.mp4`, type: `video/mp4` },
        ]}
        tracks={[{ src: `${path}/captions.vtt`, srclang: `en`, label: `English` }]}
        title={title}
        eager={eager}
        loop
        data-analytics-press="demo-play"
        data-analytics-item={item}
        data-analytics-place={place}
      />
    </div>
  )
}
