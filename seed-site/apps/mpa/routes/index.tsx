import type { JSX } from "preact"
import { IconCalendar } from "@spy4x/preact-icons"
import { Button } from "@spy4x/preact-ui/button"
import { Band } from "../components/band.tsx"
import { ClosingBand } from "../components/closing-band.tsx"
import { ARROW, HomeSection, TAP_AREA, TEXT_LINK } from "../components/home-section.tsx"
import { NewTabHint } from "../components/new-tab-hint.tsx"
import { PromiseTimeline } from "../components/promise-timeline.tsx"
import { TestimonialCard } from "../components/testimonial-card.tsx"
import { WithNote } from "../components/with-note.tsx"
import { eventAttrs } from "../content/analytics.ts"
import {
  ALSO_WORK,
  BOOK_HREF,
  BOOK_LABEL,
  BRIEF_LABEL,
  CASE_STUDIES,
  HERO_PROMISES,
  HOME_AI_ANSWER,
  HOME_AI_HEADING,
  HOME_AI_LINK_LABEL,
  HOME_AI_PATH,
  HOME_DESCRIPTION,
  HOME_DIRECT,
  HOME_H1_CLAIM,
  HOME_H1_NAME,
  HOME_LEAD,
  HOME_TEAM_LINE,
  HOME_TEAM_LINK_LABEL,
  HOME_TITLE,
  HOME_VIDEO_CAPTION,
  HOME_VIDEO_ID,
  HOME_VIDEO_LABEL,
  HOME_VIDEO_LENGTH,
  homeProofLine,
  OFFERS,
  PRICING_RULE,
  PROOF_NOTE,
  TESTIMONIALS,
  UPWORK_URL,
  WORDS,
} from "../content/home.ts"
import { EMAIL, HOME_JSON_LD } from "../content/home-json-ld.ts"
import { HomeVideo } from "../islands/home-video.tsx"
import LeadForm from "../islands/lead-form.tsx"
import { SiteFrame } from "../site.tsx"
import { define } from "../utils.ts"

/** The home page's title and description: the old website's, in English only. */
export function homeHead(): { title: string; description: string } {
  return { title: HOME_TITLE, description: HOME_DESCRIPTION }
}

/** The day the home page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const HOME_UPDATED = `2027-01-02`

/** The home page's head, for the page list and `llms.txt`. */
export const HOME_HEAD = homeHead()

/** The proof line with each figure on one line: a break may fall only between the figures. */
function ProofLine(): JSX.Element {
  const parts = homeProofLine().split(` · `)
  return (
    <p data-home-proof-line class="text-sm font-medium text-foreground">
      {parts.map((part, index) => (
        <>
          {index > 0 && ` · `}
          <span class="whitespace-nowrap">{part}</span>
        </>
      ))}
    </p>
  )
}

/** The work cards, then the line naming the other client work. */
function Work(): JSX.Element {
  return (
    <>
      <ul class="grid gap-6 md:grid-cols-3">
        {CASE_STUDIES.map((project) => (
          <li key={project.slug} data-home-work={project.slug} class="flex flex-col gap-3">
            <a
              href={`/work/${project.slug}`}
              class="block overflow-hidden rounded-xl border border-subtle bg-surface"
              tabindex={-1}
              aria-hidden="true"
            >
              <img
                src={`/img/projects/${project.slug}/card.webp`}
                width={project.card.width}
                height={project.card.height}
                alt=""
                loading="lazy"
                decoding="async"
                class="mx-auto block h-auto max-h-64 w-auto max-w-full"
              />
            </a>
            <h3 class="text-lg font-semibold">
              <a
                href={`/work/${project.slug}`}
                data-e2e={`home-view-${project.slug}`}
                {...eventAttrs(`cta`, { place: `body`, target: `/work/${project.slug}` })}
                class={`${TAP_AREA} ${TEXT_LINK}`}
              >
                {project.outcome}
              </a>
            </h3>
            <p class="text-sm text-muted">
              {project.title} · {project.role} · {project.period}
            </p>
          </li>
        ))}
      </ul>
      <p class="mt-6 text-sm text-muted">
        {WORDS.otherWork} {ALSO_WORK.map((work, index) => (
          <>
            {index > 0 && `, `}
            <a
              href={`/work/${work.slug}`}
              {...eventAttrs(`cta`, { place: `body`, target: `/work/${work.slug}` })}
              class={TEXT_LINK}
            >
              {work.label}
            </a>
          </>
        ))}
      </p>
    </>
  )
}

/** The four services with their prices, the pricing rule and the line about quotes. */
function Services(): JSX.Element {
  return (
    <>
      <ul data-home-offers class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {OFFERS.map((offer) => (
          <li
            key={offer.slug}
            data-home-offer={offer.slug}
            class="flex flex-col gap-1 rounded-xl border border-subtle bg-surface p-6"
          >
            <h3 class="text-lg font-semibold">
              <a
                href={`/catalog/${offer.slug}`}
                {...eventAttrs(`cta`, { place: `card`, target: `/catalog/${offer.slug}` })}
                class={`${TAP_AREA} ${TEXT_LINK}`}
              >
                {offer.shortTitle}
              </a>
            </h3>
            <p class="text-sm text-muted">{offer.delivery}</p>
            <p class="mt-auto pt-2 font-medium">{offer.price}</p>
          </li>
        ))}
      </ul>
      <p class="mt-6 text-sm text-muted">
        {PRICING_RULE} {WORDS.pricingFrom}
      </p>
    </>
  )
}

