// deno-lint-ignore-file ui-text/no-literal
import type { ComponentChildren, JSX } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { IconArrowRight, IconCheck } from "@spy4x/preact-icons"
import { Button } from "@spy4x/preact-ui/button"
import { Field } from "@spy4x/preact-ui/field"
import { honeypotInput } from "@spy4x/preact-ui/honeypot"
import { Input, Select, Textarea } from "@spy4x/preact-ui/input"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  briefPrefill,
  type BriefService,
  LEAD_SOURCES,
  OTHER_SOURCE,
  SOURCE_LABEL,
  SOURCE_OTHER_MAX,
} from "@domain/briefs"
import { TAP_AREA, TEXT_LINK } from "../components/home-section.tsx"
import { NewTabHint } from "../components/new-tab-hint.tsx"
import { eventAttrs } from "../content/analytics.ts"
import { NEW_TAB_LABEL } from "../content/book.ts"
import { BRIEF_PROMISE } from "../content/brief.ts"
import { BOOK_LABEL, BRIEF_LABEL, PROOF } from "../content/home.ts"
import {
  briefErrors,
  type BriefField,
  type FieldErrors,
  SEND_FAILED,
  SEND_TIMEOUT_MS,
  tooManyMessage,
} from "../lead-form.ts"
import type { UmamiTracker } from "./site-search.tsx"

type MeetEmbedComponent = typeof import("./meet-embed.tsx").MeetEmbed

/** The honeypot's name, which `validateBrief` reads back. */
const HONEYPOT = `_website`

/** The Book action inside a sentence. */
const BOOK_IN_TEXT = BOOK_LABEL.charAt(0).toLowerCase() + BOOK_LABEL.slice(1)

interface LeadFormProps {
  emailAddress: string
  /** The scheduler, offered once the brief is in; empty while there is none. */
  scheduleUrl?: string
  /** A calendar already on the page, such as `#book`: the confirmation points up to it. */
  calendarAbove?: string
  /** Starts the brief with "About: <shortTitle>" and sends the slug with it. */
  service?: BriefService
  /** The price of the paid session the brief asks for. */
  sessionPrice?: string
  /** False when the page's own heading already says what the form is and what it promises. */
  intro?: boolean
}

type Status =
  | { type: `idle` | `submitting` | `success` | `timeout` }
  | { type: `error`; message: string }

/** Counts an event when analytics is on and not blocked; it never holds what the visitor typed. */
function track(name: string, data: Record<string, string>): void {
  ;(globalThis as { umami?: UmamiTracker }).umami?.track(name, data)
}

/** The label of a field a visitor may skip. */
function optional(text: string): JSX.Element {
  return (
    <span>
      {text} <span class="font-normal text-muted">(optional)</span>
    </span>
  )
}

/** One figure under the form. */
function Fact({ children }: { children: ComponentChildren }): JSX.Element {
  return (
    <span class="inline-flex items-center gap-1">
      <IconCheck class="size-3.5 text-success" aria-hidden="true" />
      {children}
    </span>
  )
}

/**
 * The written brief. It posts to `/api/lead` and says the brief is in only once the server stored
 * it. A draft that failed stays in its fields; the same draft sent again carries the same
 * `Idempotency-Key`, so a lost answer costs no second mail. After fifteen seconds without an
 * answer the form says it does not know, and offers a retry and an email link.
 *
 * The text fields are uncontrolled, so what a visitor types before this code runs stays. Without
 * JavaScript an email link stands in the form's place.
 */
