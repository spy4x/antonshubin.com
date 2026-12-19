import type { ComponentChildren, JSX } from "preact"
import { sourceLabel, WORDS } from "../content/home.ts"
import { TAP_AREA } from "./home-section.tsx"

/** "2026-09-26" → "26 Sep 2026" (en-GB would print "Sept"). */
function formatCheckedOn(iso: string): string {
  const parts = new Intl.DateTimeFormat(`en-US`, {
    day: `numeric`,
    month: `short`,
    year: `numeric`,
    timeZone: `UTC`,
  }).formatToParts(new Date(`${iso}T00:00:00Z`))
  const part = (type: string) => parts.find((p) => p.type === type)?.value
  return `${part(`day`)} ${part(`month`)} ${part(`year`)}`
}

export interface NoteProps {
  text: string
  href: string
  checkedOn: string
}

/**
 * A claim with its note under it: one first-person sentence, a link to the source, and the day the
 * source was read. `id` is stamped as `data-note-ref`, so a test finds every sourced claim. The
 * link's name holds the linked domain, because a plain "Source" would sit next to a claim's own
 * link to the same address with nothing to tell them apart by ear.
 */
export function WithNote(
  { id, note, children }: { id: string; note: NoteProps; children: ComponentChildren },
): JSX.Element {
  return (
    <div data-note-ref={id} class="flex flex-col gap-1">
      {children}
      <p class="text-xs italic text-muted">
        {note.text}{" "}
        <a
          href={note.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={sourceLabel(new URL(note.href).hostname)}
          class={`not-italic underline underline-offset-4 ${TAP_AREA}`}
        >
          {WORDS.source}
        </a>{" "}
        ({WORDS.checked} {formatCheckedOn(note.checkedOn)})
      </p>
    </div>
  )
}
