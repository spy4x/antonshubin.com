import { useSignal } from "@preact/signals"
import { useEffect, useRef, useState } from "preact/hooks"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  IconArrowRight as ArrowRightIcon,
  IconCheck as CheckIcon,
} from "@spy4x/preact-icons"
import { Field } from "@spy4x/preact-ui/field"
import { honeypotField } from "@spy4x/preact-ui/honeypot"
import Button from "../components/Button.tsx"
import { NewTabHint } from "../components/NewTabHint.tsx"
import { useHydrated } from "../components/use-hydrated.ts"
import { proof } from "../lib/proof.ts"
import { embedUrl, NEW_TAB_LABEL } from "../lib/meet-embed.ts"
import {
  BRIEF_MAX,
  BRIEF_TOO_LONG,
  briefPrefill,
  isEmptyBrief,
  NAME_MAX,
  NAME_TOO_LONG,
} from "../lib/brief-prefill.ts"
import { emailError } from "../lib/email-error.ts"
import { type BriefErrorReason, eventAttrs, track } from "../lib/analytics.ts"
import { BOOK_LABEL, BRIEF_LABEL } from "../lib/nav.ts"
import { decapitalize } from "../lib/promises.ts"
import {
  LEAD_SOURCES,
  OTHER_SOURCE,
  SOURCE_LABEL,
  SOURCE_OTHER_MAX,
} from "../lib/lead-source.ts"

/** The calendar island's component, loaded only when the success panel needs it. */
type MeetEmbedComponent = typeof import("./MeetEmbed.tsx").default

/** What the written brief promises; the form and `/book` without a scheduler both say it. */
export const BRIEF_PROMISE =
  "Send me your idea or your current app and I'll write back with 3 concrete architectural improvements. No cost. No commitment. I reply by email myself, within one working day."

/** The field name `lib/lead.ts` reads back as the honeypot. */
const HONEYPOT_FIELD = "_website"

/** The catalog item a visitor came from (`/book?service=<slug>`), already checked against `lib/catalog.ts`. */
export interface LeadService {
  slug: string
  shortTitle: string
}

interface LeadFormProps {
  emailAddress: string
  scheduleUrl: string
  /**
   * The id-link of a calendar already on the page (`/book` passes
   * `#book`). The success panel then points up to it instead of rendering a
   * second calendar (#272).
   */
  calendarAbove?: string
  /** Prefills the brief with "About: <shortTitle>" and sends the slug with it. */
  service?: LeadService
  /** Catalog price for a paid strategy request, confirmed by invoice. */
  sessionPrice?: string
  /** False when the page's own heading already says "Send a written brief" and its promise. */
  intro?: boolean
}

interface FormState {
  name: string
  email: string
  techStack: string
}

type SubmitStatus =
  | { type: "idle" }
  | { type: "submitting" }
  | { type: "success" }
  | { type: "timeout" }
  | { type: "error"; message: string }

/** What is wrong with each invalid field, by the field's id. */
type FieldErrors = Partial<
  Record<"lead-name" | "lead-email" | "lead-stack", string>
>

/** Shown when the brief did not reach the server, or the server failed it. */
const SEND_FAILED =
  "Your brief didn't send. Try again in a minute, or email me directly."

/** What a 429 says, from its Retry-After seconds. */
function tooManyMessage(retryAfter: string | null): string {
  const seconds = Number(retryAfter)
  if (!Number.isFinite(seconds) || seconds <= 0) return SEND_FAILED
  const minutes = Math.ceil(seconds / 60)
  const [count, unit] = minutes < 60
    ? [minutes, "minute"]
    : [Math.ceil(minutes / 60), "hour"]
  return `Your brief didn't send. Try again in ${count} ${unit}${
    count === 1 ? "" : "s"
  }, or email me directly.`
}

