// The ts-libs page's own content (#459): every package with its README table
// line and one example from its docs, and the README's "Why ts-libs"
// points. Every string is copied from the ts-libs repository at
// `TS_LIBS_TAG`; `test/tools/ts-libs.test.ts` fails when one no longer
// appears in the docs at that tag, read from the copies in
// `test/fixtures/ts-libs/`. A later upstream change is caught only when the tag
// is bumped and `deno task pull:ts-libs-readmes` refreshes those copies.

/** The ts-libs release whose READMEs these strings are copied from. */
export const TS_LIBS_TAG = "v1.174.0"

/** One package of ts-libs, as the "Pick a package" list shows it. */
export interface TsLibsPackage {
  /** The JSR name without the `@spy4x/` scope; also the repository folder. */
  name: string
  /** The root README table's "What it holds" cell. */
  holds: string
  /** The root README table's "Runs on" cell. */
  runsOn: string
  /**
   * An example from the README or module docs: its lines are, in order, lines of one
   * `ts` block there (a block may be trimmed, never added to), at most 15.
   */
  example: string
}

/** Every package, in the root README's table order. */
export const tsLibsPackages: TsLibsPackage[] = [
  {
    name: "validation",
    holds:
      "arktype `validate` with one result shape, and form-validation state",
    runsOn: "shared",
    example: `import { type } from "arktype"
import { isValid, validate, validateSchema } from "@spy4x/validation"

const userSchema = type({ name: "1 <= string <= 10", joinedAt: "string.date.iso.parse" })
declare function save(user: typeof userSchema.infer): Promise<void>

async function register(input: unknown): Promise<string | null> {
  const { error, data } = validate(userSchema, input)
  if (error) return error.description
  await save(data) // \`data\` is parsed, so \`joinedAt\` is a \`Date\`
  return null
}`,
  },
  {
    name: "platform",
    holds:
      "helpers, command and event bus, cache, API result, tokens, rate limiting",
    runsOn: "shared, split by entry",
    example: `import { type } from "arktype"
import { UUID_V7_PATTERN, uuidV7 } from "@spy4x/platform/universal/uuid"

const noteSchema = type({ id: UUID_V7_PATTERN, text: "string" })
const note = noteSchema.assert({ id: uuidV7(), text: "milk" })`,
  },
  {
    name: "server",
    holds:
      "sign-in, passkeys, Postgres, SQLite, Redis, outbox, file storage, env encryption",
    runsOn: "server",
    example: `import { createStorage } from "@spy4x/server/storage"

declare const bytes: Uint8Array

const storage = await createStorage() // reads the storage variables, undefined if unconfigured
await storage?.upload("media/photo.png", bytes)`,
  },
  {
    name: "net",
    holds:
      "SSRF guard, redirect-safe `fetch`, size-capped body readers, CIDR checks",
    runsOn: "shared, split by entry",
    example: `import { validatePublicUrl } from "@spy4x/net/url-policy"

async function fetchUserSuppliedUrl(userInput: string) {
  const safeUrl = await validatePublicUrl(userInput) // throws on a private/loopback/link-local target
  return fetch(safeUrl)
}`,
  },
  {
    name: "integrations",
    holds:
      "logs, metrics, errors, uptime, CI and other clients, Web Push, webhook signature check",
    runsOn: "server",
    example: `import { denoFileSystem } from "@spy4x/platform/server/deno-fs"
import type { PushSubscriptionJson } from "@spy4x/platform/model"
import { createWebPushSender, type VapidKeys } from "@spy4x/integrations/push"

declare const userId: string, subscription: PushSubscriptionJson, vapidKeys: VapidKeys

const store = createFilePushSubscriptionStore({ fs: denoFileSystem, path: "/data/push.json" })
await store.save(userId, subscription) // the body of the subscribe request
const sender = await createWebPushSender({ vapidKeys, subject: "mailto:me@example.com", store })`,
  },
  {
    name: "time",
    holds:
      "IANA time zones on `Intl`, date math and formats, `.ics`, RRULE, cron",
    runsOn: "shared",
    example: `import { zonedDateTime } from "@spy4x/time/tz"
import { createFormatters } from "@spy4x/time/format"

// A stored booking: a wall clock, the zone it was made in, the guest's zone.
const instant = zonedDateTime("2026-08-28", "10:00", "Europe/Berlin")
createFormatters({ locale: "en-GB", timeZone: "Europe/Berlin" }).dateTime(instant, "full")
// "Friday, 28 August 2026 at 10:00"`,
  },
  {
    name: "email",
    holds: "SMTP sender, address parsing, HTML mail wrapper, DKIM checker",
    runsOn: "shared, split by entry",
    example: `import { createSmtpSender } from "@spy4x/email/smtp"
const sender = createSmtpSender({
  host: "smtp.example.com",
  port: 587,
  user: "user@example.com",
  pass: "test-password-not-real",
  from: "Booking <booking@example.com>",
})
const result = await sender.send({
  to: ["guest@example.com", "host@example.com"],
  subject: "Booking confirmed",
  text: "Your meeting is booked.",
})
if (!result.ok) console.error(result.error, result.rejected)`,
  },
  {
    name: "realtime",
    holds:
      "WebSocket transport: calls, offline outbox, collections, read cache, cursor sync",
    runsOn: "server and browser entries",
    example:
      `import { createHttpCallPort, sendCommand, sendQuery } from "@spy4x/realtime/calls"

declare const session: { userId: string }
declare function signOut(): void

const calls = createHttpCallPort({
  baseUrl: "/api/call",
  userId: session.userId, // the user this page was started for
  onUnauthorized: () => signOut(),
})

const group = await sendCommand<{ id: string }>(calls, "group.create", { name: "Home" })
const list = await sendQuery<{ groups: unknown[] }>(calls, "group.list")`,
  },
  {
    name: "billing",
    holds:
      "checkout, customer portal and verified webhook events; Stripe adapter",
    runsOn: "server",
    example:
      `import { BillingEventType, createStripeBilling } from "@spy4x/billing"
declare const secretKey: string, webhookSecret: string, rawBody: Uint8Array, headers: Headers
const billing = createStripeBilling({
  secretKey,
  webhookSecret,
  plans: [{ planId: "pro", priceId: "price_pro" }],
  products: [{ productId: "lifetime", priceId: "price_lifetime" }],
})
// Redirect the customer to \`checkout.value.url\`.
const checkout = await billing.createPurchaseCheckout({
  productId: "lifetime",
  successUrl: "https://app.example.com/billing/done",
  cancelUrl: "https://app.example.com/billing",
  reference: "account_42", // comes back as \`purchase.reference\`
})`,
  },
  {
    name: "caldav",
    holds:
      "CalDAV client, sync engine and write transport, WebDAV multistatus reader, URL rules",
    runsOn: "shared",
    example: `import type { CalDavClient } from "@spy4x/caldav"

declare const client: CalDavClient, calendarUrl: string, url: string
const controller = new AbortController()

const objects = await client.listObjects(calendarUrl, {
  component: "VTODO",
  signal: AbortSignal.timeout(5_000),
})
const object = await client.getObject(url, { signal: controller.signal })`,
  },
  {
    name: "tasks",
    holds:
      "the to-do model of the CalDAV task apps: task, list views, quick-add, reminder runner",
    runsOn: "shared",
    example: `import { isOpen, parseTask, type Task } from "@spy4x/tasks/model"

declare const ics: string
declare function show(task: Task): void

const parsed = parseTask({ href: "/dav/tasks/1.ics", etag: \`"1"\`, listHref: "/dav/tasks/", ics })
if (parsed.success && isOpen(parsed.output)) show(parsed.output)`,
  },
  {
    name: "bank-statements",
    holds:
      "statements: OFX, QIF, CAMT.053, MT940, CSV, PDF, balances; 8 money apps' exports",
    runsOn: "shared",
    example:
      `// deno bundle --platform deno -o dist/pdf-worker.js jsr:@spy4x/bank-statements/pdf-worker
const lines = await extractPdfLines(upload, { worker: new URL("./pdf-worker.js", import.meta.url) })`,
  },
  {
    name: "search",
    holds:
      "forgiving full-text search: aliases, typos, wrong keyboard layout, prebuilt index",
    runsOn: "shared",
    example: `import { createIndex, loadIndex } from "@spy4x/search"

const index = createIndex([
  { label: "Тёмная тема", aliases: ["dark mode", "night theme"], href: "/settings/theme" },
])

index.search("dark").hits[0].alias // "dark mode"`,
  },
]

