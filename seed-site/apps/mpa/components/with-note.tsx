import { useFormat } from "@spy4x/preact-ui/format"
import type { ComponentChildren, JSX } from "preact"
import { sourceLabel, WORDS } from "../content/home.ts"
import { TAP_AREA } from "./home-section.tsx"

export interface NoteProps {
  text: string
  href: string
  /** The day the source was read, as `YYYY-MM-DD`; a note without one says no day. */
  checkedOn?: string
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
  const format = useFormat().utc()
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
        </a>
        {note.checkedOn && ` (${WORDS.checked} ${format.date(`${note.checkedOn}T00:00:00Z`)})`}
      </p>
    </div>
  )
}
