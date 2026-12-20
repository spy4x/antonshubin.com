// deno-lint-ignore-file ui-text/no-literal
// The author's own write-up, English at every language's address (`oneLanguage`), so it is not translated.
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { Button } from "@spy4x/preact-ui/button"
import { Band } from "../../components/band.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { Fact, FactCard } from "../../components/fact-card.tsx"
import { ARROW, TAP_AREA, TEXT_LINK } from "../../components/home-section.tsx"
import { InfraMap } from "../../components/infra-map.tsx"
import { NewTabHint } from "../../components/new-tab-hint.tsx"
import { WithNote } from "../../components/with-note.tsx"
import { eventAttrs } from "../../content/analytics.ts"
import { BOOK_HREF, BOOK_LABEL, BRIEF_HREF, BRIEF_LABEL, requireOffer } from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import {
  COLOPHON,
  COST_POST,
  INFRA_LAYERS,
  INFRASTRUCTURE_DESCRIPTION,
  INFRASTRUCTURE_H1,
  INFRASTRUCTURE_LEAD,
  INFRASTRUCTURE_NAME,
  INFRASTRUCTURE_PATH,
  INFRASTRUCTURE_TITLE,
  type LayerCheck,
  LIVE_LINE,
  LIVE_LINKS,
  LIVE_NOTE,
  MAP_CAPTION,
  mentionedToolIds,
  SOURCE_URL,
  WORKLOAD,
} from "../../content/infrastructure.ts"
import { projectLead, workHref } from "../../content/work.ts"
import { requireProject } from "../../content/projects.ts"
import { AUTHOR_URL, siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The page's title and description: the old website's, shortened and in English only. */
export const INFRASTRUCTURE_HEAD = {
  title: INFRASTRUCTURE_TITLE,
  description: INFRASTRUCTURE_DESCRIPTION,
}

/** The day the page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const INFRASTRUCTURE_UPDATED = `2026-12-20`

const CANONICAL = `${AUTHOR_URL}${INFRASTRUCTURE_PATH}`

/**
 * The page's structured data: the site's graph, the page as a `TechArticle` that mentions each tool
 * page's node, and its breadcrumb. No review or rating of Anton's own work: a search engine treats
 * that as self-serving.
 */
function infrastructureJsonLd(origin: string): readonly unknown[] {
  return [
    ...SITE_JSON_LD,
    {
      "@type": `TechArticle`,
      "@id": `${CANONICAL}#article`,
      headline: INFRASTRUCTURE_H1,
      description: INFRASTRUCTURE_DESCRIPTION,
      url: CANONICAL,
      image: `${AUTHOR_URL}/og/infrastructure.png`,
      author: { "@id": `${AUTHOR_URL}/#person` },
      mainEntityOfPage: { "@type": `WebPage`, "@id": CANONICAL },
      mentions: mentionedToolIds().map((id) => ({ "@id": id })),
    },
    siteBreadcrumbsJsonLd(origin, INFRASTRUCTURE_PATH, INFRASTRUCTURE_NAME),
  ]
}

/** The style of a text link that stands on its own line: underlined, with a 44 px tap area. */
const LINK = `${TAP_AREA} ${TEXT_LINK}`

/** One "where to check" entry: a link, or the sentence saying why there is none. */
function Check({ check }: { check: LayerCheck }) {
  if (typeof check === `string`) return <>{check}</>
  return (
    <a
      href={check.href}
      {...(check.external ? { target: `_blank`, rel: `noopener noreferrer` } : {})}
      class={TEXT_LINK}
    >
      {check.label}
      {check.external && <NewTabHint />}
    </a>
  )
}

/**
 * The Infrastructure page: the one line a founder asks, the three services a visitor can open and
 * the card of this site, then the map of how the pieces connect, the cloud rows, the four layers of
 * risk control and the closing band with two services. Its words are in
 * `content/infrastructure.ts`; it needs no JavaScript.
 */
export default define.page(function Infrastructure({ state }) {
  const head = {
    ...INFRASTRUCTURE_HEAD,
    og: `infrastructure` as const,
    ogType: `article` as const,
    oneLanguage: true,
    jsonLd: infrastructureJsonLd(state.webAppOrigin),
  }
  const smartlite = requireProject(`smartlite`)
  return (
    <SiteFrame state={state} path={INFRASTRUCTURE_PATH} head={head}>
      <Band labelledBy="infra-title">
        <div class="grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <div class="flex min-w-0 flex-col gap-8 lg:col-start-1 lg:row-start-1">
            <header class="flex flex-col gap-4">
              <h1
                id="infra-title"
                class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
              >
                {INFRASTRUCTURE_H1}
              </h1>
              <p class="max-w-2xl text-lg text-pretty">{INFRASTRUCTURE_LEAD}</p>
            </header>

            <section aria-labelledby="infra-live" data-infra-live>
              <h2 id="infra-live" class="text-lg font-semibold">See it running</h2>
              <WithNote id="infra-live-checked" note={LIVE_NOTE}>
                <ul class="mt-3 flex flex-col gap-4">
                  {LIVE_LINKS.map((link) => (
                    <li key={link.id}>
                      <Button
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="outline"
                        class="w-full justify-between gap-3 break-all sm:w-auto"
                        data-live-link={link.id}
                        {...eventAttrs(`outbound`, { to: link.id })}
                      >
                        <span>{link.label}</span>
                        {ARROW}
                        <NewTabHint />
                      </Button>
                      <span class="mt-1 block text-xs text-muted">
                        <StatusMark status="live" /> {link.shows}
                      </span>
                    </li>
                  ))}
                </ul>
              </WithNote>
              <p class="mt-4 text-sm text-muted">{LIVE_LINE}</p>
            </section>
          </div>

          {/* "This site": after the live links at 390 px, the right column from 1024 px. */}
          <div class="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-24">
            <FactCard label="This site">
              <h2 class="mb-3 text-lg font-semibold">This site</h2>
              <dl data-infra-colophon class="flex flex-col gap-2 text-sm">
                {COLOPHON.map(({ term, text }) => <Fact key={term} term={term}>{text}</Fact>)}
                <Fact term="Source">
                  <a
                    href={SOURCE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    class={TEXT_LINK}
                  >
                    spy4x/antonshubin.com
                    <NewTabHint />
                  </a>
                </Fact>
              </dl>
              <div class="mt-6 flex flex-col gap-3">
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
            </FactCard>
          </div>
        </div>

        <section aria-labelledby="infra-map" data-infra-map class="mt-12">
          <h2 id="infra-map" class="text-2xl font-semibold tracking-tight">
            How the pieces connect
          </h2>
          <p class="mt-2 max-w-2xl text-muted">
            {MAP_CAPTION} Every box is a link, and every arrow is a fact I can point to.
          </p>
          <div class="mt-6">
            <InfraMap />
          </div>
        </section>

        <section aria-labelledby="infra-cloud" data-infra-workload class="mt-12">
          <h2 id="infra-cloud" class="text-2xl font-semibold tracking-tight">
            Your cloud is fine too
          </h2>
          <p class="mt-2 max-w-2xl text-muted">
            There is no universal template. The recommendation follows the workload, the team,
            compliance, recovery and budget.
          </p>
          <ul class="mt-6 grid gap-4 lg:grid-cols-3">
            {WORKLOAD.map((row) => (
              <li key={row.title} class="rounded-xl border border-subtle bg-surface p-6">
                <h3 class="mb-2 text-lg font-semibold">{row.title}</h3>
                <p class="text-sm leading-relaxed text-muted">{row.text}</p>
                {row.example && (
                  <div data-infra-client class="mt-3 border-t border-subtle pt-3">
                    <h4 class="text-sm font-semibold">For a client: {smartlite.title}</h4>
                    <p class="mt-1 text-sm leading-relaxed text-muted">
                      {projectLead(smartlite)} It runs on AWS.{" "}
                      <a
                        href={workHref(smartlite.slug)}
                        {...eventAttrs(`cta`, { place: `body`, target: workHref(smartlite.slug) })}
                        class={TEXT_LINK}
                      >
                        Read the case study
                      </a>
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p class="mt-4">
            <a
              href={COST_POST.href}
              {...eventAttrs(`cta`, { place: `body`, target: COST_POST.href })}
              class={LINK}
            >
              {COST_POST.label}
            </a>
          </p>
        </section>

        <section aria-labelledby="infra-risk" data-infra-layers class="mt-12">
          <h2 id="infra-risk" class="text-2xl font-semibold tracking-tight">
            How risk is controlled
          </h2>
          <div class="mt-6 grid gap-4 lg:grid-cols-2">
            {INFRA_LAYERS.map((layer) => (
              <section
                key={layer.id}
                aria-labelledby={`infra-layer-${layer.id}`}
                data-infra-layer={layer.id}
                class="rounded-xl border border-subtle bg-surface p-6"
              >
                <h3 id={`infra-layer-${layer.id}`} class="text-lg font-semibold">{layer.title}</h3>
                <p class="mt-1 text-xs text-muted">{layer.tools}</p>
                <p class="mt-3 text-sm leading-relaxed text-muted">{layer.text}</p>
                <p class="mt-3 text-sm text-muted">
                  <span class="font-semibold text-foreground">Where to check:</span>{" "}
                  {layer.checks.map((check, i) => (
                    <span key={i}>
                      {i > 0 && ` · `}
                      <Check check={check} />
                    </span>
                  ))}
                </p>
                {layer.post && (
                  <p class="mt-2 text-sm">
                    <a
                      href={layer.post.href}
                      {...eventAttrs(`cta`, { place: `body`, target: layer.post.href })}
                      class={LINK}
                    >
                      {layer.post.label}
                    </a>
                  </p>
                )}
              </section>
            ))}
          </div>
        </section>
      </Band>

      <ClosingBand
        scheduleUrl={state.scheduleUrl}
        promiseIds={[`ownership`, `first-milestone`]}
        links={[{ href: `/how-i-work`, label: `How I work` }]}
        brief
      >
        <h2 class="text-lg font-semibold">If you want this for your product</h2>
        <ul data-infra-services class="grid gap-4 sm:grid-cols-2">
          {[`zero-to-production-saas-mvp`, `cto-advisory-retainer`].map(requireOffer).map((
            offer,
          ) => (
            <li key={offer.slug} class="rounded-xl border border-subtle bg-surface p-6">
              <h3 class="text-lg font-semibold">{offer.shortTitle}</h3>
              <p class="mt-1 font-semibold">{offer.price}</p>
              <p class="mt-2 text-sm text-muted">{offer.delivery}</p>
              <a
                href={`/catalog/${offer.slug}`}
                {...eventAttrs(`cta`, { place: `card`, target: `/catalog/${offer.slug}` })}
                class={`mt-3 inline-flex min-h-11 items-center text-sm ${TEXT_LINK}`}
              >
                See what is included
                {ARROW}
              </a>
            </li>
          ))}
        </ul>
      </ClosingBand>
    </SiteFrame>
  )
})
