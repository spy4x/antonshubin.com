// What the brief form and `/api/lead` share: the line a brief starts with when
// the visitor came from a catalog item (`/book?service=<slug>`, #272), and the
// field limits. No imports, so the lead form island can use it without pulling
// the catalog into its bundle.

/** The longest name and description a brief may have, after trimming. */
export const NAME_MAX = 200
export const BRIEF_MAX = 10_000
export const NAME_TOO_LONG =
  `Shorten your name to ${NAME_MAX} characters or fewer`
export const BRIEF_TOO_LONG = `Shorten your description to ${
  BRIEF_MAX.toLocaleString("en-US")
} characters or fewer`

/** The editable first line of a brief about one catalog item. */
export function briefPrefill(shortTitle: string): string {
  return `About: ${shortTitle}\n\n`
}

/**
 * True when `text` holds nothing but the prefill (or nothing at all): the
 * prefill alone does not count as describing an idea or an app.
 */
export function isEmptyBrief(text: string, shortTitle?: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return true
  return shortTitle !== undefined &&
    trimmed === briefPrefill(shortTitle).trim()
}
