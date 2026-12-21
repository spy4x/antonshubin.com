// deno-lint-ignore-file ui-text/no-literal
// The author's own story, English at every language's address (`oneLanguage`), so it is not translated.
import { Button } from "@spy4x/preact-ui/button"
import { Band } from "../../components/band.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { Fact, FactCard } from "../../components/fact-card.tsx"
import { ARROW, TAP_AREA, TEXT_LINK } from "../../components/home-section.tsx"
import { NewTabHint } from "../../components/new-tab-hint.tsx"
import { TestimonialCard } from "../../components/testimonial-card.tsx"
import { WithNote } from "../../components/with-note.tsx"
import {
  ABOUT_DESCRIPTION,
  ABOUT_HOBBIES,
  ABOUT_LEAD,
  ABOUT_NAME,
  ABOUT_PATH,
  ABOUT_STEPS,
  ABOUT_TITLE,
  ABOUT_TRAVEL,
  COMPANY,
  INVOICE_NOTE,
  LOCATION,
  PAYMENT_SENTENCE,
  PURSEKIN,
  STORY_POST,
  TIMEZONE_LABEL,
  VLOG_URL,
} from "../../content/about.ts"
import { eventAttrs } from "../../content/analytics.ts"
import {
  ABOUT_TESTIMONIALS,
  BOOK_HREF,
  BOOK_LABEL,
  PROOF,
  PROOF_NOTE,
  ROLE,
  UPWORK_URL,
} from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { AUTHOR_URL, PERSON_JSON_LD, siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The About page's title and description: the old website's, in English only. */
export const ABOUT_HEAD = { title: ABOUT_TITLE, description: ABOUT_DESCRIPTION }

/** The day the About page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const ABOUT_UPDATED = `2026-12-20`

/**
 * The page's structured data: the site's graph, then the one `ProfilePage` of the website, about
 * the person, and its breadcrumb. No review or rating of Anton's own work: a search engine treats
 * that as self-serving.
 */
function aboutJsonLd(origin: string): readonly unknown[] {
  const breadcrumb = siteBreadcrumbsJsonLd(origin, ABOUT_PATH, `About`)
  return [
    ...SITE_JSON_LD,
    {
      "@type": `ProfilePage`,
      "@id": `${AUTHOR_URL}${ABOUT_PATH}#profile`,
      url: `${AUTHOR_URL}${ABOUT_PATH}`,
      name: ABOUT_NAME,
      mainEntity: { "@id": PERSON_JSON_LD["@id"] },
      isPartOf: { "@id": `${AUTHOR_URL}/#website` },
      breadcrumb: { "@id": breadcrumb["@id"] },
    },
    breadcrumb,
  ]
}

/** The style of a text link that stands on its own line: underlined, with a 44 px tap area. */
const LINK = `${TAP_AREA} ${TEXT_LINK}`

/**
 * The About page: the name, the lead and the role, then the portrait and a sticky fact card with
 * Book in the right column (first at 390 px) beside the story in four dated steps, two client
 * reviews, what Anton runs himself, life outside work and how to pay. The closing band ends the
 * page. The portrait is the page's one eager, high-priority image. Its words are in
 * `content/about.ts`; it needs no JavaScript.
 */
export default define.page(function About({ state }) {
  const head = {
    ...ABOUT_HEAD,
    og: `about` as const,
    ogType: `profile` as const,
    oneLanguage: true,
    jsonLd: aboutJsonLd(state.webAppOrigin),
  }
  return (
    <SiteFrame state={state} path={ABOUT_PATH} head={head}>
      <Band labelledBy="about-title">
        <header class="mb-8 flex flex-col gap-4">
          <h1
            id="about-title"
            class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
          >
            {ABOUT_NAME}
          </h1>
          <p data-about-lead class="max-w-2xl text-lg text-pretty">{ABOUT_LEAD}</p>
          <p data-about-role class="text-sm text-muted">
            {ROLE} ·{" "}
            <a
              href="/catalog"
              {...eventAttrs(`cta`, { place: `top`, target: `/catalog` })}
              class={`${LINK} whitespace-nowrap`}
            >
              {/* Never wraps inside: moves whole to the next line. */}
              What it{" "}
              <span data-costs-arrow>
                costs
                {ARROW}
              </span>
            </a>
          </p>
        </header>

        <div class="grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          {/* Portrait and fact card: first at 390 px, the right column from 1024 px. */}
          <div class="flex flex-col gap-6 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-24">
            <img
              data-about-portrait
              src="/img/photo-mobile.webp"
              srcset="/img/photo-mobile.webp 640w, /img/photo-big.webp 1200w"
              sizes="(min-width: 1024px) 360px, calc(100vw - 32px)"
              alt="Anton Shubin"
              width="640"
              height="480"
              fetchpriority="high"
              loading="eager"
              decoding="async"
              class="aspect-[4/3] h-auto max-h-[300px] w-full rounded-xl object-cover object-[50%_30%] lg:max-h-none"
            />
            <FactCard label="About facts" data-about-facts>
              <dl class="flex flex-col gap-2 text-sm">
                <Fact term="Based in">{LOCATION} ({TIMEZONE_LABEL})</Fact>
                <Fact term="Software">since 2010</Fact>
                <Fact term="Freelance">since 2013</Fact>
                <Fact term="Company">
                  <a
                    href={COMPANY.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...eventAttrs(`outbound`, { to: `neatsoft` })}
                    class={TEXT_LINK}
                  >
                    {COMPANY.name}
                    <NewTabHint />
                  </a>, {COMPANY.country}
                </Fact>
                <Fact term="Upwork">
                  <WithNote id="upwork-profile" note={PROOF_NOTE}>
                    <a
                      href={UPWORK_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      {...eventAttrs(`outbound`, { to: `upwork` })}
                      class={TEXT_LINK}
                    >
                      {PROOF.expertVetted} · {PROOF.jobSuccess} Job Success · {PROOF.jobs} jobs
                      <NewTabHint />
                    </a>
                  </WithNote>
                </Fact>
              </dl>
              <div class="mt-6 flex flex-col items-start gap-3">
                {state.scheduleUrl && (
                  <Button
                    href={BOOK_HREF}
                    class="w-full"
                    data-about-book
                    {...eventAttrs(`book`, { place: `card` })}
                  >
                    {BOOK_LABEL}
                  </Button>
                )}
                <a
                  href="/how-i-work"
                  {...eventAttrs(`cta`, { place: `card`, target: `/how-i-work` })}
                  class={`${LINK} text-sm`}
                >
                  How I work
                  {ARROW}
                </a>
              </div>
            </FactCard>
          </div>

          <div class="flex min-w-0 flex-col gap-12 lg:col-start-1 lg:row-start-1">
            <section aria-labelledby="about-story">
              <h2 id="about-story" class="mb-4 text-2xl font-semibold tracking-tight">
                From office job to my own company
              </h2>
              <ol class="max-w-2xl border-b border-subtle">
                {ABOUT_STEPS.map((step) => (
                  <li
                    key={step.when}
                    data-about-step
                    class="grid gap-1 border-t border-subtle py-4 sm:grid-cols-[5rem_minmax(0,1fr)] sm:gap-4"
                  >
                    <span class="font-semibold">{step.when}</span>
                    <p class="leading-relaxed text-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
              <p class="mt-4 text-sm text-muted">
                The longer story, from 2022:{" "}
                <a
                  href={STORY_POST}
                  {...eventAttrs(`cta`, { place: `body`, target: STORY_POST })}
                  class={LINK}
                >
                  My journey from an office job to freelance to my startups
                </a>
              </p>
            </section>

            <section aria-labelledby="about-reviews">
              <h2 id="about-reviews" class="mb-4 text-2xl font-semibold tracking-tight">
                What working with me is like
              </h2>
              <ul class="grid gap-4 sm:grid-cols-2">
                {ABOUT_TESTIMONIALS.map((t) => (
                  <li key={t.id} class="flex">
                    <TestimonialCard t={t} />
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="about-run">
              <h2 id="about-run" class="mb-4 text-2xl font-semibold tracking-tight">
                What I run myself
              </h2>
              <p class="max-w-2xl leading-relaxed text-muted">
                I run my own production environment on Fedora and Hetzner: Traefik, Docker Compose,
                PostgreSQL, Restic backups and Authelia single sign-on.{" "}
                <a
                  href="/infrastructure"
                  {...eventAttrs(`cta`, { place: `body`, target: `/infrastructure` })}
                  class={LINK}
                >
                  How it's built and run
                </a>. I also build{" "}
                <a
                  href="/tools"
                  {...eventAttrs(`cta`, { place: `body`, target: `/tools` })}
                  class={LINK}
                >
                  open-source tools
                </a>, among them the finance tracker{" "}
                <a
                  href={`/tools/${PURSEKIN.slug}`}
                  {...eventAttrs(`cta`, { place: `body`, target: `/tools/${PURSEKIN.slug}` })}
                  class={LINK}
                >
                  {PURSEKIN.name}
                </a>.
              </p>
            </section>

            <section aria-labelledby="about-outside">
              <h2 id="about-outside" class="mb-4 text-2xl font-semibold tracking-tight">
                Outside work
              </h2>
              <p class="max-w-2xl leading-relaxed text-muted">
                {ABOUT_HOBBIES}, and some of it ends up on{" "}
                <a
                  href={VLOG_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...eventAttrs(`outbound`, { to: `youtube` })}
                  class={LINK}
                >
                  my vlog channel
                  <NewTabHint />
                </a>. I've {ABOUT_TRAVEL}, and I live in {LOCATION}.
              </p>
              <img
                data-about-bike
                src="/img/about-bike-480.webp"
                srcset="/img/about-bike-480.webp 480w, /img/about-bike-800.webp 800w"
                sizes="(min-width: 640px) 320px, calc(100vw - 32px)"
                alt="Anton Shubin smiling on his Honda motorcycle on a beach, helmet under his arm"
                width="480"
                height="600"
                loading="lazy"
                decoding="async"
                class="mt-6 h-auto w-full rounded-xl sm:w-80"
              />
            </section>

            <section aria-labelledby="about-paying">
              <h2 id="about-paying" class="mb-4 text-2xl font-semibold tracking-tight">
                Paying and contracting
              </h2>
              <p class="max-w-2xl leading-relaxed text-muted">
                {INVOICE_NOTE} {PAYMENT_SENTENCE}{" "}
                <a
                  href="/pay"
                  {...eventAttrs(`cta`, { place: `body`, target: `/pay` })}
                  class={LINK}
                >
                  Payment details
                  {ARROW}
                </a>
              </p>
            </section>
          </div>
        </div>
      </Band>

      <ClosingBand
        heading="Book a call or send a brief"
        scheduleUrl={state.scheduleUrl}
        promiseIds={[`first-milestone`, `ownership`]}
        links={[{ href: `/how-i-work`, label: `How I work` }]}
        brief
      />
    </SiteFrame>
  )
})
