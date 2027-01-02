// deno-lint-ignore-file ui-text/no-literal -- the words of one English post
import { useSignal } from "@preact/signals"
import { useEffect, useRef } from "preact/hooks"
import { Explorable } from "@spy4x/preact-ui/explorable"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { Button } from "@spy4x/preact-ui/button"
import {
  GROUP_TITLES,
  PROMPT,
  QUESTIONS,
  type QuizAnswer,
  type QuizGroup,
  quizResult,
} from "../../figures/developer-need-quiz.ts"
import type { FigureFrame } from "../../components/post-figure.tsx"

/** The figure's id on the page: the address the old site gave it. */
export const anchor = `developer-need-quiz`
/** An arktype definition, not a type: the server compiles it, so arktype stays out here. */
export const props = { "+": `reject` }

const GROUPS: QuizGroup[] = ["stake", "warning"]
const OPTIONS: { value: QuizAnswer; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
]

/**
 * The "do you need a developer" post's quiz. Each question is a native
 * Yes/No radio group (the library's `RadioChips`), inside a fieldset that
 * stays disabled until the island runs; the verdict follows the post's rules
 * in `lib/developer-need-quiz.ts`. Nothing the reader picks is sent, stored
 * or put in the URL.
 */
export default function DeveloperNeedQuiz({ figure }: { figure: FigureFrame }) {
  const answers = useSignal<Readonly<Record<string, QuizAnswer>>>({})
  const live = useSignal(false)
  const fields = useRef<HTMLFieldSetElement>(null)
  useEffect(() => {
    live.value = true
  }, [])
  const result = quizResult(answers.value)
  const answer = (id: string, value: string) => {
    answers.value = { ...answers.value, [id]: value as QuizAnswer }
  }
  return (
    <Explorable
      id={figure.id}
      live={live.value}
      title="Do I need a developer yet?"
      lead="Answer for the app you have today, not the one you plan."
      noScriptNote="Turn on JavaScript to answer. The questions and the rules are in the text above."
      caption="A rule of thumb from this article, not an audit. Your answers stay in this page."
    >
      <div class="flex flex-col gap-6">
        <fieldset
          ref={fields}
          disabled={!live.value}
          class="m-0 grid min-w-0 gap-6 border-0 p-0 noscript:opacity-50 md:grid-cols-2"
        >
          {GROUPS.map((group) => (
            <fieldset key={group} class="m-0 min-w-0 border-0 p-0">
              <legend class="mb-2 p-0 text-sm font-semibold text-foreground">
                {GROUP_TITLES[group]}
              </legend>
              <div class="flex flex-col gap-4">
                {QUESTIONS.filter((q) => q.group === group).map((q) => (
                  <RadioChips
                    key={q.id}
                    legend={q.label}
                    legendClass="mb-2 p-0 text-sm text-foreground"
                    class="m-0 min-w-0 border-0 p-0"
                    name={`developer-need-${q.id}`}
                    value={answers.value[q.id] ?? null}
                    onChange={(value) => answer(q.id, value)}
                    options={OPTIONS.map((o) => ({
                      value: o.value,
                      label: o.label,
                      disabled: !live.value,
                    }))}
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </fieldset>
        <div
          class="flex min-h-40 flex-col gap-3 border-t border-subtle pt-6 text-sm text-foreground"
          aria-live="polite"
          data-result
        >
          <p class="price text-muted">
            {`Answered ${result.answered} of ${QUESTIONS.length}.`}
          </p>
          {result.verdict
            ? (
              <div data-verdict={result.verdict.id}>
                <p class="font-semibold" data-verdict-title>
                  {result.verdict.title}
                </p>
                <p class="mt-1 text-muted">{result.verdict.text}</p>
              </div>
            )
            : <p data-verdict="none" data-verdict-title>{PROMPT}</p>}
          <div>
            <Button
              variant="outline"
              disabled={!live.value || result.answered === 0}
              onClick={() => {
                answers.value = {}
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
