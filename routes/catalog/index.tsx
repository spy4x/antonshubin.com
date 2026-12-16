import { define } from "../../lib/utils.ts"
import { getBreadcrumb, head } from "../../lib/head.ts"
import { SEOHead } from "../../components/SEOHead.tsx"
import { Breadcrumb } from "../../components/Breadcrumb.tsx"
import { Layout } from "../../components/Layout.tsx"
import {
  catalogItems,
  catalogPromises,
  INTRO_CALL,
  priceLabel,
} from "../../lib/catalog.ts"
import { promise } from "../../lib/promises.ts"
import { toJsonLd } from "../../lib/json-ld.ts"
import { formatPeriod } from "../../lib/data.ts"
import { projectsForCatalog, workHref } from "../../lib/work.ts"
import { ClosingBand } from "../../components/ClosingBand.tsx"
import { FACT_LINK } from "../../components/FactCard.tsx"
import { BOOK_LABEL, BRIEF_LABEL } from "../../lib/nav.ts"
import {
  IconArrowRight as ArrowRightIcon,
  IconCheck as CheckIcon,
} from "@spy4x/preact-icons"
import { CatalogIcon } from "../../components/Icons.tsx"
import { eventAttrs } from "../../lib/analytics.ts"
import {
  WHY_NOT_JUST_AI_LINK_LABEL,
  WHY_NOT_JUST_AI_PATH,
  WHY_NOT_JUST_AI_PROMPT,
} from "../../lib/why-not-just-ai.ts"

const CANONICAL = "https://antonshubin.com/catalog"

export default define.page(function Catalog() {
  head.value = {
    ...head.value,
    title:
      "Services and prices: SaaS MVP, code audit, fractional CTO — Anton Shubin",
    pageName: "Services",
    description: `Services and prices: ${
      catalogItems.map((i) => `${i.shortTitle} (${priceLabel(i)})`).join(", ")
    }.`,
    canonical: CANONICAL,
    ogType: "website",
  }

  return (
    <Layout currentPath="/catalog">
      <SEOHead />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toJsonLd({
            "@context": "https://schema.org",
            "@type": "OfferCatalog",
            "@id": `${CANONICAL}#offers`,
            "url": CANONICAL,
            "name": "Services",
            "provider": { "@id": "https://antonshubin.com/#person" },
            // The four services by @id: each item page defines its own
            // Service node, so nothing is described twice.
            "itemListElement": catalogItems.map((i) => ({
              "@id": `${CANONICAL}/${i.slug}#service`,
            })),
          }),
        }}
      />
      <div class="max-w-6xl mx-auto">
        <Breadcrumb items={getBreadcrumb(CANONICAL, "Services")} />

        <header class="mb-10 max-w-2xl">
          <h1 class="text-3xl sm:text-4xl text-parchment">Services</h1>
          <p class="mt-4 text-lg text-graphite">
            Four ways to work with me, each with its price. Where a price says
            "from", you get a quote for your scope before any work starts. Not
            sure which fits? Start with the{" "}
            {INTRO_CALL}. Every service comes with {promise("refund").phrase}.
          </p>
        </header>

        <ul class="grid gap-6 lg:grid-cols-2">
          {catalogItems.map((item) => {
            const work = projectsForCatalog(item.slug, 1)[0]
            // From 1024px each card spans the row's seven subgrid rows (header,
            // audience, outcome, price, promises, checklist, footer), so the
            // two cards of a row line up block by block; gap-y-0 keeps the
            // children's own mt-* spacing.
            return (
              <li
                key={item.slug}
                data-catalog-item={item.slug}
                class="relative bg-paper rounded-xl border border-rule p-5 sm:p-6 flex flex-col lg:grid lg:grid-rows-subgrid lg:row-span-7 lg:gap-y-0 transition-colors hover:border-rule-strong focus-within:border-rule-strong"
              >
                <div class="flex items-center gap-3">
                  <CatalogIcon
                    name={item.icon}
                    class="w-6 h-6 text-graphite shrink-0"
                  />
                  <h2 class="text-2xl text-parchment">{item.shortTitle}</h2>
                </div>
                <p class="mt-2 text-sm text-graphite">{item.audience}</p>
                <p class="mt-4 text-lg text-parchment" data-catalog-outcome>
                  {item.outcome}
                </p>
                <p class="mt-4">
                  <span class="price text-2xl font-semibold text-parchment">
                    {priceLabel(item)}
                  </span>
                  <span class="block text-sm text-graphite">
                    {item.delivery}
                  </span>
                </p>
                {/* This card's own promises, never a line for the whole page (#541) */}
                <p class="mt-3 text-sm text-graphite" data-catalog-promises>
                  {catalogPromises(item.slug).map((id) => promise(id).title)
                    .join(" · ")}
                </p>
                <ul class="mt-4 space-y-1.5" data-catalog-points>
                  {item.cardPoints.map((point) => (
                    <li
                      key={point}
                      class="flex items-start gap-2 text-sm text-graphite"
                    >
                      <CheckIcon class="w-4 h-4 text-graphite shrink-0 mt-0.5" />
                      {point}
                    </li>
                  ))}
                </ul>
                <div class="mt-auto pt-5">
                  {work && (
                    <p
                      class="relative z-10 mb-3 text-sm text-graphite"
                      data-catalog-work
                    >
                      Client work:{" "}
                      <a href={workHref(work.slug ?? "")} class={FACT_LINK}>
                        {work.title}
                      </a>
                      {work.period && ` (${formatPeriod(work.period)})`}
                    </p>
                  )}
                  <a
                    href={`/catalog/${item.slug}`}
                    {...eventAttrs("cta", {
                      place: "card",
                      target: `/catalog/${item.slug}`,
                    })}
                    class={`inline-flex items-center gap-1 ${FACT_LINK} after:absolute after:inset-0 after:rounded-xl`}
                  >
                    Scope, price and what's included
                    <span class="sr-only">: {item.shortTitle}</span>
                    <ArrowRightIcon class="w-3.5 h-3.5" />
                  </a>
                </div>
              </li>
            )
          })}
        </ul>

        <p class="mt-6 text-graphite" data-why-not-just-ai-link>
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

        <ClosingBand
          bookLabel={BOOK_LABEL}
          promiseIds={[]}
          catalogLink={
            <a
              href="/book#brief"
              {...eventAttrs("brief", { place: "band" })}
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
