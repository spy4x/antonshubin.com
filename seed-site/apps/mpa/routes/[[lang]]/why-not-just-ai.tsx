// deno-lint-ignore-file ui-text/no-literal
// The author's own pitch, English at every language's address (`oneLanguage`), so it is not translated.
import { faqPageJsonLd } from "@spy4x/platform/universal/seo"
import { Button } from "@spy4x/preact-ui/button"
import { ComparisonTable } from "@spy4x/preact-ui/comparison-table"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { Band } from "../../components/band.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { Fact, FactCard } from "../../components/fact-card.tsx"
import { ARROW, TAP_AREA, TEXT_LINK } from "../../components/home-section.tsx"
import { NewTabHint } from "../../components/new-tab-hint.tsx"
import { WithNote } from "../../components/with-note.tsx"
import { eventAttrs } from "../../content/analytics.ts"
import {
  BOOK_HREF,
  BOOK_LABEL,
  BRIEF_HREF,
  BRIEF_LABEL,
  OFFERS,
  PROOF_NOTE,
  requireOffer,
} from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { formatPeriod, requireOutcomeNote, requireProject } from "../../content/projects.ts"
import {
  ADDED_POST,
  AI_FIGURES,
  AI_PROVIDER_LINK,
  AI_TOOLS_FACT,
  BILL_ME_HEADING,
  billMeAnswer,
  BUILT_BODY,
  BUILT_HEADING,
  BUILT_STEPS,
  CLOSING_HEADING,
  CLOSING_LINE,
  CLOSING_PROMISES,
  COMPARISON_CAPTION,
  COMPARISON_CHECKED_ON,
  COMPARISON_FIT,
  COMPARISON_HEADING,
  COMPARISON_METHOD,
  COMPARISON_PRODUCTS,
  COMPARISON_RULES_LINK,
  comparisonRows,
  DOTFILES_URL,
  ENOUGH_CASES,
  ENOUGH_CLOSING,
  ENOUGH_HEADING,
  ENOUGH_INTRO,
  ENOUGH_POST,
  processSteps,
  QUESTIONS_HEADING,
  RULES_LINE_AFTER,
  RULES_LINE_BEFORE,
  RULES_WHY,
  SHIPPED,
  SHIPPED_HEADING,
  SHIPPED_INTRO,
  TRACK_RECORD_PARTS,
  WHY_NOT_JUST_AI_DESCRIPTION,
  WHY_NOT_JUST_AI_H1,
  WHY_NOT_JUST_AI_LEAD,
  WHY_NOT_JUST_AI_NAME,
  WHY_NOT_JUST_AI_PATH,
  WHY_NOT_JUST_AI_TITLE,
  whyNotJustAiFaqs,
} from "../../content/why-not-just-ai.ts"
import { projectLead, workHref } from "../../content/work.ts"
import { AUTHOR_URL, siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The page's title and description: the old website's, in English only. */
export const WHY_NOT_JUST_AI_HEAD = {
  title: WHY_NOT_JUST_AI_TITLE,
  description: WHY_NOT_JUST_AI_DESCRIPTION,
}

/** The day the page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const WHY_NOT_JUST_AI_UPDATED = `2026-12-20`

const CANONICAL = `${AUTHOR_URL}${WHY_NOT_JUST_AI_PATH}`

/**
 * The page's structured data: the site's graph, the page and its questions, which are the ones the
 * page shows, and its breadcrumb. No review or rating of Anton's own work: a search engine treats
 * that as self-serving.
 */
function whyNotJustAiJsonLd(origin: string): readonly unknown[] {
  const questions = whyNotJustAiFaqs().map(({ q, a }) => ({ question: q, answerText: a }))
  return [
    ...SITE_JSON_LD,
    {
      "@type": `WebPage`,
      "@id": `${CANONICAL}#webpage`,
      url: CANONICAL,
      name: WHY_NOT_JUST_AI_TITLE,
      description: WHY_NOT_JUST_AI_DESCRIPTION,
      about: { "@id": `${AUTHOR_URL}/#person` },
      isPartOf: { "@id": `${AUTHOR_URL}/#website` },
    },
    { "@id": `${CANONICAL}#faq`, ...faqPageJsonLd(questions) },
    siteBreadcrumbsJsonLd(origin, WHY_NOT_JUST_AI_PATH, WHY_NOT_JUST_AI_NAME),
  ]
}

/** The style of a text link that stands on its own line: underlined, with a 44 px tap area. */
const LINK = `${TAP_AREA} ${TEXT_LINK}`

const H2 = `mb-4 text-2xl font-semibold tracking-tight`

/** A link to the public agent rules, in a new tab. */
function DotfilesLink({ class: className = TEXT_LINK, text }: { class?: string; text: string }) {
  return (
    <a
      href={DOTFILES_URL}
      target="_blank"
      rel="noopener noreferrer"
      {...eventAttrs(`outbound`, { to: `github` })}
      class={className}
    >
      {text}
      <NewTabHint />
    </a>
  )
}

/** The table's method sentence, with "my public agent rules" linking them. */
const [METHOD_BEFORE, METHOD_AFTER] = COMPARISON_METHOD.split(COMPARISON_RULES_LINK)
const COMPARISON_METHOD_NODE = (
  <>
    {METHOD_BEFORE}
    <DotfilesLink text={COMPARISON_RULES_LINK} />
    {METHOD_AFTER}
  </>
)

/**
 * The "Why not just AI?" page: the question as the H1 and the answer as the lead, then a sticky
 * card with the short answer, the prices and Book in the right column (first at 390 px). Beside it:
 * when a subscription is enough, the comparison, "will you just run Claude?", the owner's own
 * numbers, the path for founders who already built with AI, three projects shipped to production
 * and five questions, which are also the `FAQPage` JSON-LD. Its words are in
 * `content/why-not-just-ai.ts`; it needs no JavaScript.
 */
export default define.page(function WhyNotJustAi({ state }) {
  const head = {
    ...WHY_NOT_JUST_AI_HEAD,
    og: `why-not-just-ai` as const,
    oneLanguage: true,
    jsonLd: whyNotJustAiJsonLd(state.webAppOrigin),
  }
  const faqs = whyNotJustAiFaqs()
  // Resolved before rendering, so a slug the page names that is missing fails the page loudly.
  const builtSteps = BUILT_STEPS.map((step) => ({ ...step, offer: requireOffer(step.slug) }))
  const shipped = SHIPPED.map(({ slug, status }) => ({ status, project: requireProject(slug) }))

  return (
    <SiteFrame state={state} path={WHY_NOT_JUST_AI_PATH} head={head}>
      <Band labelledBy="wna-title">
        <header class="mb-8 flex flex-col gap-4">
          <h1
            id="wna-title"
            class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
          >
            {WHY_NOT_JUST_AI_H1}
          </h1>
          <p data-lead class="max-w-2xl text-lg text-pretty">{WHY_NOT_JUST_AI_LEAD}</p>
        </header>

        <div class="grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          {/* The short answer: first at 390 px, the right column from 1024 px. */}
          <div class="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-24">
            <FactCard label="The short answer">
              <p class="mb-4 text-lg font-semibold">The short answer</p>
              <dl class="flex flex-col gap-4 text-sm">
                <Fact term="AI tools">
                  <span class="block">{AI_TOOLS_FACT}</span>
                  <DotfilesLink class={LINK} text="spy4x/dotfiles" />
                </Fact>
                <Fact term="Prices">
                  <ul data-price-rows class="flex flex-col gap-2">
                    {OFFERS.map((offer) => (
                      <li key={offer.slug}>
                        <a
                          href={`/catalog/${offer.slug}`}
                          {...eventAttrs(`cta`, {
                            place: `card`,
                            target: `/catalog/${offer.slug}`,
                          })}
                          class="group block min-h-11"
                        >
                          <span class="block font-semibold underline-offset-4 group-hover:underline">
                            {offer.shortTitle}
                          </span>
                          <span class="block text-muted">{offer.price}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </Fact>
              </dl>
              <WithNote id="upwork-profile" note={PROOF_NOTE}>
                <dl class="mt-4 text-sm">
                  <Fact term="Track record">
                    <span data-proof-line>
                      {/* One figure never breaks across lines. */}
                      {TRACK_RECORD_PARTS.map((part, i) => (
                        <span key={part}>
                          {i > 0 && ` · `}
                          <span class="whitespace-nowrap">{part}</span>
                        </span>
                      ))}
                    </span>
                  </Fact>
                </dl>
              </WithNote>
              <div class="mt-6 flex flex-col gap-3">
                {state.scheduleUrl && (
                  <Button
                    href={BOOK_HREF}
                    class="w-full"
                    data-why-book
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
            </FactCard>
          </div>

          <div class="flex min-w-0 flex-col gap-12 lg:col-start-1 lg:row-start-1">
            <section aria-labelledby="wna-enough" data-enough>
              <h2 id="wna-enough" class={H2}>{ENOUGH_HEADING}</h2>
              <p class="max-w-2xl">{ENOUGH_INTRO}</p>
              <ul class="mt-4 max-w-2xl list-disc space-y-2 ps-6 text-muted">
                {ENOUGH_CASES.map((text) => <li key={text}>{text}</li>)}
              </ul>
              <p class="mt-4 max-w-2xl">{ENOUGH_CLOSING}</p>
              <p class="mt-4 max-w-2xl text-muted" data-enough-post>
                {ENOUGH_POST.before}
                <a
                  href={ENOUGH_POST.href}
                  {...eventAttrs(`cta`, { place: `body`, target: ENOUGH_POST.href })}
                  class={TEXT_LINK}
                >
                  {ENOUGH_POST.label}
                </a>
                {ENOUGH_POST.after}
              </p>
            </section>

            <section aria-labelledby="wna-compare" data-compare>
              <h2 id="wna-compare" class={H2}>{COMPARISON_HEADING}</h2>
              <ComparisonTable
                caption={COMPARISON_CAPTION}
                products={COMPARISON_PRODUCTS}
                rows={comparisonRows()}
                checkedOn={COMPARISON_CHECKED_ON}
                method={COMPARISON_METHOD_NODE}
                fit={COMPARISON_FIT}
                labels={{
                  ours: ``,
                  yesMeaning: `does it`,
                  partialMeaning: `only part of it`,
                  noMeaning: `doesn't`,
                }}
              />
              <p class="mt-4">
                <a
                  href={ADDED_POST.href}
                  {...eventAttrs(`cta`, { place: `body`, target: ADDED_POST.href })}
                  class={`${LINK} text-sm`}
                >
                  {ADDED_POST.label}
                  {ARROW}
                </a>
              </p>
              <p class="mt-6">
                <a
                  href="/infrastructure"
                  {...eventAttrs(`cta`, { place: `body`, target: `/infrastructure` })}
                  class={`${LINK} text-sm`}
                >
                  How I run production
                  {ARROW}
                </a>
              </p>
            </section>

            <section aria-labelledby="wna-bill" data-bill-me>
              <h2 id="wna-bill" class={`${H2} text-balance`}>{BILL_ME_HEADING}</h2>
              <div class="flex max-w-2xl flex-col gap-4 leading-relaxed text-muted">
                <p>{billMeAnswer()}</p>
                <ol class="list-decimal space-y-2 ps-6" data-process>
                  {processSteps().map((step) => <li key={step}>{step}</li>)}
                </ol>
                <p>
                  {RULES_WHY} {RULES_LINE_BEFORE} <DotfilesLink text="spy4x/dotfiles" />
                  {RULES_LINE_AFTER}
                </p>
                <p>
                  <a
                    href={AI_PROVIDER_LINK.href}
                    {...eventAttrs(`cta`, { place: `body`, target: AI_PROVIDER_LINK.href })}
                    class={`${LINK} text-sm`}
                  >
                    {AI_PROVIDER_LINK.label}
                    {ARROW}
                  </a>
                </p>
              </div>
              <dl class="mt-8 grid gap-6 sm:grid-cols-2" data-ai-figures>
                {AI_FIGURES.map((figure) => (
                  <div key={figure.value} class="flex flex-col-reverse">
                    <dt class="mt-2 text-sm leading-relaxed text-muted">
                      {figure.caption}{" "}
                      <a
                        href={figure.href}
                        {...eventAttrs(`cta`, { place: `body`, target: figure.href })}
                        class={TEXT_LINK}
                      >
                        Read the post
                      </a>
                    </dt>
                    <dd class="text-3xl font-semibold tabular-nums">{figure.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section aria-labelledby="wna-built" data-built-with-ai>
              <h2 id="wna-built" class={H2}>{BUILT_HEADING}</h2>
              <p class="max-w-2xl leading-relaxed text-muted">{BUILT_BODY}</p>
              <ul class="mt-4 flex max-w-2xl flex-col gap-4">
                {builtSteps.map(({ slug, line, offer }) => (
                  <li key={slug}>
                    <a
                      href={`/catalog/${slug}`}
                      {...eventAttrs(`cta`, { place: `body`, target: `/catalog/${slug}` })}
                      class={`${TEXT_LINK} font-semibold`}
                    >
                      {offer.shortTitle}
                    </a>{" "}
                    <span class="text-muted">· {offer.price}</span>
                    <span class="block text-muted">{line}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="wna-shipped" data-shipped>
              <h2 id="wna-shipped" class={H2}>{SHIPPED_HEADING}</h2>
              <p class="max-w-2xl leading-relaxed text-muted">{SHIPPED_INTRO}</p>
              <ul class="mt-4 max-w-2xl divide-y divide-subtle border-y border-subtle">
                {shipped.map(({ status, project: p }) => {
                  const lead = <p class="mt-1 text-muted">{projectLead(p)}</p>
                  return (
                    <li key={p.slug} class="py-4" data-shipped-row={p.slug}>
                      <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <a
                          href={workHref(p.slug)}
                          {...eventAttrs(`cta`, { place: `body`, target: workHref(p.slug) })}
                          class={`${TEXT_LINK} font-semibold`}
                        >
                          {p.title}
                        </a>
                        <StatusMark status={status} />
                        <span class="text-sm text-muted">
                          {p.role}
                          {p.period && (
                            <>
                              {` · `}
                              <span class="whitespace-nowrap tabular-nums">
                                {formatPeriod(p.period)}
                              </span>
                            </>
                          )}
                        </span>
                      </p>
                      {p.outcomeNote
                        ? (
                          <WithNote id={p.outcomeNote} note={requireOutcomeNote(p.outcomeNote)}>
                            {lead}
                          </WithNote>
                        )
                        : lead}
                    </li>
                  )
                })}
              </ul>
            </section>

            <section aria-labelledby="wna-faq" data-faq-section>
              <h2 id="wna-faq" class={H2}>{QUESTIONS_HEADING}</h2>
              <FaqList
                class="max-w-2xl"
                items={faqs.map(({ id, q, a }) => ({
                  question: q,
                  // The anchor sits inside the answer, not on the `<details>`, so a link to
                  // `#faq-<id>` opens the answer. The scroll margin keeps the question above it in
                  // view, below the sticky header.
                  answer: <div id={`faq-${id}`} class="scroll-mt-32">{a}</div>,
                }))}
              />
            </section>
          </div>
        </div>
      </Band>

      {/* Not the default refund and first milestone: the last answer above says both. */}
      <ClosingBand
        heading={CLOSING_HEADING}
        scheduleUrl={state.scheduleUrl}
        promiseIds={CLOSING_PROMISES}
        links={[{ href: `/how-i-work`, label: `How I work` }]}
        brief
      >
        {state.scheduleUrl && <p class="text-muted">{CLOSING_LINE}</p>}
      </ClosingBand>
    </SiteFrame>
  )
})
