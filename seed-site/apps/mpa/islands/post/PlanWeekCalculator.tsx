// deno-lint-ignore-file ui-text/no-literal -- the words of one English post
import { useSignal } from "@preact/signals"
import { Explorable } from "@spy4x/preact-ui/explorable"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { useEffect, useRef } from "preact/hooks"
import {
  limitText,
  MAX_MILLIONS,
  NEEDS_FIX,
  parseMillions,
  type PlanWeekData,
  shareText,
  type TokenKind,
  tokenKinds,
  weekAnnouncement,
  weekCost,
  weekSentence,
  type WeekTokens,
} from "../../figures/plan-week.ts"
import { PLAN_WEEK_DATA as DATA } from "../../figures/plan-week-data.ts"
import type { FigureFrame } from "../../components/post-figure.tsx"

/** The figure's id on the page: the address the old site gave it. */
export const anchor = `price-your-week`
/** An arktype definition, not a type: the server compiles it, so arktype stays out here. */
export const props = { "+": `reject` }

/** The calculator's props: the measured numbers, and the post's slug. */
export interface PlanWeekCalculatorProps {
  data: PlanWeekData
}

const FIELDS: Record<TokenKind, string> = {
  input: "Uncached input",
  cacheWrite: "Cache writes",
  cacheRead: "Cached input",
  output: "Output",
}
const INPUT =
  "h-11 w-full rounded-lg border border-strong bg-surface px-3 text-base tabular-nums text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-focus max-sm:clear-pinned-top"

/**
 * What a reader's own week of tokens is worth at API list prices, and what
 * share of each $200 plan's weekly limit those dollars are. It opens on
 * the week the post describes. Nothing the reader types is sent, stored or put
 * in the URL.
 */
export default function PlanWeekCalculator(
  { figure, data = DATA }: Partial<PlanWeekCalculatorProps> & { figure: FigureFrame },
) {
  const modelId = useSignal(data.start.model)
  const { tokens } = data.start
  const typed = useSignal<Record<TokenKind, string>>({
    input: String(tokens.input),
    cacheWrite: String(tokens.cacheWrite),
    cacheRead: String(tokens.cacheRead),
    output: String(tokens.output),
  })

  const model = data.models.find((m) => m.id === modelId.value)!
  const kinds = tokenKinds(model)
  const week: WeekTokens = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 }
  const bad = new Set<TokenKind>()
  for (const kind of kinds) {
    const millions = parseMillions(typed.value[kind])
    if (millions === null) bad.add(kind)
    else week[kind] = millions
  }
  const cost = bad.size ? null : weekCost(model, week)
  const writePrice = model.price.cacheWrite
  const shares = data.plans.map((p) => cost === null ? "?" : shareText(p, cost))

  // A screen reader hears the result once the typing stops, not on load.
  const message = weekAnnouncement(data.plans, cost)
  const announced = useSignal("")
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    const timer = setTimeout(() => announced.value = message, 700)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <Explorable
      id={figure.id}
      title="How much of each plan is your week?"
      lead="Pick a model and type one week of tokens, in millions."
      noScriptNote="Shown with my own week. Turn on JavaScript to try yours."
      controls={
        <div class="flex flex-col gap-6">
          <RadioChips
            legend="Model"
            name="price-your-week-model"
            options={data.models.map((m) => ({ value: m.id, label: m.label }))}
            value={modelId.value}
            onChange={(v) => {
              modelId.value = v
            }}
          />
          <div>
            {/* On a phone the list scrolls away while typing: this stays. */}
            <div
              class="sticky top-0 z-10 mb-4 flex flex-col border-b border-subtle bg-surface py-2 text-sm sm:hidden"
              aria-hidden="true"
              data-compact
            >
              {data.plans.map((p, i) => (
                <div key={p.id} class="flex justify-between gap-4">
                  <span class="text-muted">{p.short}</span>
                  <span class="font-semibold tabular-nums text-foreground">
                    {shares[i]}
                  </span>
                </div>
              ))}
            </div>
            <div class="grid grid-cols-2 gap-4">
              {kinds.map((kind) => {
                const id = `price-your-week-${kind}`
                const invalid = bad.has(kind)
                return (
                  <div key={kind} class="flex min-w-0 flex-col gap-1">
                    <label for={id} class="text-sm text-foreground">
                      {`${FIELDS[kind]}, `}
                      <span class="max-sm:block">millions of tokens</span>
                    </label>
                    <input
                      id={id}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      class={INPUT}
                      value={typed.value[kind]}
                      aria-invalid={invalid ? "true" : undefined}
                      aria-describedby={invalid ? `${id}-error` : undefined}
                      onInput={(ev) => {
                        typed.value = {
                          ...typed.value,
                          [kind]: ev.currentTarget.value,
                        }
                      }}
                    />
                    {invalid && (
                      <p id={`${id}-error`} class="text-sm text-danger">
                        {`Type millions, from 0 to ${
                          new Intl.NumberFormat("en-US").format(MAX_MILLIONS)
                        }: 4,200 means 4.2 billion.`}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
          <p class="text-sm text-muted">
            {writePrice === undefined
              ? "No field for cache writes: this vendor's logs do not show them."
              : `Cache writes are priced at the one-hour rate, $${writePrice} per million. Opus 5.6 and Sonnet 5.6 cost the same as 5.5.`}
          </p>
        </div>
      }
      caption="API list prices of 22 December 2026. The shares compare dollars only, whichever plan the model runs on."
    >
      <div class="flex flex-col gap-4">
        <p
          class="text-lg font-semibold text-foreground"
          data-result
        >
          {cost === null ? NEEDS_FIX : weekSentence(model, cost)}
        </p>
        <ul
          class="flex flex-col divide-y divide-subtle"
          aria-label="Share of each plan's weekly limit"
        >
          {data.plans.map((p, i) => (
            <li
              key={p.id}
              class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2 max-sm:text-base"
            >
              <span class="text-foreground">{p.label}</span>
              <span class="text-end font-semibold whitespace-nowrap tabular-nums text-foreground">
                {shares[i]}
              </span>
              <span class="col-span-2 text-sm text-muted">
                {`A full week is ${limitText(p)}`}
              </span>
            </li>
          ))}
        </ul>
        <p class="sr-only" role="status">{announced}</p>
      </div>
    </Explorable>
  )
}
