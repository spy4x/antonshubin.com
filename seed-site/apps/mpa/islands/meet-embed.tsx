// deno-lint-ignore-file ui-text/no-literal
import { useEffect, useRef, useState } from "preact/hooks"
import { TEXT_LINK } from "../components/home-section.tsx"
import { NewTabHint } from "../components/new-tab-hint.tsx"
import { eventAttrs } from "../content/analytics.ts"
import { NEW_TAB_LABEL } from "../content/book.ts"
import { BRIEF_LABEL } from "../content/home.ts"
import {
  type EmbedState,
  embedUrl,
  INITIAL_EMBED_HEIGHT_PX,
  isEmbedBookedMessage,
  isEmbedHeightMessage,
  watchEmbedTimeout,
} from "../meet-embed.ts"
import type { UmamiTracker } from "./site-search.tsx"

/** Counts `name` when analytics is on and not blocked. */
function track(name: string): void {
  ;(globalThis as { umami?: UmamiTracker }).umami?.track(name, {})
}

/**
 * The booking calendar. The server renders a reserved box that says "Loading the calendar…", so
 * nothing below it moves when the frame arrives. After hydration the `message` listener is
 * attached first and only then is the iframe inserted, so the scheduler's first height cannot
 * arrive before anyone listens. The frame stays invisible behind the box until that first valid
 * message, then replaces it at the reported height. After a full visible wait without one, the box
 * says the calendar did not load and offers the scheduler in a new tab, and the written brief at
 * `briefHref` (a refused frame still
 * fires `load`, so the message, not `load`, is the only proof); a message that arrives later
 * still shows the calendar. Without JavaScript the box shows the new-tab link instead.
 */
export function MeetEmbed(
  { scheduleUrl, briefHref }: { scheduleUrl: string; briefHref?: string },
) {
  // The frame's address, set once on mount from the page's theme: the server cannot know it.
  // A later theme toggle does not reload the frame, which would drop the visitor's chosen slot.
  const [url, setUrl] = useState<string | null>(null)
  const [state, setShown] = useState<EmbedState>(`loading`)
  const [height, setHeight] = useState(INITIAL_EMBED_HEIGHT_PX)
  // What the listener and the timer read: the state they would otherwise see stale.
  const current = useRef<EmbedState>(`loading`)
  const setState = (next: EmbedState) => {
    current.current = next
    setShown(next)
  }
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const embedOrigin = URL.parse(scheduleUrl)?.origin ?? ``

  // The listener is attached here and the iframe is inserted by the effect's last line, so the
  // frame can never load before the listener exists.
  useEffect(() => {
    if (!embedOrigin) return
    let shown = false
    const onMessage = (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow
      if (isEmbedBookedMessage(event, embedOrigin, iframeWindow)) {
        track(`call-booked`)
        return
      }
      const next = isEmbedHeightMessage(event, embedOrigin, iframeWindow)
      if (next === null) return
      setHeight(next)
      setState(`ready`)
      if (!shown) {
        shown = true
        track(`calendar-shown`)
      }
    }
    globalThis.addEventListener(`message`, onMessage)
    const stopTimeout = watchEmbedTimeout(document, current, () => {
      setState(`failed`)
      track(`calendar-failed`)
    })
    const dark = document.documentElement.classList.contains(`dark`)
    setUrl(embedUrl(scheduleUrl, dark ? `dark` : `light`))
    return () => {
      stopTimeout()
      globalThis.removeEventListener(`message`, onMessage)
    }
  }, [embedOrigin, scheduleUrl])

  const ready = state === `ready`
  const failed = state === `failed`
  const link = (counted: boolean) => (
    <a
      href={scheduleUrl}
      target="_blank"
      rel="noopener noreferrer"
      {...(counted ? eventAttrs(`book`, { place: `calendar` }) : {})}
      class={`inline-flex min-h-11 items-center sm:min-h-9 ${TEXT_LINK}`}
    >
      {NEW_TAB_LABEL}
      <NewTabHint />
    </a>
  )

  return (
    <div
      data-meet-embed={state}
      class="relative w-full max-w-[36rem]"
      // The height is here and the frame stays out of the flow: a frame that joins it makes the
      // browser lose its place, so a visitor sent to `#brief` below would see the page jump.
      style={ready ? { height: `${height}px` } : undefined}
    >
      {!ready && (
        <div
          data-meet-embed-placeholder
          // A class, not a style attribute: the page's policy refuses inline styles. The height is
          // `INITIAL_EMBED_HEIGHT_PX`.
          class="flex h-[760px] flex-col items-center justify-center gap-3 rounded-xl border border-subtle bg-surface p-6 text-center text-muted"
        >
          <p role="status" class="[@media(scripting:none)]:hidden">
            {failed ? `The calendar didn't load here.` : `Loading the calendar…`}
          </p>
          {failed && (
            <p>
              {link(true)}
              {briefHref && (
                <>
                  {` or `}
                  <a
                    href={briefHref}
                    {...eventAttrs(`brief`, { place: `calendar` })}
                    class={`inline-flex min-h-11 items-center sm:min-h-9 ${TEXT_LINK}`}
                  >
                    {BRIEF_LABEL.charAt(0).toLowerCase() + BRIEF_LABEL.slice(1)}
                  </a>
                </>
              )}
            </p>
          )}
          <p class="hidden [@media(scripting:none)]:block">
            The calendar needs JavaScript. {link(false)}
          </p>
        </div>
      )}
      {url && (
        <iframe
          ref={iframeRef}
          src={url}
          title="Schedule a call with Anton Shubin"
          loading="lazy"
          referrerpolicy="strict-origin-when-cross-origin"
          sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
          aria-hidden={ready ? undefined : `true`}
          tabIndex={ready ? undefined : -1}
          class={`absolute inset-x-0 top-0 ${ready ? `` : `invisible`}`}
          style={{
            width: `100%`,
            height: `${ready ? height : INITIAL_EMBED_HEIGHT_PX}px`,
            border: `0`,
          }}
        />
      )}
    </div>
  )
}
