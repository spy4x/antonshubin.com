// deno-lint-ignore-file ui-text/no-literal -- the words of one English post
import { useSignal } from "@preact/signals"
import { useEffect, useRef } from "preact/hooks"
import { Explorable } from "@spy4x/preact-ui/explorable"
import { Button } from "@spy4x/preact-ui/button"
import { DEFAULT_TICKS, missingLine, PARTS, plumbingScore } from "../../figures/saas-plumbing.ts"
import type { FigureFrame } from "../../components/post-figure.tsx"

/** The figure's id on the page: the address the old site gave it. */
export const anchor = `plumbing-checklist`
/** An arktype definition, not a type: the server compiles it, so arktype stays out here. */
export const props = { "+": `reject` }

/**
 * The Seed founders post's checklist. The reader ticks what their product
 * needs; the result says how many of those parts Seed already ships, how many
 * working days they take from scratch, and lists the ones it doesn't. It
 * opens with the post's own case ticked. The checkboxes sit in a fieldset that
 * stays disabled until the island runs.
 * Nothing the reader ticks is sent, stored or put in the URL.
 */
export default function SaasPlumbingChecklist({ figure }: { figure: FigureFrame }) {
  const ticked = useSignal<ReadonlySet<string>>(DEFAULT_TICKS)
  const live = useSignal(false)
  const fields = useRef<HTMLFieldSetElement>(null)
  useEffect(() => {
    live.value = true
  }, [])
  const score = plumbingScore(ticked.value)
  const toggle = (id: string, on: boolean) => {
    const next = new Set(ticked.value)
    if (on) next.add(id)
    else next.delete(id)
    ticked.value = next
  }
  return (
    <Explorable
      id={figure.id}
      live={live.value}
      title="What does your product need?"
      lead="Tick every part your product needs, the plumbing and your own feature."
      noScriptNote="Turn on JavaScript to tick the boxes. The lists above say which parts Seed ships."
      caption="Every part marked as in Seed is in its README today. The days are my estimates. Your ticks stay in this page."
    >
      <div class="flex flex-col gap-6">
        <fieldset
          ref={fields}
          disabled={!live.value}
          class="m-0 flex min-w-0 flex-col border-0 p-0 noscript:opacity-50"
        >
          <legend class="mb-1 p-0 text-sm font-semibold text-foreground">
            Your product needs
          </legend>
          <ul role="list" class="flex flex-col">
            {PARTS.map((p) => (
              <li key={p.id}>
                <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    name={p.id}
                    checked={ticked.value.has(p.id)}
                    onChange={(e) => toggle(p.id, e.currentTarget.checked)}
                    class="mt-1 size-5 shrink-0 cursor-pointer accent-(--color-foreground) dark:[color-scheme:dark] disabled:cursor-not-allowed"
                  />
                  <span>{p.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <div
          class="flex flex-col gap-3 border-t border-subtle pt-6 text-sm text-foreground"
          aria-live="polite"
          data-result
        >
          <p class="font-semibold" data-summary>{score.summary}</p>
          {score.missing.length > 0 && (
            <p class="text-muted" data-missing>
              {missingLine(score.missing)}
            </p>
          )}
          <div>
            <Button
              variant="outline"
              disabled={!live.value || ticked.value.size === 0}
              onClick={() => {
                ticked.value = new Set()
                fields.current?.querySelector("input")?.focus()
              }}
            >
              Clear answers
            </Button>
          </div>
        </div>
      </div>
    </Explorable>
  )
}
