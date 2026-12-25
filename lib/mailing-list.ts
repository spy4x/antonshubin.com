/**
 * The site's wiring of the mailing list (#405). Every rule lives in
 * `@spy4x/server/subscribers`: double opt-in, signed confirm and unsubscribe
 * links, the replay rule, the file store and the send log. This module only
 * says where the files are, which secret signs the links and what the links
 * look like on this site.
 *
 * Paths are read from the environment at call time, not at import, so a test
 * can point `SUBSCRIBERS_FILE` at a temp file per run.
 */
import {
  createSubscriptionCrypto,
  type FlowDeps,
  type MailOutcome,
  type SubscriberMail,
  type SubscriptionCrypto,
} from "@spy4x/server/subscribers"
import {
  createFileSendLog,
  createFileSubscriberStore,
  type FileSubscriberStore,
} from "@spy4x/server/subscribers/file"
import type { SendLog } from "@spy4x/server/subscribers"
import {
  createMemoryRateLimiter,
  type RateLimiter,
} from "@spy4x/platform/rate-limit/memory"
import {
  BASE_URL,
  getPreviousUnsubscribeSecrets,
  getUnsubscribeSecret,
} from "./config.ts"

/** The subscriber list unless `SUBSCRIBERS_FILE` says otherwise. Its
 * unsubscribe record is `<file>.unsubscribed`, its lock `<file>.lock`. */
export const DEFAULT_SUBSCRIBERS_FILE = "data/subscribers.json"

/** The newsletter's sent log unless `NEWSLETTER_LOG_FILE` says otherwise. */
export const DEFAULT_NEWSLETTER_LOG_FILE = "data/newsletter-log.json"

/** The list file in use now. */
export function subscribersFile(): string {
  return Deno.env.get("SUBSCRIBERS_FILE") || DEFAULT_SUBSCRIBERS_FILE
}

/** The sent-log file in use now. */
export function newsletterLogFile(): string {
  return Deno.env.get("NEWSLETTER_LOG_FILE") || DEFAULT_NEWSLETTER_LOG_FILE
}

/** The subscriber list as a store. Cheap to build: every store on one path
 * shares the package's in-process queue and the lock file. */
export function subscriberStore(
  path: string = subscribersFile(),
): FileSubscriberStore {
  return createFileSubscriberStore({ path })
}

/** The newsletter's sent log. */
export function newsletterLog(): SendLog {
  return createFileSendLog({ path: newsletterLogFile() })
}

let cached: { secrets: string; crypto: SubscriptionCrypto } | undefined

/**
 * Tokens and keyed hashes under `UNSUBSCRIBE_SECRET`. Throws when the secret
 * is missing or unusable (`getUnsubscribeSecret`). Under the same secret the
 * links and marks the site minted before #405 still verify and match:
 * `legacyTokens: true` keeps the version 1 unsubscribe links in mail sent
 * before #405 working, since `@spy4x/server` refuses them by default (#624).
 * Keep it while any such mail can still be acted on. `previousSecrets` does
 * the same for links signed before a change of the secret (#1099).
 */
export function subscriptionCrypto(
  secret: string = getUnsubscribeSecret(),
  previousSecrets: string[] = getPreviousUnsubscribeSecrets(),
): SubscriptionCrypto {
  const secrets = JSON.stringify([secret, ...previousSecrets])
  if (cached?.secrets !== secrets) {
    cached = {
      secrets,
      crypto: createSubscriptionCrypto({
        secret,
        previousSecrets,
        legacyTokens: true,
      }),
    }
  }
  return cached.crypto
}

/** `${BASE_URL}/unsubscribe?token=...`: the link every mail to a subscriber
 * carries, in its footer and its `List-Unsubscribe` header. */
export function unsubscribeUrl(token: string): string {
  return `${BASE_URL}/unsubscribe?token=${encodeURIComponent(token)}`
}

/** `${BASE_URL}/subscribe/confirm?token=...`: the link the confirm mail carries. */
export function confirmUrl(token: string): string {
  return `${BASE_URL}/subscribe/confirm?token=${encodeURIComponent(token)}`
}

/** Confirmation mails one address may be sent per {@link CONFIRM_MAIL_WINDOW_MS}. */
export const CONFIRM_MAILS_PER_RECIPIENT = 3
export const CONFIRM_MAIL_WINDOW_MS = 3600_000

// One limiter for the whole process, because `flowDeps` runs on every request.
// It lives in memory like the per-client one (lib/rate-limit.ts): the site is
// one process, and a restart only starts the hour again. The package keys it
// on the mailbox's keyed hash, so no address is held here, and the limiter
// sweeps idle keys, so rotating addresses cannot grow memory without bound.
const RECIPIENT_LIMITER = createMemoryRateLimiter({
  limit: CONFIRM_MAILS_PER_RECIPIENT,
  windowMs: CONFIRM_MAIL_WINDOW_MS,
})

/** Confirmation mails the whole site may send per {@link CONFIRM_MAIL_WINDOW_MS},
 * to all addresses together (#733). */
export const CONFIRM_MAILS_PER_SITE = 30

const SITE_LIMITER = createMemoryRateLimiter({
  limit: CONFIRM_MAILS_PER_SITE,
  windowMs: CONFIRM_MAIL_WINDOW_MS,
})

/**
 * The package's recipient limit, with the site-wide cap behind it: a bot that
 * posts a new address from a new IP each time passes both per-key limits, so
 * the site as a whole sends at most {@link CONFIRM_MAILS_PER_SITE} confirm mails
 * an hour. A mail the cap holds back gives its recipient's slot back.
 */
const CONFIRM_LIMITER: RateLimiter = {
  async check(key) {
    const recipient = await RECIPIENT_LIMITER.check(key)
    if (!recipient.allowed) return recipient
    const site = await SITE_LIMITER.check(`site`)
    if (site.allowed) return recipient
    await RECIPIENT_LIMITER.refund?.(key, recipient.at)
    console.warn(`[SUBSCRIBE] site-wide confirm mail cap reached`)
    return site
  },
  reset: (key) => RECIPIENT_LIMITER.reset(key),
}

/**
 * Everything the package's flows need, with the confirm mail limits: whoever
 * asks and from wherever, one address is sent at most
 * {@link CONFIRM_MAILS_PER_RECIPIENT} confirmation mails an hour (#428), and the
 * site at most {@link CONFIRM_MAILS_PER_SITE} (#733). A request over either gets
 * the same answer and no mail. Throws when `UNSUBSCRIBE_SECRET` is unusable;
 * each route turns that into the answer it gave before. `config` replaces the
 * list file and the secret the env names, for a test. A `secret` passed here is
 * used as is, without the validation `UNSUBSCRIBE_SECRET` gets, so only tests
 * should pass it.
 */
export function flowDeps(
  sendMail: (mail: SubscriberMail) => Promise<MailOutcome>,
  config: { path?: string; secret?: string } = {},
): FlowDeps {
  return {
    crypto: subscriptionCrypto(config.secret),
    store: subscriberStore(config.path),
    links: { confirm: confirmUrl, unsubscribe: unsubscribeUrl },
    sendMail,
    limits: { recipient: CONFIRM_LIMITER },
  }
}
