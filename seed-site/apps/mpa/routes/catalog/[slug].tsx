// deno-lint-ignore-file ui-text/no-literal
// The author's own services, English only (`oneLanguage`), so they are not translated.
import { HttpError } from "@spy4x/preact-server"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { IconArrowRight, IconCheck } from "@spy4x/preact-icons"
import { breadcrumbListJsonLd, faqPageJsonLd } from "@spy4x/platform/universal/seo"
import type { JSX } from "preact"
import { Band } from "../../components/band.tsx"
import { MoreWorkCard } from "../../components/case-frame/case-parts.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { ARROW, TEXT_LINK } from "../../components/home-section.tsx"
import { PromiseTimeline } from "../../components/promise-timeline.tsx"
import { ServiceIcon } from "../../components/service-icon.tsx"
import { ServicePriceCard } from "../../components/service-price-card.tsx"
import { TestimonialCard } from "../../components/testimonial-card.tsx"
import { eventAttrs } from "../../content/analytics.ts"
import { SITE_NAME } from "../../brand.ts"
import {
  briefPath,
  callVersusSession,
  type CatalogItem,
  catalogItem,
  catalogItems,
  catalogOffers,
  catalogPath,
  catalogPromises,
  catalogRedirects,
  priceLabel,
  startSteps,
} from "../../content/catalog.ts"
import { CATALOG_PATH, serviceHead } from "../../content/catalog-page.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { BRIEF_LABEL, PROMISES } from "../../content/home.ts"
import {
  HOW_I_WORK_PATH,
  WHY_NOT_JUST_AI_LINK_LABEL,
  WHY_NOT_JUST_AI_PATH,
  WHY_NOT_JUST_AI_PROMPT,
} from "../../content/how-i-work.ts"
import { projectsForCatalog } from "../../content/projects.ts"
import {
  SAAS_MVP_EYEBROW,
  SAAS_MVP_QUESTIONS_HEADING,
  SAAS_MVP_SLUG,
  saasMvpFaqs,
  saasMvpLead,
  WHY_IT_COSTS_LESS,
  WHY_IT_COSTS_LESS_HEADING,
} from "../../content/saas-mvp.ts"
import { cardTestimonial, projectTestimonials } from "../../content/testimonials.ts"
import { TOOLS } from "../../content/tools.ts"
import { renderErrorPage } from "../../error-page.tsx"
import { AUTHOR_URL, SiteFrame } from "../../site.tsx"
import { define, type State } from "../../utils.ts"

/** The services after which a reader is asked why not just use AI. */
const WHY_NOT_JUST_AI_SERVICES = ["zero-to-production-saas-mvp", "cto-advisory-retainer"]

const H2 = `mb-4 text-2xl font-semibold tracking-tight`
const CARD = `rounded-xl border border-subtle bg-surface p-6`

/**
 * One service at `/catalog/<slug>`. A renamed slug answers 301 to its new address, keeping the
 * query, so a tagged link survives the move; an unknown one is the 404 page that no cache keeps.
 */
export const handler = define.handlers({
  async GET(ctx) {
    const slug = ctx.params.slug
    if (Object.hasOwn(catalogRedirects, slug)) {
      const [path, hash] = catalogRedirects[slug].split("#")
      const location = path + ctx.url.search + (hash ? `#${hash}` : "")
      return new Response(null, { status: 301, headers: { location } })
    }
    const item = catalogItems.find((i) => i.slug === slug)
    if (item) return ctx.render(<ServicePage state={ctx.state} item={item} />)
    const response = await renderErrorPage(ctx, new HttpError(404))
    response.headers.set("cache-control", "no-store")
    return response
  },
})

