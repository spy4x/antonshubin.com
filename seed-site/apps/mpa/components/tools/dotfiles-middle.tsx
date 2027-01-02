import type { JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { TEXT_LINK } from "../home-section.tsx"
import { WORKFLOW_WORDS as WORDS } from "./dotfiles-data.ts"

const ROW = "grid gap-8 lg:grid-cols-2 lg:gap-12"
const HEADING = "text-2xl font-semibold tracking-tight sm:text-3xl"

/** `/tools/dotfiles`, the whole page under its status: the checks, the incident, the weekly audit. */
export function Workflow({ name }: { name: string }): JSX.Element {
  const { offer } = WORDS
  return (
    <div class="mt-4 leading-relaxed">
      <div class={ROW}>
        <header>
          <h1 class="text-3xl font-semibold text-balance sm:text-4xl">{name}</h1>
          <p class="mt-6 text-lg leading-relaxed">{WORDS.intro}</p>
        </header>
        <section>
          <h2 class={HEADING}>{WORDS.changeTitle}</h2>
          <ol class="mt-6 list-decimal space-y-4 ps-6">
            {WORDS.steps.map((step) => (
              <li key={step.name} class="ps-2">
                <strong>{step.name}</strong> {step.text}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div class={`${ROW} mt-8 border-t border-subtle pt-8 lg:mt-12 lg:pt-12`}>
        <section>
          <h2 class={HEADING}>{WORDS.rulesTitle}</h2>
          <p class="mt-6">{WORDS.incident}</p>
        </section>
        <section>
          <h2 class={HEADING}>{WORDS.weeklyTitle}</h2>
          <p class="mt-6">{WORDS.budget}</p>
          <p class="mt-4">{WORDS.audit}</p>
          <a
            href={offer.href}
            {...eventAttrs(`cta`, { place: `body`, target: offer.href, item: `dotfiles` })}
            class={`mt-4 inline-flex min-h-11 items-center ${TEXT_LINK}`}
          >
            {offer.label}
          </a>
        </section>
      </div>
    </div>
  )
}