/**
 * The home page: who Anton is and what he offers, from the hero's claim to the Book and brief
 * buttons. Its text, links and numbers live in `content/home.ts`. The page needs no JavaScript;
 * the only island is the hero's video.
 */
export default define.page(function Home({ state }) {
  const head = { ...homeHead(), og: `home` as const, jsonLd: HOME_JSON_LD }
  return (
    <SiteFrame state={state} path="/" head={head}>
      <Band tone="glow" labelledBy="home-hero">
        <div
          data-home-section="hero"
          class="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-y-6"
        >
          <div class="flex min-w-0 flex-col gap-6">
            <h1
              id="home-hero"
              data-home-h1
              class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
            >
              <span
                data-home-h1-name
                class="block text-base font-medium tracking-normal text-muted sm:text-lg"
              >
                {HOME_H1_NAME}
              </span>
              <span data-home-h1-claim class="mt-2 block">{HOME_H1_CLAIM}</span>
            </h1>
            <p data-home-lead class="max-w-2xl text-lg text-pretty">{HOME_LEAD}</p>
            <div
              data-home-actions
              class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
            >
              {state.scheduleUrl && (
                <Button
                  href={BOOK_HREF}
                  size="lg"
                  data-e2e="hero-book-call"
                  {...eventAttrs(`book`, { place: `hero` })}
                >
                  <IconCalendar class="size-5" aria-hidden="true" />
                  {BOOK_LABEL}
                </Button>
              )}
              <Button
                href="#audit-form"
                variant="outline"
                size="lg"
                {...eventAttrs(`brief`, { place: `hero` })}
              >
                {BRIEF_LABEL}
              </Button>
            </div>
          </div>
          <div class="lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <HomeVideo
              videoId={HOME_VIDEO_ID}
              label={HOME_VIDEO_LABEL}
              caption={HOME_VIDEO_CAPTION}
              length={HOME_VIDEO_LENGTH}
            />
          </div>
          <div class="flex min-w-0 flex-col gap-6">
            <div data-home-proof>
              <WithNote id="upwork-profile" note={PROOF_NOTE}>
                <ProofLine />
              </WithNote>
            </div>
            <p data-home-direct class="text-sm text-muted">{HOME_DIRECT}</p>
            <p data-home-promises class="text-sm">
              {HERO_PROMISES.join(` · `)}.{" "}
              <a
                href="/how-i-work"
                {...eventAttrs(`cta`, { place: `hero`, target: `/how-i-work` })}
                class={`${TAP_AREA} ${TEXT_LINK}`}
              >
                {WORDS.howTheseWork}
                {ARROW}
              </a>
            </p>
            <p data-home-upwork class="mt-2 text-sm">
              {WORDS.foundOnUpwork}{" "}
              <a
                href={UPWORK_URL}
                target="_blank"
                rel="noopener noreferrer"
                {...eventAttrs(`outbound`, { to: `upwork`, place: `hero` })}
                class={`${TAP_AREA} ${TEXT_LINK}`}
              >
                {WORDS.hireOnUpwork}
                <NewTabHint />
              </a>
            </p>
          </div>
        </div>
      </Band>

      <HomeSection
        id="testimonials"
        heading="Client reviews"
        link={{
          href: UPWORK_URL,
          label: `All reviews on Upwork`,
          external: true,
          event: eventAttrs(`outbound`, { to: `upwork` }),
        }}
      >
        <ul class="grid gap-6 lg:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <li key={t.id} class="flex">
              <TestimonialCard t={t} />
            </li>
          ))}
        </ul>
      </HomeSection>

      <HomeSection
        id="why-ai"
        heading={HOME_AI_HEADING}
        link={{
          href: HOME_AI_PATH,
          label: HOME_AI_LINK_LABEL,
          event: eventAttrs(`cta`, { place: `body`, target: HOME_AI_PATH }),
        }}
      >
        <div class="flex max-w-3xl flex-col gap-4">
          <p data-home-ai class="text-lg text-pretty">{HOME_AI_ANSWER}</p>
          <p data-home-team class="text-pretty">
            {HOME_TEAM_LINE}{" "}
            <a
              href="#audit-form"
              {...eventAttrs(`brief`, { place: `body` })}
              class={`${TAP_AREA} ${TEXT_LINK}`}
            >
              {HOME_TEAM_LINK_LABEL}
              {ARROW}
            </a>
          </p>
        </div>
      </HomeSection>

      <HomeSection
        id="work"
        heading="Client work"
        link={{
          href: `/work`,
          label: `All client work`,
          event: eventAttrs(`cta`, { place: `body`, target: `/work` }),
        }}
      >
        <Work />
      </HomeSection>

      <HomeSection
        id="how-it-works"
        heading="How a project runs"
        link={{
          href: `/how-i-work`,
          label: `The five promises in full`,
          event: eventAttrs(`cta`, { place: `body`, target: `/how-i-work` }),
        }}
      >
        <PromiseTimeline />
      </HomeSection>

      <HomeSection
        id="services"
        heading="Services and prices"
        link={{
          href: `/catalog`,
          label: `All services and prices`,
          event: eventAttrs(`cta`, { place: `body`, target: `/catalog` }),
        }}
      >
        <Services />
      </HomeSection>

      <ClosingBand
        heading="Book a call or send a brief"
        scheduleUrl={state.scheduleUrl}
        brief={false}
      >
        <div id="audit-form" class="below-header">
          <LeadForm emailAddress={EMAIL} scheduleUrl={state.scheduleUrl} />
        </div>
      </ClosingBand>
    </SiteFrame>
  )
})
