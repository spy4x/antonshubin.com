import { page } from "fresh"
import { define } from "../../lib/utils.ts"
import { Layout } from "../../components/Layout.tsx"
import { NotFound } from "../../components/NotFound.tsx"
import { BASE_URL } from "../../lib/config.ts"
import {
  briefPath,
  callVersusSession,
  type CatalogItem,
  catalogItem,
  catalogItems,
  catalogOffers,
  catalogPromises,
  catalogRedirects,
  priceLabel,
  startSteps,
} from "../../lib/catalog.ts"
import { projectsForCatalog } from "../../lib/work.ts"
import {
  projectTestimonials,
  testimonialProject,
} from "../../lib/testimonials.ts"
import { metaDescription } from "../../lib/llms.ts"
import { getBreadcrumb, head } from "../../lib/head.ts"
import { SEOHead } from "../../components/SEOHead.tsx"
import { Breadcrumb } from "../../components/Breadcrumb.tsx"
import { faqPageNode, toJsonLd } from "../../lib/json-ld.ts"
import { ClosingBand } from "../../components/ClosingBand.tsx"
import { FACT_LINK } from "../../components/FactCard.tsx"
import { MoreWorkCard } from "../../components/MoreWorkCard.tsx"
import { ServicePriceCard } from "../../components/ServicePriceCard.tsx"
import { BOOK_LABEL, BRIEF_LABEL } from "../../lib/nav.ts"
import { TestimonialCard } from "../../components/TestimonialCard.tsx"
import {
  IconArrowRight as ArrowRightIcon,
  IconCheck as CheckIcon,
} from "@spy4x/preact-icons"
import { CatalogIcon } from "../../components/Icons.tsx"
import { eventAttrs, linkEvent } from "../../lib/analytics.ts"
import { tools } from "../../lib/tools.ts"
import { blogArticles } from "../../lib/data.ts"
import {
  WHY_NOT_JUST_AI_LINK_LABEL,
  WHY_NOT_JUST_AI_PATH,
  WHY_NOT_JUST_AI_PROMPT,
  WHY_NOT_JUST_AI_SERVICES,
} from "../../lib/why-not-just-ai.ts"
import {
  SAAS_MVP_EYEBROW,
  SAAS_MVP_QUESTIONS_HEADING,
  SAAS_MVP_SLUG,
  saasMvpAnswer,
  saasMvpFaqs,
  saasMvpLead,
  WHY_IT_COSTS_LESS,
  WHY_IT_COSTS_LESS_HEADING,
} from "../../lib/saas-mvp.ts"
import { Questions } from "../../components/Questions.tsx"
import { PromiseTimeline } from "../../components/PromiseTimeline.tsx"
import { promise } from "../../lib/promises.ts"

function getItemBySlug(slug: string): CatalogItem | undefined {
  return catalogItems.find((i) => i.slug === slug)
}

// Retired slugs answer 301 to the item that absorbed them (lib/catalog.ts).
// Unknown slugs show the shared not-found page (components/NotFound.tsx), but must answer with
// a real 404 so search engines drop removed catalog items instead of indexing
// an empty 200.
export const handler = define.handlers({
  GET(ctx) {
    const movedTo = catalogRedirects[ctx.params.slug]
    if (movedTo) {
      // Keep the query string, so a tagged link (?utm_…) survives the move.
      const [path, hash] = movedTo.split("#")
      const location = path + ctx.url.search + (hash ? `#${hash}` : "")
      return new Response(null, {
        status: 301,
        headers: { Location: location },
      })
    }
    return getItemBySlug(ctx.params.slug) ? page() : page(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    })
  },
})

