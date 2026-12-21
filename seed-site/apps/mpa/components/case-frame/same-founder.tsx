import type { JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { CASE_WORDS, sameFounder } from "../../content/case-page.ts"
import { type Project, projectShortName } from "../../content/projects.ts"
import { workHref } from "../../content/work.ts"
import { ARROW, TEXT_LINK } from "../home-section.tsx"

/**
 * "The same founder, twice": the sentence from `sameFounder()` and a link to the founder's other
 * project page, so a buyer who reads one of the two pages finds the other. Nothing for a project
 * with no follow-on hire.
 */
export function SameFounder({ project }: { project: Project }): JSX.Element | null {
  const pair = sameFounder(project)
  if (!pair) return null
  const href = workHref(pair.other.slug)
  return (
    <section data-same-founder aria-labelledby="same-founder">
      <h2 id="same-founder" class="mb-4 text-2xl font-semibold">{CASE_WORDS.sameFounder}</h2>
      <p class="max-w-2xl text-lg leading-relaxed">{pair.line}</p>
      <a
        href={href}
        {...eventAttrs(`cta`, { place: `body`, target: href })}
        class={`mt-4 inline-flex min-h-11 items-center ${TEXT_LINK}`}
      >
        {CASE_WORDS.see(projectShortName(pair.other))}
        {ARROW}
      </a>
    </section>
  )
}
