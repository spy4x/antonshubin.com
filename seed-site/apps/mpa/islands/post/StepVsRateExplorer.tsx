// deno-lint-ignore-file ui-text/no-literal -- the words of one English post
import { useSignal } from "@preact/signals"
import { Explorable } from "@spy4x/preact-ui/explorable"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { Slider } from "@spy4x/preact-ui/slider"
import { Bars } from "@spy4x/preact-charts/bars"
import { Button } from "@spy4x/preact-ui/button"
import {
  AGENT_ARMS,
  AGENT_TASKS,
  type AgentArm,
  ARM_COLUMNS,
  armInputs,
  armRow,
  formatUsd,
  STEP_LIMITS,
  stepCost,
  stepCostSentence,
} from "../../figures/post-math.ts"
import type { FigureFrame } from "../../components/post-figure.tsx"

/** The figure's id on the page: the address the old site gave it. */
export const anchor = `step-vs-rate`
/** An arktype definition, not a type: the server compiles it, so arktype stays out here. */
export const props = { "+": `reject` }

/** The post's own case: Carbon, the cheap-token model with the big bill. */
const DEFAULT_ARM = "carbon"

const times = (v: number) => `${v}×`
const calls = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))
const percent = (v: number) => `${Math.round(v)}%`

/**
 * The Gemini 4 post's explorer: what a passed task costs is the
 * price of one call, times calls per round, times the rounds it takes to
 * pass review. A preset loads one measured model's three inputs and
 * reproduces its bill; the sliders then change the token price, the calls
 * and the failed-review share. The result is placed against the six
 * measured bills. Nothing the reader sets leaves the page.
 */
export default function StepVsRateExplorer({ figure }: { figure: FigureFrame }) {
  const armId = useSignal(DEFAULT_ARM)
  const start = armInputs(AGENT_ARMS.find((a) => a.id === DEFAULT_ARM)!)
  const multiplier = useSignal(1)
  const callsPerRound = useSignal(start.callsPerRound)
  const fixShare = useSignal(start.fixShare)
  const arm = AGENT_ARMS.find((a) => a.id === armId.value) ?? AGENT_ARMS[0]
  const measured = armInputs(arm)
  const { pricePerCall } = measured
  const changed = multiplier.value !== 1 ||
    callsPerRound.value !== measured.callsPerRound ||
    fixShare.value !== measured.fixShare
  const cost = stepCost(
    pricePerCall,
    multiplier.value,
    callsPerRound.value,
    fixShare.value,
  )
  /** Sets the three inputs to what `picked` measured. */
  const load = (picked: AgentArm) => {
    const i = armInputs(picked)
    armId.value = picked.id
    multiplier.value = 1
    callsPerRound.value = i.callsPerRound
    fixShare.value = i.fixShare
  }
  return (
    <Explorable
      id={figure.id}
      title="Token price or number of calls: which one sets the bill?"
      lead="Start from a measured model, then change its token price, its calls or its failed reviews."
      noScriptNote="Shown with Carbon's numbers. Turn on JavaScript to try others."
      controls={
        <div class="flex flex-col gap-6">
          <RadioChips
            legend="Start from a measured model"
            legendClass="text-sm font-semibold text-foreground"
            name="step-vs-rate-model"
            value={armId.value}
            optionsClass="mt-3"
            onChange={(value) => {
              const picked = AGENT_ARMS.find((a) => a.id === value)
              if (picked) load(picked)
            }}
            options={AGENT_ARMS.map((a) => ({ value: a.id, label: a.label }))}
          />
          <div class="grid gap-6 sm:grid-cols-3">
            <Slider
              id="step-vs-rate-multiplier"
              label={`Token price, times ${arm.label}'s`}
              value={multiplier.value}
              {...STEP_LIMITS.multiplier}
              format={times}
              valueText={(v) => `${v} times`}
              onInput={(v) => {
                multiplier.value = v
              }}
            />
            <Slider
              id="step-vs-rate-calls"
              label="Calls per round"
              value={callsPerRound.value}
              {...STEP_LIMITS.calls}
              format={calls}
              onInput={(v) => {
                callsPerRound.value = v
              }}
            />
            <Slider
              id="step-vs-rate-fix"
              label="Rounds that fail review"
              value={fixShare.value}
              {...STEP_LIMITS.fix}
              format={percent}
              onInput={(v) => {
                fixShare.value = v
              }}
            />
          </div>
          {/* Always in place, so nothing jumps while a slider is dragged. */}
          <Button
            variant="outline"
            class={changed ? "self-start" : "self-start invisible"}
            onClick={() => {
              load(arm)
              // The button hides from under the focus.
              document.querySelector<HTMLInputElement>(
                `input[name="step-vs-rate-model"]:checked`,
              )?.focus()
            }}
          >
            Reset to measured values
          </Button>
        </div>
      }
      caption={
        <details class="group">
          <summary class="cursor-pointer text-foreground underline-offset-4 hover:underline">
            The six measured models and the formula
          </summary>
          <div class="mt-2 flex flex-col gap-2">
            <p>
              Each model ran the same {AGENT_TASKS}{" "}
              tasks, with up to two fix rounds. Price per call is the whole bill divided by all
              calls; calls per round and the failed share count every round.
            </p>
            <table class="w-full text-start text-sm">
              <caption class="sr-only">
                Inputs and measured cost per passed task of the six models
              </caption>
              <thead>
                <tr class="border-b border-strong">
                  {ARM_COLUMNS.map((c) => (
                    <th key={c} scope="col" class="py-1 pe-2 font-semibold">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {AGENT_ARMS.map((a) => {
                  const [label, ...cells] = armRow(a)
                  return (
                    <tr class="border-b border-subtle" key={a.id}>
                      <th scope="row" class="py-1 pe-2 font-semibold">
                        {label}
                      </th>
                      {cells.map((c, i) => <td key={i} class="py-1 pe-2 tabular-nums">{c}</td>)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p>
              Cost per passed task = price per call × calls per round ÷ (1 − failed share). A model
              whose reviews fail half the time pays for two rounds per task.
            </p>
          </div>
        </details>
      }
    >
      <div class="flex flex-col gap-4">
        <p
          class="text-lg font-semibold text-foreground"
          aria-live="polite"
          data-result
        >
          {stepCostSentence(cost)}
        </p>
        <Bars
          ariaLabel="Cost per passed task: your settings against the six measured models"
          labelWidth="7.5rem"
          format={formatUsd}
          colors={["var(--color-primary)", "var(--color-border-strong)"]}
          data={[
            {
              label: "Your settings",
              value: cost,
              color: "var(--color-primary)",
            },
            ...AGENT_ARMS.map((a) => ({
              label: a.label.replace(" ", " "),
              value: a.costUsd / AGENT_TASKS,
              color: "var(--color-border-strong)",
            })),
          ]}
        />
      </div>
    </Explorable>
  )
}
