// The booking calendar's plain helpers, apart from its island (`islands/meet-embed.tsx`), whose
// every export is an island: the page and the tests import these without waking anything.

/**
 * The reserved height of the placeholder box, and the hidden frame's height until the scheduler's
 * first `mig:height` message arrives, close to its first booking step so nothing below moves.
 */
export const INITIAL_EMBED_HEIGHT_PX = 760

/**
 * A `mig:height` message never resizes the frame past this many CSS pixels: a guard against a
 * misbehaving page in the frame growing the iframe without bound. A taller height is clamped to
 * it, not rejected. Observed heights run to 1482px (320px wide, text at 125%), so the cap clears
 * them; the booking flow scrolls inside the frame past it.
 */
export const MAX_EMBED_HEIGHT_PX = 2000

/** How long the placeholder waits for the first height before it says the calendar did not load. */
export const EMBED_TIMEOUT_MS = 8000

/** The placeholder's three states: waiting, the calendar showed, or it never did. */
export type EmbedState = `loading` | `ready` | `failed`

/** Fail only if the calendar is still loading after one uninterrupted visible wait. */
export function watchEmbedTimeout(
  page: EventTarget & { readonly visibilityState: DocumentVisibilityState },
  state: { readonly current: EmbedState },
  fail: () => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const onVisibility = () => {
    clearTimeout(timer)
    if (page.visibilityState !== `visible`) return
    timer = setTimeout(() => {
      if (state.current === `loading`) fail()
    }, EMBED_TIMEOUT_MS)
  }
  page.addEventListener(`visibilitychange`, onVisibility)
  onVisibility()
  return () => {
    clearTimeout(timer)
    page.removeEventListener(`visibilitychange`, onVisibility)
  }
}

/**
 * The iframe-friendly scheduler address: `scheduleUrl` without a trailing slash, then `/embed`
 * with `?theme=light` or `?theme=dark`, which the scheduler honours through the whole booking
 * flow. Without a theme it follows the visitor's device, not this page.
 */
export function embedUrl(scheduleUrl: string, theme: `light` | `dark`): string {
  return `${scheduleUrl.replace(/\/+$/, ``)}/embed?theme=${theme}`
}

type EmbedEvent = Pick<MessageEvent, `origin` | `source` | `data`>

/**
 * The message's data when it comes from the embed's own iframe (`embedOrigin` and that exact
 * `contentWindow`, so no other frame on the page can fake one), or `null`.
 */
function embedMessageData(
  event: EmbedEvent,
  embedOrigin: string,
  iframeWindow: Window | null | undefined,
): { type?: unknown; height?: unknown } | null {
  if (!embedOrigin || event.origin !== embedOrigin) return null
  if (!iframeWindow || event.source !== iframeWindow) return null
  const data = event.data
  return data && typeof data === `object` ? data : null
}

/**
 * The frame's height when `event` is a genuine `mig:height` message from the embed's own iframe,
 * clamped to {@link MAX_EMBED_HEIGHT_PX}; `null` for any other message or a height that is not a
 * positive integer.
 */
export function isEmbedHeightMessage(
  event: EmbedEvent,
  embedOrigin: string,
  iframeWindow: Window | null | undefined,
): number | null {
  const data = embedMessageData(event, embedOrigin, iframeWindow)
  if (data?.type !== `mig:height`) return null
  const height = data.height
  if (typeof height !== `number` || !Number.isInteger(height) || height <= 0) return null
  return Math.min(height, MAX_EMBED_HEIGHT_PX)
}

/** Whether `event` is the scheduler's `mig:booked`, sent from its confirmation page. */
export function isEmbedBookedMessage(
  event: EmbedEvent,
  embedOrigin: string,
  iframeWindow: Window | null | undefined,
): boolean {
  return embedMessageData(event, embedOrigin, iframeWindow)?.type === `mig:booked`
}
