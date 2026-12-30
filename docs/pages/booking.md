# Booking page

`/book` (#272, `routes/book.tsx`) is where every Book and brief action ends. Its
`<h1>` names the call (`Book a ${INTRO_CALL}`) and the calendar follows it:
`islands/MeetEmbed.tsx` has no click-to-load button any more. The server renders
a reserved placeholder (`data-meet-embed`, `INITIAL_EMBED_HEIGHT_PX` tall,
"Loading the calendar…"); after hydration the island attaches the `mig:height`
listener and then inserts the iframe, hidden until the first valid message; with
none within `EMBED_TIMEOUT_MS` (8 s) the box says the calendar didn't load and
offers the new-tab link and `#brief`. The 8 s run only while the page is visible
and start over when it is shown again (#1190). "Open the calendar in a new tab"
(`NEW_TAB_LABEL`) is the one wording for the scheduler's own page. A `FactCard`
side panel (portrait, `ROLE`, `TIMEZONE_LABEL`, email, Telegram, Upwork, the
invoicing line) sits beside the calendar from 1024px and after it at 390px; then
"After the call" (through `promise()`), the `connectful-2` quote and the brief
(`#brief`). The brief's `LeadForm` gets `calendarAbove="#book"`, so its success
panel points up instead of rendering a second calendar; on `/` the success panel
mounts its calendar only after a submit, so a home view never loads the
scheduler. With `SCHEDULE_URL` unset the page leads with the brief.
`?service=<slug>` prefills the brief with "About: <shortTitle>" and posts the
slug, checked by `lib/lead.ts`'s `leadService()`; any other value is dropped,
never echoed. The prefill alone does not count as a description, in the form or
in `/api/lead` (`lib/brief-prefill.ts`). The page alone preconnects to the
scheduler's origin and carries the `ContactPage` JSON-LD node.
`test/booking.test.ts` checks the built page. The page was `/contact-me` until
#190; that URL answers one 301 to `/book` (see "Redirect table" in
docs/redirects.md).

For `?service=strategy-call#brief` (#1207), the anchor includes the paid session
heading and terms with or without a scheduler. The brief and confirmation show
the catalog price for 60 minutes and promise a Stripe invoice and available
times by email within one working day. Sending requests the session. The
confirmation skips the free calendar link.

If either fallback link has focus when a height arrives, the calendar waits
until focus leaves both links, then appears at the latest valid height.

On both pages, visitors with JavaScript off see an email link in place of the
form. After 15 seconds without confirmation the form unlocks, keeps the draft
and offers a retry. Retrying the same draft reuses its idempotency key because
the server may already have saved it. Editing the brief starts a new submission.

The wording of every Book and brief action is in `AGENTS.md` "One wording per
action".
