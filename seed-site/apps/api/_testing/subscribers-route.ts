import { createKvStore, type RateLimitStore } from "@spy4x/platform/rate-limit"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import type { SubscriberStore } from "@spy4x/server/subscribers"
import { createMemorySubscriberStore } from "@spy4x/server/subscribers/memory"
import type { SubscriberList } from "@domain/subscribers"
import type { Language } from "@domain/identity"
import type { TurnstileCheck as BotCheck } from "@spy4x/server/http/turnstile"
import { BOT_CHECK_OFF } from "./bot-check.ts"
import {
  createFormTickets,
  createListCrypto,
  createRecipientLimitKey,
  type SubscribersSetup,
} from "@server/subscribers/subscribers.ts"
import {
  API_URL,
  mountRoute,
  sameOriginWithoutCookieHeaders,
  WEB_APP_URL,
} from "./mutation-requests.ts"
import { createSubscriberRateLimits } from "../middlewares/subscriber-rate-limits.ts"
import { createSubscribersRoute } from "../routes/subscribers.ts"

/** A throwaway secret for these tests only. */
export const SETUP: SubscribersSetup = {
  secret: `route-test-`.repeat(4),
  previousSecrets: [],
}

/**
 * A new in-process store each call, standing in for one limiter's share of Valkey. Each read
 * adds the limiter's `name` to `spent`.
 */
export function memoryStore(name: string, spent: string[] = []): RateLimitStore {
  const entries = new Map<string, unknown>()
  return createKvStore({
    backend: {
      get: (key) => Promise.resolve(void spent.push(name)).then(() => entries.get(key)),
      set: (key, value) => Promise.resolve(void entries.set(key, value)),
      delete: (key) => Promise.resolve(void entries.delete(key)),
    },
  })
}

/** The route's clock in every test: a fixed instant, moved by a test that needs time to pass. */
export const START = Date.UTC(2026, 11, 7, 12)

/** The limiters a subscribe spends after the IP's: none of them may move for a refused ticket. */
export const MAIL_BUDGETS = [
  `ratelimit-subscribe-recipient`,
  `ratelimit-subscribe-site`,
  `ratelimit-subscribe-ticket`,
]

let ticketsIssued = 0

/**
 * A ticket signed with `setup` as if issued `ageMs` before {@link START}. Each call stamps a
 * different millisecond, so no two share a ticket's budget.
 */
export async function ticketAged(ageMs: number, setup = SETUP): Promise<string> {
  const issuedAt = START - ageMs - ticketsIssued++
  return await (await createFormTickets(setup, () => issuedAt)).issue()
}

export interface Built {
  app: ReturnType<typeof mountRoute>
  store: SubscriberStore
  confirmMails: [SubscriberList, string, Language | null][]
  welcomeMails: [SubscriberList, string, Language | null][]
  /** Every language kept for a subscriber, with its list and address. */
  remembered: [SubscriberList, string, Language][]
  logged: string[]
  /** The name of every limiter read, once per read. */
  spent: string[]
  /** The route's clock; a test sets `at` to move it. */
  clock: { at: number }
}

export function buildApp(
  {
    setup = SETUP,
    strictLimit = 1_000,
    store = createMemorySubscriberStore(),
    botCheck = BOT_CHECK_OFF,
  }: {
    setup?: SubscribersSetup | null
    strictLimit?: number
    store?: SubscriberStore
    botCheck?: BotCheck
  } = {},
): Built {
  const confirmMails: Built["confirmMails"] = []
  const welcomeMails: Built["welcomeMails"] = []
  const remembered: Built["remembered"] = []
  const logged: string[] = []
  const spent: string[] = []
  const clock = { at: START }
  const line = (...args: unknown[]) => void logged.push(args.map(String).join(` `))
  const route = createSubscribersRoute({
    setup,
    store: () => store,
    webAppUrl: WEB_APP_URL,
    rateLimits: createSubscriberRateLimits({
      windowMs: 60_000,
      strictLimit,
      store: (name) => memoryStore(name, spent),
      recipientKey: async (email) => await (await createRecipientLimitKey(SETUP))(email),
    }),
    now: () => clock.at,
    requestConfirmMail: (list, email, language) =>
      Promise.resolve(void confirmMails.push([list, email, language])),
    requestWelcomeMail: (list, email, language) =>
      Promise.resolve(void welcomeMails.push([list, email, language])),
    rememberLanguage: (list, email, language) =>
      Promise.resolve(void remembered.push([list, email, language])),
    log: { error: line, warn: line },
    botCheck,
  })
  return {
    app: mountRoute(`/subscribers`, route, null),
    store,
    confirmMails,
    welcomeMails,
    remembered,
    logged,
    spent,
    clock,
  }
}

/**
 * Posts `body` as a form does: an object gets the empty honeypot field and a fresh ticket a
 * minute old, unless it names its own (`ticket: undefined` posts none).
 */
export async function subscribe(
  app: Built["app"],
  body: unknown,
  headers = sameOriginWithoutCookieHeaders,
) {
  return app.request(`${API_URL}/subscribers`, {
    method: `POST`,
    headers: { ...headers },
    body: typeof body === `string`
      ? body
      : JSON.stringify({ ...EMPTY_HONEYPOT, ticket: await ticketAged(60_000), ...body as object }),
  })
}

/** Lists `email` on `news` the way a confirm does, and returns its unsubscribe token. */
export async function listed(store: SubscriberStore, email: string): Promise<string> {
  const crypto = await createListCrypto(SETUP, `news`)
  const key = await crypto.subscriberKey(email)
  await store.add({
    email,
    key,
    mark: await crypto.unsubscribeMark(email),
    issuedAt: Date.now(),
    at: new Date(),
  })
  return await crypto.unsubscribeToken(email, key)
}

export const EMPTY_HONEYPOT = { [HONEYPOT_FIELD_NAME]: `` }
