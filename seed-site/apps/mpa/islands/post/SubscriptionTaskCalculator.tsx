// deno-lint-ignore-file ui-text/no-literal -- the words of one English post
import { useSignal } from "@preact/signals"
import { Explorable } from "@spy4x/preact-ui/explorable"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { Slider } from "@spy4x/preact-ui/slider"
import {
  harnessLabel,
  perTaskLabel,
  type PlanId,
  resultSentence,
  type SubscriptionData,
} from "../../figures/subscription-tasks.ts"
import { SUBSCRIPTION_DATA as DATA } from "../../figures/subscription-data.ts"
import type { FigureFrame } from "../../components/post-figure.tsx"

/** The figure's id on the page: the address the old site gave it. */
export const anchor = `tasks-per-200`
/** An arktype definition, not a type: the server compiles it, so arktype stays out here. */
export const props = { "+": `reject` }

/** The calculator's props: the measured numbers, and the post's slug. */
export interface SubscriptionTaskCalculatorProps {
  data: SubscriptionData
}

const PLAN_IDS: readonly PlanId[] = ["claude", "codex", "antigravity"]
// Native checkboxes, as in the MVP calculator: the library's Checkbox brings
// tailwind-merge into the island, which AGENTS.md rules out.
const LABEL = "flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-foreground"
const INPUT =
  "mt-1 size-5 shrink-0 cursor-pointer accent-(--color-foreground) dark:[color-scheme:dark] disabled:cursor-not-allowed"

/**
 * How many finished tasks each $200 plan buys. The reader picks a
 * model, sets how big their tasks are against mine, and may count each plan's
 * API credits as money back. It opens on the post's case: Opus 5.5, my task
 * size, no credits. Nothing the reader sets is sent.
 */
export default function SubscriptionTaskCalculator(
  { figure, data = DATA }: Partial<SubscriptionTaskCalculatorProps> & { figure: FigureFrame },
) {
  const model = useSignal("opus")
  const size = useSignal(1)
  const credits = useSignal<ReadonlySet<PlanId>>(new Set())
  return (
    <Explorable
      id={figure.id}
      title="What does your $200 buy?"
      lead="Pick a model, then tell it how big your tasks are."
      noScriptNote="Shown with my numbers. Turn on JavaScript to try yours."
      controls={
        <div class="flex flex-col gap-6">
          <RadioChips
            legend="Model, at medium effort"
            name="tasks-per-200-model"
            options={data.models.map((m) => ({ value: m.id, label: m.label }))}
            value={model.value}
            onChange={(v) => {
              model.value = v
            }}
          />
          <Slider
            id="tasks-per-200-size"
            label="Your tasks against mine"
            value={size.value}
            min={0.5}
            max={4}
            step={0.5}
            format={(v) => `×${v}`}
            hint="×2 means each of your tasks burns twice the tokens of mine."
            onInput={(v) => {
              size.value = v
            }}
          />
          <fieldset class="m-0 min-w-0 border-0 p-0">
            <legend class="mb-1 p-0 text-sm font-semibold text-foreground">
              Count the API credits as money back
            </legend>
            {PLAN_IDS.map((id) => {
              const plan = data.plans[id]
              return (
                <label key={id} class={LABEL}>
                  <input
                    type="checkbox"
                    class={INPUT}
                    checked={credits.value.has(id)}
                    onChange={(ev) => {
                      const next = new Set(credits.value)
                      if (ev.currentTarget.checked) next.add(id)
                      else next.delete(id)
                      credits.value = next
                    }}
                  />
                  <span>{`${plan.plan}: $${plan.credits} a month`}</span>
                </label>
              )
            })}
          </fieldset>
        </div>
      }
      caption="Antigravity's limit is projected from 2.65 days of use, not a full week. Credits only count if you'd spend that much on the API anyway. Storage, YouTube and the other perks get no dollar value here: what they're worth depends on you."
    >
      <div class="flex flex-col gap-4">
        <p
          class="text-lg font-semibold text-foreground"
          aria-live="polite"
          data-result
        >
          {resultSentence(data, model.value, size.value, credits.value)}
        </p>
        <ul
          class="flex flex-col divide-y divide-subtle"
          aria-label="Plan cost per finished task, every model"
        >
          {data.models.map((m) => (
            <li
              key={m.id}
              class={`flex flex-wrap items-baseline justify-between gap-x-4 py-2 ${
                m.id === model.value ? "font-semibold text-foreground" : ""
              }`}
            >
              <span>{`${m.label}, ${harnessLabel(data.plans[m.plan])}`}</span>
              <span class="tabular-nums whitespace-nowrap">
                {`${perTaskLabel(data, m.id, size.value, credits.value)} a task`}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Explorable>
  )
}