export default function LeadForm(
  { emailAddress, scheduleUrl, calendarAbove, service, sessionPrice, intro = true }: LeadFormProps,
): JSX.Element {
  const [hydrated, setHydrated] = useState(false)
  const [source, setSource] = useState(``)
  const [status, setStatus] = useState<Status>({ type: `idle` })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [MeetEmbed, setMeetEmbed] = useState<MeetEmbedComponent | null>(null)
  const sourceSelect = useRef<HTMLSelectElement>(null)
  const description = useRef<HTMLTextAreaElement>(null)
  const confirmation = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const sending = useRef(false)
  const pending = useRef<{ draft: string; key: string } | null>(null)

  useEffect(() => {
    setHydrated(true)
    // Chosen before this code ran: it decides whether the "Other" box shows.
    setSource(sourceSelect.current!.value)
    // The caret goes after the prefilled line, unless the visitor is already in the field.
    const field = description.current!
    if (service && document.activeElement !== field) {
      field.setSelectionRange(field.value.length, field.value.length)
    }
  }, [])

  const sent = status.type === `success`
  const submitting = status.type === `submitting`
  const offersCalendar = Boolean(scheduleUrl) && !calendarAbove

  // The focused heading announces the confirmation. The card is scrolled to on its own: the browser
  // counts a focused heading as in view while the sticky header covers it.
  useEffect(() => {
    if (!sent) return
    heading.current!.focus({ preventScroll: true })
    confirmation.current!.scrollIntoView()
  }, [sent])

  // The calendar's code is fetched only once a brief went out, so no page view pays for it.
  useEffect(() => {
    if (!sent || !offersCalendar) return
    import(`./meet-embed.tsx`)
      .then((loaded) => setMeetEmbed(() => loaded.MeetEmbed))
      // A failed load leaves the confirmation without a calendar; its new-tab link still works.
      .catch(() => {})
  }, [sent, offersCalendar])

  const clearError = (field: BriefField) => {
    if (errors[field]) setErrors({ ...errors, [field]: undefined })
  }

  async function submit(event: JSX.TargetedSubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (sending.current) return
    // Read before the first `await`, after which the event has no target.
    const controls = event.currentTarget.elements
    const text = (name: string) =>
      (controls.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null)?.value ?? ``
    const typed = {
      name: text(`lead-name`),
      email: text(`lead-email`),
      techStack: text(`lead-stack`),
    }
    const wrong = briefErrors(typed, service?.shortTitle)
    setErrors(wrong)
    const [firstWrong] = Object.keys(wrong)
    if (firstWrong) {
      setStatus({ type: `idle` })
      ;(controls.namedItem(firstWrong) as HTMLElement).focus()
      track(`brief-error`, { reason: `invalid` })
      return
    }
    const sourceOther = text(`lead-source-other`)
    const fields = {
      ...typed,
      service: service?.slug,
      source: source || undefined,
      sourceOther: source === OTHER_SOURCE && sourceOther.trim() ? sourceOther : undefined,
      [HONEYPOT]: text(HONEYPOT),
    }
    const draft = JSON.stringify(fields)
    if (pending.current?.draft !== draft) pending.current = { draft, key: uuidV7() }

    sending.current = true
    setStatus({ type: `submitting` })
    const result = await send(fields, pending.current.key)
    sending.current = false
    if (result.type === `success`) {
      pending.current = null
      track(`brief-sent`, service ? { service: service.slug } : {})
    } else track(`brief-error`, { reason: result.reason })
    setStatus(result)
  }

  const Heading = intro || calendarAbove ? `h3` : `h2`

  if (sent) {
    return (
      <div
        ref={confirmation}
        data-lead-success
        class="below-header rounded-xl border border-subtle bg-surface p-4 text-center sm:p-6"
      >
        <IconCheck class="mx-auto mb-4 size-14 text-success" aria-hidden="true" />
        <Heading
          ref={heading}
          tabIndex={-1}
          class="mb-3 text-2xl font-semibold tracking-tight focus:outline-hidden sm:text-3xl"
        >
          {sessionPrice ? `Your request is in` : `Your brief is queued`}
        </Heading>
        <p class="mx-auto max-w-xl text-muted">
          {sessionPrice
            ? `Within one working day, I'll email you a Stripe invoice for ${sessionPrice} and available times for your 60-minute session.`
            : `I'll review what you sent and write back with 3 concrete architectural improvements.`}
          {scheduleUrl && (
            calendarAbove
              ? (
                <>
                  {` If you'd rather talk it through, `}
                  <a href={calendarAbove} class={`${TAP_AREA} ${TEXT_LINK}`}>{BOOK_IN_TEXT}</a>
                  {` in the calendar above.`}
                </>
              )
              : ` If you'd rather talk it through, ${BOOK_IN_TEXT}.`
          )}
        </p>
        {offersCalendar && (
          <>
            {MeetEmbed && (
              <div class="mt-6 flex justify-center">
                <MeetEmbed scheduleUrl={scheduleUrl!} />
              </div>
            )}
            <p class="mt-4 text-sm">
              <a
                href={scheduleUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-calendar-newtab="true"
                {...eventAttrs(`book`, { place: `calendar` })}
                class={`inline-flex min-h-11 items-center ${TEXT_LINK}`}
              >
                {NEW_TAB_LABEL}
                <NewTabHint />
              </a>
            </p>
            <p class="mt-4 text-sm text-muted">No pressure. It's a free 30-minute call.</p>
          </>
        )}
      </div>
    )
  }

  return (
    <div
      data-lead-form
      data-hydrated={hydrated}
      class="rounded-xl border border-subtle bg-surface p-4 sm:p-6"
    >
      {intro && (
        <>
          <h3 class="mb-3 text-xl font-semibold tracking-tight sm:text-2xl">{BRIEF_LABEL}</h3>
          <p class="mb-6 text-muted">{BRIEF_PROMISE}</p>
        </>
      )}
      <p class="hidden [@media(scripting:none)]:block">
        Email me your brief at{" "}
        <a href={`mailto:${emailAddress}`} class={`${TAP_AREA} ${TEXT_LINK}`}>{emailAddress}</a>.
      </p>
      <form
        onSubmit={submit}
        noValidate
        class="flex flex-col gap-4 [@media(scripting:none)]:hidden"
      >
        <div class="contents">{honeypotInput(HONEYPOT, `Website`)}</div>
        <Field id="lead-name" label="Your name" error={errors[`lead-name`]} required>
          <Input
            type="text"
            autocomplete="name"
            readOnly={submitting}
            onInput={() => clearError(`lead-name`)}
          />
        </Field>
        <Field id="lead-email" label="Your email" error={errors[`lead-email`]} required>
          <Input
            type="email"
            autocomplete="email"
            readOnly={submitting}
            onInput={() => clearError(`lead-email`)}
          />
        </Field>
        <Field
          id="lead-stack"
          label="What do you need help with?"
          hint="Your idea, your current app, or a problem you're stuck on."
          error={errors[`lead-stack`]}
          required
        >
          <Textarea
            ref={description}
            rows={4}
            readOnly={submitting}
            onInput={() => clearError(`lead-stack`)}
          >
            {service ? briefPrefill(service.shortTitle) : ``}
          </Textarea>
        </Field>
        <Field id="lead-source" label={optional(SOURCE_LABEL)}>
          <Select
            ref={sourceSelect}
            placeholder="Choose one"
            options={[...LEAD_SOURCES]}
            disabled={submitting}
            onChange={(event) => setSource(event.currentTarget.value)}
          />
        </Field>
        {source === OTHER_SOURCE && (
          <Field id="lead-source-other" label={optional(`Where else did you find me?`)}>
            <Input
              type="text"
              placeholder="A podcast, a newsletter, a blog…"
              maxLength={SOURCE_OTHER_MAX}
              readOnly={submitting}
            />
          </Field>
        )}
        {(status.type === `error` || status.type === `timeout`) && (
          <p id="lead-form-error" role="alert" class="text-center text-sm text-danger">
            {status.type === `error` ? status.message : (
              <>
                I couldn't confirm your brief arrived. Your draft is still here. Try again or{" "}
                <a href={`mailto:${emailAddress}`} class={`${TAP_AREA} ${TEXT_LINK}`}>email me</a>.
              </>
            )}
          </p>
        )}
        {
          /* Disabled until this code runs: before that a press, or Enter in a field, would be the
            browser's own submit. While sending it is busy instead, which keeps the focus. */
        }
        <Button
          type="submit"
          variant="outline"
          size="lg"
          disabled={!hydrated}
          busy={submitting}
          class="w-full"
        >
          {submitting ? `Sending…` : (
            <>
              Send my brief
              <IconArrowRight class="size-5" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>
      <div class="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-muted">
        <Fact>{PROOF.expertVetted} ({PROOF.topPercent})</Fact>
        <Fact>{PROOF.jobs} jobs on Upwork</Fact>
        <Fact>{PROOF.jobSuccess} Job Success</Fact>
      </div>
    </div>
  )
}

/** Posts the brief, and answers what the form shows next. */
async function send(
  fields: Record<string, unknown>,
  key: string,
): Promise<
  | { type: `success` }
  | { type: `timeout`; reason: string }
  | { type: `error`; message: string; reason: string }
> {
  const signal = AbortSignal.timeout(SEND_TIMEOUT_MS)
  const failed = { type: `error`, message: SEND_FAILED, reason: `server` } as const
  try {
    const response = await fetch(`/api/lead`, {
      method: `POST`,
      signal,
      headers: { "content-type": `application/json`, "idempotency-key": key },
      // The browser's own measure of how long the page was open, time before this code included.
      body: JSON.stringify({ ...fields, _elapsed: performance.now() }),
    })
    if (response.ok) return { type: `success` }
    // The website gave up waiting: the brief may be stored.
    if (response.status === 504) return { type: `timeout`, reason: `server` }
    if (response.status === 429) {
      return { ...failed, message: tooManyMessage(response.headers.get(`retry-after`)) }
    }
    if (response.status !== 400) return failed
    const { error } = await response.json()
    return { ...failed, message: error || SEND_FAILED, reason: `invalid` }
  } catch {
    return signal.aborted ? { type: `timeout`, reason: `server` } : failed
  }
}
