// deno-lint-ignore-file ui-text/no-literal
// The author's own services, English only (`oneLanguage`), so they are not translated.
import { IconCheck } from "@spy4x/preact-icons"
import { breadcrumbListJsonLd } from "@spy4x/platform/universal/seo"
import { Band } from "../../components/band.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { ARROW, TEXT_LINK } from "../../components/home-section.tsx"
import { ServiceIcon } from "../../components/service-icon.tsx"
import { eventAttrs } from "../../content/analytics.ts"
import { SITE_NAME } from "../../brand.ts"
import {
  catalogItems,
  catalogPath,
  catalogPromises,
  INTRO_CALL,
  priceLabel,
} from "../../content/catalog.ts"
import { CATALOG_HEAD, CATALOG_PATH } from "../../content/catalog-page.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { BRIEF_HREF, BRIEF_LABEL, promise } from "../../content/home.ts"
import {
  HOW_I_WORK_PATH,
  WHY_NOT_JUST_AI_LINK_LABEL,
  WHY_NOT_JUST_AI_PATH,
  WHY_NOT_JUST_AI_PROMPT,
} from "../../content/how-i-work.ts"
import { formatPeriod, projectsForCatalog } from "../../content/projects.ts"
import { workHref } from "../../content/work.ts"
import { AUTHOR_URL, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

const LINK = `inline-flex min-h-11 items-center ${TEXT_LINK}`

const CANONICAL = `${AUTHOR_URL}${CATALOG_PATH}`

/** The four services, each with its price, and the way to each one's page. */
export default define.page(({ state }) => (
  <SiteFrame
    state={state}
    path={CATALOG_PATH}
    head={{
      ...CATALOG_HEAD,
      fullTitle: true,
      oneLanguage: true,
      jsonLd: [
        ...SITE_JSON_LD,
        {
          "@type": "OfferCatalog",
          "@id": `${CANONICAL}#offers`,
          url: CANONICAL,
          name: "Services",
          provider: { "@id": `${AUTHOR_URL}/#person` },
          itemListElement: catalogItems.map((item) => ({
            "@id": `${CANONICAL}/${item.slug}#service`,
          })),
        },
        breadcrumbListJsonLd(CANONICAL, [
          { name: SITE_NAME, href: `${state.webAppOrigin}/` },
          { name: "Services", href: CANONICAL },
        ]),
      ],
    }}
  >
    <Band labelledBy="services">
      <h1 id="services" class="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        Services
      </h1>
      <p class="mt-4 max-w-2xl text-lg text-muted">
        Four ways to work with me, each with its price. Where a price says "from", you get a quote
        for your scope before any work starts. Not sure which fits? Start with the{" "}
        {INTRO_CALL}. Every service comes with a {promise("refund").title.toLowerCase()}.
      </p>
      <ul class="mt-8 grid gap-6 lg:grid-cols-2">
        {catalogItems.map((item) => {
          const project = projectsForCatalog(item.slug, 1)[0]
          return (
            <li
              key={item.slug}
              data-catalog-item={item.slug}
              class="relative flex flex-col rounded-xl border border-subtle bg-surface p-6 transition-colors hover:border-strong focus-within:border-strong lg:row-span-7 lg:grid lg:grid-rows-subgrid lg:gap-y-0"
            >
              <div class="flex items-center gap-3">
                <ServiceIcon name={item.icon} class="size-6 shrink-0 text-muted" />
                <h2 class="text-2xl font-semibold">{item.shortTitle}</h2>
              </div>
              <p class="mt-2 text-sm text-muted">{item.audience}</p>
              <p class="mt-4 text-lg" data-catalog-outcome>{item.outcome}</p>
              <div class="mt-4">
                <p class="text-2xl font-semibold tabular-nums">{priceLabel(item)}</p>
                <p class="text-sm text-muted">{item.delivery}</p>
              </div>
              <p class="mt-3 text-sm text-muted" data-catalog-promises>
                {catalogPromises(item.slug).map((id) => promise(id).title).join(" · ")}
              </p>
              <ul class="mt-4 space-y-1 text-sm text-muted" data-catalog-points>
                {item.cardPoints.map((point) => (
                  <li key={point} class="flex items-start gap-2">
                    <IconCheck class="mt-1 size-4 shrink-0" />
                    {point}
                  </li>
                ))}
              </ul>
              <div class="mt-auto flex flex-col items-start gap-2 pt-4">
                {project && (
                  <p class="relative z-10 text-sm text-muted" data-catalog-work>
                    Client work:{" "}
                    <a href={workHref(project.slug)} class={TEXT_LINK}>
                      {project.title}
                    </a>
                    {project.period && ` (${formatPeriod(project.period)})`}
                  </p>
                )}
                <a
                  href={catalogPath(item.slug)}
                  {...eventAttrs("cta", { place: "card", target: catalogPath(item.slug) })}
                  class={`${LINK} after:absolute after:inset-0`}
                >
                  Scope, price and what's included
                  <span class="sr-only">: {item.shortTitle}</span>
                  {ARROW}
                </a>
              </div>
            </li>
          )
        })}
      </ul>
      <p class="mt-8 max-w-2xl text-muted" data-why-not-just-ai-link>
        {WHY_NOT_JUST_AI_PROMPT}{" "}
        <a
          href={WHY_NOT_JUST_AI_PATH}
          {...eventAttrs("cta", { place: "body", target: WHY_NOT_JUST_AI_PATH })}
          class={TEXT_LINK}
        >
          {WHY_NOT_JUST_AI_LINK_LABEL}
        </a>
      </p>
    </Band>

    <ClosingBand
      scheduleUrl={state.scheduleUrl}
      promiseIds={[]}
      links={[
        {
          href: BRIEF_HREF,
          label: BRIEF_LABEL,
          attrs: eventAttrs("brief", { place: "band" }),
        },
        { href: HOW_I_WORK_PATH, label: "How I work" },
      ]}
    />
  </SiteFrame>
))