function ServicePage({ state, item }: { state: State; item: CatalogItem }): JSX.Element {
  const path = catalogPath(item.slug)
  const canonical = `${AUTHOR_URL}${path}`
  const isMvp = item.slug === SAAS_MVP_SLUG
  const questions = isMvp ? saasMvpFaqs() : []
  const steps = startSteps(item.slug)
  const projects = projectsForCatalog(item.slug)
  // The first review of the first project that has one.
  const review = projects.flatMap((p) => projectTestimonials(p.slug))[0]
  const next = item.next ? catalogItem(item.next) : undefined
  const versus = callVersusSession()
  const promiseIds = catalogPromises(item.slug)
  // A page with several promises opens with them, before any feature.
  const promisesFirst = promiseIds.length >= 2
  const head = serviceHead(item.slug)

  const description = (
    <div class="space-y-3">
      <p class="max-w-2xl text-lg leading-relaxed text-muted">{item.desc}</p>
      {isMvp && (
        <p data-built-on class="text-muted">
          Built on{" "}
          <a
            href="/tools/seed"
            {...eventAttrs("cta", { place: "body", target: "/tools/seed" })}
            class={TEXT_LINK}
          >
            {TOOLS.seed.name}
          </a>, my {TOOLS.seed.job}.
        </p>
      )}
    </div>
  )

  const stepsSection = steps && (
    <section aria-labelledby="how-it-starts">
      <h2 id="how-it-starts" class={H2}>How it starts</h2>
      <ol class="max-w-2xl space-y-4" data-service-steps>
        {steps.map((step, i) => (
          <li key={step.title} class="grid grid-cols-[2rem_minmax(0,1fr)]">
            <span class="text-lg tabular-nums text-muted">{i + 1}</span>
            <div>
              <h3 class="text-lg font-semibold">{step.title}</h3>
              <p class="mt-1 text-muted">{step.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )

  return (
    <SiteFrame
      state={state}
      path={path}
      head={{
        ...head,
        fullTitle: true,
        oneLanguage: true,
        jsonLd: [
          ...SITE_JSON_LD,
          {
            "@type": "Service",
            "@id": `${canonical}#service`,
            url: canonical,
            name: item.title,
            description: item.desc,
            serviceType: item.category,
            // Anton does the work; NeatSoft contracts and invoices it.
            provider: [
              { "@id": `${AUTHOR_URL}/#person` },
              { "@id": "https://neatsoft.dev/#org" },
            ],
            areaServed: "Worldwide",
            offers: catalogOffers(item, AUTHOR_URL),
          },
          ...(isMvp
            ? [{
              ...faqPageJsonLd(
                questions.map(({ question, answer }) => ({ question, answerText: answer })),
              ),
              "@id": `${canonical}#faq`,
              isPartOf: { "@id": `${AUTHOR_URL}/#website` },
            }]
            : []),
          breadcrumbListJsonLd(canonical, [
            { name: SITE_NAME, href: `${state.webAppOrigin}/` },
            { name: "Services", href: `${AUTHOR_URL}${CATALOG_PATH}` },
            { name: item.shortTitle, href: canonical },
          ]),
        ],
      }}
    >
      <Band labelledBy="service">
        <nav aria-label="Breadcrumb" class="mb-4">
          <a
            href={CATALOG_PATH}
            aria-current="false"
            class={`inline-flex min-h-11 items-center text-sm ${TEXT_LINK}`}
          >
            ‹ Services
          </a>
        </nav>
        <header class="mb-8 max-md:mb-4">
          {isMvp && (
            <p data-service-eyebrow class="mb-3 text-sm font-semibold text-muted">
              {SAAS_MVP_EYEBROW}
            </p>
          )}
          <div class="flex items-center gap-4">
            <ServiceIcon name={item.icon} class="size-8 shrink-0 text-muted" />
            <h1 id="service" class="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
              {item.title}
            </h1>
          </div>
          <p data-service-lead class="mt-4 max-w-2xl text-xl leading-snug text-balance">
            {isMvp ? saasMvpLead() : item.outcome}
          </p>
        </header>

        <div class="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          {/* The price card: first below 1024px, the right column from there */}
          <div class="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
            <ServicePriceCard
              item={item}
              scheduleUrl={state.scheduleUrl}
              promisesInBody={promisesFirst}
            />
          </div>

          <div class="min-w-0 space-y-12 lg:col-start-1 lg:row-start-1">
            {promisesFirst && (
              <section aria-labelledby="service-promises">
                <h2 id="service-promises" class={H2}>What you can count on</h2>
                <div class="max-w-2xl" data-service-promises-body>
                  <PromiseTimeline
                    stack
                    items={promiseIds.map((id) => PROMISES.find((p) => p.id === id)!)}
                  />
                </div>
              </section>
            )}
            {promisesFirst ? stepsSection : description}

            {isMvp && (
              <section aria-labelledby="service-why">
                <h2 id="service-why" class={H2}>{WHY_IT_COSTS_LESS_HEADING}</h2>
                <p class="max-w-2xl leading-relaxed text-muted">{WHY_IT_COSTS_LESS}</p>
              </section>
            )}

            {item.slug === "strategy-call" && (
              <section aria-labelledby="service-versus">
                <h2 id="service-versus" class={H2}>The free call and the paid session</h2>
                <div class="grid gap-4 sm:grid-cols-2" data-service-versus>
                  {[versus.free, versus.paid].map((v) => (
                    <div key={v.title} class={CARD}>
                      <h3 class="text-lg font-semibold">{v.title}</h3>
                      <p class="mt-2 text-muted">{v.desc}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="service-scope">
              <h2 id="service-scope" class={H2}>What's included</h2>
              {promisesFirst && <div class="mb-6">{description}</div>}
              <div
                data-service-scope
                class={item.exclusions?.length ? "grid gap-4 md:grid-cols-2" : undefined}
              >
                <div class={CARD}>
                  <h3 class="mb-3 text-lg font-semibold">Included</h3>
                  <ul class="space-y-2">
                    {item.includes.map((inc) => (
                      <li key={inc} class="flex items-start gap-2 text-muted">
                        <IconCheck class="mt-1 size-4 shrink-0" />
                        {inc}
                      </li>
                    ))}
                  </ul>
                </div>
                {!!item.exclusions?.length && (
                  <div class={CARD}>
                    <h3 class="mb-3 text-lg font-semibold">Not included</h3>
                    <ul class="space-y-2">
                      {item.exclusions.map((exc) => (
                        <li key={exc} class="flex items-start gap-2 text-muted">
                          <span aria-hidden="true" class="shrink-0">×</span>
                          {exc}
                        </li>
                      ))}
                    </ul>
                    <p class="mt-4 text-sm text-muted">
                      Need something not listed? Most of it can be added — tell me what you need and
                      I will quote it before I start.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {!promisesFirst && stepsSection}

            {!!item.alsoCovers?.length && (
              <section aria-labelledby="service-also">
                <h2 id="service-also" class={H2}>Also part of this service</h2>
                <div class="max-w-2xl space-y-6">
                  {item.alsoCovers.map((c) => (
                    <div key={c.id}>
                      <h3 id={c.id} class="scroll-mt-16 text-lg font-semibold">{c.title}</h3>
                      <p class="mt-1 leading-relaxed text-muted">{c.desc}</p>
                      {c.post && (
                        <p class="mt-2">
                          <a
                            href={`/blog/${c.post.slug}`}
                            {...eventAttrs("cta", {
                              place: "body",
                              target: `/blog/${c.post.slug}`,
                            })}
                            class={TEXT_LINK}
                          >
                            {c.post.title}
                          </a>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="service-audience">
              <h2 id="service-audience" class={H2}>Who this is for</h2>
              <p class="max-w-2xl leading-relaxed text-muted">{item.audience}</p>
              {WHY_NOT_JUST_AI_SERVICES.includes(item.slug) && (
                <p class="mt-3 max-w-2xl text-muted" data-why-not-just-ai-link>
                  {WHY_NOT_JUST_AI_PROMPT}{" "}
                  <a
                    href={WHY_NOT_JUST_AI_PATH}
                    {...eventAttrs("cta", { place: "body", target: WHY_NOT_JUST_AI_PATH })}
                    class={TEXT_LINK}
                  >
                    {WHY_NOT_JUST_AI_LINK_LABEL}
                  </a>
                </p>
              )}
            </section>

            {item.examples.length > 0 && (
              <section aria-labelledby="service-fits">
                <h2 id="service-fits" class={H2}>Projects this fits</h2>
                <ul class="max-w-2xl space-y-2">
                  {item.examples.map((example) => (
                    <li key={example} class="flex items-start gap-2 text-muted">
                      <IconArrowRight class="mt-1 size-4 shrink-0 rtl:rotate-180" />
                      {example}
                    </li>
                  ))}
                </ul>
                {item.slug === "codebase-health-audit" && (
                  <p class="mt-3 max-w-2xl text-balance">
                    <a
                      href="/blog/code-audit-ai-built-app"
                      {...eventAttrs("cta", {
                        place: "body",
                        target: "/blog/code-audit-ai-built-app",
                      })}
                      class={TEXT_LINK}
                    >
                      See how I audited my scheduler and ranked the fixes
                    </a>
                  </p>
                )}
              </section>
            )}

            {projects.length > 0 && (
              <section aria-labelledby="service-work">
                <h2 id="service-work" class={H2}>Work under this service</h2>
                {isMvp && (
                  <p class="mb-4 max-w-2xl">
                    I built{" "}
                    <a
                      href="/tools/pursekin"
                      {...eventAttrs("cta", { place: "body", target: "/tools/pursekin" })}
                      class={TEXT_LINK}
                    >
                      Pursekin
                    </a>, my family finance app, on the same starter I use for clients. It offers
                    {" "}
                    <a
                      href="https://pursekin.com/pricing"
                      {...eventAttrs("outbound", { to: "pursekin", item: item.slug })}
                      class={TEXT_LINK}
                    >
                      paid cloud plans
                    </a>{" "}
                    through Stripe.{" "}
                    <a
                      href="/blog/saas-boilerplate-for-your-mvp"
                      {...eventAttrs("cta", {
                        place: "body",
                        target: "/blog/saas-boilerplate-for-your-mvp",
                      })}
                      class={TEXT_LINK}
                    >
                      When does a SaaS starter make sense?
                    </a>
                  </p>
                )}
                <ul class="grid gap-4 sm:grid-cols-3" data-service-work>
                  {projects.map((p) => <MoreWorkCard key={p.slug} project={p} />)}
                </ul>
                {review && (
                  <div class="mt-4 max-w-2xl" data-service-excerpt>
                    <TestimonialCard t={cardTestimonial(review)} />
                  </div>
                )}
              </section>
            )}

            {next && (
              <p data-service-next>
                <a
                  href={catalogPath(next.slug)}
                  {...eventAttrs("cta", { place: "body", target: catalogPath(next.slug) })}
                  class={`inline-flex min-h-11 items-center ${TEXT_LINK}`}
                >
                  Next step: {next.shortTitle} · {priceLabel(next).charAt(0).toLowerCase()}
                  {priceLabel(next).slice(1)}
                  {ARROW}
                </a>
              </p>
            )}

            {questions.length > 0 && (
              <section aria-labelledby="service-faq" data-faq-section>
                <h2 id="service-faq" class={H2}>{SAAS_MVP_QUESTIONS_HEADING}</h2>
                <FaqList
                  items={questions.map((faq) => ({
                    question: faq.question,
                    answer: (
                      <div id={`faq-${faq.id}`} class="faq-anchor">
                        <p class="leading-relaxed">{faq.answer}</p>
                      </div>
                    ),
                  }))}
                />
              </section>
            )}
          </div>
        </div>
      </Band>

      <ClosingBand
        scheduleUrl={state.scheduleUrl}
        item={item.slug}
        promiseIds={promiseIds.slice(0, 2)}
        links={[
          {
            href: briefPath(item.slug),
            label: BRIEF_LABEL,
            attrs: eventAttrs("brief", { place: "band", item: item.slug }),
          },
          { href: HOW_I_WORK_PATH, label: "How I work" },
        ]}
      />
    </SiteFrame>
  )
}
