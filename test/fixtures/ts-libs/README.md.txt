<div align="center">

# ts-libs

**Small TypeScript libraries on web standards, for the server and the browser.**

[![CI](https://ci.antonshubin.com/api/badges/10/status.svg)](https://ci.antonshubin.com/repos/spy4x/ts-libs)
[![JSR](https://jsr.io/badges/@spy4x)](https://jsr.io/@spy4x)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Packages on JSR](https://jsr.io/@spy4x) · [Contributing](CONTRIBUTING.md) ·
[llms.txt](https://raw.githubusercontent.com/spy4x/ts-libs/main/llms.txt)

</div>

<p align="center">
  <a href="https://antonshubin.com/tools/ts-libs">
    <img src="media/demo/poster.webp" width="640" alt="Demo video: three ts-libs packages, each a short file and its real output in a terminal (a meeting time in three time zones, money in three formats, form errors per field), then deno add from JSR.">
  </a>
</p>

```ts
import { type } from "arktype"
import { validate } from "@spy4x/validation"
import { resolveWallClock, WallClockKind } from "@spy4x/time/tz"
import { createFormatters } from "@spy4x/time/format"
import { createSmtpSender } from "@spy4x/email/smtp"

const Booking = type({ email: "string.email", date: /^\d{4}-\d\d-\d\d$/, time: /^\d\d:\d\d$/ })
const mail = createSmtpSender({
  host: "smtp.example.com",
  port: 587,
  user: "jane@example.com",
  pass: Deno.env.get("SMTP_PASSWORD")!,
  from: "Jane Doe <jane@example.com>",
})

Deno.serve(async (request) => {
  let body: unknown
  try {
    body = await request.json()
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause
    return new Response("Invalid JSON", { status: 400 })
  }
  const { error, data } = validate(Booking, body)
  if (error) return Response.json(error.errors, { status: 400 })

  const zone = "Europe/Berlin"
  let slot
  try {
    slot = resolveWallClock(data.date, data.time, zone)
  } catch (cause) {
    if (!(cause instanceof RangeError)) throw cause
    return new Response("Invalid date or time", { status: 400 })
  }
  if (slot.kind === WallClockKind.Gap) {
    return new Response("That time does not exist in Berlin", { status: 400 })
  }
  const when = createFormatters({ locale: "en-GB", timeZone: zone })
    .dateTime(slot.instant, "full")
  const sent = await mail.send({ to: [data.email], subject: "Booked", text: `See you ${when}.` })
  return sent.ok ? new Response("Booked") : new Response("Could not send email", { status: 502 })
})
```

## Packages

**server** means the back end, **browser** a front-end bundle, **shared** both. **split by entry**:
some entry points are server-only or browser-only; the package README lists which. **server and
browser entries**: separate entry points for each side.

| Package                                                           | What it holds                                                                                                             | Runs on                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| [`@spy4x/validation`](https://jsr.io/@spy4x/validation)           | arktype `validate` with one result shape, and form-validation state                                                       | shared                     |
| [`@spy4x/platform`](https://jsr.io/@spy4x/platform)               | helpers, command and event bus, cache, API result, tokens, rate limiting                                                  | shared, split by entry     |
| [`@spy4x/server`](https://jsr.io/@spy4x/server)                   | sign-in, passkeys, Postgres, SQLite, Redis, outbox, file storage, env encryption                                          | server                     |
| [`@spy4x/net`](https://jsr.io/@spy4x/net)                         | SSRF guard, redirect-safe `fetch`, size-capped body readers, CIDR checks                                                  | shared, split by entry     |
| [`@spy4x/integrations`](https://jsr.io/@spy4x/integrations)       | logs, metrics, errors, uptime, CI and other clients, Web Push, webhook signature check | server                     |
| [`@spy4x/time`](https://jsr.io/@spy4x/time)                       | IANA time zones on `Intl`, date math and formats, `.ics`, RRULE, cron                                                     | shared                     |
| [`@spy4x/email`](https://jsr.io/@spy4x/email)                     | SMTP sender, address parsing, HTML mail wrapper, DKIM checker                                                             | shared, split by entry     |
| [`@spy4x/realtime`](https://jsr.io/@spy4x/realtime)               | WebSocket transport: calls, offline outbox, collections, read cache, cursor sync                                          | server and browser entries |
| [`@spy4x/billing`](https://jsr.io/@spy4x/billing)                 | checkout, customer portal and verified webhook events; Stripe adapter                                                     | server                     |
| [`@spy4x/caldav`](https://jsr.io/@spy4x/caldav)                   | CalDAV client, sync engine and write transport, WebDAV multistatus reader, URL rules                                      | shared                     |
| [`@spy4x/tasks`](https://jsr.io/@spy4x/tasks)                     | the to-do model of the CalDAV task apps: task, list views, quick-add, reminder runner                                     | shared                     |
| [`@spy4x/bank-statements`](https://jsr.io/@spy4x/bank-statements) | statements: OFX, QIF, CAMT.053, MT940, CSV, PDF, balances; 8 money apps' exports                                          | shared                     |
| [`@spy4x/search`](https://jsr.io/@spy4x/search)                   | forgiving full-text search: aliases, typos, wrong keyboard layout, prebuilt index                                         | shared                     |

Each package's README, shown on its JSR page, has the install line, entry points and examples.

The example above validates a booking request, formats its time in Berlin and sends a confirmation
by SMTP: three packages, no framework. `Deno.serve` hands in a standard `Request`, and each package
returns a plain value you check.

No Preact, no app shells, no single product's domain. The two domain models are the to-do model
that my CalDAV task apps share, whose import path is `@spy4x/tasks` and whose code sits in
`platform` and `time` until 2.0, and bank statements, `@spy4x/bank-statements`, which my finance
apps share. Everything else here is a technical primitive or adapter that is useful to
more than one product, extracted from my own apps, with their bugs fixed on the way in.

## Why ts-libs

- **Web standards first.** `fetch`, Web Crypto, `ReadableStream`, `Intl` and ES modules. New code
  is written to run unchanged on Deno, Node and Bun, with runtime calls behind adapters in
  `@spy4x/platform`.
- **Runs where the code allows.** Every package is tested on Deno. The unit tests of
  `@spy4x/bank-statements`, `@spy4x/net`, `@spy4x/search`, `@spy4x/time`, `@spy4x/validation` and
  the `server`, `universal` and `rate-limit` parts of `@spy4x/platform`, and the `@spy4x/server`
  files written for every runtime (the SQLite helpers), also run on
  Node and Bun in CI, apart from the files and tests that need Deno itself, that only measure time,
  or that fail on Node or Bun today, such as a request with a stream body on Node
  ([the list, with each reason](infra/scripts/test-runtimes.ts)). `@spy4x/bank-statements`,
  `@spy4x/caldav`, `@spy4x/search`, `@spy4x/time` and `@spy4x/validation` use no `Deno.*` API,
  so they also run in a browser, untested there.
- **Expected failures are data.** `validate` returns `{ error, data }`, `send` resolves with
  `ok: false` instead of throwing, and `@spy4x/platform` has `Result`, `ok` and `err` for your code.
- **Few dependencies.** `@spy4x/net` and `@spy4x/time` have none. Shared
  ones (arktype, Hono, Postgres) are pinned to exact versions.
- **Tested against the real thing.** Unit tests use fakes; an integration tier runs against a real
  Postgres, S3-compatible stores, mail servers, Redis and CalDAV servers, and fails instead of skipping. CI runs it
  on Postgres 19 and 18; the local containers run 19.

**Use it if** you build on Deno or ship a browser bundle and want small, typed primitives without a
framework. For Node.js or Bun, check the coverage above for your package. **Skip it if** you need
every package tested on Node.js or Bun, or if you need UI components (those live in
[spy4x/preact-components](https://github.com/spy4x/preact-components)).

## Quick start

```bash
# arktype at the exact version @spy4x/validation pins, so both see one copy of its types
deno add jsr:@spy4x/validation jsr:@spy4x/time jsr:@spy4x/email npm:arktype@2.2.3
# save the example above as main.ts, then:
SMTP_PASSWORD=not-real deno run --allow-net --allow-env main.ts
curl -d '{"email":"nope","date":"2026-08-28","time":"10:00"}' localhost:8000
# {"email":[{"code":"pattern","path":"email","message":"must be an email address (was \"nope\")"}]}
```

## Development

```bash
deno task check                                          # fmt, lint, type check, unit tests
deno task services:up && deno task test:integration      # the integration tier
```

How the repository is built, tested and released: [CONTRIBUTING.md](CONTRIBUTING.md).

## Built by

I'm [Anton Shubin](https://antonshubin.com), a senior full-stack engineer and tech lead. These
libraries are the building blocks of the products I build and run on my own servers: my meeting
scheduler [mig](https://github.com/spy4x/mig) imports seven of them. Need
something like it built for your product? [That's my day job →](https://antonshubin.com)

Licensed under [MIT](LICENSE). Copyright (c) 2026 Anton Shubin.

---

Made by Anton Shubin · [antonshubin.com/tools/ts-libs](https://antonshubin.com/tools/ts-libs)
