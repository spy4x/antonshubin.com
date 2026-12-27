import { useLayoutEffect, useRef, useState } from "preact/hooks"
import { Field } from "@spy4x/preact-ui/field"
import { honeypotField } from "@spy4x/preact-ui/honeypot"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import Button from "../components/Button.tsx"
import { useHydrated } from "../components/use-hydrated.ts"
import { track } from "../lib/analytics.ts"
import { emailError } from "../lib/email-error.ts"

/** Shown when the server refuses without saying why in JSON. */
const SERVER_ERROR = "Could not subscribe right now. Please try again later."

/** Shown when the address never reached the server. */
const NETWORK_ERROR = "Couldn't connect. Check your connection and try again."

/** The newsletter signup; a success counts as `newsletter-signup` (#274, #318). */
export default function NewsletterForm() {
  const hydrated = useHydrated()
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle")
  // `invalid` when the address itself is wrong, not the server or the network.
  const [error, setError] = useState<
    { message: string; invalid: boolean } | null
  >(null)
  // A ref, not `status`: two submits in one frame both read the old state.
  const busy = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const sent = useRef("")

  // Only the correction button returns a successful signup to the form.
  useLayoutEffect(() => {
    if (status === "idle" && sent.current && input.current) {
      input.current.value = sent.current
      sent.current = ""
      input.current.focus()
      input.current.select()
    }
  }, [status])

  const submit = async (e: Event) => {
    e.preventDefault()
    if (busy.current) return
    const email = input.current!.value
    const refusal = emailError(email)
    if (refusal) {
      setError({ message: refusal, invalid: true })
      input.current?.focus()
      return
    }
    // Read before the first `await`: `currentTarget` is gone afterwards.
    const trap = (e.currentTarget as HTMLFormElement).elements.namedItem(
      HONEYPOT_FIELD_NAME,
    ) as HTMLInputElement | null
    busy.current = true
    setStatus("loading")
    setError(null)
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // The route refuses a body without the honeypot field (#733).
        body: JSON.stringify({
          email,
          [HONEYPOT_FIELD_NAME]: trap?.value ?? "",
        }),
      })
      if (res.ok) {
        sent.current = email
        setStatus("done")
        track("newsletter-signup")
      } else {
        // A proxy or CSRF refusal answers in HTML, not JSON: that is still
        // the server answering, never a network error (#782).
        const err = await res.json().catch(() => ({}))
        setStatus("idle")
        setError({
          message: typeof err?.error === "string" && err.error
            ? err.error
            : SERVER_ERROR,
          invalid: res.status === 400,
        })
      }
    } catch {
      setStatus("idle")
      setError({ message: NETWORK_ERROR, invalid: false })
    } finally {
      busy.current = false
    }
  }

  return (
    <form
      class="w-full max-w-md"
      onSubmit={submit}
      data-hydrated={hydrated}
      noValidate
    >
      <div role="status">
        {status === "done" && (
          <div class="px-3 py-2 bg-sage/15 text-sage text-sm rounded-lg">
            Check your inbox to confirm your address.
            <span class="block mt-1 font-semibold wrap-anywhere">
              {sent.current}
            </span>
          </div>
        )}
      </div>
      {status === "done"
        ? (
          <Button class="mt-2 min-h-12!" onClick={() => setStatus("idle")}>
            Use a different email
          </Button>
        )
        : (
          <>
            {honeypotField()}
            <Field
              id="newsletter-email"
              label="Email address"
              error={error?.message}
            >
              {(wiring) => (
                <div class="flex flex-wrap gap-2">
                  {/* Uncontrolled: a `value` prop would write over an address typed before this code starts (#1101). */}
                  <input
                    id={wiring.id}
                    ref={input}
                    type="email"
                    readOnly={status === "loading"}
                    required
                    placeholder="you@example.com"
                    // The error stays until the visitor edits or resubmits (#782).
                    onInput={() => setError(null)}
                    aria-invalid={error?.invalid ? "true" : undefined}
                    aria-describedby={wiring["aria-describedby"]}
                    class="pc-input flex-1 min-w-[200px] text-base"
                  />
                  <Button
                    type="submit"
                    size="md"
                    // Before the code starts a submit would reload the page.
                    disabled={!hydrated || status === "loading"}
                    class="min-h-12!"
                  >
                    {status === "loading" ? "Sending…" : "Subscribe"}
                  </Button>
                </div>
              )}
            </Field>
          </>
        )}
    </form>
  )
}
