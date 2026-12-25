// deno-lint-ignore-file ui-text/no-literal
// The author's own working terms, English at every language's address (`oneLanguage`), so it is not translated.
import { Button } from "@spy4x/preact-ui/button"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { faqPageJsonLd } from "@spy4x/platform/universal/seo"
import { Band } from "../../components/band.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { FactCard } from "../../components/fact-card.tsx"
import { ARROW, TAP_AREA, TEXT_LINK } from "../../components/home-section.tsx"
import { type PromiseLink, PromiseTimeline } from "../../components/promise-timeline.tsx"
import { WithNote } from "../../components/with-note.tsx"
import { eventAttrs } from "../../content/analytics.ts"
import {
  BOOK_HREF,
  BOOK_LABEL,
  BRIEF_HREF,
  BRIEF_LABEL,
  OFFERS,
  PRICING_RULE,
  PROOF,
  PROOF_NOTE,
} from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import {
  FAQS,
  GOOD_FIT,
  HOW_I_WORK_DESCRIPTION,
  HOW_I_WORK_NAME,
  HOW_I_WORK_PATH,
  HOW_I_WORK_SUBTITLE,
  HOW_I_WORK_TITLE,
  NOT_A_FIT,
  PROMISE_WHY,
  REVIEW_LINE,
  RINGMASTER_LINE_AFTER,
  RINGMASTER_LINE_BEFORE,
  RINGMASTER_PATH,
  WEEKLY_AUDIT,
  WHY_NOT_JUST_AI_LINK_LABEL,
  WHY_NOT_JUST_AI_PATH,
  WHY_NOT_JUST_AI_PROMPT,
} from "../../content/how-i-work.ts"
import { repeatClientsLine } from "../../content/testimonials.ts"
import { AUTHOR_URL, siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The How I work page's title and description: the old website's, in English only. */
export const HOW_I_WORK_HEAD = { title: HOW_I_WORK_TITLE, description: HOW_I_WORK_DESCRIPTION }

/** The day the page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const HOW_I_WORK_UPDATED = `2026-12-20`

/** The two promises that lead to a catalog item: the first milestone and the bug fixes. */
const PROMISE_LINKS: Record<string, PromiseLink> = {
  "first-milestone": catalogLink(`zero-to-production-saas-mvp`),
  "free-bugfixes": catalogLink(`cto-advisory-retainer`),
}

/** A link to the catalog item `slug`, named as the pricing card names it. */
function catalogLink(slug: string): PromiseLink {
  return {
    href: `/catalog/${slug}`,
    label: OFFERS.find((offer) => offer.slug === slug)!.shortTitle,
  }
}

/** The page's structured data: the site's graph, its breadcrumb and the `FAQPage` of its questions. */
function howIWorkJsonLd(origin: string): readonly unknown[] {
  return [
    ...SITE_JSON_LD,
    siteBreadcrumbsJsonLd(origin, HOW_I_WORK_PATH, HOW_I_WORK_NAME),
    {
      ...faqPageJsonLd(FAQS.map(({ question, answer }) => ({ question, answerText: answer }))),
      "@id": `${AUTHOR_URL}${HOW_I_WORK_PATH}#faq`,
      isPartOf: { "@id": `${AUTHOR_URL}/#website` },
    },
  ]
}

/** The style of a text link that stands on its own line: underlined, with a 44 px tap area. */
const LINK = `${TAP_AREA} ${TEXT_LINK}`

/**
 * The How I work page: the name and one line, then a sticky pricing card with Book in the right
 * column (first at 390 px) beside who the work suits, the five promises as one timeline, how
 * Anton uses AI and the questions. The closing band ends the page. Its words are in
 * `content/how-i-work.ts`; it needs no JavaScript.
 */
export default define.page(function HowIWork({ state }) {
  const head = {
    ...HOW_I_WORK_HEAD,
    og: `how-i-work` as const,
    oneLanguage: true,
    jsonLd: howIWorkJsonLd(state.webAppOrigin),
  }
  return (
    <SiteFrame state={state} path={HOW_I_WORK_PATH} head={head}>
      <Band labelledBy="hiw-title">
        <header class="mb-8 flex flex-col gap-4">
          <h1
            id="hiw-title"
            class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
          >
            {HOW_I_WORK_NAME}
          </h1>
          <p class="max-w-2xl text-lg text-pretty">{HOW_I_WORK_SUBTITLE}</p>
        </header>

        <div class="grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          {/* Pricing card: first at 390 px, the right column from 1024 px. */}
          <div class="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-24">
            <FactCard label="Pricing">
              <p class="text-sm" data-pricing-rule>{PRICING_RULE}</p>
              <ul class="mt-4 text-sm" data-price-rows>
                {OFFERS.map((offer) => (
                  <li key={offer.slug} class="border-t border-subtle">
                    <a
                      href={`/catalog/${offer.slug}`}
                      {...eventAttrs(`cta`, { place: `card`, target: `/catalog/${offer.slug}` })}
                      class="group block py-3"
                    >
                      <span class="block font-semibold underline-offset-4 group-hover:underline">
                        {offer.shortTitle}
                      </span>
                      <span class="block text-muted">{offer.price}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <div class="mt-2 flex flex-col gap-3">
                {state.scheduleUrl && (
                  <Button
                    href={BOOK_HREF}
                    class="w-full"
                    {...eventAttrs(`book`, { place: `card` })}
                  >
                    {BOOK_LABEL}
                  </Button>
                )}
                <Button
                  href={BRIEF_HREF}
                  variant="outline"
                  class="w-full"
                  {...eventAttrs(`brief`, { place: `card` })}
                >
                  {BRIEF_LABEL}
                </Button>
              </div>
              <p class="mt-4 text-sm">
                <a
                  href="/catalog"
                  {...eventAttrs(`cta`, { place: `card`, target: `/catalog` })}
                  class={LINK}
                >
                  Services and prices
                  {ARROW}
                </a>
              </p>
            </FactCard>
          </div>

          <div class="flex min-w-0 flex-col gap-12 lg:col-start-1 lg:row-start-1">
            <section aria-labelledby="hiw-fit" data-fit>
              <h2 id="hiw-fit" class="mb-4 text-2xl font-semibold tracking-tight">
                Who this suits
              </h2>
              <div class="grid gap-6 sm:grid-cols-2">
                <div>
                  <h3 class="text-lg font-semibold">A good fit</h3>
                  <ul class="mt-2 flex list-disc flex-col gap-2 ps-6 text-muted">
                    {GOOD_FIT.map((text) => <li key={text}>{text}</li>)}
                  </ul>
                </div>
                <div>
                  <h3 class="text-lg font-semibold">Not a fit yet</h3>
                  <ul class="mt-2 flex list-disc flex-col gap-2 ps-6 text-muted">
                    {NOT_A_FIT.map((text) => <li key={text}>{text}</li>)}
                  </ul>
                </div>
              </div>
              <div class="mt-6">
                <WithNote id="upwork-profile" note={PROOF_NOTE}>
                  <p data-proof-line>
                    {repeatClientsLine()} {PROOF.jobSuccess} Job Success on Upwork.
                  </p>
                </WithNote>
              </div>
            </section>

            <section aria-labelledby="hiw-promises">
              <h2 id="hiw-promises" class="mb-6 text-2xl font-semibold tracking-tight">
                Five promises
              </h2>
              <PromiseTimeline why={PROMISE_WHY} links={PROMISE_LINKS} />
            </section>

            <section aria-labelledby="hiw-ai" data-ai-setup>
              <h2 id="hiw-ai" class="mb-4 text-2xl font-semibold tracking-tight">
                How I use AI
              </h2>
              <div class="flex max-w-2xl flex-col gap-4 leading-relaxed text-muted">
                <p>
                  I use AI coding agents every day, and I say so up front. They write most of the
                  code, working to my rules, style guides and standards. I decide what gets built
                  and how it fits together, and every change starts with a written spec.
                </p>
                <p>
                  {REVIEW_LINE} Nothing reaches you until it passes that review. {WEEKLY_AUDIT}{" "}
                  {RINGMASTER_LINE_BEFORE}{" "}
                  <a
                    href={RINGMASTER_PATH}
                    {...eventAttrs(`cta`, { place: `body`, target: RINGMASTER_PATH })}
                    class={TEXT_LINK}
                  >
                    Ringmaster
                  </a>
                  {RINGMASTER_LINE_AFTER}
                </p>
                <p data-ai-contract>
                  AI tools process your code. If your contract or NDA rules that out, tell me and we
                  agree how to work.
                </p>
                <p>
                  The rules the agents work to are public, in{" "}
                  <a
                    href="/tools/dotfiles"
                    {...eventAttrs(`cta`, { place: `body`, target: `/tools/dotfiles` })}
                    class={TEXT_LINK}
                  >
                    my dotfiles
                  </a>. However the code was written, I answer for the result.
                </p>
                <p>
                  For the servers behind it, see{" "}
                  <a
                    href="/infrastructure"
                    {...eventAttrs(`cta`, { place: `body`, target: `/infrastructure` })}
                    class={TEXT_LINK}
                  >
                    how I run production
                  </a>. What happens to your code:{" "}
                  <a href="#faq-ai-and-your-code" class={TEXT_LINK}>
                    does my code go to an AI provider?
                  </a>{" "}
                  {WHY_NOT_JUST_AI_PROMPT}{" "}
                  <a
                    href={WHY_NOT_JUST_AI_PATH}
                    {...eventAttrs(`cta`, { place: `body`, target: WHY_NOT_JUST_AI_PATH })}
                    class={TEXT_LINK}
                    data-why-not-just-ai-link
                  >
                    {WHY_NOT_JUST_AI_LINK_LABEL}
                  </a>
                </p>
              </div>
            </section>

            <section aria-labelledby="hiw-faq" data-faq-section>
              <h2 id="hiw-faq" class="mb-6 text-2xl font-semibold tracking-tight">
                Frequently asked questions
              </h2>
              <FaqList
                class="max-w-2xl"
                items={FAQS.map((faq) => ({
                  question: faq.question,
                  // The anchor sits inside the answer, not on the `<details>`, so a link to
                  // `#faq-<id>` opens the answer as the old page's always-open list showed it. The
                  // scroll margin keeps the question above it in view, below the sticky header.
                  answer: (
                    <div id={`faq-${faq.id}`} class="scroll-mt-32">
                      <p class="leading-relaxed">{faq.answer}</p>
                      {faq.link && (
                        <a
                          href={faq.link.href}
                          {...(faq.link.href === BRIEF_HREF
                            ? eventAttrs(`brief`, { place: `body` })
                            : eventAttrs(`cta`, { place: `body`, target: faq.link.href }))}
                          class={`${LINK} mt-2 inline-flex items-center`}
                        >
                          {faq.link.label}
                          {ARROW}
                        </a>
                      )}
                    </div>
                  ),
                }))}
              />
            </section>
          </div>
        </div>
      </Band>

      <ClosingBand
        scheduleUrl={state.scheduleUrl}
        promiseIds={[]}
        links={[{ href: `/catalog`, label: `Services and prices` }]}
        brief
      />
    </SiteFrame>
  )
})
