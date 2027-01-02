/** The written brief's words, which the form, the home page and the booking page share. */
import { requireOffer } from "./home.ts"

/** What the written brief promises; the form and `/book` both say it. */
export const BRIEF_PROMISE =
  `Send me your idea or your current app and I'll write back with 3 concrete architectural improvements. No cost. No commitment. I reply by email myself, within one working day.`

/** The brief's heading when it asks for the paid strategy session. */
export const SESSION_HEADING = `Request a strategy session`

/** The price of the service `slug` when its brief asks for the paid session, else `undefined`. */
export function sessionPrice(slug: string | undefined): string | undefined {
  return slug === `strategy-call` ? requireOffer(slug).price : undefined
}

/** What the brief of the paid session promises instead of {@link BRIEF_PROMISE}. */
export function sessionPromise(price: string): string {
  return `The 60-minute session costs ${price}. Tell me what you'd like to cover. Within one working day, I'll email you a Stripe invoice and available times.`
}
