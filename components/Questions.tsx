import { IconArrowRight as ArrowRightIcon } from "@spy4x/preact-icons"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import type { Faq } from "../lib/faqs.ts"
import { linkEvent } from "../lib/analytics.ts"

/**
 * A page's questions, each an H3 that unfolds its answer and an optional
 * quiet link: the one markup for `/how-i-work`, `/why-not-just-ai` and the
 * SaaS MVP service page. The `#faq-<id>` anchor sits on the answer, inside the
 * fold, so the browser unfolds the question a link points at; on the
 * `<details>` it would only scroll there. The scroll margin clears the
 * question above it, which wraps to three lines on a phone.
 */
export function Questions({ faqs }: { faqs: Faq[] }) {
  return (
    <FaqList
      class="max-w-2xl"
      items={faqs.map((f) => ({
        question: f.q,
        answer: (
          <div id={`faq-${f.id}`} data-faq class="scroll-mt-32">
            <p class="leading-relaxed">{f.a}</p>
            {f.link && (
              <a
                href={f.link.href}
                {...linkEvent(f.link.href)}
                class="mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-parchment underline decoration-rule-strong underline-offset-4 hover:decoration-parchment"
              >
                {f.link.label}
                <ArrowRightIcon class="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        ),
      }))}
    />
  )
}
