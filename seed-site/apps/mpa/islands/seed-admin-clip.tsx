import type { JSX } from "preact"
import { useEffect, useState } from "preact/hooks"
import { DemoVideo } from "@spy4x/preact-ui/demo-video"
import { SEED_ADMIN_VIDEO } from "../components/tools/seed-data.ts"

/**
 * Seed's admin panel video, further down `/tools/seed`: no loop and no captions track, because the
 * picture carries the captions. Like `ToolClip`, it fetches no video byte before its play link is
 * pressed and the press is counted as `demo-play` by the site's `analytics.js`.
 */
export default function SeedAdminClip(): JSX.Element {
  // Before hydration the play link opens the file itself; the browser tests wait for this.
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return (
    <div class="w-full" data-hydrated={hydrated}>
      <DemoVideo
        poster={SEED_ADMIN_VIDEO.poster}
        sources={SEED_ADMIN_VIDEO.sources}
        title={SEED_ADMIN_VIDEO.title}
        data-analytics-press="demo-play"
        data-analytics-item="seed"
        data-analytics-place="body"
      />
    </div>
  )
}