export default define.page(function CatalogDetail(ctx) {
  const slug = ctx.params.slug
  const item = getItemBySlug(slug)

  if (!item) {
    return <NotFound pathname={ctx.url.pathname} />
  }

  const canonical = `https://antonshubin.com/catalog/${item.slug}`
  // The SaaS MVP page is the one hire page (#484): it ends with questions,
  // and its meta description is a quotable answer with the price and time,
  // which the visible lead leaves to the price card (#501).
  const isMvp = item.slug === SAAS_MVP_SLUG
  const answer = isMvp ? saasMvpAnswer() : undefined
  const questions = isMvp ? saasMvpFaqs() : []
  head.value = {
    ...head.value,
    title: `${item.seoTitle} — Anton Shubin`,
    // The breadcrumb's last item ("Home / Services / <short title>").
    pageName: item.shortTitle,
    description: metaDescription(
      answer ??
        `${item.summary} ${priceLabel(item)}, ${item.delivery.toLowerCase()}.`,
    ),
    canonical,
    ogType: "website",
  }

  const steps = startSteps(item.slug)
  const projects = projectsForCatalog(item.slug)
  // The first review of the first project that has one.
  const excerpted = projects
    .map((p) => ({ p, t: projectTestimonials(p.slug ?? "")[0] }))
    .find((x) => x.t)
  const next = item.next ? catalogItem(item.next) : undefined
  const isStrategy = item.slug === "strategy-call"
  const versus = callVersusSession()
  const promiseIds = catalogPromises(item.slug)
  const bandPromises = promiseIds.slice(0, 2)
  // SaaS MVP and Fractional CTO carry several promises, so their main column opens with
  // them, before any feature (#541); a one-promise page keeps its order.
  const promisesFirst = promiseIds.length >= 2

  const descBlock = (
    <div class="space-y-3">
      <p class="max-w-2xl text-lg text-graphite leading-relaxed">
        {item.desc}
      </p>
      {/* The SaaS starter this service builds on (#448). */}
      {tools
        .filter((t) => t.kind === "starter" && t.catalogSlug === item.slug)
        .map((t) => (
          <p key={t.slug} data-built-on class="text-graphite">
            Built on{" "}
            <a
              href={`/tools/${t.slug}`}
              {...eventAttrs("cta", {
                place: "body",
                target: `/tools/${t.slug}`,
              })}
              class={FACT_LINK}
            >
              {t.name}
            </a>, my {t.job}.
          </p>
        ))}
    </div>
  )

  const stepsSection = steps && (
    <section aria-labelledby="how-it-starts">
      <h2 id="how-it-starts" class="text-2xl text-parchment mb-4">
        How it starts
      </h2>
      <ol class="space-y-4 max-w-2xl" data-service-steps>
        {steps.map((step, i) => (
          <li key={step.title} class="grid grid-cols-[2rem_minmax(0,1fr)]">
            <span class="text-lg text-graphite price">{i + 1}</span>
            <div>
              <h3 class="text-lg text-parchment">{step.title}</h3>
              <p class="mt-1 text-graphite">{step.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )

  return (
    <Layout currentPath={ctx.url.pathname}>
      <SEOHead />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toJsonLd({
            "@context": "https://schema.org",
            "@type": "Service",
            "@id": `${canonical}#service`,
            "url": canonical,
            "name": item.title,
            "description": item.desc,
            "serviceType": item.category,
            // Anton does the work; NeatSoft contracts and invoices it.
            "provider": [
              { "@id": "https://antonshubin.com/#person" },
              { "@id": "https://neatsoft.dev/#org" },
            ],
            "areaServed": "Worldwide",
            // No aggregateRating or Review: Google treats a person's reviews of
            // their own work as self-serving (#193, #271). One Offer per price,
            // built from the same lib/catalog.ts entry as the visible price.
            "offers": catalogOffers(item, BASE_URL),
          }),
        }}
      />
      {questions.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: toJsonLd({
              "@context": "https://schema.org",
              ...faqPageNode(`${canonical}#faq`, questions),
            }),
          }}
        />
      )}
      <div class="max-w-6xl mx-auto">
        <Breadcrumb items={getBreadcrumb(canonical, item.shortTitle)} />

        <header class="mb-8 max-md:mb-4">
          {isMvp && (
            <p
              data-service-eyebrow
              class="mb-3 text-sm font-semibold text-graphite"
            >
              {SAAS_MVP_EYEBROW}
            </p>
          )}
          <div class="flex items-center gap-4">
            <CatalogIcon
              name={item.icon}
              class="w-8 h-8 text-graphite shrink-0"
            />
            <h1 class="text-3xl sm:text-4xl text-parchment text-balance">
              {item.title}
            </h1>
          </div>
          <p
            data-service-lead
            class="mt-4 max-md:mt-2 max-w-2xl text-xl text-parchment leading-snug text-balance"
          >
            {isMvp ? saasMvpLead() : item.outcome}
          </p>
        </header>

        <div class="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          {/* The price card: first at 390px, the right column from 1024px */}
          <div class="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-8">
            <ServicePriceCard item={item} promisesInBody={promisesFirst} />
          </div>

          <div class="lg:col-start-1 lg:row-start-1 min-w-0 space-y-12">
            {promisesFirst && (
              <section aria-labelledby="service-promises">
                <h2 id="service-promises" class="text-2xl text-parchment mb-6">
                  What you can count on
                </h2>
                <div class="max-w-2xl" data-service-promises-body>
                  <PromiseTimeline
                    variant="compact"
                    layout="stack"
                    headingLevel={3}
                    items={promiseIds.map(promise)}
                  />
                </div>
              </section>
            )}
            {promisesFirst ? stepsSection : descBlock}

            {isMvp && (
              <section aria-labelledby="service-why">
                <h2 id="service-why" class="text-2xl text-parchment mb-4">
                  {WHY_IT_COSTS_LESS_HEADING}
                </h2>
                <p class="max-w-2xl text-graphite leading-relaxed">
                  {WHY_IT_COSTS_LESS}
                </p>
              </section>
            )}

            {isStrategy && (
              <section aria-labelledby="service-versus">
                <h2 id="service-versus" class="text-2xl text-parchment mb-4">
                  The free call and the paid session
                </h2>
                <div class="grid gap-4 sm:grid-cols-2" data-service-versus>
                  {[versus.free, versus.paid].map((v) => (
                    <div
                      key={v.title}
                      class="bg-paper border border-rule rounded-xl p-5"
                    >
                      <h3 class="text-lg text-parchment">{v.title}</h3>
                      <p class="mt-2 text-graphite">{v.desc}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* What's included and what is not, side by side at the same size */}
            <section aria-labelledby="service-scope">
              <h2 id="service-scope" class="text-2xl text-parchment mb-4">
                What's included
              </h2>
              {promisesFirst && <div class="mb-6">{descBlock}</div>}
              <div
                data-service-scope
                class={item.exclusions?.length
                  ? "grid gap-4 md:grid-cols-2"
                  : ""}
              >
                <div class="bg-paper border border-rule rounded-xl p-5">
                  <h3 class="text-lg text-parchment mb-3">Included</h3>
                  <ul class="space-y-2">
                    {item.includes.map((inc) => (
                      <li
                        key={inc}
                        class="flex items-start gap-2 text-graphite"
                      >
                        <CheckIcon class="w-4 h-4 text-graphite shrink-0 mt-1" />
                        {inc}
                      </li>
                    ))}
                  </ul>
                </div>
                {item.exclusions && item.exclusions.length > 0 && (
                  <div class="bg-paper border border-rule rounded-xl p-5">
                    <h3 class="text-lg text-parchment mb-3">Not included</h3>
                    <ul class="space-y-2">
                      {item.exclusions.map((exc) => (
                        <li
                          key={exc}
                          class="flex items-start gap-2 text-graphite"
                        >
                          <span aria-hidden="true" class="shrink-0">×</span>
                          {exc}
                        </li>
                      ))}
                    </ul>
                    <p class="mt-4 text-sm text-graphite">
                      Need something not listed? Most of it can be added — tell
                      me what you need and I will quote it before I start.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {!promisesFirst && stepsSection}

            {item.alsoCovers && item.alsoCovers.length > 0 && (
              <section aria-labelledby="service-also">
                <h2 id="service-also" class="text-2xl text-parchment mb-4">
                  Also part of this service
                </h2>
                <div class="space-y-5 max-w-2xl">
                  {item.alsoCovers.map((c) => (
                    <div key={c.id}>
                      <h3 id={c.id} class="text-lg text-parchment">
                        {c.title}
                      </h3>
                      <p class="mt-1 text-graphite leading-relaxed">{c.desc}</p>
                      {c.post && (
                        <p class="mt-2">
                          <a
                            href={`/blog/${c.post}`}
                            {...eventAttrs("cta", {
                              place: "body",
                              target: `/blog/${c.post}`,
                            })}
                            class={FACT_LINK}
                          >
                            {blogArticles.find((a) => a.slug === c.post)?.title}
                          </a>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="service-audience">
              <h2 id="service-audience" class="text-2xl text-parchment mb-4">
                Who this is for
              </h2>
              <p class="max-w-2xl text-graphite leading-relaxed">
                {item.audience}
              </p>
              {WHY_NOT_JUST_AI_SERVICES.includes(item.slug) && (
                <p
                  class="mt-3 max-w-2xl text-graphite"
                  data-why-not-just-ai-link
                >
                  {WHY_NOT_JUST_AI_PROMPT}{" "}
                  <a
                    href={WHY_NOT_JUST_AI_PATH}
                    {...eventAttrs("cta", {
                      place: "body",
                      target: WHY_NOT_JUST_AI_PATH,
                    })}
                    class={FACT_LINK}
                  >
                    {WHY_NOT_JUST_AI_LINK_LABEL}
                  </a>
                </p>
              )}
            </section>

            {item.examples.length > 0 && (
              <section aria-labelledby="service-fits">
                <h2 id="service-fits" class="text-2xl text-parchment mb-4">
                  Projects this fits
                </h2>
                <ul class="space-y-2 max-w-2xl">
                  {item.examples.map((ex) => (
                    <li key={ex} class="flex items-start gap-2 text-graphite">
                      <ArrowRightIcon class="w-4 h-4 text-graphite shrink-0 mt-1" />
                      {ex}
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
                      class={FACT_LINK}
                    >
                      See how I audited my scheduler and ranked the fixes
                    </a>
                  </p>
                )}
              </section>
            )}

            {projects.length > 0 && (
              <section aria-labelledby="service-work">
                <h2 id="service-work" class="text-2xl text-parchment mb-4">
                  Work under this service
                </h2>
                {isMvp && (
                  <p class="mb-4 max-w-2xl">
                    I built{" "}
                    <a
                      href="/tools/pursekin"
                      {...linkEvent("/tools/pursekin")}
                      class={FACT_LINK}
                    >
                      Pursekin
                    </a>, my family finance app, on the same starter I use for
                    clients. It offers{" "}
                    <a
                      href="https://pursekin.com/pricing"
                      {...eventAttrs("outbound", {
                        to: "pursekin",
                        item: item.slug,
                      })}
                      class={FACT_LINK}
                    >
                      paid cloud plans
                    </a>{" "}
                    through Stripe.{" "}
                    <a
                      href="/blog/saas-boilerplate-for-your-mvp"
                      {...linkEvent("/blog/saas-boilerplate-for-your-mvp")}
                      class={FACT_LINK}
                    >
                      When does a SaaS starter make sense?
                    </a>
                  </p>
                )}
                <ul class="grid gap-4 sm:grid-cols-3" data-service-work>
                  {projects.map((p) => (
                    <MoreWorkCard key={p.slug} project={p} />
                  ))}
                </ul>
                {excerpted && (
                  <div class="mt-4 max-w-2xl" data-service-excerpt>
                    <TestimonialCard
                      t={excerpted.t}
                      project={testimonialProject(excerpted.t)}
                    />
                  </div>
                )}
              </section>
            )}

            {next && (
              <p data-service-next>
                <a
                  href={`/catalog/${next.slug}`}
                  {...eventAttrs("cta", {
                    place: "body",
                    target: `/catalog/${next.slug}`,
                  })}
                  class={`inline-flex items-center gap-1 ${FACT_LINK}`}
                >
                  Next step: {next.shortTitle} ·{" "}
                  <span class="price">
                    {priceLabel(next).charAt(0).toLowerCase()}
                    {priceLabel(next).slice(1)}
                  </span>
                  <ArrowRightIcon class="w-3.5 h-3.5" />
                </a>
              </p>
            )}

            {questions.length > 0 && (
              <section aria-labelledby="service-faq" data-faq-section>
                <h2 id="service-faq" class="text-2xl text-parchment mb-6">
                  {SAAS_MVP_QUESTIONS_HEADING}
                </h2>
                <Questions faqs={questions} />
              </section>
            )}
          </div>
        </div>

        <ClosingBand
          bookItem={item.slug}
          bookLabel={BOOK_LABEL}
          promiseIds={bandPromises}
          catalogLink={
            <a
              href={briefPath(item.slug)}
              {...eventAttrs("brief", { place: "band", item: item.slug })}
              class={`text-sm ${FACT_LINK}`}
            >
              {BRIEF_LABEL}
            </a>
          }
          links={[{
            href: "/how-i-work",
            label: "How I work",
          }]}
        />
      </div>
    </Layout>
  )
})