/** One point of the root README's "Why ts-libs", as a card on the page. */
export interface TsLibsReason {
  /** The point's bold lead, without its full stop. */
  title: string
  /** The rest of the point, unwrapped. */
  text: string
}

/** Four of the README's five points; "Runs where the code allows" is "Where it stands". */
export const tsLibsReasons: TsLibsReason[] = [
  {
    title: "Web standards first",
    text:
      "`fetch`, Web Crypto, `ReadableStream`, `Intl` and ES modules. New code is written to run unchanged on Deno, Node and Bun, with runtime calls behind adapters in `@spy4x/platform`.",
  },
  {
    title: "Expected failures are data",
    text:
      "`validate` returns `{ error, data }`, `send` resolves with `ok: false` instead of throwing, and `@spy4x/platform` has `Result`, `ok` and `err` for your code.",
  },
  {
    title: "Few dependencies",
    text:
      "`@spy4x/net` and `@spy4x/time` have none. Shared ones (arktype, Hono, Postgres) are pinned to exact versions.",
  },
  {
    title: "Tested against the real thing",
    text:
      "Unit tests use fakes; an integration tier runs against a real Postgres, S3-compatible stores, mail servers, Redis and CalDAV servers, and fails instead of skipping. CI runs it on Postgres 19 and 18; the local containers run 19.",
  },
]

/**
 * The root README's quick start, as "Run the example" shows it. Two changes,
 * both so the commands work as written: the comment points at the README
 * instead of "the example above", and `--allow-sys` is added, because the
 * SMTP sender asks for `networkInterfaces` on the first good request.
 */
export const TS_LIBS_QUICK_START =
  `# arktype at the exact version @spy4x/validation pins, so both see one copy of its types
deno add jsr:@spy4x/validation jsr:@spy4x/time jsr:@spy4x/email npm:arktype@2.2.3
# save the README's example as main.ts, then:
SMTP_PASSWORD=not-real deno run --allow-net --allow-env --allow-sys main.ts
curl -d '{"email":"nope","date":"2026-08-28","time":"10:00"}' localhost:8000
# {"email":[{"code":"pattern","path":"email","message":"must be an email address (was \\"nope\\")"}]}`
