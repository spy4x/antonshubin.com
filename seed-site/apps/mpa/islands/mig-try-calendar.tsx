// deno-lint-ignore-file ui-text/no-literal
import { useSignal } from "@preact/signals"
import { useEffect, useRef, useState } from "preact/hooks"
import { buttonClasses } from "@spy4x/preact-ui/button"
import type { UmamiTracker } from "./site-search.tsx"

type MeetEmbedComponent = typeof import("./meet-embed.tsx").MeetEmbed

/** The press-to-load button's words on `/tools/mig`. */
export const LOAD_CALENDAR_LABEL = `Load my calendar here`

/**
 * "Try it here" on `/tools/mig`: loads the real booking calendar in place only when pressed. Until
 * then the page holds no iframe and makes no request to the scheduler. Without JavaScript it is a
 * plain link to `/book#book`; with JavaScript the press stays on this page, sends `tool-try`
 * (`part: calendar`) and mounts `MeetEmbed` inside a region that takes focus.
 */
export default function MigTryCalendar({ scheduleUrl }: { scheduleUrl: string }) {
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  const shown = useSignal(false)
  const MeetEmbed = useSignal<MeetEmbedComponent | null>(null)
  const region = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (shown.value) region.current?.focus()
  }, [shown.value])

  if (shown.value) {
    return (
      <div
        ref={region}
        role="region"
        aria-label="Booking calendar"
        tabIndex={-1}
        data-mig-try="shown"
        class="w-full focus-visible:outline-hidden"
      >
        {MeetEmbed.value
          ? <MeetEmbed.value scheduleUrl={scheduleUrl} briefHref="/book#brief" />
          : (
            <div class="relative w-full max-w-[36rem]">
              <div class="flex h-[760px] flex-col items-center justify-center gap-3 rounded-xl border border-subtle bg-surface p-6 text-center text-muted">
                <p role="status">Loading the calendar…</p>
              </div>
            </div>
          )}
      </div>
    )
  }
  return (
    <a
      href="/book#book"
      data-mig-try="button"
      data-hydrated={hydrated}
      data-analytics-own=""
      onClick={(event) => {
        event.preventDefault()
        ;(globalThis as { umami?: UmamiTracker }).umami?.track(`tool-try`, {
          item: `mig`,
          part: `calendar`,
        })
        shown.value = true
        import(`./meet-embed.tsx`).then(
          (m) => MeetEmbed.value = m.MeetEmbed,
          () => globalThis.location.assign(`/book#book`),
        )
      }}
      class={buttonClasses(`outline`, `lg`)}
    >
      {LOAD_CALENDAR_LABEL}
    </a>
  )
}
