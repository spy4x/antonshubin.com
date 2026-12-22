import type { JSX } from "preact"
import { LoopVideo, type LoopVideoProps } from "@spy4x/preact-ui/loop-video"

// The pages build every prop on the server, so this file imports nothing of the site's own.

/** One feature loop: the poster without JavaScript, the clip playing while it is in view with it. */
export function LoopClip(props: LoopVideoProps): JSX.Element {
  return <LoopVideo {...props} />
}
