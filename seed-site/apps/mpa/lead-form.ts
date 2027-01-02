/** What the written brief's form checks and says, apart from its markup (`islands/lead-form.tsx`). */
import { BRIEF_MAX, BRIEF_TOO_LONG, isEmptyBrief, NAME_MAX, NAME_TOO_LONG } from "@domain/briefs"

/** Shown when the brief did not reach the server, or the server failed it. */
export const SEND_FAILED = `Your brief didn't send. Try again in a minute, or email me directly.`

/** How long the form waits for the server before it says it does not know. */
export const SEND_TIMEOUT_MS = 15_000

/** The fields that can be wrong, by their id, in the order the form shows them. */
export type BriefField = `lead-name` | `lead-email` | `lead-stack`

/** What is wrong with each invalid field. */
export type FieldErrors = Partial<Record<BriefField, string>>

/** What the visitor typed in the required fields. */
export interface TypedBrief {
  name: string
  email: string
  techStack: string
}

/** What a 429 says, from its `Retry-After` seconds. */
export function tooManyMessage(retryAfter: string | null): string {
  const seconds = Number(retryAfter)
  if (!Number.isFinite(seconds) || seconds <= 0) return SEND_FAILED
  const minutes = Math.ceil(seconds / 60)
  const [count, unit] = minutes < 60 ? [minutes, `minute`] : [Math.ceil(minutes / 60), `hour`]
  return `Your brief didn't send. Try again in ${count} ${unit}${
    count === 1 ? `` : `s`
  }, or email me directly.`
}

/** What is wrong with a typed address; `undefined` when it can be sent. The server checks it again. */
function emailError(email: string): string | undefined {
  if (!email.trim()) return `Enter your email`
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return `Enter an email like name@example.com`
}

/** Every invalid field's error, in the order the form shows the fields. */
export function briefErrors(typed: TypedBrief, serviceTitle?: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!typed.name.trim()) errors[`lead-name`] = `Enter your name`
  else if (typed.name.trim().length > NAME_MAX) errors[`lead-name`] = NAME_TOO_LONG
  const email = emailError(typed.email)
  if (email) errors[`lead-email`] = email
  if (isEmptyBrief(typed.techStack, serviceTitle)) {
    errors[`lead-stack`] = `Tell me what you need help with`
  } else if (typed.techStack.trim().length > BRIEF_MAX) errors[`lead-stack`] = BRIEF_TOO_LONG
  return errors
}
