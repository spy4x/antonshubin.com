/**
 * The project brief: what a visitor writes to ask for work, and the rules the form, the website
 * and the API share. Delivering one is `libs/server/briefs/`.
 *
 * @module
 */
import { parseBareAddress } from "@spy4x/email/address"

/** The longest name and description a brief may have, after trimming. */
export const NAME_MAX = 200
export const BRIEF_MAX = 10_000
export const NAME_TOO_LONG = `Shorten your name to ${NAME_MAX} characters or fewer`
export const BRIEF_TOO_LONG = `Shorten your description to ${
  BRIEF_MAX.toLocaleString(`en-US`)
} characters or fewer`

/** The shortest time a person has the form open, as their browser measures it. */
const MIN_OPEN_MS = 3_000

/** The longest slug and title of a {@link BriefService}; the site's own are far shorter. */
const SERVICE_MAX = 100

/** The question about how the visitor found the site, as the form's label shows it. */
export const SOURCE_LABEL = `Where did you find me?`

/** The value of the choice that reveals a text box. */
export const OTHER_SOURCE = `other`

/** The choices, in the order the form lists them. */
export const LEAD_SOURCES = [
  { value: `upwork`, label: `Upwork` },
  { value: `linkedin`, label: `LinkedIn` },
  { value: `referral`, label: `Someone referred me` },
  { value: `search`, label: `Google or another search engine` },
  { value: `ai`, label: `An AI assistant (ChatGPT, Claude…)` },
  { value: `youtube`, label: `YouTube` },
  { value: OTHER_SOURCE, label: `Other` },
] as const

/** The longest "Other" answer the form takes and the server keeps. */
export const SOURCE_OTHER_MAX = 80

/** The service a visitor came from (`/book?service=<slug>`). */
export interface BriefService {
  slug: string
  shortTitle: string
}

/** A brief that passed {@link validateBrief}. */
export interface Brief {
  name: string
  email: string
  /** The description: the field keeps the name the old site's form posts. */
  techStack: string
  service?: BriefService
  /** Where the visitor found the site, as {@link leadSource} words it. */
  source?: string
}

/** `text` without NUL characters, which Postgres cannot store. */
const storable = (text: string) => text.replaceAll(`\0`, ``)

/** The editable first line of a brief about one service. */
export function briefPrefill(shortTitle: string): string {
  return `About: ${shortTitle}\n\n`
}

/** Whether `text` holds nothing but the prefill, which describes no idea and no app. */
export function isEmptyBrief(text: string, shortTitle?: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return true
  return shortTitle !== undefined && trimmed === briefPrefill(shortTitle).trim()
}

/**
 * The answer to {@link SOURCE_LABEL} as the mail shows it, or `undefined` for none. An unknown
 * choice is dropped, never echoed; the free text counts only with the "other" choice, on one line
 * and cut to {@link SOURCE_OTHER_MAX} characters.
 */
export function leadSource(source: unknown, other: unknown): string | undefined {
  const choice = LEAD_SOURCES.find(({ value }) => value === source)
  if (!choice) return undefined
  if (choice.value !== OTHER_SOURCE) return choice.label
  const text = typeof other === `string`
    ? storable(other).replace(/\s+/g, ` `).trim().slice(0, SOURCE_OTHER_MAX)
    : ``
  return text ? `${choice.label}: ${text}` : choice.label
}

/** A service the website resolved, or `undefined` for anything that is not one short line each. */
function briefService(value: unknown): BriefService | undefined {
  if (!value || typeof value !== `object`) return undefined
  const { slug, shortTitle } = value as Record<string, unknown>
  const isLine = (text: unknown): text is string =>
    typeof text === `string` && text.length > 0 && text.length <= SERVICE_MAX &&
    !/[\p{Cc}\u2028\u2029]/u.test(text)
  return isLine(slug) && isLine(shortTitle) ? { slug, shortTitle } : undefined
}

/**
 * Checks a posted brief and answers the sentence the form shows for the first thing wrong. The
 * address must be a bare one: a display name, `<`, `>` or `"` is refused.
 */
export function validateBrief(
  payload: unknown,
): { ok: false; error: string } | { ok: true; brief: Brief } {
  const refuse = (error: string) => ({ ok: false as const, error })
  if (!payload || typeof payload !== `object`) return refuse(`Invalid request body`)
  const body = payload as Record<string, unknown>

  // The form always sends the honeypot, blank; a bot fills it or leaves it out.
  if (typeof body._website !== `string` || body._website.trim() !== ``) {
    return refuse(`Invalid request`)
  }
  // The browser measures how long the form was open, so no wall clock matters. A post without the
  // number passes: it is no proof of a bot.
  if (
    typeof body._elapsed === `number` && Number.isFinite(body._elapsed) &&
    body._elapsed < MIN_OPEN_MS
  ) {
    return refuse(`Please wait a moment before submitting`)
  }
  if (typeof body.name !== `string` || !storable(body.name).trim()) {
    return refuse(`Name is required`)
  }
  const name = storable(body.name).trim()
  if (name.length > NAME_MAX) return refuse(NAME_TOO_LONG)
  const email = typeof body.email === `string` ? parseBareAddress(body.email) : null
  if (!email) return refuse(`Valid email is required`)
  const service = briefService(body.service)
  const techStack = typeof body.techStack === `string` ? storable(body.techStack).trim() : ``
  if (isEmptyBrief(techStack, service?.shortTitle)) {
    return refuse(`Tech stack description is required`)
  }
  if (techStack.length > BRIEF_MAX) return refuse(BRIEF_TOO_LONG)
  const source = leadSource(body.source, body.sourceOther)
  return {
    ok: true,
    brief: {
      name,
      email,
      techStack,
      ...(service ? { service } : {}),
      ...(source ? { source } : {}),
    },
  }
}
