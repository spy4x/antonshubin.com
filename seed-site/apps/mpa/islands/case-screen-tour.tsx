import type { JSX } from "preact"
import { ScreenTour } from "@spy4x/preact-ui/screen-tour"
import { CASE_WORDS } from "../content/case-page.ts"
import type { CaseTourStep } from "../content/case-tour.ts"
import type { UmamiTracker } from "./site-search.tsx"

/** The `case-try` events this page view has sent, as `item` and `step`. */
const sent = new Set<string>()

/**
 * Counts a step in Umami as `case-try` (`part: tour`, unless `part` says otherwise) the first
 * time it is picked in this page view, and never again. Sends nothing without the tracker, which
 * `_app.tsx` loads only while analytics is on. A tracker that throws never breaks the tour.
 *
 * @param item The project's slug.
 * @param step The picked step's id.
 * @param umami The tracker, `window.umami`: absent while analytics is off or when it was blocked.
 * @param part The interaction the step belongs to: `tour` by default, `device` for a device switch.
 */
export function trackCaseTry(
  item: string,
  step: string,
  umami: UmamiTracker | undefined,
  part = `tour`,
): void {
  const key = `${item}\n${part}\n${step}`
  if (!umami || sent.has(key)) return
  sent.add(key)
  try {
    umami.track(`case-try`, { item, part, step })
  } catch {
    // Analytics never breaks the tour.
  }
}

/**
 * A case page's walkthrough: the library's `ScreenTour` with the site's wording. The server
 * renders every step's text; this island only adds the switching and the `case-try` event.
 */
export default function CaseScreenTour(
  { item, steps, frame, label, hero = false, numbered = true }: {
    /** The project's slug, the event's `item`. */
    item: string
    steps: CaseTourStep[]
    frame: `plain` | `phone`
    /** The tab list's accessible name: the section's heading. */
    label: string
    /** The tour is the page's hero: its first screenshot gets `fetchpriority="high"`. */
    hero?: boolean
    /** Number the tabs: on for a sequence of steps, off for screens grouped by job. */
    numbered?: boolean
  },
): JSX.Element {
  return (
    <ScreenTour
      steps={steps}
      frame={frame}
      numbered={numbered}
      fetchPriority={hero ? `high` : undefined}
      label={label}
      closeLabel={CASE_WORDS.close}
      previousLabel={CASE_WORDS.previous}
      nextLabel={CASE_WORDS.next}
      counterLabel={CASE_WORDS.counter}
      onSelect={(step) => trackCaseTry(item, step, (globalThis as { umami?: UmamiTracker }).umami)}
    />
  )
}