/** Every invalid field's error, in the order the form shows the fields. */
function validate(form: FormState, serviceTitle?: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!form.name.trim()) errors["lead-name"] = "Enter your name"
  else if (form.name.trim().length > NAME_MAX) {
    errors["lead-name"] = NAME_TOO_LONG
  }
  const email = emailError(form.email)
  if (email) errors["lead-email"] = email
  if (isEmptyBrief(form.techStack, serviceTitle)) {
    errors["lead-stack"] = "Tell me what you need help with"
  } else if (form.techStack.trim().length > BRIEF_MAX) {
    errors["lead-stack"] = BRIEF_TOO_LONG
  }
  return errors
}

/** The label of a field a visitor may skip. */
function optionalLabel(text: string) {
  return (
    <span>
      {text} <span class="text-graphite font-normal">(optional)</span>
    </span>
  )
}

export default function LeadForm(
  {
    emailAddress,
    scheduleUrl,
    calendarAbove,
    service,
    sessionPrice,
    intro = true,
  }: LeadFormProps,
) {
  const hydrated = useHydrated()
  // The server-rendered text fields are uncontrolled: what a visitor types
  // before this code starts is theirs, and a `value` prop would write over it
  // (#1101). The source is mirrored here only because "Other" reveals a second
  // box.
  const source = useSignal("")
  const sourceSelect = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    source.value = sourceSelect.current!.value
  }, [])
  const sourceOther = useSignal("")
  const pending = useRef<{ draft: string; key: string } | null>(null)
  const status = useSignal<SubmitStatus>({ type: "idle" })
  const errors = useSignal<FieldErrors>({})

  const clearError = (field: keyof FieldErrors) => {
    if (errors.value[field]) {
      errors.value = { ...errors.value, [field]: undefined }
    }
  }

  // Focus moves to the success heading once the submit succeeds, so a screen
  // reader announces it — see the note on the success wrapper below for why
  // focus rather than a live region.
  const successHeadingRef = useRef<HTMLHeadingElement>(null)

  const handleSubmit = async (e: Event) => {
    e.preventDefault()
    // Two submits in one frame both come before the button is disabled.
    if (status.value.type === "submitting") return
    // Read before the first `await`: `currentTarget` is gone afterwards.
    const controls = (e.currentTarget as HTMLFormElement).elements
    const trap = controls.namedItem(HONEYPOT_FIELD) as HTMLInputElement | null
    const form: FormState = {
      name: (controls.namedItem("lead-name") as HTMLInputElement).value,
      email: (controls.namedItem("lead-email") as HTMLInputElement).value,
      techStack:
        (controls.namedItem("lead-stack") as HTMLTextAreaElement).value,
    }
    errors.value = validate(form, service?.shortTitle)
    const [firstInvalid] = Object.keys(errors.value)
    if (firstInvalid) {
      status.value = { type: "idle" }
      ;(controls.namedItem(firstInvalid) as HTMLElement).focus()
      track("brief-error", { reason: "invalid" })
      return
    }
    status.value = { type: "submitting" }
    let reason: BriefErrorReason = "server"
    let message = SEND_FAILED
    const signal = AbortSignal.timeout(15_000)
    try {
      const fields = {
        ...form,
        ...(service ? { service: service.slug } : {}),
        ...(source.value ? { source: source.value } : {}),
        ...(source.value === OTHER_SOURCE && sourceOther.value.trim()
          ? { sourceOther: sourceOther.value }
          : {}),
        [HONEYPOT_FIELD]: trap?.value ?? "",
      }
      // Only the time spent on the page changes on an unchanged retry.
      const draft = JSON.stringify(fields)
      if (pending.current?.draft !== draft) {
        pending.current = { draft, key: uuidV7() }
      }
      const resp = await fetch("/api/lead", {
        signal,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": pending.current.key,
        },
        body: JSON.stringify({
          ...fields,
          // Count time spent typing before hydration toward the bot check.
          _elapsed: performance.now(),
        }),
      })
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}))
        // 400 is the server refusing what was typed, and its words say what;
        // anything else is the server or the network failing (#318).
        if (resp.status === 400) {
          reason = "invalid"
          if (typeof body?.error === "string" && body.error) {
            message = body.error
          }
        }
        if (resp.status === 429) {
          message = tooManyMessage(resp.headers.get("Retry-After"))
        }
        throw new Error(message)
      }
      pending.current = null
      status.value = { type: "success" }
      // Counted only once the server accepted the brief, never on the click.
      track("brief-sent", { service: service?.slug })
    } catch {
      status.value = signal.aborted
        ? { type: "timeout" }
        : { type: "error", message }
      track("brief-error", { reason })
    }
  }

  const isSuccess = status.value.type === "success"

  // Every control spreads this, and must spread something: the server's JSX
  // transform turns an element without a spread into an HTML string, which
  // `Field` cannot give its id, `required` and `aria-describedby`.
  const control = { disabled: status.value.type === "submitting" }

  // The calendar's code is fetched only once a brief went out and this panel
  // is going to show it (#272).
  const [MeetEmbed, setMeetEmbed] = useState<MeetEmbedComponent | null>(null)
  const wantsCalendar = isSuccess && Boolean(scheduleUrl) && !calendarAbove
  useEffect(() => {
    if (!wantsCalendar || MeetEmbed) return
    import("./MeetEmbed.tsx")
      .then((m) => setMeetEmbed(() => m.default))
      // A failed chunk load (offline, a deploy in between) leaves the panel
      // without a calendar; the new-tab link under it still works.
      .catch(() => {})
  }, [wantsCalendar])

  const SuccessHeading = intro || calendarAbove ? "h3" : "h2"
  // Runs after the DOM commits the success state, once the heading is no
  // longer inside an `inert` subtree and can actually take focus.
  useEffect(() => {
    // `preventScroll` matters: the success panel is still `max-height: 0`
    // at this instant (its own transition hasn't started), so an unguarded
    // focus() scrolls the page down to where the panel will end up, then
    // back up as the panel expands — a ~150ms jump-and-settle that doesn't
    // happen on the server-rendered page at all.
    const heading = successHeadingRef.current
    if (!isSuccess || !heading) return
    heading.focus({ preventScroll: true })
    if (!sessionPrice) return

    // The keyboard can leave the confirmation above the viewport. Wait
    // for both panels to settle before deciding whether to move the page.
    const transitions = heading.parentElement!.parentElement!
      .getAnimations({ subtree: true })
    Promise.allSettled(transitions.map((t) => t.finished)).then(() => {
      if (document.activeElement !== heading) return
      const { top, bottom } = heading.getBoundingClientRect()
      if (top < 0 || bottom > innerHeight) {
        heading.scrollIntoView({ block: "center" })
      }
    })
  }, [isSuccess, sessionPrice])

  return (
    <div
      data-hydrated={hydrated}
      class="bg-paper rounded-xl border border-rule p-4 sm:p-6 relative overflow-hidden"
    >
      {
        /* Form section. `inert` once success shows, so its now-hidden inputs
          drop out of the tab order and out of assistive tech, matching the
          `maxHeight: 0` collapse below it. `-mx-1 px-1` leaves room for a
          focus ring (2px, 2px off the field) inside `overflow: hidden`. */
      }
      <div
        class="-mx-1 px-1 transition-all duration-500 ease-in-out"
        data-lead-form="true"
        inert={isSuccess}
        style={{
          opacity: isSuccess ? 0 : 1,
          transform: isSuccess ? "translateY(-12px)" : "translateY(0)",
          maxHeight: isSuccess ? "0px" : "1600px",
          overflow: "hidden",
        }}
      >
        {intro && (
          <>
            <h3 class="text-xl sm:text-2xl text-parchment mb-3">
              {BRIEF_LABEL}
            </h3>
            <p class="text-graphite text-base mb-6">{BRIEF_PROMISE}</p>
          </>
        )}

        <p class="hidden noscript:block text-parchment">
          Email me your brief at{" "}
          <a
            href={`mailto:${emailAddress}`}
            class="underline underline-offset-4"
          >
            {emailAddress}
          </a>.
        </p>
        <form
          onSubmit={handleSubmit}
          class="space-y-5 noscript:hidden"
          noValidate
        >
          {/* Off-screen field bots fill and people never see. */}
          {honeypotField(HONEYPOT_FIELD, "Website")}

          <Field
            id="lead-name"
            label="Your name"
            error={errors.value["lead-name"]}
            required
          >
            <input
              {...control}
              type="text"
              onInput={() => clearError("lead-name")}
              class="pc-input disabled:opacity-50"
            />
          </Field>

          <Field
            id="lead-email"
            label="Your email"
            error={errors.value["lead-email"]}
            required
          >
            <input
              {...control}
              type="email"
              onInput={() => clearError("lead-email")}
              class="pc-input disabled:opacity-50"
            />
          </Field>

          <Field
            id="lead-stack"
            label="What do you need help with?"
            hint="Your idea, your current app, or a problem you're stuck on."
            error={errors.value["lead-stack"]}
            required
          >
            <textarea
              {...control}
              onInput={() => clearError("lead-stack")}
              rows={4}
              class="pc-textarea px-3! py-3! resize-y disabled:opacity-50"
            >
              {service ? briefPrefill(service.shortTitle) : ""}
            </textarea>
          </Field>
          {service && (
            // Set the default before interaction. At hydration a caret at
            // zero may already be the visitor's choice, even after Tab.
            <script
              dangerouslySetInnerHTML={{
                __html: `{
                  const field = document.getElementById("lead-stack")
                  field.setSelectionRange(field.value.length, field.value.length)
                }`,
              }}
            />
          )}

          {
            /* Optional (#729). A revealed "Other" box is the next Tab stop;
              focus never moves on its own, because arrow keys on a closed
              select fire `change` on every step. */
          }
          <Field id="lead-source" label={optionalLabel(SOURCE_LABEL)}>
            <select
              {...control}
              ref={sourceSelect}
              onChange={(e) =>
                source.value = (e.target as HTMLSelectElement).value}
              class="pc-select disabled:opacity-50"
              data-lead-source
            >
              <option value="">Choose one</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </Field>

          {source.value === OTHER_SOURCE && (
            <Field
              id="lead-source-other"
              label={optionalLabel("Where else did you find me?")}
            >
              <input
                {...control}
                type="text"
                placeholder="A podcast, a newsletter, a blog…"
                maxLength={SOURCE_OTHER_MAX}
                value={sourceOther}
                onInput={(e) =>
                  sourceOther.value = (e.target as HTMLInputElement).value}
                class="pc-input disabled:opacity-50"
              />
            </Field>
          )}

          {(status.value.type === "error" || status.value.type === "timeout") &&
            (
              <p
                id="lead-form-error"
                role="alert"
                class="text-brick text-sm text-center"
              >
                {status.value.type === "error" ? status.value.message : (
                  <>
                    I couldn't confirm your brief arrived. Your draft is still
                    here. Try again or{" "}
                    <a
                      href={`mailto:${emailAddress}`}
                      class="underline underline-offset-4"
                    >
                      email me
                    </a>.
                  </>
                )}
              </p>
            )}

          <Button
            type="submit"
            size="lg"
            // Disabled until the code starts: before that a press, or Enter
            // in a field, is the browser's own submit, which reloads the page.
            disabled={!hydrated || status.value.type === "submitting"}
            class="w-full min-h-12!"
          >
            {status.value.type === "submitting" ? "Sending…" : (
              <>
                Send my brief
                <ArrowRightIcon class="w-5 h-5" />
              </>
            )}
          </Button>
        </form>

        <div class="flex flex-wrap justify-center gap-x-6 gap-y-1 mt-5 text-graphite text-xs">
          <span class="inline-flex items-center gap-1">
            <svg
              aria-hidden="true"
              focusable="false"
              class="w-3.5 h-3.5 text-sage"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            {proof("expert-vetted")} ({proof("top-percent")})
          </span>
          <span class="inline-flex items-center gap-1">
            <svg
              aria-hidden="true"
              focusable="false"
              class="w-3.5 h-3.5 text-sage"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            {proof("jobs")} jobs on Upwork
          </span>
          <span class="inline-flex items-center gap-1">
            <svg
              aria-hidden="true"
              focusable="false"
              class="w-3.5 h-3.5 text-sage"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            {proof("job-success")} Job Success
          </span>
        </div>
      </div>

      {
        /* Success section. maxHeight (2400px) must clear the tallest this
          panel can get: MeetEmbed's iframe caps at MAX_EMBED_HEIGHT_PX
          (MeetEmbed.tsx, 2000px as of mig#44) plus the icon, heading and
          three paragraphs around it (roughly 300px, so at least cap + 350
          for margin) — comfortably inside 2400px, with headroom to spare.
          Raising MAX_EMBED_HEIGHT_PX means raising this maxHeight too, or a
          taller-than-expected frame gets clipped by this panel's
          `overflow: hidden` before the iframe's own height ever comes into
          play. Taller than the form section's maxHeight (1600px) for the
          same reason. `inert` until success, so the new-tab link can't be
          Tab'd to while this panel is collapsed to `maxHeight: 0` and
          `opacity: 0`. The calendar itself mounts only on success.

          The heading below is rendered only once `isSuccess` flips (#269:
          crawlers that split a page at its headings must not read "Your
          brief is queued" as a section of the home page), in the same commit
          that removes `inert` from this wrapper. It gets focus right after
          that commit (see the `useEffect` above), which is also what
          announces the success message to a screen reader; a live region
          would need the text to mutate inside an already-mounted node. */
      }
      <div
        class="transition-all duration-500 ease-in-out text-center"
        data-lead-success="true"
        inert={!isSuccess}
        style={{
          opacity: isSuccess ? 1 : 0,
          transform: isSuccess ? "translateY(0)" : "translateY(12px)",
          maxHeight: isSuccess ? "2400px" : "0px",
          overflow: "hidden",
        }}
      >
        <CheckIcon class="w-14 h-14 mb-4 mx-auto text-sage" />
        {isSuccess && (
          <SuccessHeading
            id="lead-success-heading"
            ref={successHeadingRef}
            tabIndex={-1}
            class="text-2xl sm:text-3xl text-parchment mb-3 focus:outline-none"
          >
            {sessionPrice ? "Your request is in" : "Your brief is queued"}
          </SuccessHeading>
        )}
        <p class="text-graphite text-base sm:text-lg max-w-xl mx-auto mb-6">
          {sessionPrice
            ? `Within one working day, I'll email you a Stripe invoice for ${sessionPrice} and available times for your 60-minute session.`
            : "I'll review what you sent and write back with 3 concrete architectural improvements."}
          {scheduleUrl && !calendarAbove &&
            ` If you'd rather talk it through, ${decapitalize(BOOK_LABEL)}.`}
          {scheduleUrl && calendarAbove && (
            <>
              {" If you'd rather talk it through, "}
              <a
                href={calendarAbove}
                class="text-parchment underline decoration-rule-strong underline-offset-4 hover:decoration-parchment"
              >
                {decapitalize(BOOK_LABEL)}
              </a>{" "}
              in the calendar above.
            </>
          )}
        </p>
        {scheduleUrl && !calendarAbove && (
          <>
            {
              /* Mounted only after a successful submit, from code loaded only
                then: the calendar inserts its frame as soon as it mounts, and
                neither the scheduler nor the calendar's script may slow every
                home page view. */
            }
            {isSuccess && MeetEmbed && (
              <div class="flex justify-center">
                <MeetEmbed
                  url={embedUrl(scheduleUrl)}
                  scheduleUrl={scheduleUrl}
                />
              </div>
            )}
            <p class="mt-4">
              <a
                href={scheduleUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-calendar-newtab="true"
                {...eventAttrs("book", { place: "calendar" })}
                class="text-graphite hover:text-parchment underline underline-offset-4 text-sm"
              >
                {NEW_TAB_LABEL}
                <NewTabHint />
              </a>
            </p>
            <p class="text-graphite text-sm mt-4">
              No pressure. It's a free 30-minute call.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
